// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/**
 * El jefe de la semana: una Legendaria distinta cada lunes, con más PV y un mazo hecho a su medida que juega la IA
 * difícil. Puro. El mismo para todos, así se puede comentar. Vencerlo da sus sobres una vez por semana.
 */
import { armarMazo, armasLegendarias } from "./cartas";
import { compartenFaccion } from "./facciones";
import { huella } from "./misiones";
import { REGLAS_POR_DEFECTO } from "./reglas";
import type { DefCarta, Rareza } from "./tipos";

/**
 * Medido con mazos al azar contra 26 jefes: con estos PV la IA normal le gana el 23 % de las veces (con 30, el 33 %) y la
 * difícil, el 54 %.
 */
export const PV_DEL_JEFE = 40;
export const SOBRES_DEL_JEFE = 3;

export const origenesDelJefe = (lunes: string) => Array.from({ length: SOBRES_DEL_JEFE }, (_, i) => `jefe:${lunes}:${i + 1}`);

/** El de una partida: la semana dice qué sobres da y el nombre sale en la mesa. */
export type Jefe = { lunes: string; nombre: string };

export type Candidata = { id: number; def: DefCarta };

/** Cada una saca un número con la semana y gana la menor: si una ficha se da de baja, el jefe no cambia salvo que sea ella. */
export const porSorteo = (semilla: string) => (a: Candidata, b: Candidata) => huella(`${semilla}:${a.id}`) - huella(`${semilla}:${b.id}`) || a.id - b.id;

export const jefeDe = (lunes: string, vtubers: Candidata[]): Candidata | undefined => vtubers.filter((v) => v.def.rareza === "legendaria").sort(porSorteo(lunes))[0];

/** Quién lo acompaña, por rareza. Todo Legendarias sería un mazo carísimo de jugar. */
const COMPANIA: Record<Rareza, number> = { legendaria: 2, epica: 4, rara: 4, normal: 1 };

/** Su mazo: él, su gente (primero la de su facción) y apoyo. Fijo toda la semana. */
export function mazoDeJefe(jefe: Candidata, vtubers: Candidata[], apoyos: DefCarta[], lunes: string): { defs: DefCarta[]; codigos: string[] } {
  const suyo = (v: Candidata) => Number(compartenFaccion(jefe.def.facciones, v.def.facciones));
  const gente = vtubers.filter((v) => v.id !== jefe.id).sort((a, b) => suyo(b) - suyo(a) || porSorteo(lunes)(a, b));
  const elegidos = [jefe.def];
  for (const [rareza, n] of Object.entries(COMPANIA)) {
    elegidos.push(...gente.filter((v) => v.def.rareza === rareza).slice(0, n).map((v) => v.def));
  }
  let h = huella(`mazo:${lunes}`);
  const azar = () => (h = huella(`${h}`)) / 2 ** 32;
  return { defs: [...elegidos, ...armasLegendarias(elegidos), ...apoyos], codigos: armarMazo(elegidos, apoyos, azar, REGLAS_POR_DEFECTO.mazoMinimo, true) };
}
