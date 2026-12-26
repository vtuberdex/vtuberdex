// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/**
 * Fragmentos del TCG: los LUNARES se ganan ganando duelos y los SOLARES se compran en la tienda (idea de Ritcher Code,
 * aprobada por mad el 2026-12-26). Cien lunares son un sobre estándar; quinientos solares, uno solar.
 *
 * Aquí están todos los números que se pueden querer cambiar, juntos. JS puro: lo usan el servidor, la tienda y el mantenedor.
 */

/** @typedef {"lunar" | "solar"} TipoDeFragmento */
/** @typedef {"estandar" | "solar" | "epica" | "legendaria"} ClaseDeSobre */
/** @typedef {{ desde: number, carta: "epica" | "legendaria", sobres: number }} Regalo */

/** Lo que cuesta un sobre con cada tipo. */
export const FRAGMENTOS_POR_SOBRE = Object.freeze({ lunar: 100, solar: 500 });

/** Por victoria, según a quién se le gana: una persona o la IA en Difícil, Normal o Fácil. */
export const LUNARES_POR_VICTORIA = Object.freeze({ persona: 20, dificil: 15, ia: 10, facil: 5 });
/** En 24 horas: sin tope, dos cómplices se regalarían sobres sin parar. */
export const LUNARES_POR_DIA = 200;

/**
 * Lo que da cambiar una copia que ya no cabe en un mazo. Siempre lunares: los solares valen dinero. Un sobre estándar
 * lleno de copias así devuelve unos 32, un tercio de lo que cuesta, y ni con la colección completa llega a costearse solo.
 */
export const LUNARES_POR_COPIA = Object.freeze({ normal: 2, rara: 6, epica: 20, legendaria: 80 });

/** El dinero va siempre en centavos de dólar. Un dólar son 100 solares. */
export const SOLARES_POR_DOLAR = 100;
/** Cada paquete son 5 USD y 500 solares; se eligen de 1 a 10. */
export const CENTAVOS_POR_PAQUETE = 500;
export const PAQUETES_MAXIMOS = 10;

/** Regalos por compra, del mayor al menor. Solo se da uno: el más alto al que llega. @type {readonly Regalo[]} */
export const REGALOS = Object.freeze([
  { desde: 2500, carta: "legendaria", sobres: 2 },
  { desde: 1000, carta: "epica", sobres: 2 },
]);

/** Lo más que se puede anotar a mano de una vez (500 USD): por encima, casi seguro que sobra un cero. */
export const CENTAVOS_MAXIMOS_A_MANO = 50_000;

/** @param {number} centavos */
export const solaresPor = (centavos) => Math.round((centavos * SOLARES_POR_DOLAR) / 100);

/** El regalo de una compra, o `null`. @param {number} centavos @returns {Regalo | null} */
export const regaloPor = (centavos) => REGALOS.find((r) => centavos >= r.desde) ?? null;

/** Si ese importe se puede comprar en la tienda: paquetes enteros, dentro del máximo. @param {unknown} centavos @returns {centavos is number} */
export const esCompraValida = (centavos) =>
  Number.isInteger(centavos) &&
  Number(centavos) % CENTAVOS_POR_PAQUETE === 0 &&
  Number(centavos) >= CENTAVOS_POR_PAQUETE &&
  Number(centavos) <= CENTAVOS_POR_PAQUETE * PAQUETES_MAXIMOS;

/** «5 USD», «7,50 USD». @param {number} centavos */
export const enDolares = (centavos) => `${(centavos / 100).toFixed(centavos % 100 ? 2 : 0).replace(".", ",")} USD`;

const ESPECIALES = Object.freeze(["solar", "epica", "legendaria"]);
/**
 * Qué clase de sobre es, por lo que va antes de `:` en su `origen`. Los comprados con lunares (`lunar:`) son estándar.
 * @param {string} origen
 * @returns {ClaseDeSobre}
 */
export function claseDeSobre(origen) {
  const prefijo = origen.split(":", 1)[0];
  return ESPECIALES.includes(prefijo) ? /** @type {ClaseDeSobre} */ (prefijo) : "estandar";
}
