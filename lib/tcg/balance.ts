// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/**
 * Qué cartas ganan de más o de menos. Puro: los conteos salen de `server/src/tcg-balance.mjs`.
 *
 * Una carta que ganó 4 de 5 no dice nada: puede ser suerte. Por eso no se compara su porcentaje sino el INTERVALO en el
 * que cabe el de verdad (Wilson, 99 %), y solo se señala si entero queda por encima o por debajo de lo normal. Con 99 %
 * y no 95 % porque se miran cientos de cartas a la vez: con 95 % saldrían una docena señaladas por azar.
 */
export type Uso = { partidas: number; victorias: number };
export type Veredicto = "gana" | "pierde" | "normal" | "pocas";

const Z = 2.576;
/** Con menos, el intervalo es tan ancho que ni una carta rota se distinguiría. */
export const PARTIDAS_MINIMAS = 20;

export function intervalo({ partidas, victorias }: Uso): [number, number] {
  if (!partidas) {
    return [0, 1];
  }
  const p = victorias / partidas;
  const z2 = (Z * Z) / partidas;
  const centro = (p + z2 / 2) / (1 + z2);
  const medio = (Z * Math.sqrt((p * (1 - p)) / partidas + z2 / (4 * partidas))) / (1 + z2);
  return [Math.max(0, centro - medio), Math.min(1, centro + medio)];
}

/**
 * Lo normal: la proporción de victorias de TODAS las cartas jugadas, no la de los duelos. Quien gana suele bajar más
 * cartas, así que casi cualquiera «gana» más que la media de los duelos.
 */
export function loNormal(usos: Uso[]): number {
  const partidas = usos.reduce((n, u) => n + u.partidas, 0);
  return partidas ? usos.reduce((n, u) => n + u.victorias, 0) / partidas : 0.5;
}

export function veredicto(uso: Uso, normal: number): Veredicto {
  if (uso.partidas < PARTIDAS_MINIMAS) {
    return "pocas";
  }
  const [desde, hasta] = intervalo(uso);
  return desde > normal ? "gana" : hasta < normal ? "pierde" : "normal";
}
