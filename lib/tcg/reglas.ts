// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/**
 * Parámetros del Reglamento TCG Vtuberdex (borrador v0.1) que el motor lee.
 *
 * Los que mad ya decidió van fijos en el valor por defecto; los que siguen SIN confirmar en el
 * reglamento (PV, tope de mesa, mano inicial, sobrante de daño…) están aquí para cambiarlos en un
 * solo sitio. `crearPartida` acepta un parcial que se mezcla encima de estos valores.
 */
import type { Rareza } from "./tipos";

export type Reglas = {
  /** PV del jugador. Base del reglamento: 100. Propuesta (hueco 13): 20–30. Sin confirmar. */
  pvInicial: number;
  /** PV del jugador 1 cuando no son los mismos: el jefe de la semana. */
  pvJefe?: number;
  /** Cartas de la mano inicial (propuesta: 6). Cada mulligan roba 1 menos, mínimo 1. */
  manoInicial: number;
  /**
   * Máximo de cartas en mano al final del turno (decidido: 8). Si se pasa, el jugador elige qué cartas
   * sobrantes van al Hiatus (Ritcher Code, 2026-12-19).
   */
  manoMaxima: number;
  /** VTubers propios en mesa (propuesta: 5). */
  mesaMaxima: number;
  /** Tamaño de mazo (máximo decidido: 50; mínimo propuesto: 40). */
  mazoMinimo: number;
  mazoMaximo: number;
  /** Copias por código (propuesta: 3). */
  copiasMaximas: number;
  /**
   * Copias de cada carta Legendaria (decidido: 1, Ritcher Code, 2026-12-19): no caben tres Madkoding,
   * pero sí un Madkoding, un Ravenyer y una Meica. Cuenta por carta, no por rareza.
   */
  copiasLegendarias: number;
  /** Contador de Viewers al empezar (decidido: 1, +1 por turno, sin límite). */
  viewersIniciales: number;
  /** Mulligans permitidos por jugador antes de que la mano quede fija. */
  mulligansMaximos: number;
  /** El daño que sobra tras vaciar la Defensa pasa a la Salud en el mismo golpe (propuesta). */
  sobrantePasaASalud: boolean;
  /** Quien empieza no roba en su primer turno (propuesta). */
  primeroNoRoba: boolean;
};

/** Con cuántos PV empieza cada uno; curarse tampoco pasa de ahí. */
export const pvMaximo = (r: Pick<Reglas, "pvInicial" | "pvJefe">, j: 0 | 1) => (j === 1 ? (r.pvJefe ?? r.pvInicial) : r.pvInicial);

export const REGLAS_POR_DEFECTO: Readonly<Reglas> = Object.freeze({
  pvInicial: 30,
  manoInicial: 6,
  manoMaxima: 8,
  mesaMaxima: 5,
  mazoMinimo: 40,
  mazoMaximo: 50,
  copiasMaximas: 3,
  copiasLegendarias: 1,
  viewersIniciales: 1,
  mulligansMaximos: 3,
  sobrantePasaASalud: true,
  primeroNoRoba: true,
});

/**
 * Partida rápida: menos PV y más Viewers de salida, para que las cartas grandes no tarden. Medido con la IA: la mitad de
 * las partidas acaba en 23 turnos o menos, contra 32 de la normal. El Duelo Aleatorio es siempre normal, para que las
 * victorias de todos valgan lo mismo.
 */
export const REGLAS_RAPIDAS: Readonly<Partial<Reglas>> = Object.freeze({ pvInicial: 20, viewersIniciales: 3 });

export function reglasCon(parcial: Partial<Reglas> = {}): Reglas {
  return { ...REGLAS_POR_DEFECTO, ...parcial };
}

/** Cuántas copias de una carta de esta rareza caben en el mazo. */
export function copiasPermitidas(rareza: Rareza | undefined, reglas: Pick<Reglas, "copiasMaximas" | "copiasLegendarias"> = REGLAS_POR_DEFECTO): number {
  return rareza === "legendaria" ? Math.min(reglas.copiasLegendarias ?? 1, reglas.copiasMaximas) : reglas.copiasMaximas;
}
