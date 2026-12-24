// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/**
 * Lo que pueden pedir las misiones diarias y el evento de la semana del TCG, y su única validación. Lo usan el juego
 * (`lib/tcg/misiones.ts`), el mantenedor y las rutas.
 *
 * El texto de la meta NO se escribe a mano: sale de la métrica y el número, así nunca dice algo distinto de lo que se
 * cuenta (`lib/tcg/conteo.ts`). JS puro.
 */

/** @typedef {"duelos" | "victorias" | "cartas" | "vtubers" | "apoyo" | "ataques" | "dano" | "hiatus"} MetricaDeMeta */

const n1 = (/** @type {number} */ n, /** @type {string} */ uno, /** @type {string} */ varios) => `${n} ${n === 1 ? uno : varios}`;

/**
 * `porPartida`: lo que hace un jugador en una partida normal (medianas simuladas; `AGENTS.md`), para decir cuántas pide una meta. `diaria`: el
 * máximo de una misión del día; el evento de la semana admite siete veces eso.
 * @type {ReadonlyArray<{ id: MetricaDeMeta, etiqueta: string, porPartida: number, diaria: number, texto: (n: number) => string }>}
 */
export const METRICAS = [
  { id: "duelos", etiqueta: "Jugar duelos", porPartida: 1, diaria: 10, texto: (n) => `Juega ${n1(n, "duelo", "duelos")}` },
  { id: "victorias", etiqueta: "Ganar duelos", porPartida: 0.5, diaria: 5, texto: (n) => `Gana ${n1(n, "duelo", "duelos")}` },
  { id: "cartas", etiqueta: "Jugar cartas", porPartida: 26, diaria: 150, texto: (n) => `Juega ${n1(n, "carta", "cartas")}` },
  { id: "vtubers", etiqueta: "Bajar VTubers", porPartida: 16, diaria: 100, texto: (n) => `Baja ${n1(n, "VTuber", "VTubers")} a la mesa` },
  { id: "apoyo", etiqueta: "Jugar cartas de apoyo", porPartida: 9, diaria: 60, texto: (n) => `Juega ${n1(n, "Arma, Escenario o Canje", "Armas, Escenarios o Canjes")}` },
  { id: "ataques", etiqueta: "Atacar", porPartida: 21, diaria: 120, texto: (n) => `Ataca ${n1(n, "vez", "veces")}` },
  { id: "dano", etiqueta: "Quitar PV", porPartida: 21, diaria: 120, texto: (n) => `Quita ${n} PV a tus rivales` },
  { id: "hiatus", etiqueta: "Mandar al Hiatus", porPartida: 12, diaria: 60, texto: (n) => `Manda ${n1(n, "VTuber rival", "VTubers rivales")} al Hiatus` },
];
export const DIAS_DEL_EVENTO = 7;
export const MISIONES_POR_DIA = 3;
export const MAX_SOBRES_POR_EVENTO = 5;
export const MAX_NOMBRE_DE_EVENTO = 32;

const metricaDe = (/** @type {unknown} */ id) => METRICAS.find((m) => m.id === id);

/** @param {MetricaDeMeta} metrica @param {number} meta */
export const textoDeMeta = (metrica, meta) => metricaDe(metrica)?.texto(meta) ?? "";
/** Cuántas partidas normales pide, por lo alto. @param {MetricaDeMeta} metrica @param {number} meta */
export const partidasDeMeta = (metrica, meta) => Math.ceil(meta / (metricaDe(metrica)?.porPartida ?? 1));
/** @param {MetricaDeMeta} metrica @param {"dia" | "semana"} plazo */
export const maximoDeMeta = (metrica, plazo) => (metricaDe(metrica)?.diaria ?? 0) * (plazo === "semana" ? DIAS_DEL_EVENTO : 1);

/** @param {{ metrica: MetricaDeMeta, meta: number }} m @param {"dia" | "semana"} plazo */
function problemaDeMeta({ metrica, meta }, plazo) {
  const m = metricaDe(metrica);
  if (!m) {
    return "Elige qué hay que hacer.";
  }
  const max = maximoDeMeta(metrica, plazo);
  return Number.isInteger(meta) && meta >= 1 && meta <= max ? null : `${m.etiqueta}: la meta va de 1 a ${max}.`;
}

/**
 * Lo que se guarda de un evento, o por qué no vale.
 * @param {any} cuerpo
 * @returns {{ evento: { nombre: string, metrica: MetricaDeMeta, meta: number, sobres: number } } | { problema: string }}
 */
export function validarEvento(cuerpo) {
  const nombre = typeof cuerpo?.nombre === "string" ? cuerpo.nombre.replace(/\s+/g, " ").trim() : "";
  const evento = { nombre, metrica: cuerpo?.metrica, meta: cuerpo?.meta, sobres: cuerpo?.sobres };
  if (!nombre || nombre.length > MAX_NOMBRE_DE_EVENTO) {
    return { problema: `Ponle un nombre de hasta ${MAX_NOMBRE_DE_EVENTO} letras.` };
  }
  if (!Number.isInteger(evento.sobres) || evento.sobres < 1 || evento.sobres > MAX_SOBRES_POR_EVENTO) {
    return { problema: `El premio va de 1 a ${MAX_SOBRES_POR_EVENTO} sobres.` };
  }
  const problema = problemaDeMeta(evento, "semana");
  return problema ? { problema } : { evento };
}

/**
 * La lista de donde salen las tres misiones de cada día: una por métrica, y al menos tres.
 * @param {any} cuerpo
 * @returns {{ misiones: { metrica: MetricaDeMeta, meta: number }[] } | { problema: string }}
 */
export function validarMisiones(cuerpo) {
  const misiones = (Array.isArray(cuerpo) ? cuerpo : []).map((m) => ({ metrica: m?.metrica, meta: m?.meta }));
  if (new Set(misiones.map((m) => m.metrica)).size !== misiones.length) {
    return { problema: "Hay dos misiones de lo mismo." };
  }
  if (misiones.length < MISIONES_POR_DIA) {
    return { problema: `Deja al menos ${MISIONES_POR_DIA} misiones: son las que salen cada día.` };
  }
  const problema = misiones.map((m) => problemaDeMeta(m, "dia")).find(Boolean);
  return problema ? { problema } : { misiones };
}
