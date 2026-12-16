// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/**
 * Habilidades del TCG creadas desde el mantenedor: catálogo de piezas y validación.
 *
 * El motor (`lib/tcg/motor.ts`) solo sabe ejecutar efectos ESTRUCTURADOS (`Efecto` en `lib/tcg/tipos.ts`),
 * así que una habilidad del mantenedor no es texto libre: es `{ nombre, activador, requisito, efectos[] }`
 * y el texto de la carta se genera a partir de eso. Este archivo es la ÚNICA lista de lo que se puede
 * elegir y la ÚNICA validación: la usan el formulario (cliente), las rutas de Next y el Express local.
 * Si el motor aprende un efecto nuevo, se añade aquí y en `tipos.ts` a la vez (`tcg-habilidades.test.ts`
 * comprueba que las plantillas de `cartas.ts` pasan esta validación).
 *
 * JS puro sin imports: lo importan `shared/`, `server/` y el navegador.
 */

/** Cuándo se dispara. */
export const ACTIVADORES = [
  { id: "al_entrar", etiqueta: "Al entrar" },
  { id: "una_vez_por_turno", etiqueta: "Una vez por turno" },
  { id: "continua", etiqueta: "Siempre (continua)" },
  { id: "al_hiatus", etiqueta: "Al ir al Hiatus" },
  { id: "inicio_turno", etiqueta: "Al inicio de tu turno" },
];

/** A quién toca un efecto. */
export const ALCANCES = [
  { id: "propio", etiqueta: "Este VTuber" },
  { id: "otro_propio_aleatorio", etiqueta: "Otro VTuber propio al azar" },
  { id: "propio_aleatorio", etiqueta: "Un VTuber propio al azar" },
  { id: "todos_propios", etiqueta: "Todos tus VTubers" },
  { id: "otros_propios_faccion", etiqueta: "Tus otros VTubers de la facción" },
  { id: "rival_aleatorio", etiqueta: "Un VTuber rival al azar" },
  { id: "todos_rivales", etiqueta: "Todos los VTubers rivales" },
];

/**
 * Efectos que el motor ejecuta. `campos` dice qué pide el formulario:
 * `n` (número 1-9), `alcance`, `maxAtaque` (1-9) y `faccion` (opcional).
 */
export const TIPOS_DE_EFECTO = [
  { id: "robar", etiqueta: "Robar cartas", campos: ["n"] },
  { id: "danar_jugador", etiqueta: "Quitar PV al rival", campos: ["n"] },
  { id: "curar_jugador", etiqueta: "Recuperar PV", campos: ["n"] },
  { id: "danar", etiqueta: "Hacer daño a VTuber", campos: ["n", "alcance"] },
  { id: "ataque_temporal", etiqueta: "+Ataque este turno", campos: ["n", "alcance"] },
  { id: "ataque", etiqueta: "+Ataque permanente", campos: ["n", "alcance"] },
  { id: "defensa", etiqueta: "+Defensa", campos: ["n", "alcance"] },
  { id: "salud", etiqueta: "+Salud", campos: ["n", "alcance"] },
  { id: "viewers", etiqueta: "+Viewers este turno", campos: ["n"] },
  { id: "destruir", etiqueta: "Enviar al Hiatus (Ataque ≤ N)", campos: ["maxAtaque", "alcance"] },
  { id: "recuperar_del_hiatus", etiqueta: "Recuperar VTuber del Hiatus", campos: ["faccion"] },
  { id: "aura_ataque", etiqueta: "Aura de +Ataque (continua)", campos: ["n", "alcance"] },
];

/** Palabras clave que se pueden asignar a un VTuber; `numero` = llevan valor (Raid 2). */
export const CLAVES_ASIGNABLES = [
  { id: "debut", etiqueta: "Debut", numero: false },
  { id: "shadowban", etiqueta: "Shadowban", numero: false },
  { id: "mod_shield", etiqueta: "Mod Shield", numero: false },
  { id: "callout", etiqueta: "Callout", numero: false },
  { id: "hype_train", etiqueta: "Hype Train", numero: false },
  { id: "raid", etiqueta: "Raid", numero: true },
  { id: "vod", etiqueta: "VOD", numero: false },
  { id: "clipped", etiqueta: "Clipped", numero: false },
  { id: "donacion", etiqueta: "Donación", numero: true },
  { id: "resub", etiqueta: "Resub", numero: true },
];

export const MAX_EFECTOS = 3;
export const MAX_HABILIDADES_POR_CARTA = 3;
export const MAX_NOMBRE = 40;
/**
 * Texto del efecto escrito a mano (opcional). Lo pidió Ritcher Code (2026-12-16: «no me deja
 * escribir en las habilidades»): el EFECTO sigue armándose con menús (el motor lo ejecuta), pero lo
 * que se lee en la carta se puede redactar. Mismo tope que `MAX_TEXTO_PROPIO` de `lib/tcg/cartas.ts`.
 */
export const MAX_TEXTO_PROPIO = 160;

const ids = (lista) => new Set(lista.map((x) => x.id));
const ACTIVADOR_IDS = ids(ACTIVADORES);
const ALCANCE_IDS = ids(ALCANCES);
const EFECTO_POR_ID = new Map(TIPOS_DE_EFECTO.map((t) => [t.id, t]));
const CLAVE_POR_ID = new Map(CLAVES_ASIGNABLES.map((c) => [c.id, c]));
const SLUG = /^[a-z0-9][a-z0-9-]{0,59}$/;

const entero = (v, min, max) => Number.isInteger(v) && v >= min && v <= max;

/** Un efecto limpio (solo los campos de su tipo) o el motivo por el que no vale. */
function validarEfecto(crudo, i) {
  const ruta = `efectos.${i}`;
  if (!crudo || typeof crudo !== "object") {
    return { error: { ruta, mensaje: "El efecto está vacío." } };
  }
  const tipo = EFECTO_POR_ID.get(crudo.tipo);
  if (!tipo) {
    return { error: { ruta: `${ruta}.tipo`, mensaje: "Elige un tipo de efecto." } };
  }
  const limpio = { tipo: tipo.id };
  for (const campo of tipo.campos) {
    const v = crudo[campo];
    if (campo === "n" || campo === "maxAtaque") {
      if (!entero(v, 1, 9)) {
        return { error: { ruta: `${ruta}.${campo}`, mensaje: "El número va de 1 a 9." } };
      }
      limpio[campo] = v;
    } else if (campo === "alcance") {
      if (!ALCANCE_IDS.has(v)) {
        return { error: { ruta: `${ruta}.alcance`, mensaje: "Elige a quién afecta." } };
      }
      limpio.alcance = v;
    } else if (campo === "faccion" && v !== undefined && v !== null && v !== "") {
      if (typeof v !== "string" || !SLUG.test(v)) {
        return { error: { ruta: `${ruta}.faccion`, mensaje: "Facción no válida." } };
      }
      limpio.faccion = v;
    }
  }
  return { efecto: limpio };
}

/**
 * Valida una habilidad que llega del formulario. Devuelve la habilidad LIMPIA (sin campos de más,
 * lista para guardarse como JSON y para el motor) o la lista de errores con la ruta del campo.
 * @returns {{ ok: true, habilidad: { nombre: string, activador: string, requisito: object, efectos: object[], textoPropio?: string } } | { ok: false, errores: { ruta: string, mensaje: string }[] }}
 */
export function validarHabilidad(crudo) {
  const errores = [];
  const h = crudo && typeof crudo === "object" ? crudo : {};
  const nombre = typeof h.nombre === "string" ? h.nombre.trim().replace(/\s+/g, " ") : "";
  if (!nombre || nombre.length > MAX_NOMBRE) {
    errores.push({ ruta: "nombre", mensaje: `El nombre va de 1 a ${MAX_NOMBRE} caracteres.` });
  }
  if (!ACTIVADOR_IDS.has(h.activador)) {
    errores.push({ ruta: "activador", mensaje: "Elige cuándo se activa." });
  }
  let requisito = { tipo: "indie" };
  const r = h.requisito;
  if (r?.tipo === "faccion") {
    // Facción = se activa con otro VTuber propio que comparta alguna facción con el dueño (mad,
    // 2026-12-16). Ya no hay facción fija ni 1+/2+/3+: los campos viejos se aceptan y se descartan.
    requisito = { tipo: "faccion" };
  } else if (r?.tipo !== "indie") {
    errores.push({ ruta: "requisito", mensaje: "Elige Indie o Facción." });
  }
  const efectos = [];
  if (!Array.isArray(h.efectos) || h.efectos.length === 0 || h.efectos.length > MAX_EFECTOS) {
    errores.push({ ruta: "efectos", mensaje: `Entre 1 y ${MAX_EFECTOS} efectos.` });
  } else {
    h.efectos.forEach((e, i) => {
      const res = validarEfecto(e, i);
      if (res.error) {
        errores.push(res.error);
      } else {
        efectos.push(res.efecto);
      }
    });
  }
  // Las auras solo tienen sentido en habilidades continuas, y una continua solo hace auras: el motor
  // no ejecuta efectos de una sola vez en una habilidad continua.
  if (ACTIVADOR_IDS.has(h.activador) && efectos.length === h.efectos?.length) {
    const auras = efectos.filter((e) => e.tipo === "aura_ataque").length;
    if (h.activador === "continua" && auras !== efectos.length) {
      errores.push({ ruta: "efectos", mensaje: "Una habilidad «Siempre» solo puede tener efectos de aura." });
    } else if (h.activador !== "continua" && auras > 0) {
      errores.push({ ruta: "efectos", mensaje: "El aura de +Ataque solo va en habilidades «Siempre»." });
    }
  }
  const textoPropio = typeof h.textoPropio === "string" ? h.textoPropio.trim().replace(/\s+/g, " ") : "";
  if (textoPropio.length > MAX_TEXTO_PROPIO) {
    errores.push({ ruta: "textoPropio", mensaje: `El texto de la carta va hasta ${MAX_TEXTO_PROPIO} caracteres.` });
  }
  if (errores.length) {
    return { ok: false, errores };
  }
  const habilidad = { nombre, activador: h.activador, requisito, efectos };
  if (textoPropio) {
    habilidad.textoPropio = textoPropio;
  }
  return { ok: true, habilidad };
}

/**
 * Valida lo que se asigna a una carta de VTuber:
 *  - `habilidades`: ids (en orden) o `null` = usar la habilidad generada automáticamente.
 *  - `claves`: `[{ id, n? }]` o `null` = usar la palabra clave generada. `[]` = sin palabras clave.
 * @returns {{ ok: true, asignacion: { habilidades: number[] | null, claves: { id: string, n?: number }[] | null } } | { ok: false, errores: { ruta: string, mensaje: string }[] }}
 */
export function validarAsignacion(crudo) {
  const errores = [];
  const a = crudo && typeof crudo === "object" ? crudo : {};
  let habilidades = null;
  if (a.habilidades !== null && a.habilidades !== undefined) {
    if (
      !Array.isArray(a.habilidades) ||
      a.habilidades.length > MAX_HABILIDADES_POR_CARTA ||
      !a.habilidades.every((id) => entero(id, 1, Number.MAX_SAFE_INTEGER)) ||
      new Set(a.habilidades).size !== a.habilidades.length
    ) {
      errores.push({ ruta: "habilidades", mensaje: `Hasta ${MAX_HABILIDADES_POR_CARTA} habilidades distintas.` });
    } else {
      habilidades = [...a.habilidades];
    }
  }
  let claves = null;
  if (a.claves !== null && a.claves !== undefined) {
    if (!Array.isArray(a.claves) || a.claves.length > 3) {
      errores.push({ ruta: "claves", mensaje: "Hasta 3 palabras clave." });
    } else {
      claves = [];
      a.claves.forEach((c, i) => {
        const info = CLAVE_POR_ID.get(c?.id);
        if (!info) {
          errores.push({ ruta: `claves.${i}.id`, mensaje: "Palabra clave desconocida." });
        } else if (claves.some((x) => x.id === info.id)) {
          errores.push({ ruta: `claves.${i}.id`, mensaje: "Palabra clave repetida." });
        } else if (info.numero && !entero(c.n, 1, 9)) {
          errores.push({ ruta: `claves.${i}.n`, mensaje: `${info.etiqueta} necesita un número de 1 a 9.` });
        } else {
          claves.push(info.numero ? { id: info.id, n: c.n } : { id: info.id });
        }
      });
    }
  }
  if (errores.length) {
    return { ok: false, errores };
  }
  return { ok: true, asignacion: { habilidades, claves } };
}

export const esSlugDeFicha = (slug) => typeof slug === "string" && SLUG.test(slug);
