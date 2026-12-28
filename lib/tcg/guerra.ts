// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/**
 * Guerra de facciones: cada lunes se enfrentan dos y cada cual elige bando para toda la semana. Los fans que gana jugando
 * desde ese día cuentan para el suyo. Puro.
 *
 * Son dos y no las veintitantas que hay para que toque a varios jugadores por bando. Y suman solo los mejores de cada uno:
 * si sumaran todos, ganaría siempre la que más gente eligió, y convendría esperar a ver cuál es.
 */
import { huella, sumarDias } from "./misiones";
import { marcaDe, type DiaDeJuego } from "./temporadas";

export const MEJORES_POR_BANDO = 5;
/** Lo que hay que aportar para llevarse el marco: con unirse a la que va ganando no basta. */
export const FANS_PARA_EL_MARCO = 60;
/** Una facción con menos VTubers que esto no sale: casi nadie se reconoce en ella. */
const VTUBERS_MINIMOS = 10;

export type Faccion = { slug: string; nombre: string; icono: string | null };
/** El marco que lleva alguien: el de una facción, ganado en la guerra, o el id de uno de la tienda (`shared/tcg-cosmeticos.mjs`). */
export type MarcoPuesto = Faccion | string;
export type Eleccion = { cuenta: string; faccion: string; /** Desde qué día cuenta. */ dia: string };

/** Las dos de la semana: las mismas para todos, sin guardarlas. */
export function rivalesDe(lunes: string, facciones: (Faccion & { vtubers: number })[]): [Faccion, Faccion] | null {
  const [a, b] = facciones
    .filter((f) => f.vtubers >= VTUBERS_MINIMOS)
    .map((f) => ({ f, n: huella(`guerra:${lunes}:${f.slug}`) }))
    .sort((x, y) => x.n - y.n || x.f.slug.localeCompare(y.f.slug))
    .map(({ f: { slug, nombre, icono } }) => ({ slug, nombre, icono }));
  return a && b ? [a, b] : null;
}

export type Bando = { puntos: number; jugadores: number };
export type Marcador = { bandos: Map<string, Bando>; /** Lo que lleva cada cuenta. */ aportes: Map<string, number> };

/** `dias`: lo jugado esa semana por cualquiera; lo de quien no eligió bando no cuenta. */
export function marcadorDe(elecciones: Eleccion[], dias: (DiaDeJuego & { cuenta: string })[]): Marcador {
  const porCuenta = Map.groupBy(dias, (d) => d.cuenta);
  const aportes = new Map(elecciones.map((e) => [e.cuenta, marcaDe((porCuenta.get(e.cuenta) ?? []).filter((d) => d.dia >= e.dia)).fans]));
  const bandos = new Map(
    [...Map.groupBy(elecciones, (e) => e.faccion)].map(([faccion, suyos]) => {
      const mejores = suyos.map((e) => aportes.get(e.cuenta) as number).sort((a, b) => b - a);
      return [faccion, { puntos: mejores.slice(0, MEJORES_POR_BANDO).reduce((a, n) => a + n, 0), jugadores: suyos.length }];
    }),
  );
  return { bandos, aportes };
}

/** Quién ganó: con empate, las dos; si nadie jugó, ninguna. */
export function ganadorasDe({ bandos }: Marcador): string[] {
  const tope = Math.max(0, ...[...bandos.values()].map((b) => b.puntos));
  return tope ? [...bandos].filter(([, b]) => b.puntos === tope).map(([faccion]) => faccion) : [];
}

export const domingoDe = (lunes: string) => sumarDias(lunes, 6);
