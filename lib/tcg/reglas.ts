// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/**
 * Parámetros del Reglamento TCG Vtuberdex (borrador v0.1) que el motor lee.
 *
 * Los que mad ya decidió van fijos en el valor por defecto; los que siguen SIN confirmar en el
 * reglamento (PV, tope de mesa, mano inicial, sobrante de daño…) están aquí para cambiarlos en un
 * solo sitio. `crearPartida` acepta un parcial que se mezcla encima de estos valores.
 */
export type Reglas = {
  /** PV del jugador. Base del reglamento: 100. Propuesta (hueco 13): 20–30. Sin confirmar. */
  pvInicial: number;
  /** Cartas de la mano inicial (propuesta: 6). Cada mulligan roba 1 menos, mínimo 1. */
  manoInicial: number;
  /** Máximo de cartas en mano al final del turno (decidido: 8). */
  manoMaxima: number;
  /** VTubers propios en mesa (propuesta: 5). */
  mesaMaxima: number;
  /** Tamaño de mazo (máximo decidido: 50; mínimo propuesto: 40). */
  mazoMinimo: number;
  mazoMaximo: number;
  /** Copias por código (propuesta: 3). */
  copiasMaximas: number;
  /** Contador de Viewers al empezar (decidido: 1, +1 por turno, sin límite). */
  viewersIniciales: number;
  /** Mulligans permitidos por jugador antes de que la mano quede fija. */
  mulligansMaximos: number;
  /** El daño que sobra tras vaciar la Defensa pasa a la Salud en el mismo golpe (propuesta). */
  sobrantePasaASalud: boolean;
  /** Quien empieza no roba en su primer turno (propuesta). */
  primeroNoRoba: boolean;
};

export const REGLAS_POR_DEFECTO: Readonly<Reglas> = Object.freeze({
  pvInicial: 30,
  manoInicial: 6,
  manoMaxima: 8,
  mesaMaxima: 5,
  mazoMinimo: 40,
  mazoMaximo: 50,
  copiasMaximas: 3,
  viewersIniciales: 1,
  mulligansMaximos: 3,
  sobrantePasaASalud: true,
  primeroNoRoba: true,
});

export function reglasCon(parcial: Partial<Reglas> = {}): Reglas {
  return { ...REGLAS_POR_DEFECTO, ...parcial };
}
