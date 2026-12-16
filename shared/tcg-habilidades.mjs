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
  { id: "al_atacar", etiqueta: "Al atacar" },
  { id: "al_recibir_dano", etiqueta: "Al recibir daño" },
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
  { id: "rival_mas_fuerte", etiqueta: "El VTuber rival de más Ataque" },
];

/**
 * Opciones de los campos de lista que piden algunos efectos (además de `alcance`). El formulario
 * pinta un menú por cada campo de `campos` que esté aquí.
 */
export const OPCIONES_DE_CAMPO = {
  tipoCarta: {
    etiqueta: "Tipo de carta",
    opciones: [
      { id: "vtuber", etiqueta: "VTuber" },
      { id: "arma", etiqueta: "Arma" },
      { id: "escenario", etiqueta: "Escenario" },
      { id: "hechizo", etiqueta: "Canje" },
    ],
  },
  lado: {
    etiqueta: "De qué mazo",
    opciones: [
      { id: "rival", etiqueta: "Del rival" },
      { id: "propio", etiqueta: "El tuyo" },
    ],
  },
  destino: {
    etiqueta: "Adónde",
    opciones: [
      { id: "mano", etiqueta: "A la mano" },
      { id: "arriba", etiqueta: "Arriba del mazo" },
      { id: "fondo", etiqueta: "Al fondo del mazo" },
      { id: "barajar", etiqueta: "Barajada en el mazo" },
    ],
  },
  origen: {
    etiqueta: "Desde",
    opciones: [
      { id: "mano", etiqueta: "Tu mano" },
      { id: "mazo", etiqueta: "Tu mazo" },
      { id: "hiatus", etiqueta: "Tu Hiatus" },
    ],
  },
  origenCopia: {
    etiqueta: "Copiar de",
    opciones: [
      { id: "mesa", etiqueta: "La mesa" },
      { id: "hiatus", etiqueta: "Tu Hiatus" },
    ],
  },
  contra: {
    etiqueta: "Inmune a",
    opciones: [
      { id: "hechizo", etiqueta: "Canjes" },
      { id: "vtuber", etiqueta: "VTubers" },
      { id: "escenario", etiqueta: "Escenarios" },
      { id: "arma", etiqueta: "Armas" },
      { id: "faccion", etiqueta: "Una facción" },
    ],
  },
  que: {
    etiqueta: "Qué impide",
    opciones: [
      { id: "atacar", etiqueta: "Atacar" },
      { id: "habilidades", etiqueta: "Activar habilidades" },
      { id: "invocar", etiqueta: "Invocar VTubers" },
      { id: "robar", etiqueta: "Robar cartas" },
    ],
  },
};

/**
 * Efectos que el motor ejecuta. `campos` dice qué pide el formulario:
 * `n` (número 1-9), `alcance`, `maxAtaque` (1-9), `faccion` (opcional) y los menús de
 * `OPCIONES_DE_CAMPO` (`origenCopia` se guarda como `origen`). `grupo` ordena el menú.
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
  // Catálogo ampliado (mad, 2026-12-16).
  { id: "descartar", etiqueta: "Descartar de tu mano", campos: ["n"], grupo: "Mano y mazo" },
  { id: "descartar_rival", etiqueta: "El rival descarta al azar", campos: ["n"], grupo: "Mano y mazo" },
  { id: "buscar", etiqueta: "Buscar en tu mazo (tutor)", campos: ["tipoCarta", "faccion"], grupo: "Mano y mazo" },
  { id: "mirar_tope", etiqueta: "Mirar tope (scry)", campos: ["n"], grupo: "Mano y mazo" },
  { id: "reordenar_tope", etiqueta: "Reordenar tope", campos: ["n"], grupo: "Mano y mazo" },
  { id: "filtrar", etiqueta: "Robar y descartar (filtrar)", campos: ["n"], grupo: "Mano y mazo" },
  { id: "moler", etiqueta: "Moler (mazo → Hiatus)", campos: ["n", "lado"], grupo: "Mano y mazo" },
  { id: "reciclar", etiqueta: "Reciclar / rescatar del Hiatus", campos: ["n", "destino"], grupo: "Mano y mazo" },
  { id: "mirar_mano", etiqueta: "Mirar la mano rival", campos: [], grupo: "Mano y mazo" },
  { id: "invocar", etiqueta: "Invocar VTuber (Coste ≤ N)", campos: ["n", "origen"], grupo: "Mesa y zonas" },
  { id: "token", etiqueta: "Crear tokens Mod del chat", campos: ["n"], grupo: "Mesa y zonas" },
  { id: "enviar_al_hiatus", etiqueta: "Destruir (al Hiatus)", campos: ["alcance"], grupo: "Mesa y zonas" },
  { id: "devolver", etiqueta: "Devolver a mano o mazo", campos: ["alcance", "destino"], grupo: "Mesa y zonas" },
  { id: "girar", etiqueta: "Girar (agotar)", campos: ["alcance"], grupo: "Mesa y zonas" },
  { id: "preparar", etiqueta: "Preparar (vuelve a atacar)", campos: ["alcance"], grupo: "Mesa y zonas" },
  { id: "tomar_prestado", etiqueta: "Tomar prestado (Coste ≤ N)", campos: ["n"], grupo: "Mesa y zonas" },
  { id: "robar_control", etiqueta: "Robar control (Coste ≤ N)", campos: ["n"], grupo: "Mesa y zonas" },
  { id: "desterrar", etiqueta: "Desterrar de la mesa", campos: ["alcance"], grupo: "Mesa y zonas" },
  { id: "desterrar_hiatus", etiqueta: "Desterrar del Hiatus rival", campos: ["n"], grupo: "Mesa y zonas" },
  { id: "transformar", etiqueta: "Transformar / evolucionar", campos: ["n", "origen"], grupo: "Mesa y zonas" },
  { id: "bajar_ataque", etiqueta: "−Ataque (a 0: al Hiatus)", campos: ["n", "alcance"], grupo: "Stats y daño" },
  { id: "bajar_ataque_faccion", etiqueta: "−Ataque por aliados de facción (a 0: al Hiatus)", campos: ["alcance"], grupo: "Stats y daño" },
  { id: "bajar_defensa", etiqueta: "−Defensa", campos: ["n", "alcance"], grupo: "Stats y daño" },
  { id: "curar", etiqueta: "Curar Salud de VTuber", campos: ["n", "alcance"], grupo: "Stats y daño" },
  { id: "inmunidad", etiqueta: "Inmunidad (continua)", campos: ["contra", "faccion", "alcance"], grupo: "Stats y daño" },
  { id: "viewers_permanentes", etiqueta: "+Viewers para siempre (ramp)", campos: ["n"], grupo: "Viewers" },
  { id: "descuento", etiqueta: "Próxima carta cuesta menos", campos: ["n"], grupo: "Viewers" },
  { id: "impuesto", etiqueta: "Impuesto al rival", campos: ["n"], grupo: "Viewers" },
  { id: "drenar", etiqueta: "Drenar Viewers", campos: ["n"], grupo: "Viewers" },
  { id: "anular", etiqueta: "Anular próximo efecto rival", campos: [], grupo: "Control y turno" },
  { id: "restringir", etiqueta: "Restringir al rival", campos: ["que"], grupo: "Control y turno" },
  { id: "sellar", etiqueta: "Carta sellada (turnos)", campos: ["n", "alcance"], grupo: "Control y turno" },
  { id: "paralizar", etiqueta: "Parálisis (turnos)", campos: ["n", "alcance"], grupo: "Control y turno" },
  { id: "cegar", etiqueta: "Ceguera (turnos)", campos: ["n"], grupo: "Control y turno" },
  { id: "sacrificar", etiqueta: "Sacrificio (coste)", campos: [], grupo: "Control y turno" },
  { id: "copiar", etiqueta: "Copiar VTuber", campos: ["origenCopia"], grupo: "Control y turno" },
];

/** Efectos continuos: los únicos que van en una habilidad «Siempre» (y solo ahí). */
export const EFECTOS_CONTINUOS = new Set(["aura_ataque", "inmunidad"]);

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
  { id: "guardia", etiqueta: "Guardia (Provocación)", numero: false },
  { id: "arrollar", etiqueta: "Arrollar", numero: false },
  { id: "ataque_multiple", etiqueta: "Ataque múltiple", numero: true },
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
    } else if (OPCIONES_DE_CAMPO[campo]) {
      // `origenCopia` es el menú de Copiar, pero se guarda como `origen` (lo que lee el motor).
      const clave = campo === "origenCopia" ? "origen" : campo;
      const valor = crudo[clave];
      if (!OPCIONES_DE_CAMPO[campo].opciones.some((o) => o.id === valor)) {
        return { error: { ruta: `${ruta}.${clave}`, mensaje: `Elige: ${OPCIONES_DE_CAMPO[campo].etiqueta.toLowerCase()}.` } };
      }
      limpio[clave] = valor;
    }
  }
  if (limpio.tipo === "inmunidad" && limpio.contra === "faccion" && !limpio.faccion) {
    return { error: { ruta: `${ruta}.faccion`, mensaje: "Elige de qué facción protege." } };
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
    const auras = efectos.filter((e) => EFECTOS_CONTINUOS.has(e.tipo)).length;
    if (h.activador === "continua" && auras !== efectos.length) {
      errores.push({ ruta: "efectos", mensaje: "Una habilidad «Siempre» solo puede tener efectos continuos (aura o inmunidad)." });
    } else if (h.activador !== "continua" && auras > 0) {
      errores.push({ ruta: "efectos", mensaje: "El aura y la inmunidad solo van en habilidades «Siempre»." });
    }
    // Sacrificio es un coste: va primero, para que sin víctima no se resuelva nada más.
    const iSac = efectos.findIndex((e) => e.tipo === "sacrificar");
    if (iSac > 0) {
      errores.push({ ruta: `efectos.${iSac}`, mensaje: "El Sacrificio es un coste: ponlo como primer efecto." });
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
