// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/**
 * Habilidades del TCG creadas en el mantenedor y su asignación a cartas de VTuber.
 *
 * Por qué una tabla propia y no el diario de cambios: no son ediciones del CATÁLOGO (la ficha no cambia),
 * son datos del juego. Viven en el MISMO ejecutor que `solicitud` (Turso en producción, `data/solicitudes.db`
 * sin él), igual que `rechazos.mjs`, y lo comparten el Express local y las rutas de Next.
 *
 * Tablas:
 *  - `tcg_habilidad`: `{ nombre, activador, requisito (JSON), efectos (JSON), texto_propio }`, validada con
 *    `validarHabilidad` (`shared/tcg-habilidades.mjs`): el motor ejecuta los efectos tal cual; `texto_propio`
 *    (opcional) solo cambia cómo se LEE el efecto en la carta.
 *  - `tcg_asignacion`: por slug de ficha (o clave de carta de apoyo, `sup-a1`), qué habilidades (ids en
 *    orden), qué palabras clave y qué Coste/stats fijados a mano lleva la carta. `null` en una columna = esa
 *    parte sale como siempre (generada por `cartas.ts`).
 *  - `tcg_arma`: cartas CREADAS en el mantenedor, con su imagen (WebP en la misma fila). Nació para las Armas
 *    y desde 2026-12-17 guarda también VTubers, Escenarios y Canjes (columna `tipo`, `'arma'` por defecto:
 *    las filas de antes siguen siendo Armas sin migrar nada). Una sola tabla porque comparten casi todo
 *    (nombre, Coste, efectos, habilidades, claves, arte) y así las rutas, el arte y la carga del juego son
 *    las mismas. Entran al juego como cartas de apoyo `ARM-<id>`, `VTC-<id>`, `ESC-<id>` o `CNJ-<id>`
 *    (`codigoDeCartaCreada`, `armasParaJuego` → `cartasDeApoyo`). Con `reemplaza` (`SUP-H1`, 2026-12-18) la
 *    fila es la versión editada de esa carta de DISEÑO y juega con su código (una fila por carta de diseño).
 *  - `tcg_arte`: por slug de ficha, el arte PROPIO de su carta del TCG (WebP, puede traer transparencia),
 *    aparte de la imagen del catálogo (mad, 2026-12-18: «poner un diseño acomodado a la carta del TCG
 *    subiendo el png»). Es dato del juego, no de la ficha: por eso vive aquí y no en el diario.
 *  - `tcg_fondo`: por slug de ficha, el FONDO propio de su carta del TCG (mad, 2026-12-19: «poder
 *    modificar el VTuber y el fondo»). Va detrás del VTuber (el de la ficha o el de `tcg_arte`) y en el
 *    juego manda sobre la imagen de fondo del catálogo. Misma forma que `tcg_arte`.
 *
 * Borrar una habilidad la QUITA de las cartas que la tenían (no deja ids colgando) y lo dice en la respuesta.
 */
import {
  codigoDeCartaCreada,
  esSlugDeFicha,
  fechasTrasEditar,
  motivoHabilidadDeEscenario,
  validarAsignacion,
  validarCartaCreada,
  validarHabilidad,
} from "../../shared/tcg-habilidades.mjs";

import { encuadreDeTexto, textoDeEncuadre } from "../../shared/encuadre.mjs";
import { diaDe } from "../../shared/tcg-dias.mjs";
import { preparadorDeTablas } from "./db/tablas.mjs";
import { validarWebp } from "./imagenes-solicitud.mjs";

const DDL = `
  CREATE TABLE IF NOT EXISTS tcg_habilidad (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    nombre      TEXT NOT NULL,
    activador   TEXT NOT NULL,
    requisito   TEXT NOT NULL,
    efectos     TEXT NOT NULL,
    creado      TEXT NOT NULL,
    actualizado TEXT NOT NULL,
    autor       TEXT
  );
  CREATE TABLE IF NOT EXISTS tcg_asignacion (
    slug        TEXT PRIMARY KEY,
    habilidades TEXT,
    claves      TEXT,
    actualizado TEXT NOT NULL,
    autor       TEXT
  );
  CREATE TABLE IF NOT EXISTS tcg_arte (
    slug           TEXT PRIMARY KEY,
    imagen         BLOB NOT NULL,
    imagen_version TEXT NOT NULL,
    actualizado    TEXT NOT NULL,
    autor          TEXT
  );
  CREATE TABLE IF NOT EXISTS tcg_fondo (
    slug           TEXT PRIMARY KEY,
    imagen         BLOB NOT NULL,
    imagen_version TEXT NOT NULL,
    actualizado    TEXT NOT NULL,
    autor          TEXT
  );
  CREATE TABLE IF NOT EXISTS tcg_arma (
    id              INTEGER PRIMARY KEY AUTOINCREMENT,
    nombre          TEXT NOT NULL,
    rareza          TEXT NOT NULL,
    coste           INTEGER NOT NULL,
    salud           INTEGER NOT NULL,
    ataque          INTEGER NOT NULL,
    defensa         INTEGER NOT NULL,
    efectos         TEXT NOT NULL,
    habilidades     TEXT NOT NULL,
    claves          TEXT NOT NULL,
    portador        TEXT,
    portador_nombre TEXT,
    imagen          BLOB,
    imagen_version  TEXT,
    creado          TEXT NOT NULL,
    actualizado     TEXT NOT NULL,
    autor           TEXT
  );
`;

/** Columnas añadidas después de crear las tablas: `CREATE TABLE IF NOT EXISTS` no las añade solo. */
const COLUMNAS_NUEVAS = [
  "ALTER TABLE tcg_habilidad ADD COLUMN texto_propio TEXT",
  "ALTER TABLE tcg_asignacion ADD COLUMN stats TEXT",
  // Rareza fijada a mano (2026-12-23): `normal`, `rara`, `epica` o `legendaria`; NULL = la del Coste.
  "ALTER TABLE tcg_asignacion ADD COLUMN rareza TEXT",
  // Cartas creadas de cualquier tipo (2026-12-17): las filas de antes son Armas.
  "ALTER TABLE tcg_arma ADD COLUMN tipo TEXT NOT NULL DEFAULT 'arma'",
  // VTuber: slugs de sus facciones (JSON). Escenario (2026-12-21): 0 o 1, la facción a la que se asocia.
  "ALTER TABLE tcg_arma ADD COLUMN facciones TEXT",
  // Encuadre del dibujo (2026-12-18): JSON {x, y, zoom}; NULL = el de siempre.
  "ALTER TABLE tcg_arma ADD COLUMN encuadre TEXT",
  // Carta de DISEÑO que esta fila reemplaza (`SUP-H1`, 2026-12-18); NULL = carta nueva. Una por código.
  "ALTER TABLE tcg_arma ADD COLUMN reemplaza TEXT",
  "CREATE UNIQUE INDEX IF NOT EXISTS tcg_arma_reemplaza ON tcg_arma (reemplaza) WHERE reemplaza IS NOT NULL",
  // Carta de evento (2026-12-26): JSON {desde, hasta, yaSalio?}, los días en que se consigue; NULL = carta normal.
  "ALTER TABLE tcg_arma ADD COLUMN evento TEXT",
];

const propias = preparadorDeTablas(DDL);
const columnasAnadidas = new WeakMap();
/** Una tabla anterior al texto propio o a los stats recibe aquí sus columnas (una vez por ejecutor). */
async function conTablas(ejecutor) {
  const e = await propias(ejecutor);
  if (!columnasAnadidas.has(ejecutor)) {
    const anadir = async () => {
      for (const sql of COLUMNAS_NUEVAS) {
        await Promise.resolve(e.execute(sql)).catch((error) => {
          if (!/duplicate column name/i.test(String(error?.message ?? error))) {
            throw error;
          }
        });
      }
    };
    columnasAnadidas.set(
      ejecutor,
      anadir().catch((error) => {
        columnasAnadidas.delete(ejecutor);
        throw error;
      }),
    );
  }
  await columnasAnadidas.get(ejecutor);
  return e;
}

/** Error con status HTTP y código, como `SolicitudError`. */
export class TcgError extends Error {
  constructor(code, status, detail, issues) {
    super(detail ?? code);
    this.code = code;
    this.status = status;
    this.detail = detail;
    this.issues = issues;
  }
}

const json = (texto, porDefecto) => {
  if (texto === null || texto === undefined) {
    return porDefecto;
  }
  try {
    return JSON.parse(String(texto));
  } catch {
    return porDefecto;
  }
};

const filaAHabilidad = (f) => ({
  id: Number(f.id),
  nombre: String(f.nombre),
  activador: String(f.activador),
  requisito: json(f.requisito, { tipo: "indie" }),
  efectos: json(f.efectos, []),
  ...(f.texto_propio ? { textoPropio: String(f.texto_propio) } : {}),
  actualizado: String(f.actualizado),
});

const filaAAsignacion = (f) => ({
  slug: String(f.slug),
  habilidades: json(f.habilidades, null),
  claves: json(f.claves, null),
  stats: json(f.stats, null),
  rareza: f.rareza ? String(f.rareza) : null,
  actualizado: String(f.actualizado),
});

/** Ruta pública de la imagen de un Arma; la versión en la URL deja cachearla para siempre. */
export const urlImagenDeArma = (id, version) => `/api/game/armas/${id}/imagen?v=${encodeURIComponent(version)}`;

/** Tipo de una fila de `tcg_arma` (sin la columna, o vacía, era un Arma). */
const tipoDeFila = (f) => (f.tipo ? String(f.tipo) : "arma");

/** Fila → carta creada del mantenedor (sin los bytes de la imagen: solo su URL). */
const filaAArma = (f) => ({
  id: Number(f.id),
  tipo: tipoDeFila(f),
  // La que reemplaza a una carta de diseño juega con el código de esa carta (los mazos guardados la usan).
  codigo: f.reemplaza ? String(f.reemplaza) : codigoDeCartaCreada(tipoDeFila(f), Number(f.id)),
  reemplaza: f.reemplaza ? String(f.reemplaza) : null,
  nombre: String(f.nombre),
  rareza: String(f.rareza),
  coste: Number(f.coste),
  salud: Number(f.salud),
  ataque: Number(f.ataque),
  defensa: Number(f.defensa),
  efectos: json(f.efectos, []),
  habilidades: json(f.habilidades, []),
  claves: json(f.claves, []),
  portador: f.portador ? String(f.portador) : null,
  portadorNombre: f.portador_nombre ? String(f.portador_nombre) : null,
  facciones: json(f.facciones, []),
  encuadre: encuadreDeTexto(f.encuadre),
  evento: json(f.evento, null),
  imagen: f.imagen_version ? urlImagenDeArma(Number(f.id), String(f.imagen_version)) : null,
  actualizado: String(f.actualizado),
});

/** Columnas de `tcg_arma` sin los bytes de la imagen (para listar sin bajar cada WebP). */
const COLUMNAS_ARMA = `id, tipo, nombre, rareza, coste, salud, ataque, defensa, efectos, habilidades, claves, portador,
  portador_nombre, facciones, encuadre, evento, reemplaza, imagen_version, actualizado`;

/** Todo lo que necesita el mantenedor: habilidades, asignaciones y cartas creadas (`armas`). Tres consultas. */
export async function listarTcg(ejecutor) {
  const e = await conTablas(ejecutor);
  const { rows: hs } = await e.execute("SELECT * FROM tcg_habilidad ORDER BY nombre COLLATE NOCASE, id");
  const { rows: as } = await e.execute("SELECT * FROM tcg_asignacion ORDER BY slug");
  const { rows: ar } = await e.execute(`SELECT ${COLUMNAS_ARMA} FROM tcg_arma ORDER BY nombre COLLATE NOCASE, id`);
  return { habilidades: hs.map(filaAHabilidad), asignaciones: as.map(filaAAsignacion), armas: ar.map(filaAArma) };
}

function exigirValida(resultado) {
  if (!resultado.ok) {
    throw new TcgError("payload_invalido", 400, resultado.errores.map((x) => x.mensaje).join(" "), resultado.errores);
  }
}

async function leerHabilidad(e, id) {
  const { rows } = await e.execute("SELECT * FROM tcg_habilidad WHERE id = ?", [id]);
  if (!rows[0]) {
    throw new TcgError("no_encontrado", 404, "Esa habilidad ya no existe.");
  }
  return filaAHabilidad(rows[0]);
}

const idValido = (id) => {
  const n = Number(id);
  if (!Number.isInteger(n) || n < 1) {
    throw new TcgError("no_encontrado", 404, "Esa habilidad no existe.");
  }
  return n;
};

export async function crearHabilidad(ejecutor, cuerpo, autor = null, ahora = new Date()) {
  const r = validarHabilidad(cuerpo);
  exigirValida(r);
  const e = await conTablas(ejecutor);
  const h = r.habilidad;
  const marca = ahora.toISOString();
  const res = await e.execute(
    `INSERT INTO tcg_habilidad (nombre, activador, requisito, efectos, texto_propio, creado, actualizado, autor)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [h.nombre, h.activador, JSON.stringify(h.requisito), JSON.stringify(h.efectos), h.textoPropio ?? null, marca, marca, autor],
  );
  return leerHabilidad(e, Number(res.lastInsertRowid));
}

export async function editarHabilidad(ejecutor, id, cuerpo, autor = null, ahora = new Date()) {
  const n = idValido(id);
  const r = validarHabilidad(cuerpo);
  exigirValida(r);
  const e = await conTablas(ejecutor);
  const h = r.habilidad;
  const res = await e.execute(
    `UPDATE tcg_habilidad SET nombre = ?, activador = ?, requisito = ?, efectos = ?, texto_propio = ?, actualizado = ?,
     autor = ? WHERE id = ?`,
    [h.nombre, h.activador, JSON.stringify(h.requisito), JSON.stringify(h.efectos), h.textoPropio ?? null, ahora.toISOString(), autor, n],
  );
  if (!Number(res.rowsAffected)) {
    throw new TcgError("no_encontrado", 404, "Esa habilidad ya no existe.");
  }
  return leerHabilidad(e, n);
}

/** Borra la habilidad y la quita de las cartas que la llevaban. Devuelve los slugs afectados. */
export async function eliminarHabilidad(ejecutor, id, ahora = new Date()) {
  const n = idValido(id);
  const e = await conTablas(ejecutor);
  const res = await e.execute("DELETE FROM tcg_habilidad WHERE id = ?", [n]);
  if (!Number(res.rowsAffected)) {
    throw new TcgError("no_encontrado", 404, "Esa habilidad ya no existe.");
  }
  const { rows } = await e.execute("SELECT slug, habilidades FROM tcg_asignacion WHERE habilidades IS NOT NULL");
  const afectadas = [];
  for (const fila of rows) {
    const ids = json(fila.habilidades, null);
    if (Array.isArray(ids) && ids.includes(n)) {
      afectadas.push(String(fila.slug));
      await e.execute("UPDATE tcg_asignacion SET habilidades = ?, actualizado = ? WHERE slug = ?", [
        JSON.stringify(ids.filter((x) => x !== n)),
        ahora.toISOString(),
        fila.slug,
      ]);
    }
  }
  const { rows: armas } = await e.execute("SELECT id, tipo, habilidades FROM tcg_arma");
  for (const fila of armas) {
    const ids = json(fila.habilidades, []);
    if (Array.isArray(ids) && ids.includes(n)) {
      afectadas.push(codigoDeCartaCreada(tipoDeFila(fila), Number(fila.id)));
      await e.execute("UPDATE tcg_arma SET habilidades = ?, actualizado = ? WHERE id = ?", [
        JSON.stringify(ids.filter((x) => x !== n)),
        ahora.toISOString(),
        fila.id,
      ]);
    }
  }
  return { id: n, cartasAfectadas: afectadas };
}

/**
 * Lanza si algún id de habilidad no existe (al asignar a una carta o a una carta creada). Con `tipo`
 * `escenario`, además, si alguna no se dispararía nunca en un Escenario (`motivoHabilidadDeEscenario`).
 */
async function exigirHabilidades(e, ids, tipo = null) {
  if (!ids?.length) {
    return;
  }
  const marcas = ids.map(() => "?").join(",");
  const { rows } = await e.execute(`SELECT * FROM tcg_habilidad WHERE id IN (${marcas})`, ids);
  if (rows.length !== ids.length) {
    throw new TcgError("payload_invalido", 400, "Alguna de esas habilidades ya no existe.");
  }
  if (tipo === "escenario") {
    for (const fila of rows) {
      const motivo = motivoHabilidadDeEscenario(filaAHabilidad(fila));
      if (motivo) {
        throw new TcgError("payload_invalido", 400, `«${String(fila.nombre)}»: ${motivo}`, [{ ruta: "habilidades", mensaje: motivo }]);
      }
    }
  }
}

/**
 * Fija lo que lleva la carta de un VTuber o de apoyo. Con `habilidades`, `claves`, `stats` y `rareza` en
 * `null` la asignación sobra (la carta vuelve a ser la generada) y se borra la fila.
 */
export async function asignarACarta(ejecutor, slug, cuerpo, autor = null, ahora = new Date()) {
  if (!esSlugDeFicha(slug)) {
    throw new TcgError("no_encontrado", 404, "Ficha no válida.");
  }
  const r = validarAsignacion(cuerpo);
  exigirValida(r);
  const e = await conTablas(ejecutor);
  const { habilidades, claves, stats, rareza } = r.asignacion;
  await exigirHabilidades(e, habilidades);
  if (habilidades === null && claves === null && stats === null && rareza === null) {
    await e.execute("DELETE FROM tcg_asignacion WHERE slug = ?", [slug]);
    return null;
  }
  const comoJson = (v) => (v === null ? null : JSON.stringify(v));
  await e.execute(
    `INSERT INTO tcg_asignacion (slug, habilidades, claves, stats, rareza, actualizado, autor) VALUES (?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT (slug) DO UPDATE SET habilidades = excluded.habilidades, claves = excluded.claves,
       stats = excluded.stats, rareza = excluded.rareza, actualizado = excluded.actualizado, autor = excluded.autor`,
    [slug, comoJson(habilidades), comoJson(claves), comoJson(stats), rareza, ahora.toISOString(), autor],
  );
  const { rows } = await e.execute("SELECT * FROM tcg_asignacion WHERE slug = ?", [slug]);
  return filaAAsignacion(rows[0]);
}

/**
 * Lo que el JUEGO necesita de una página de fichas: por slug, las habilidades ya resueltas (objetos
 * completos, en orden) y las palabras clave. DOS consultas para toda la página, nunca una por carta.
 * Los datos guardados se revalidan: una fila corrupta se ignora en vez de romper la partida.
 * @returns {Promise<Map<string, { habilidades: object[] | null, claves: { id: string, n?: number }[] | null, stats: Record<string, number> | null, rareza: string | null }>>}
 */
export async function asignacionesParaJuego(ejecutor, slugs) {
  const unicos = [...new Set(slugs)].filter(esSlugDeFicha);
  const salida = new Map();
  if (!unicos.length) {
    return salida;
  }
  const e = await conTablas(ejecutor);
  const marcas = unicos.map(() => "?").join(",");
  const { rows: as } = await e.execute(`SELECT * FROM tcg_asignacion WHERE slug IN (${marcas})`, unicos);
  if (!as.length) {
    return salida;
  }
  const porId = await habilidadesValidas(e);
  for (const f of as) {
    const a = filaAAsignacion(f);
    const v = validarAsignacion(a);
    if (!v.ok) {
      continue;
    }
    salida.set(a.slug, {
      habilidades: v.asignacion.habilidades?.map((id) => porId.get(id)).filter(Boolean) ?? null,
      claves: v.asignacion.claves,
      stats: v.asignacion.stats,
      rareza: v.asignacion.rareza,
    });
  }
  return salida;
}

/** Las habilidades guardadas que siguen siendo válidas, por id (una fila corrupta se ignora). */
async function habilidadesValidas(e) {
  const { rows } = await e.execute("SELECT * FROM tcg_habilidad");
  const porId = new Map();
  for (const f of rows) {
    const h = filaAHabilidad(f);
    const v = validarHabilidad(h);
    if (v.ok) {
      porId.set(h.id, v.habilidad);
    }
  }
  return porId;
}

// --- Cartas creadas (Armas, VTubers, Escenarios y Canjes) ------------------------------------

const idDeArma = (id) => {
  const n = Number(id);
  if (!Number.isInteger(n) || n < 1) {
    throw new TcgError("no_encontrado", 404, "Esa carta no existe.");
  }
  return n;
};

async function leerArma(e, id) {
  const { rows } = await e.execute(`SELECT ${COLUMNAS_ARMA} FROM tcg_arma WHERE id = ?`, [id]);
  if (!rows[0]) {
    throw new TcgError("no_encontrado", 404, "Esa carta ya no existe.");
  }
  return filaAArma(rows[0]);
}

/** Valores de las columnas editables, en el orden de `INSERT`/`UPDATE` (sin `tipo`, que no se edita). */
const valoresDeArma = (a) => [
  a.nombre,
  a.rareza,
  a.coste,
  a.salud,
  a.ataque,
  a.defensa,
  JSON.stringify(a.efectos),
  JSON.stringify(a.habilidades),
  JSON.stringify(a.claves),
  a.portador,
  a.portadorNombre,
  a.tipo === "vtuber" || a.tipo === "escenario" ? JSON.stringify(a.facciones) : null,
  textoDeEncuadre(a.encuadre),
  a.evento ? JSON.stringify(a.evento) : null,
];

/**
 * Crea una carta (`validarCartaCreada`: sin `tipo` es un Arma, como antes). El nombre de la función se
 * quedó de cuando solo había Armas: lo usan las rutas de Next y el Express local.
 */
export async function crearArma(ejecutor, cuerpo, autor = null, ahora = new Date()) {
  const r = validarCartaCreada(cuerpo);
  exigirValida(r);
  const e = await conTablas(ejecutor);
  await exigirHabilidades(e, r.carta.habilidades, r.carta.tipo);
  if (r.carta.reemplaza) {
    const { rows } = await e.execute("SELECT id FROM tcg_arma WHERE reemplaza = ?", [r.carta.reemplaza]);
    if (rows[0]) {
      throw new TcgError("conflicto", 409, `${r.carta.reemplaza} ya está editada: edita esa carta.`);
    }
  }
  const marca = ahora.toISOString();
  const res = await e.execute(
    `INSERT INTO tcg_arma (nombre, rareza, coste, salud, ataque, defensa, efectos, habilidades, claves, portador,
       portador_nombre, facciones, encuadre, evento, tipo, reemplaza, creado, actualizado, autor)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [...valoresDeArma(r.carta), r.carta.tipo, r.carta.reemplaza, marca, marca, autor],
  );
  return leerArma(e, Number(res.lastInsertRowid));
}

/**
 * Edita una carta creada. El TIPO no cambia: el código (`ARM-3` → `VTC-3`) cambiaría con él y los mazos
 * guardados la perderían. Un cuerpo sin `tipo` se valida con el guardado; con otro, se rechaza.
 */
export async function editarArma(ejecutor, id, cuerpo, autor = null, ahora = new Date()) {
  const n = idDeArma(id);
  const e = await conTablas(ejecutor);
  const { rows } = await e.execute("SELECT tipo, reemplaza, evento FROM tcg_arma WHERE id = ?", [n]);
  if (!rows[0]) {
    throw new TcgError("no_encontrado", 404, "Esa carta ya no existe.");
  }
  const tipo = tipoDeFila(rows[0]);
  if (cuerpo?.tipo !== undefined && cuerpo?.tipo !== null && cuerpo.tipo !== tipo) {
    throw new TcgError("payload_invalido", 400, "El tipo de una carta creada no se cambia: crea una carta nueva.", [
      { ruta: "tipo", mensaje: "El tipo no se cambia." },
    ]);
  }
  // Qué carta de diseño reemplaza tampoco cambia: se valida con la guardada.
  const r = validarCartaCreada({
    ...(cuerpo && typeof cuerpo === "object" ? cuerpo : {}),
    tipo,
    reemplaza: rows[0].reemplaza ?? null,
  });
  exigirValida(r);
  await exigirHabilidades(e, r.carta.habilidades, tipo);
  const carta = { ...r.carta, evento: fechasTrasEditar(r.carta.evento, json(rows[0].evento, null), diaDe(ahora.getTime())) };
  const res = await e.execute(
    `UPDATE tcg_arma SET nombre = ?, rareza = ?, coste = ?, salud = ?, ataque = ?, defensa = ?, efectos = ?,
       habilidades = ?, claves = ?, portador = ?, portador_nombre = ?, facciones = ?, encuadre = ?, evento = ?,
       actualizado = ?, autor = ?
       WHERE id = ?`,
    [...valoresDeArma(carta), ahora.toISOString(), autor, n],
  );
  if (!Number(res.rowsAffected)) {
    throw new TcgError("no_encontrado", 404, "Esa carta ya no existe.");
  }
  return leerArma(e, n);
}

/**
 * Borra la carta creada (y su imagen). Los mazos guardados que la tenían la pierden al jugar («ya no existe»).
 * La que reemplazaba a una carta de diseño no se pierde: vuelve la de diseño original, con el mismo código.
 */
export async function eliminarArma(ejecutor, id) {
  const n = idDeArma(id);
  const e = await conTablas(ejecutor);
  const res = await e.execute("DELETE FROM tcg_arma WHERE id = ?", [n]);
  if (!Number(res.rowsAffected)) {
    throw new TcgError("no_encontrado", 404, "Esa carta ya no existe.");
  }
  return { id: n };
}

/** Medidas máximas del arte de una carta creada: el lienzo de la carta (720×1008, como el personaje). */
export const IMAGEN_ARMA = { maxAncho: 1440, maxAlto: 2016, maxBytes: 1024 * 1024 };

/**
 * Los bytes de un arte de carta, validados: WebP binario (lo arma el navegador del mantenedor), de hasta
 * 1 MB y no más grande que `IMAGEN_ARMA`. Devuelve una copia propia (no el objeto de la petición).
 */
function webpDeCarta(bytes) {
  // Solo binario: un cuerpo JSON (objeto o arreglo) no es una imagen aunque Buffer.from lo aceptara.
  if (!(bytes instanceof Uint8Array)) {
    throw new TcgError("imagen_invalida", 400, "La imagen debe llegar como WebP binario.");
  }
  const tamano = bytes.byteLength;
  if (!(tamano > 0 && tamano <= IMAGEN_ARMA.maxBytes)) {
    throw new TcgError("imagen_invalida", 400, "La imagen está vacía o pesa más de 1 MB.");
  }
  const buf = Buffer.alloc(tamano);
  buf.set(bytes);
  let medidas;
  try {
    medidas = validarWebp(buf);
  } catch (error) {
    throw new TcgError("imagen_invalida", 400, error?.detail ?? error?.message ?? "Imagen no válida.");
  }
  if (medidas.ancho > IMAGEN_ARMA.maxAncho || medidas.alto > IMAGEN_ARMA.maxAlto) {
    throw new TcgError("imagen_invalida", 400, `La imagen mide más de ${IMAGEN_ARMA.maxAncho}×${IMAGEN_ARMA.maxAlto}.`);
  }
  return buf;
}

/**
 * Guarda el arte del Arma: un WebP estático (el mantenedor lo convierte en el navegador, como los
 * formularios), validado por su contenedor con `validarWebp` (sin `sharp` en producción).
 */
export async function guardarImagenDeArma(ejecutor, id, bytes, ahora = new Date()) {
  const n = idDeArma(id);
  const buf = webpDeCarta(bytes);
  const e = await conTablas(ejecutor);
  const version = ahora.getTime().toString(36);
  const res = await e.execute("UPDATE tcg_arma SET imagen = ?, imagen_version = ?, actualizado = ? WHERE id = ?", [
    buf,
    version,
    ahora.toISOString(),
    n,
  ]);
  if (!Number(res.rowsAffected)) {
    throw new TcgError("no_encontrado", 404, "Esa carta ya no existe.");
  }
  return leerArma(e, n);
}

export async function quitarImagenDeArma(ejecutor, id, ahora = new Date()) {
  const n = idDeArma(id);
  const e = await conTablas(ejecutor);
  await e.execute("UPDATE tcg_arma SET imagen = NULL, imagen_version = NULL, actualizado = ? WHERE id = ?", [
    ahora.toISOString(),
    n,
  ]);
  return leerArma(e, n);
}

/** Los bytes del arte (WebP) o `null`. Lo sirve `GET /api/game/armas/:id/imagen` a cualquiera. */
export async function leerImagenDeArma(ejecutor, id) {
  const n = Number(id);
  if (!Number.isInteger(n) || n < 1) {
    return null;
  }
  const e = await conTablas(ejecutor);
  const { rows } = await e.execute("SELECT imagen, imagen_version, evento FROM tcg_arma WHERE id = ?", [n]);
  const f = rows[0];
  if (!f?.imagen) {
    return null;
  }
  const v = f.imagen;
  const bytes = Buffer.isBuffer(v) ? v : Buffer.from(v instanceof ArrayBuffer ? new Uint8Array(v) : v);
  return { bytes, version: String(f.imagen_version ?? ""), evento: json(f.evento, null) };
}

/**
 * Las cartas creadas como las usa el JUEGO: habilidades ya resueltas (objetos, en orden), la URL de su
 * arte y, en los VTubers, los slugs de sus facciones (`cargarApoyoTcg` les pone nombre, emblema y madres).
 * Dos consultas. Una carta que ya no pasa la validación se omite en vez de romper la partida.
 */
export async function armasParaJuego(ejecutor) {
  const e = await conTablas(ejecutor);
  const { rows } = await e.execute(`SELECT ${COLUMNAS_ARMA} FROM tcg_arma ORDER BY id`);
  if (!rows.length) {
    return [];
  }
  const porId = await habilidadesValidas(e);
  const salida = [];
  for (const f of rows) {
    const a = filaAArma(f);
    const v = validarCartaCreada(a);
    if (!v.ok) {
      continue;
    }
    salida.push({
      ...v.carta,
      // Las fechas de la base, no las validadas: llevan `yaSalio`, que no se acepta de fuera.
      evento: a.evento,
      id: a.id,
      codigo: a.codigo,
      imagen: a.imagen,
      habilidades: v.carta.habilidades.map((id) => porId.get(id)).filter(Boolean),
    });
  }
  return salida;
}

// --- Arte propio (VTuber) y fondo propio de la carta del TCG de una ficha ---------------------------

/**
 * Las dos capas propias de la carta del juego de una ficha: el VTuber (`tcg_arte`, 2026-12-18) y el
 * fondo (`tcg_fondo`, 2026-12-19). Mismas reglas y mismas consultas; cambia la tabla y la ruta pública.
 */
const CAPAS = {
  vtuber: { tabla: "tcg_arte", ruta: "/api/game/arte" },
  fondo: { tabla: "tcg_fondo", ruta: "/api/game/fondo" },
};

/** Ruta pública del arte TCG de una ficha; la versión en la URL deja cachearla para siempre. */
export const urlArteDeFicha = (slug, version) => `${CAPAS.vtuber.ruta}/${slug}?v=${encodeURIComponent(version)}`;
/** Ruta pública del fondo TCG de una ficha (misma regla de versión). */
export const urlFondoDeFicha = (slug, version) => `${CAPAS.fondo.ruta}/${slug}?v=${encodeURIComponent(version)}`;

const slugDeArte = (slug) => {
  if (!esSlugDeFicha(slug)) {
    throw new TcgError("no_encontrado", 404, "Esa ficha no existe.");
  }
  return slug;
};

const urlDeCapa = (capa, slug, version) => `${CAPAS[capa].ruta}/${slug}?v=${encodeURIComponent(version)}`;

async function guardarCapa(capa, ejecutor, slug, bytes, autor, ahora) {
  const s = slugDeArte(slug);
  const buf = webpDeCarta(bytes);
  const e = await conTablas(ejecutor);
  const version = ahora.getTime().toString(36);
  await e.execute(
    `INSERT INTO ${CAPAS[capa].tabla} (slug, imagen, imagen_version, actualizado, autor) VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(slug) DO UPDATE SET imagen = excluded.imagen, imagen_version = excluded.imagen_version,
       actualizado = excluded.actualizado, autor = excluded.autor`,
    [s, buf, version, ahora.toISOString(), autor],
  );
  return { slug: s, imagen: urlDeCapa(capa, s, version) };
}

async function quitarCapa(capa, ejecutor, slug) {
  const s = slugDeArte(slug);
  const e = await conTablas(ejecutor);
  await e.execute(`DELETE FROM ${CAPAS[capa].tabla} WHERE slug = ?`, [s]);
  return { slug: s, imagen: null };
}

async function leerCapa(capa, ejecutor, slug) {
  if (!esSlugDeFicha(slug)) {
    return null;
  }
  const e = await conTablas(ejecutor);
  const { rows } = await e.execute(`SELECT imagen, imagen_version FROM ${CAPAS[capa].tabla} WHERE slug = ?`, [slug]);
  const f = rows[0];
  if (!f?.imagen) {
    return null;
  }
  const v = f.imagen;
  const bytes = Buffer.isBuffer(v) ? v : Buffer.from(v instanceof ArrayBuffer ? new Uint8Array(v) : v);
  return { bytes, version: String(f.imagen_version ?? "") };
}

async function capasParaJuego(capa, ejecutor, slugs) {
  const unicos = [...new Set(slugs)].filter(esSlugDeFicha);
  const salida = new Map();
  if (!unicos.length) {
    return salida;
  }
  const e = await conTablas(ejecutor);
  const marcas = unicos.map(() => "?").join(",");
  const { rows } = await e.execute(`SELECT slug, imagen_version FROM ${CAPAS[capa].tabla} WHERE slug IN (${marcas})`, unicos);
  for (const f of rows) {
    salida.set(String(f.slug), urlDeCapa(capa, String(f.slug), String(f.imagen_version)));
  }
  return salida;
}

/**
 * Guarda el arte propio de la carta del TCG de una ficha (reemplaza el anterior). Mismas reglas que el
 * arte de una carta creada (`webpDeCarta`). No mira si la ficha existe: el catálogo vive en otra base;
 * un arte de un slug sin ficha simplemente no lo usa nadie.
 * @returns {Promise<{ slug: string, imagen: string }>}
 */
export const guardarArteDeFicha = (ejecutor, slug, bytes, autor = null, ahora = new Date()) =>
  guardarCapa("vtuber", ejecutor, slug, bytes, autor, ahora);

/** Quita el arte TCG de la ficha: su carta vuelve a usar la imagen del catálogo. */
export const quitarArteDeFicha = (ejecutor, slug) => quitarCapa("vtuber", ejecutor, slug);

/** Los bytes del arte TCG (WebP) o `null`. Lo sirve `GET /api/game/arte/:slug` a cualquiera. */
export const leerArteDeFicha = (ejecutor, slug) => leerCapa("vtuber", ejecutor, slug);

/**
 * Por slug, la URL del arte TCG de las fichas que lo tienen. UNA consulta para toda la página y sin bajar
 * los bytes (solo la versión).
 * @returns {Promise<Map<string, string>>}
 */
export const artesParaJuego = (ejecutor, slugs) => capasParaJuego("vtuber", ejecutor, slugs);

/** Guarda el fondo propio de la carta del TCG de una ficha (mismas reglas que el arte). */
export const guardarFondoDeFicha = (ejecutor, slug, bytes, autor = null, ahora = new Date()) =>
  guardarCapa("fondo", ejecutor, slug, bytes, autor, ahora);

/** Quita el fondo TCG de la ficha: su carta vuelve al fondo del catálogo (o al degradado de sus colores). */
export const quitarFondoDeFicha = (ejecutor, slug) => quitarCapa("fondo", ejecutor, slug);

/** Los bytes del fondo TCG (WebP) o `null`. Lo sirve `GET /api/game/fondo/:slug` a cualquiera. */
export const leerFondoDeFicha = (ejecutor, slug) => leerCapa("fondo", ejecutor, slug);

/** Por slug, la URL del fondo TCG de las fichas que lo tienen (una consulta por página). */
export const fondosParaJuego = (ejecutor, slugs) => capasParaJuego("fondo", ejecutor, slugs);
