// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/**
 * Mutaciones del catálogo: UNA definición de cómo se edita, se crea y se reordena una ficha.
 *
 * POR QUÉ ESTE MÓDULO EXISTE
 * --------------------------
 * El mantenedor escribe por DOS caminos que no se pueden unificar a nivel de infraestructura:
 *
 *   · Local: el Express escribe directamente sobre `data/vtuberdex.db`.
 *   · Producción (Vercel): el FS es de solo lectura, así que cada cambio se guarda como una
 *     OPERACIÓN en Turso (`lib/diario.mjs`) y se reproduce sobre una copia de la base empaquetada.
 *
 * Si cada camino tuviera su propia lógica, "el número 777 está ocupado" o "máximo dos facciones"
 * serían dos reglas que divergen en silencio: lo que local acepta, producción lo rechazaría.
 * Aquí viven las reglas y las dos rutas llaman a estas mismas funciones. Cada función lanza
 * `MutationError` con el estado HTTP y el código que la API devuelve tal cual.
 *
 * Ninguna abre su propia transacción salvo `aplicarOperacion`: así el llamador decide el alcance
 * (el Express añade la auditoría dentro de la misma; el reproductor de producción una por operación).
 */
import {
  TODOS_LOS_GRADOS,
  esGradoPremium,
  esGradoValido,
  hoy,
  mesesCalendario,
  ORIGENES,
  ORIGEN_POR_DEFECTO,
  esOrigenValido,
} from "../../shared/premium.mjs";
import { textoDeEncuadre, validarEncuadre } from "../../shared/encuadre.mjs";
import { normalizeText, slugify } from "./text.mjs";
import { valorEquilibrado } from "./equilibrio.mjs";

/**
 * Transacción local. NO se importa la de `db/index.mjs` a propósito: ese módulo importa éste
 * (la migración de facciones reutiliza `consolidarFacciones`) y un ciclo de módulos ESM deja
 * una de las dos mitades `undefined` según quién se cargue primero.
 */
function transaction(db, fn) {
  db.exec("BEGIN");
  try {
    const resultado = fn();
    db.exec("COMMIT");
    return resultado;
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}

/** Máximo de facciones por VTuber (regla de negocio: la carta tiene dos emblemas). */
export const MAX_FACCIONES = 2;

/**
 * Variantes de facción que el scrape trae con erratas y que NO son facciones distintas.
 *
 * El origen escribe `Netherbane2`, `Mythical Legacy3` o `Mythical Lecagy` y el seed las creaba
 * como facciones nuevas: el catálogo llegó a tener 26 cuando solo existen 22. Cada clave es el
 * slug de la variante y el valor la etiqueta CANÓNICA; el seed y la migración usan esta misma
 * tabla, así que re-scrapear no vuelve a abrir los duplicados.
 */
export const FACCION_ALIAS = {
  netherbane2: "Netherbane",
  "chaos-ascedant": "Chaos Ascendant",
  "mythical-legacy3": "Mythical Legacy",
  "mythical-lecagy": "Mythical Legacy",
};

/** Primer id que se reserva a las cartas creadas desde el mantenedor en producción. */
export const ID_BASE_CARTAS_NUEVAS = 100_000;

/** Primer id que se reserva a las facciones creadas desde el mantenedor en producción. */
export const ID_BASE_FACCIONES_NUEVAS = 1_000;

export class MutationError extends Error {
  /**
   * @param {number} status Estado HTTP que la API devuelve.
   * @param {string} code   Código estable (`dex_ocupado`, `slug_duplicado`…) para la UI y los tests.
   * @param {string} [detail]
   */
  constructor(status, code, detail) {
    super(detail ?? code);
    this.name = "MutationError";
    this.status = status;
    this.code = code;
    this.detail = detail ?? code;
  }
}

/** Mismo puntaje que usa el seed para el orden por "poder" (ver `seed.mjs`). */
/** Nivel y EXP son progreso (salen de `experiencia.mjs`), no poder de combate. */
const FUERA_DEL_PODER = new Set(["level", "exp"]);

const POWERS = {
  attack: 1.2,
  magicAttack: 1.3,
  speed: 1.1,
  defense: 0.8,
  magicDefense: 0.9,
  critic: 0.6,
};

/**
 * Puntaje de poder de una lista de stats `{slug, value}`. Copia deliberada de la fórmula del
 * seed: el seed la calcula sobre el dataset crudo y aquí sobre las filas editadas, y las dos
 * tienen que dar lo mismo para que editar un stat no cambie el orden por poder de forma extraña.
 */
export function calcularPoder(stats) {
  if (!stats || stats.length === 0) {
    return 0;
  }
  const porSlug = new Map(
    stats.map((stat) => [stat.slug, Number(stat.value) || 0]),
  );
  let total = 0;
  for (const [slug, peso] of Object.entries(POWERS)) {
    total += valorEquilibrado(slug, porSlug.get(slug) ?? 0) * peso;
  }
  for (const stat of stats) {
    if (!(stat.slug in POWERS) && !FUERA_DEL_PODER.has(stat.slug)) {
      total += valorEquilibrado(stat.slug, stat.value) * 0.3;
    }
  }
  return Math.round(total);
}

/** Slugs conocidos de los atributos del juego; el resto se deriva del nombre. */
const STAT_SLUGS = {
  nivel: "level",
  exp: "exp",
  hp: "hp",
  mp: "mp",
  ataque: "attack",
  defensa: "defense",
  "ataque magico": "magicAttack",
  "defensa magica": "magicDefense",
  velocidad: "speed",
  evasion: "evasion",
  presicion: "accuracy",
  precision: "accuracy",
  critico: "critic",
  suerte: "luck",
};

export function slugDeStat(label) {
  return STAT_SLUGS[normalizeText(label)] ?? slugOCodigo(label, "stat");
}

/**
 * Mientras es > 0, `refreshFacetCounters` solo anota que hay que recalcular. Ver `conContadoresDiferidos`.
 */
let contadoresDiferidos = 0;
let contadoresPendientes = false;

/**
 * Ejecuta `fn` recalculando los contadores de facetas UNA vez al final, no tras cada operación.
 *
 * POR QUÉ: reconstruir la copia del diario reproduce miles de operaciones y cada una recalculaba
 * los tres contadores enteros (tres UPDATE con subconsulta sobre todo el catálogo). Medido con el
 * diario real de producción (2.671 cambios + 2.384 ediciones antiguas): 22 s de bloqueo del hilo,
 * 19 de ellos en este recálculo. Mientras duraba, la web no contestaba y el plugin de Minecraft
 * (timeout de 10 s) registraba «request timed out» tras cada reinicio y cada edición. Ninguna
 * mutación LEE `vtuber_count`, así que el resultado final es idéntico.
 */
export function conContadoresDiferidos(db, fn) {
  contadoresDiferidos += 1;
  try {
    return fn();
  } finally {
    contadoresDiferidos -= 1;
    if (contadoresDiferidos === 0 && contadoresPendientes) {
      contadoresPendientes = false;
      refreshFacetCounters(db);
    }
  }
}

/** Recalcula los contadores desnormalizados de las facetas. */
export function refreshFacetCounters(db) {
  if (contadoresDiferidos > 0) {
    contadoresPendientes = true;
    return;
  }
  db.exec(`
    UPDATE country SET vtuber_count = (
      SELECT COUNT(*) FROM vtuber_country vc JOIN vtuber v ON v.id = vc.vtuber_id
      WHERE vc.country_id = country.id AND v.status = 'published');
    UPDATE tag SET vtuber_count = (
      SELECT COUNT(*) FROM vtuber_tag vt JOIN vtuber v ON v.id = vt.vtuber_id
      WHERE vt.tag_id = tag.id AND v.status = 'published');
    UPDATE faction SET vtuber_count = (
      SELECT COUNT(*) FROM vtuber_faction vf JOIN vtuber v ON v.id = vf.vtuber_id
      WHERE vf.faction_id = faction.id AND v.status = 'published');
  `);
}

/** Recalcula el texto indexado en FTS para una carta. */
export function refreshSearchIndex(db, vtuberId) {
  const row = db
    .prepare(
      `SELECT v.name, v.phrase,
              (SELECT group_concat(t.label, ' ') FROM vtuber_tag vt JOIN tag t ON t.id = vt.tag_id WHERE vt.vtuber_id = v.id) AS tagText,
              (SELECT group_concat(c.name, ' ') FROM vtuber_country vc JOIN country c ON c.id = vc.country_id WHERE vc.vtuber_id = v.id) AS countryText,
              (SELECT group_concat(f.label, ' ') FROM vtuber_faction vf JOIN faction f ON f.id = vf.faction_id WHERE vf.vtuber_id = v.id) AS factionText
         FROM vtuber v WHERE v.id = ?`,
    )
    .get(vtuberId);
  if (!row) {
    return;
  }
  const tags = [row.tagText, row.countryText, row.factionText]
    .filter(Boolean)
    .join(" ");
  db.prepare("DELETE FROM vtuber_fts WHERE rowid = ?").run(vtuberId);
  db.prepare(
    "INSERT INTO vtuber_fts (rowid, name, phrase, tags) VALUES (?, ?, ?, ?)",
  ).run(vtuberId, row.name, row.phrase ?? "", tags);
}

/**
 * Slug de un texto libre que NUNCA queda vacío: «モデラー» o «★★» no dejan ninguna letra latina y
 * `slugify` da ''. Vacío chocaba (todas las etiquetas así compartían la misma fila) o se rechazaba.
 * Cae a `<prefijo>-<puntos de código en hex>`: determinista, así que el mismo texto da el mismo slug.
 */
export function slugOCodigo(valor, prefijo) {
  // `slugify` nunca deja dos guiones seguidos: al cortar a 80 sobra como mucho UNO al final.
  const slug = slugify(valor).slice(0, 80).replace(/-$/, "");
  if (slug) {
    return slug;
  }
  const codigo = [...String(valor ?? "").trim()]
    .map((c) => c.codePointAt(0).toString(16))
    .join("")
    .slice(0, 40);
  return `${prefijo}-${codigo || "x"}`;
}

function upsertTag(db, kind, label) {
  const slug = slugOCodigo(label, "etiqueta");
  db.prepare(
    `INSERT INTO tag (kind, slug, label, vtuber_count) VALUES (?, ?, ?, 0)
     ON CONFLICT (kind, slug) DO UPDATE SET label = excluded.label`,
  ).run(kind, slug, label);
  return db
    .prepare("SELECT id FROM tag WHERE kind = ? AND slug = ?")
    .get(kind, slug).id;
}

/**
 * Resuelve una facción por slug o por etiqueta. NO crea: las facciones son un catálogo cerrado
 * (22) que se administra aparte. Antes `upsertFaction` creaba la que no existía, y así fue como
 * "Mythical Lecagy" y "Netherbane2" acabaron siendo facciones distintas de las reales.
 */
export function buscarFaccion(db, valor) {
  const clave = String(valor ?? "").trim();
  if (!clave) {
    return null;
  }
  return (
    db
      .prepare(
        "SELECT id, slug, label FROM faction WHERE slug = ? OR lower(label) = lower(?)",
      )
      .get(clave, clave) ??
    db
      .prepare("SELECT id, slug, label FROM faction WHERE slug = ?")
      .get(slugify(clave)) ??
    null
  );
}

/** Reemplaza las relaciones multivaluadas de una carta. */
export function replaceRelations(db, vtuberId, patch) {
  if (patch.countries) {
    db.prepare("DELETE FROM vtuber_country WHERE vtuber_id = ?").run(vtuberId);
    const insert = db.prepare(
      "INSERT OR IGNORE INTO vtuber_country (vtuber_id, country_id, position) VALUES (?, ?, ?)",
    );
    patch.countries.forEach((slug, index) => {
      const country = db
        .prepare("SELECT id FROM country WHERE slug = ?")
        .get(slug);
      if (!country) {
        throw new MutationError(
          422,
          "pais_desconocido",
          `país desconocido: ${slug}`,
        );
      }
      insert.run(vtuberId, country.id, index);
    });
  }
  if (patch.languages) {
    db.prepare("DELETE FROM vtuber_language WHERE vtuber_id = ?").run(vtuberId);
    const insert = db.prepare(
      "INSERT OR IGNORE INTO vtuber_language (vtuber_id, code) VALUES (?, ?)",
    );
    patch.languages.forEach((code) => insert.run(vtuberId, code));
  }
  if (patch.groups) {
    db.prepare(
      `DELETE FROM vtuber_tag WHERE vtuber_id = ? AND tag_id IN (SELECT id FROM tag WHERE kind = 'group')`,
    ).run(vtuberId);
    const insert = db.prepare(
      "INSERT OR IGNORE INTO vtuber_tag (vtuber_id, tag_id, position) VALUES (?, ?, ?)",
    );
    patch.groups.forEach((label, index) =>
      insert.run(vtuberId, upsertTag(db, "group", label), index),
    );
  }
  if (patch.artists) {
    db.prepare(
      `DELETE FROM vtuber_tag WHERE vtuber_id = ? AND tag_id IN (SELECT id FROM tag WHERE kind = 'artist')`,
    ).run(vtuberId);
    const insert = db.prepare(
      "INSERT OR IGNORE INTO vtuber_tag (vtuber_id, tag_id, position) VALUES (?, ?, ?)",
    );
    patch.artists.forEach((label, index) =>
      insert.run(vtuberId, upsertTag(db, "artist", label), index),
    );
  }
  if (patch.factions) {
    // Se resuelven TODAS antes de tocar nada: un valor desconocido no puede dejar a la carta sin facciones.
    const resueltas = [];
    for (const valor of patch.factions) {
      const faccion = buscarFaccion(db, valor);
      if (!faccion) {
        throw new MutationError(
          422,
          "faccion_desconocida",
          `facción desconocida: ${valor}`,
        );
      }
      if (!resueltas.some((f) => f.id === faccion.id)) {
        resueltas.push(faccion);
      }
    }
    if (resueltas.length > MAX_FACCIONES) {
      throw new MutationError(
        400,
        "demasiadas_facciones",
        `máximo ${MAX_FACCIONES} facciones por VTuber`,
      );
    }
    db.prepare("DELETE FROM vtuber_faction WHERE vtuber_id = ?").run(vtuberId);
    const insert = db.prepare(
      "INSERT OR IGNORE INTO vtuber_faction (vtuber_id, faction_id, position) VALUES (?, ?, ?)",
    );
    resueltas.forEach((faccion, index) =>
      insert.run(vtuberId, faccion.id, index),
    );
  }
}

/** Reemplaza las filas hijas editables (perfil, stats, skills, redes). */
export function replaceChildren(db, vtuberId, patch) {
  if (patch.profile) {
    db.prepare("DELETE FROM profile_field WHERE vtuber_id = ?").run(vtuberId);
    const insert = db.prepare(
      "INSERT INTO profile_field (vtuber_id, label, value, position) VALUES (?, ?, ?, ?)",
    );
    patch.profile.forEach((field, index) =>
      insert.run(vtuberId, field.label, field.value, index),
    );
  }
  if (patch.stats) {
    db.prepare("DELETE FROM stat WHERE vtuber_id = ?").run(vtuberId);
    const insert = db.prepare(
      "INSERT INTO stat (vtuber_id, label, slug, value, value_text, max, position) VALUES (?, ?, ?, ?, ?, ?, ?)",
    );
    const normalizadas = patch.stats.map((stat) => ({
      label: stat.label,
      slug: stat.slug || slugDeStat(stat.label),
      value: stat.value ?? null,
      valueText: stat.valueText ?? null,
      max: stat.max ?? null,
    }));
    normalizadas.forEach((stat, index) =>
      insert.run(
        vtuberId,
        stat.label,
        stat.slug,
        stat.value,
        stat.valueText,
        stat.max,
        index,
      ),
    );
    // Las columnas desnormalizadas (poder, hp, mp) salen de las filas: editar un atributo tiene
    // que mover también el orden por "poder", que es lo que ordena el catálogo.
    const hp = normalizadas.find((stat) => stat.slug === "hp");
    const mp = normalizadas.find((stat) => stat.slug === "mp");
    db.prepare(
      "UPDATE vtuber SET power_score = ?, hp_current = ?, hp_max = ?, mp_current = ?, mp_max = ? WHERE id = ?",
    ).run(
      calcularPoder(normalizadas),
      hp?.value ?? null,
      hp?.max ?? null,
      mp?.value ?? null,
      mp?.max ?? null,
      vtuberId,
    );
  }
  if (patch.skills) {
    db.prepare("DELETE FROM skill WHERE vtuber_id = ?").run(vtuberId);
    const insert = db.prepare(
      `INSERT INTO skill (vtuber_id, category, section, type, name, effect, effect_html, factions, position)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    );
    patch.skills.forEach((skill, index) =>
      insert.run(
        vtuberId,
        skill.category ?? "other",
        skill.section ?? null,
        skill.type ?? null,
        skill.name ?? null,
        skill.effect ?? null,
        /**
         * El HTML con colores viaja con la habilidad y se conserva. Antes se descartaba SIEMPRE («el
         * HTML del scrape ya no describe el texto editado»), así que tocar UNA habilidad borraba los
         * colores de todo el kit. Hoy el formulario lo reenvía tal cual en las que no se tocaron y lo
         * suelta solo en la que se reescribió a mano (`SkillsEditor`).
         */
        skill.effectHtml ?? null,
        JSON.stringify(skill.factions ?? []),
        index,
      ),
    );
  }
  if (patch.socials) {
    db.prepare("DELETE FROM social WHERE vtuber_id = ?").run(vtuberId);
    const insert = db.prepare(
      "INSERT INTO social (vtuber_id, platform, label, url, icon, position) VALUES (?, ?, ?, ?, ?, ?)",
    );
    patch.socials.forEach((social, index) =>
      insert.run(
        vtuberId,
        social.platform,
        social.label ?? null,
        social.url,
        social.icon ?? null,
        index,
      ),
    );
  }
}

/** Mayor número de dex en uso, o 0. */
export function ultimoDex(db) {
  return db
    .prepare("SELECT COALESCE(MAX(dex_number), 0) AS n FROM vtuber")
    .get().n;
}

/**
 * Resuelve el número pedido: `'end'` es "al final" (el siguiente al mayor en uso) y un entero
 * debe estar LIBRE. Se rechaza en vez de intercambiar: pisar el número de otra carta sin
 * avisar cambiaría su URL de referencia (`#777`) por un efecto colateral que nadie pidió.
 */
export function resolverDex(db, pedido, { excluirId = null } = {}) {
  if (pedido === "end") {
    return ultimoDex(db) + 1;
  }
  const numero = Number(pedido);
  if (!Number.isInteger(numero) || numero < 1) {
    throw new MutationError(
      400,
      "dex_invalido",
      "el número debe ser un entero positivo",
    );
  }
  const dueño = db
    .prepare("SELECT id, name FROM vtuber WHERE dex_number = ?")
    .get(numero);
  if (dueño && dueño.id !== excluirId) {
    throw new MutationError(
      409,
      "dex_ocupado",
      `el #${numero} ya lo tiene ${dueño.name}`,
    );
  }
  return numero;
}

/**
 * Slug derivado de un nombre: sin tildes ni símbolos, ≤ 80 y nunca vacío (si el nombre no deja ninguna
 * letra latina —japonés, emojis— cae a `vtuber-<dex>`). Un nombre repetido SÍ choca (409): es un
 * posible duplicado y el mantenedor lo decide.
 */
function slugDesdeNombre(nombre, dex) {
  // `slugify` nunca deja dos guiones seguidos: al cortar a 80 sobra como mucho UNO al final.
  return slugify(nombre).slice(0, 80).replace(/-$/, "") || `vtuber-${dex}`;
}

/** Valida y normaliza un slug explícito. */
function slugValido(valor) {
  const slug = slugify(valor);
  if (!slug) {
    throw new MutationError(
      400,
      "slug_invalido",
      "la URL no puede quedar vacía",
    );
  }
  if (slug.length > 80) {
    throw new MutationError(
      400,
      "slug_invalido",
      "la URL admite como máximo 80 caracteres",
    );
  }
  return slug;
}

/**
 * Cambia el slug de una carta y deja el anterior como alias.
 *
 * El alias hace que `/v/<slug-viejo>` siga resolviendo (el detalle redirige al nuevo): sin él,
 * renombrar una página rompería cada enlace compartido sin avisar.
 */
function cambiarSlug(db, id, actual, nuevo) {
  const slug = slugValido(nuevo);
  if (slug === actual) {
    return;
  }
  const choque = db
    .prepare("SELECT id FROM vtuber WHERE slug = ? AND id != ?")
    .get(slug, id);
  if (choque) {
    throw new MutationError(409, "slug_duplicado", slug);
  }
  // Un alias de OTRA carta con ese nombre pierde frente a un slug real; el de ESTA ya no hace falta.
  db.prepare("DELETE FROM slug_alias WHERE slug = ?").run(slug);
  db.prepare(
    "INSERT OR REPLACE INTO slug_alias (slug, vtuber_id) VALUES (?, ?)",
  ).run(actual, id);
  db.prepare("UPDATE vtuber SET slug = ? WHERE id = ?").run(slug, id);
}

// ------------------------------------------------------------------ premium

/**
 * Congela en un parche «qué día es» para el premium, de forma que se pueda guardar en el diario.
 *
 * POR QUÉ: el diario de producción se REPRODUCE en cada instancia fría. Si el parche solo dijera
 * «grado 9» y el día se leyera al aplicarlo, cada reproducción sellaría una fecha distinta y la
 * antigüedad de la carta cambiaría sola. Quien anota en el diario (`aplicarYAnotar`) llama a esto
 * ANTES de guardar; el Express local no lo necesita porque aplica una sola vez.
 *
 * Solo se guarda el DÍA (`ahora`), no las fechas resultantes: qué fecha le toca a `since` y a
 * `gradedAt` lo decide `aplicarPremium` con la fila que ya exista. Sellar `since` aquí pisaría la
 * fecha de alta cada vez que se sube de grado, porque esta función no ve la base.
 */
export function sellarPremium(patch, ahora = hoy()) {
  if (!patch?.premium) {
    return patch;
  }
  return {
    ...patch,
    premium: { ...patch.premium, ahora: patch.premium.ahora ?? ahora },
  };
}

/**
 * Convierte una ficha en premium, cambia su grado, o la devuelve a normal (`null`).
 *
 *   · Sin fila previa: se crea con `since` (hoy si no viene) y `gradedAt` (= `since` si no viene).
 *   · Con fila y OTRO grado: cambia el grado y `gradedAt` (hoy si no viene). `since` solo se adelanta
 *     a hoy si era una carta premium y pasó MÁS DE UN MES sin ascenso: la racha se reinicia (el grado no
 *     baja; ver `rachaDe`). Un `since` explícito siempre manda.
 *   · Con fila y el mismo grado: no se mueve nada, así guardar dos veces no «resetea» la fecha.
 *   · `since` explícito corrige la fecha de alta (el mantenedor puede registrar a alguien que
 *     donó antes de que existiera esta función).
 *   · «Hoy» es `premium.ahora` si el parche vino sellado del diario, o el día real si no.
 */
/** El origen del parche; sin él, la donación. Uno fuera de la lista se rechaza (el esquema ya lo hace en HTTP). */
function origenDe(premium) {
  const origen = premium.origin ?? ORIGEN_POR_DEFECTO;
  if (!esOrigenValido(origen)) {
    throw new MutationError(400, "origen_invalido", `el origen debe ser uno de ${ORIGENES.join(", ")}`);
  }
  return origen;
}

function aplicarPremium(db, vtuberId, premium) {
  if (premium === null) {
    db.prepare("DELETE FROM premium WHERE vtuber_id = ?").run(vtuberId);
    return;
  }
  if (!esGradoValido(premium.grade)) {
    throw new MutationError(
      400,
      "grado_invalido",
      `el grado debe ser uno de ${TODOS_LOS_GRADOS.join(", ")}`,
    );
  }
  const ahora = premium.ahora ?? hoy();
  const actual = db
    .prepare(
      "SELECT grade, since, graded_at AS gradedAt, origin FROM premium WHERE vtuber_id = ?",
    )
    .get(vtuberId);
  if (!actual) {
    const alta = premium.since ?? ahora;
    db.prepare(
      "INSERT INTO premium (vtuber_id, grade, since, graded_at, origin) VALUES (?, ?, ?, ?, ?)",
    ).run(
      vtuberId,
      premium.grade,
      alta,
      premium.gradedAt ?? alta,
      origenDe(premium),
    );
    return;
  }
  const { since, gradedAt } = fechasAlCambiar(actual, premium, ahora);
  db.prepare(
    "UPDATE premium SET grade = ?, since = ?, graded_at = ?, origin = ? WHERE vtuber_id = ?",
  ).run(premium.grade, since, gradedAt, premium.origin ?? actual.origin, vtuberId);
}

/** `since` y `graded_at` de una fila premium que ya existe, según las reglas de `aplicarPremium`. */
function fechasAlCambiar(actual, premium, ahora) {
  const cambioGrado = actual.grade !== premium.grade;
  const ascenso = premium.gradedAt ?? ahora;
  const rachaRota =
    cambioGrado &&
    esGradoPremium(actual.grade) &&
    esGradoPremium(premium.grade) &&
    mesesCalendario(actual.gradedAt, ascenso) > 1;
  return {
    since: premium.since ?? (rachaRota ? ascenso : actual.since),
    gradedAt: cambioGrado ? ascenso : (premium.gradedAt ?? actual.gradedAt),
  };
}

/**
 * Las dos columnas del ilustrador a partir del parche: una ficha existente O un nombre suelto, nunca ambos.
 * Escribir siempre las dos es lo que impide que quede el nombre viejo debajo de un enlace nuevo.
 */
function columnasDeIlustrador(db, ilustrador) {
  if (ilustrador === null) {
    return [null, null];
  }
  if (ilustrador.vtuberId === undefined) {
    return [null, ilustrador.name];
  }
  if (!db.prepare("SELECT 1 FROM vtuber WHERE id = ?").get(ilustrador.vtuberId)) {
    throw new MutationError(
      422,
      "ilustrador_desconocido",
      `no existe la ficha del ilustrador (${ilustrador.vtuberId})`,
    );
  }
  return [ilustrador.vtuberId, null];
}

const COLUMNAS = {
  name: "name",
  phrase: "phrase",
  cardText: "card_text",
  themeColor: "theme_color",
  secondaryColor: "secondary_color",
  birthday: "birthday",
  height: "height",
  hashtag: "hashtag",
  favoriteColor: "favorite_color",
  status: "status",
  level: "level",
};

/**
 * Aplica un parche a una ficha existente. Debe correr dentro de una transacción.
 * Devuelve el slug resultante (puede haber cambiado).
 */
export function aplicarParche(db, id, patch) {
  const actual = db
    .prepare("SELECT id, slug, dex_number AS dex FROM vtuber WHERE id = ?")
    .get(id);
  if (!actual) {
    throw new MutationError(404, "no_encontrado", `no existe la ficha ${id}`);
  }

  const sets = [];
  const args = [];
  for (const [campo, columna] of Object.entries(COLUMNAS)) {
    if (patch[campo] === undefined) {
      continue;
    }
    sets.push(`${columna} = ?`);
    args.push(patch[campo]);
  }
  if (patch.cardText !== undefined) {
    // Un texto escrito o corregido a mano ya no es una lectura OCR: dejar el «OCR 77 %» de la
    // lectura original sobre un texto corregido mentiría sobre su fiabilidad.
    sets.push("card_text_confidence = NULL");
  }
  if (patch.artFrame !== undefined) {
    // Encuadre del dibujo (`shared/encuadre.mjs`): el neutro se guarda como NULL, así una ficha
    // devuelta a «como siempre» queda igual que las que nunca se tocaron.
    const r = validarEncuadre(patch.artFrame);
    if (!r.ok) {
      throw new MutationError(400, "payload_invalido", r.mensaje);
    }
    sets.push("art_frame = ?");
    args.push(textoDeEncuadre(r.encuadre));
  }
  if (patch.illustrator !== undefined) {
    sets.push("illustrator_id = ?", "illustrator_name = ?");
    args.push(...columnasDeIlustrador(db, patch.illustrator));
  }
  if (patch.name !== undefined) {
    // El slug NO sigue al nombre: la URL es una decisión propia (campo `slug`). Antes cada cambio
    // de nombre reescribía la URL y rompía los enlaces compartidos sin que nadie lo pidiera.
    sets.push("search_name = ?");
    args.push(normalizeText(patch.name));
  }
  if (patch.dexNumber !== undefined) {
    sets.push("dex_number = ?");
    args.push(resolverDex(db, patch.dexNumber, { excluirId: id }));
  }
  // Cambiar el slug antes del UPDATE general: puede lanzar y la transacción lo deshace todo.
  if (patch.slug !== undefined) {
    cambiarSlug(db, id, actual.slug, patch.slug);
  }
  if (sets.length > 0) {
    db.prepare(
      `UPDATE vtuber SET ${sets.join(", ")}, updated_at = datetime('now') WHERE id = ?`,
    ).run(...args, id);
  }
  replaceRelations(db, id, patch);
  replaceChildren(db, id, patch);
  if (patch.premium !== undefined) {
    aplicarPremium(db, id, patch.premium);
  }
  refreshSearchIndex(db, id);
  refreshFacetCounters(db);
  return db.prepare("SELECT slug FROM vtuber WHERE id = ?").get(id).slug;
}

/**
 * Crea una carta nueva. Debe correr dentro de una transacción.
 *
 * Nace como BORRADOR salvo que se pida otra cosa: una carta sin imagen no debería aparecer en el
 * catálogo público hasta que alguien la publique a propósito.
 *
 * @param {object} datos Mismos campos que el parche, con `name` obligatorio.
 * @param {{ id?: number }} [opciones] `id` explícito: el reproductor de producción lo fija para que
 *   cada instancia cree la carta con el MISMO id.
 */
export function crearFicha(db, datos, { id = null } = {}) {
  const nombre = String(datos.name ?? "").trim();
  if (!nombre) {
    throw new MutationError(400, "nombre_requerido", "falta el nombre");
  }
  const dex = resolverDex(db, datos.dexNumber ?? "end");
  // Un slug EXPLÍCITO se valida y no se toca. El que sale del NOMBRE se slugifica sin quejarse: los
  // VTubers escriben «ミク», «★Luna★» o nombres de 100 letras, y rechazarlos por la URL dejaba la
  // inscripción sin poder aprobarse (`slug_invalido`) por algo que la persona no controla.
  const slug =
    datos.slug != null ? slugValido(datos.slug) : slugDesdeNombre(nombre, dex);
  if (db.prepare("SELECT 1 FROM vtuber WHERE slug = ?").get(slug)) {
    throw new MutationError(409, "slug_duplicado", slug);
  }

  const columnas = [
    "dex_number",
    "slug",
    "name",
    "search_name",
    "status",
    "has_detail",
  ];
  const valores = [
    dex,
    slug,
    nombre,
    normalizeText(nombre),
    datos.status ?? "draft",
    1,
  ];
  if (id !== null) {
    columnas.unshift("id");
    valores.unshift(id);
  }
  db.prepare(
    `INSERT INTO vtuber (${columnas.join(", ")}) VALUES (${columnas.map(() => "?").join(", ")})`,
  ).run(...valores);
  const nuevoId = db
    .prepare("SELECT id FROM vtuber WHERE slug = ?")
    .get(slug).id;

  // El resto de campos entra por el mismo camino que una edición.
  // Nombre, slug y número ya se escribieron arriba: no pasan otra vez por el parche.
  const resto = { ...datos };
  delete resto.name;
  delete resto.slug;
  delete resto.dexNumber;
  aplicarParche(db, nuevoId, resto);
  return { id: nuevoId, slug };
}

// ---------------------------------------------------------------- facciones

/**
 * Deja las facciones en su estado canónico: fusiona las variantes con errata (`FACCION_ALIAS`),
 * recorta a `MAX_FACCIONES` por carta y reindexa lo que cambió.
 *
 * Es idempotente. La usa la migración que limpia las bases existentes; el seed aplica las mismas
 * reglas al insertar, así que una base recién sembrada ya sale limpia y esto no encuentra nada.
 */
export function consolidarFacciones(db) {
  const resultado = { fusionadas: 0, recortadas: 0 };
  transaction(db, () => {
    for (const [slugVariante, etiqueta] of Object.entries(FACCION_ALIAS)) {
      const variante = db
        .prepare("SELECT id FROM faction WHERE slug = ?")
        .get(slugVariante);
      if (!variante) {
        continue;
      }
      const canonica = db
        .prepare("SELECT id FROM faction WHERE lower(label) = lower(?)")
        .get(etiqueta);
      if (canonica) {
        db.prepare(
          "UPDATE OR IGNORE vtuber_faction SET faction_id = ? WHERE faction_id = ?",
        ).run(canonica.id, variante.id);
      }
      db.prepare("DELETE FROM vtuber_faction WHERE faction_id = ?").run(
        variante.id,
      );
      db.prepare("DELETE FROM faction WHERE id = ?").run(variante.id);
      resultado.fusionadas += 1;
    }
    const sobrantes = db
      .prepare(
        `DELETE FROM vtuber_faction WHERE (
           SELECT COUNT(*) FROM vtuber_faction b
            WHERE b.vtuber_id = vtuber_faction.vtuber_id
              AND (b.position < vtuber_faction.position
                   OR (b.position = vtuber_faction.position AND b.faction_id < vtuber_faction.faction_id))
         ) >= ?`,
      )
      .run(MAX_FACCIONES);
    resultado.recortadas = Number(sobrantes.changes);
    // Las posiciones quedan 0..n-1 sin huecos.
    const filas = db
      .prepare(
        "SELECT vtuber_id AS v, faction_id AS f FROM vtuber_faction ORDER BY vtuber_id, position, faction_id",
      )
      .all();
    const mover = db.prepare(
      "UPDATE vtuber_faction SET position = ? WHERE vtuber_id = ? AND faction_id = ?",
    );
    let actual = null;
    let indice = 0;
    for (const { v, f } of filas) {
      indice = v === actual ? indice + 1 : 0;
      actual = v;
      mover.run(indice, v, f);
    }
    db.prepare("SELECT id FROM vtuber")
      .all()
      .forEach((fila) => refreshSearchIndex(db, fila.id));
    refreshFacetCounters(db);
  });
  return resultado;
}

/**
 * Resuelve la facción MADRE que llega del mantenedor: id, slug o etiqueta. `null` o `''` la quita.
 * Devuelve `undefined` si el campo no venía (no se toca). Una madre inexistente es un 404: dejarla
 * pasar guardaría una hija huérfana que después nadie podría arreglar desde la interfaz.
 */
function resolverFaccionMadre(db, parent) {
  if (parent === undefined) {
    return undefined;
  }
  if (parent === null || parent === "") {
    return null;
  }
  const texto = String(parent).trim();
  if (!texto) {
    return null;
  }
  const comoId = /^\d+$/.test(texto) ? Number(texto) : -1;
  const fila = db
    .prepare(
      `SELECT id FROM faction
        WHERE id = ? OR slug = ? OR lower(label) = lower(?)
        LIMIT 1`,
    )
    .get(comoId, texto, texto);
  if (!fila) {
    throw new MutationError(
      404,
      "madre_no_encontrada",
      `no existe la facción madre ${texto}`,
    );
  }
  return fila.id;
}

/**
 * Una facción no puede ser su propia madre ni cerrar un ciclo (`A` madre de `B` y `B` madre de `A`):
 * la herencia de estados sube por la cadena y sin tope se quedaría dando vueltas.
 */
function validarMadre(db, id, madreId) {
  if (madreId === null || madreId === undefined) {
    return;
  }
  if (madreId === id) {
    throw new MutationError(
      400,
      "madre_ciclica",
      "una facción no puede ser su propia madre",
    );
  }
  let actual = madreId;
  for (let saltos = 0; actual !== null && saltos < 32; saltos += 1) {
    const fila = db
      .prepare("SELECT parent_id AS parentId FROM faction WHERE id = ?")
      .get(actual);
    actual = fila?.parentId ?? null;
    if (actual === id) {
      throw new MutationError(
        400,
        "madre_ciclica",
        "esa facción ya depende de esta: la relación sería circular",
      );
    }
  }
}

/** La cadena de MADRES de una facción, de la más cercana a la más lejana. Corta a 32 saltos. */
export function cadenaDeMadres(db, id) {
  const cadena = [];
  const madreDe = db.prepare(
    "SELECT parent_id AS parentId FROM faction WHERE id = ?",
  );
  let actual = madreDe.get(id)?.parentId ?? null;
  while (actual !== null && cadena.length < 32) {
    cadena.push(actual);
    actual = madreDe.get(actual)?.parentId ?? null;
  }
  return cadena;
}

/**
 * Mapa `{slug de la hija: slug de su madre}` de todo el catálogo. Es lo que consume el validador de
 * habilidades para heredar los estados exclusivos de la madre, en vez de adivinarlo del nombre.
 */
export function subfaccionesDe(db) {
  const filas = db
    .prepare(
      `SELECT hija.slug AS hija, madre.slug AS madre
         FROM faction hija JOIN faction madre ON madre.id = hija.parent_id`,
    )
    .all();
  return Object.fromEntries(filas.map((fila) => [fila.hija, fila.madre]));
}

/** Facciones con su conteo real y su madre, para el administrador de facciones. */
export function listarFacciones(db) {
  return db
    .prepare(
      `SELECT f.id, f.slug, f.label, f.icon, f.parent_id AS parentId,
              madre.slug  AS parentSlug,
              madre.label AS parentLabel,
              (SELECT COUNT(*) FROM vtuber_faction vf WHERE vf.faction_id = f.id) AS total,
              (SELECT COUNT(*) FROM vtuber_faction vf JOIN vtuber v ON v.id = vf.vtuber_id
                WHERE vf.faction_id = f.id AND v.status = 'published') AS publicadas
         FROM faction f LEFT JOIN faction madre ON madre.id = f.parent_id
        ORDER BY f.label COLLATE NOCASE`,
    )
    .all()
    .map((fila) => ({ ...fila }));
}

/**
 * Crea una facción. Debe correr dentro de una transacción.
 *
 * `parent` la convierte en SUBFACCIÓN: se guarda la relación (id) y desde ese momento los estados
 * exclusivos de la madre valen también para ella. Acepta id, slug o etiqueta de la madre.
 */
export function crearFaccion(
  db,
  { label, icon = null, parent },
  { id = null } = {},
) {
  const etiqueta = String(label ?? "").trim();
  if (!etiqueta) {
    throw new MutationError(
      400,
      "nombre_requerido",
      "falta el nombre de la facción",
    );
  }
  const slug = slugOCodigo(etiqueta, "faccion");
  if (
    db
      .prepare(
        "SELECT 1 FROM faction WHERE slug = ? OR lower(label) = lower(?)",
      )
      .get(slug, etiqueta)
  ) {
    throw new MutationError(
      409,
      "faccion_duplicada",
      `ya existe la facción ${etiqueta}`,
    );
  }
  const madreId = resolverFaccionMadre(db, parent) ?? null;
  if (id !== null) {
    db.prepare(
      "INSERT INTO faction (id, slug, label, icon, parent_id, vtuber_count) VALUES (?, ?, ?, ?, ?, 0)",
    ).run(id, slug, etiqueta, icon, madreId);
  } else {
    db.prepare(
      "INSERT INTO faction (slug, label, icon, parent_id, vtuber_count) VALUES (?, ?, ?, ?, 0)",
    ).run(slug, etiqueta, icon, madreId);
  }
  return db
    .prepare(
      `SELECT f.id, f.slug, f.label, f.icon, f.parent_id AS parentId,
              madre.slug AS parentSlug, madre.label AS parentLabel
         FROM faction f LEFT JOIN faction madre ON madre.id = f.parent_id
        WHERE f.slug = ?`,
    )
    .get(slug);
}

/**
 * Renombra, cambia el emblema o MUEVE DE MADRE una facción. El slug se conserva: es el que va en las
 * URLs de filtro y en la ficha. `parent: null` (o `''`) la deja como facción raíz.
 */
export function editarFaccion(db, id, { label, icon, parent }) {
  const actual = db
    .prepare("SELECT id, label FROM faction WHERE id = ?")
    .get(id);
  if (!actual) {
    throw new MutationError(404, "no_encontrado", `no existe la facción ${id}`);
  }
  if (label !== undefined) {
    const etiqueta = String(label).trim();
    if (!etiqueta) {
      throw new MutationError(
        400,
        "nombre_requerido",
        "falta el nombre de la facción",
      );
    }
    const choque = db
      .prepare(
        "SELECT id FROM faction WHERE lower(label) = lower(?) AND id != ?",
      )
      .get(etiqueta, id);
    if (choque) {
      throw new MutationError(
        409,
        "faccion_duplicada",
        `ya existe la facción ${etiqueta}`,
      );
    }
    db.prepare("UPDATE faction SET label = ? WHERE id = ?").run(etiqueta, id);
  }
  if (icon !== undefined) {
    db.prepare("UPDATE faction SET icon = ? WHERE id = ?").run(icon, id);
  }
  if (parent !== undefined) {
    const madreId = resolverFaccionMadre(db, parent) ?? null;
    validarMadre(db, id, madreId);
    db.prepare("UPDATE faction SET parent_id = ? WHERE id = ?").run(madreId, id);
  }
  const ids = db
    .prepare("SELECT vtuber_id AS id FROM vtuber_faction WHERE faction_id = ?")
    .all(id);
  ids.forEach((fila) => refreshSearchIndex(db, fila.id));
  return db
    .prepare(
      `SELECT f.id, f.slug, f.label, f.icon, f.parent_id AS parentId,
              madre.slug AS parentSlug, madre.label AS parentLabel
         FROM faction f LEFT JOIN faction madre ON madre.id = f.parent_id
        WHERE f.id = ?`,
    )
    .get(id);
}

/**
 * Elimina una facción. Con `fusionarEn` las cartas que la tenían pasan a la otra (es como se
 * limpian los duplicados); sin él simplemente la pierden. Respeta el máximo: si una carta ya
 * tiene dos facciones y una es la destino, la fusión no añade una tercera.
 */
export function eliminarFaccion(db, id, { fusionarEn = null } = {}) {
  const faccion = db.prepare("SELECT id FROM faction WHERE id = ?").get(id);
  if (!faccion) {
    throw new MutationError(404, "no_encontrado", `no existe la facción ${id}`);
  }
  if (fusionarEn !== null) {
    if (fusionarEn === id) {
      throw new MutationError(
        400,
        "fusion_invalida",
        "no se puede fusionar una facción consigo misma",
      );
    }
    const destino = db
      .prepare("SELECT id FROM faction WHERE id = ?")
      .get(fusionarEn);
    if (!destino) {
      throw new MutationError(
        404,
        "no_encontrado",
        `no existe la facción destino ${fusionarEn}`,
      );
    }
    const afectadas = db
      .prepare(
        "SELECT vtuber_id AS id, position FROM vtuber_faction WHERE faction_id = ?",
      )
      .all(id);
    for (const { id: vtuberId, position } of afectadas) {
      const yaLaTiene = db
        .prepare(
          "SELECT 1 FROM vtuber_faction WHERE vtuber_id = ? AND faction_id = ?",
        )
        .get(vtuberId, fusionarEn);
      if (!yaLaTiene) {
        db.prepare(
          "UPDATE vtuber_faction SET faction_id = ? WHERE vtuber_id = ? AND faction_id = ?",
        ).run(fusionarEn, vtuberId, id);
        db.prepare(
          "UPDATE vtuber_faction SET position = ? WHERE vtuber_id = ? AND faction_id = ?",
        ).run(position, vtuberId, fusionarEn);
      }
    }
    // Las SUBFACCIONES de la que desaparece pasan a la madre destino: con `ON DELETE SET NULL`
    // quedarían sin madre y perderían los estados exclusivos que heredaban.
    db.prepare("UPDATE faction SET parent_id = ? WHERE parent_id = ?").run(
      fusionarEn,
      id,
    );
  }
  db.prepare("DELETE FROM vtuber_faction WHERE faction_id = ?").run(id);
  db.prepare("DELETE FROM faction WHERE id = ?").run(id);
  const todas = db.prepare("SELECT id FROM vtuber").all();
  todas.forEach((fila) => refreshSearchIndex(db, fila.id));
  refreshFacetCounters(db);
}

// ----------------------------------------------------------- operaciones

/**
 * Una operación del diario de producción, aplicada sobre `db` en UNA transacción.
 *
 * El diario guarda `{tipo, ...}` tal cual llegó validado; esta función es lo que lo convierte en
 * cambios. Devuelve un resumen (`slug`, `id`…) para que el llamador pueda responder sin
 * volver a consultar.
 */
export function aplicarOperacion(db, operacion) {
  return transaction(db, () => {
    switch (operacion.tipo) {
      case "vtuber.editar": {
        const slug = aplicarParche(db, operacion.id, operacion.patch);
        return { id: operacion.id, slug };
      }
      case "vtuber.crear": {
        const creada = crearFicha(db, operacion.datos, { id: operacion.id });
        refreshFacetCounters(db);
        return creada;
      }
      case "vtuber.estado": {
        const update = db.prepare(
          `UPDATE vtuber SET status = ?, updated_at = datetime('now') WHERE id = ?`,
        );
        operacion.ids.forEach((id) => update.run(operacion.status, id));
        refreshFacetCounters(db);
        return { ids: operacion.ids };
      }
      case "faccion.crear":
        return crearFaccion(db, operacion.datos, { id: operacion.id });
      case "faccion.editar":
        return editarFaccion(db, operacion.id, operacion.patch);
      case "faccion.eliminar":
        eliminarFaccion(db, operacion.id, {
          fusionarEn: operacion.fusionarEn ?? null,
        });
        return { id: operacion.id };
      default:
        throw new MutationError(
          400,
          "operacion_desconocida",
          String(operacion.tipo),
        );
    }
  });
}
