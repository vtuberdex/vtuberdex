// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/**
 * Draft: un mazo armado al momento, eligiendo una de tres cartas doce veces, y una serie contra la IA con él. Puro.
 *
 * Las cartas son prestadas para esa serie y no entran en la colección: es el modo para competir sin depender de ella, así
 * que es la única excepción a jugar solo con lo propio. Hay uno al día por cuenta.
 */
import { armarMazo, armasLegendarias } from "./cartas";
import { huella } from "./misiones";
import type { NivelIa } from "./niveles-ia";
import { REGLAS_POR_DEFECTO } from "./reglas";
import type { DefCarta, Rareza } from "./tipos";

/** Las tres de cada paso son de la misma rareza: si no, no habría nada que pensar. Sube y baja para que cada tramo tenga lo suyo. */
export const PASOS_DEL_DRAFT: readonly Rareza[] = ["rara", "normal", "normal", "epica", "rara", "normal", "rara", "epica", "normal", "rara", "epica", "legendaria"];
export const CARTAS_POR_PASO = 3;

/** La serie acaba con tres victorias o dos derrotas, y cada victoria pone un rival más difícil. */
export const VICTORIAS_DEL_DRAFT = 3;
export const DERROTAS_DEL_DRAFT = 2;
export const nivelDelDraft = (victorias: number): NivelIa => (victorias >= VICTORIAS_DEL_DRAFT - 1 ? "dificil" : "normal");

/** Sobres al acabar la serie, según las victorias. Aparte de los de cada victoria contra la IA. */
export const SOBRES_DEL_DRAFT = [0, 0, 1, 2] as const;
export const origenesDelDraft = (dia: string, victorias: number) => Array.from({ length: SOBRES_DEL_DRAFT[victorias] ?? 0 }, (_, i) => `draft:${dia}:${i + 1}`);

export const serieTerminada = ({ victorias, derrotas }: { victorias: number; derrotas: number }) => victorias >= VICTORIAS_DEL_DRAFT || derrotas >= DERROTAS_DEL_DRAFT;

export type CartaDeDraft = { clave: string; def: DefCarta };

/**
 * Las tres del paso siguiente, sin las que ya salieron en su mazo. Se sortean con la semilla y no se guardan: recargar la
 * página enseña las mismas. Si de esa rareza no quedan, se completa con las demás.
 */
export function opcionesDe(semilla: string, elegidas: string[], vtubers: CartaDeDraft[]): CartaDeDraft[] {
  const rareza = PASOS_DEL_DRAFT[elegidas.length];
  if (!rareza) {
    return [];
  }
  const numero = (c: CartaDeDraft) => huella(`${semilla}:${elegidas.length}:${c.clave}`);
  return vtubers
    .filter((c) => !elegidas.includes(c.clave))
    .map((c) => ({ c, otra: Number(c.def.rareza !== rareza), n: numero(c) }))
    .sort((a, b) => a.otra - b.otra || a.n - b.n)
    .slice(0, CARTAS_POR_PASO)
    .map(({ c }) => c);
}

/** El mazo de la serie: dos de cada elegida (una si es Legendaria, con su Arma) y apoyo. El mismo en todos sus duelos. */
export function mazoDeDraft(semilla: string, elegidas: DefCarta[], apoyos: DefCarta[]): { defs: DefCarta[]; codigos: string[] } {
  let h = huella(`apoyo:${semilla}`);
  const azar = () => (h = huella(`${h}`)) / 2 ** 32;
  return { defs: [...elegidas, ...armasLegendarias(elegidas), ...apoyos], codigos: armarMazo(elegidas, apoyos, azar, REGLAS_POR_DEFECTO.mazoMinimo, true) };
}
