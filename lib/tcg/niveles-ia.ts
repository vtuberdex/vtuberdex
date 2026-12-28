// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/**
 * Niveles de la IA de práctica, sobre la heurística de `ia.ts` (el nivel normal):
 *  - Fácil: la misma, pero se le escapan jugadas. Es la primera partida de cualquiera.
 *  - Difícil: prueba cada jugada posible en una copia de la partida, sigue el turno como lo haría la normal y se queda
 *    con la que deja la mejor mesa. No hace trampa: en la copia su mazo está rebarajado y el azar es otro, y del rival
 *    solo cuenta lo que se ve.
 */
import { decidirAccion } from "./ia";
import { accionesLegales, aplicarAccion, ataqueEfectivo, defDe, hayElecciones, rival } from "./motor";
import type { Accion, Estado, JugadorId } from "./tipos";

export type NivelIa = "facil" | "normal" | "dificil";
export const NIVELES_IA: readonly { id: NivelIa; nombre: string }[] = [
  { id: "facil", nombre: "Fácil" },
  { id: "normal", nombre: "Normal" },
  { id: "dificil", nombre: "Difícil" },
];

/** De cada cuántas jugadas buenas se le escapa una a la fácil. */
const DESPISTE = 0.4;
/** Lo que puede pensar la difícil por decisión, en el navegador: entre animaciones, y un teléfono no puede trabarse. */
const PIENSA_MS = 45;
/** Y en el servidor, donde mientras piensa espera todo el sitio. */
export const PIENSA_EN_SERVIDOR_MS = 12;
const PASOS = 14;

const enSuTurno = (e: Estado, j: JugadorId) => e.fase === "juego" && e.activo === j && !e.pendiente && !hayElecciones(e);

export function decidirConNivel(e: Estado, j: JugadorId, nivel: NivelIa, azar: () => number = Math.random, piensaMs = PIENSA_MS): Accion | null {
  const normal = decidirAccion(e, j);
  if (nivel === "normal" || !normal || !enSuTurno(e, j)) {
    return normal;
  }
  if (nivel === "facil") {
    return normal.tipo !== "terminar_turno" && azar() < DESPISTE ? { tipo: "terminar_turno", jugador: j } : normal;
  }
  return pensar(e, j, normal, azar, piensaMs);
}

/** La misma partida sin lo que no debería saber: qué va a robar y cómo saldrá el azar. */
function sinAdivinar(e: Estado, j: JugadorId, azar: () => number): Estado {
  const mazo = [...e.jugadores[j].mazo];
  for (let i = mazo.length - 1; i > 0; i--) {
    const k = Math.floor(azar() * (i + 1));
    [mazo[i], mazo[k]] = [mazo[k], mazo[i]];
  }
  const jugadores: Estado["jugadores"] = [...e.jugadores];
  jugadores[j] = { ...jugadores[j], mazo };
  return { ...e, semilla: Math.floor(azar() * 2 ** 31), jugadores };
}

function pensar(real: Estado, j: JugadorId, normal: Accion, azar: () => number, piensaMs: number): Accion {
  const e = sinAdivinar(real, j, azar);
  const hasta = Date.now() + piensaMs;
  let mejor = normal;
  let puntos = valorTrasTurno(e, j, normal);
  for (const a of accionesLegales(real, j)) {
    if (Date.now() > hasta) {
      break;
    }
    const p = valorTrasTurno(e, j, a);
    // Solo se aparta de la normal si gana algo: con empate, la heurística ordena mejor.
    if (p > puntos + 0.01) {
      mejor = a;
      puntos = p;
    }
  }
  return mejor;
}

/** Cómo queda la partida si hace `primera` y termina el turno como la normal. */
function valorTrasTurno(e: Estado, j: JugadorId, primera: Accion): number {
  let r = aplicarAccion(e, primera);
  if (r.error) {
    return -Infinity;
  }
  for (let i = 0; i < PASOS && r.estado.fase === "juego" && r.estado.activo === j; i++) {
    const quien = hayElecciones(r.estado) ? (r.estado.elecciones?.[0].jugador as JugadorId) : r.estado.pendiente?.tipo === "respuesta" ? r.estado.pendiente.defensor : j;
    // El rival, en la imaginación, no responde: su mano no se mira.
    const a: Accion | null = quien === j || hayElecciones(r.estado) ? decidirAccion(r.estado, quien) : { tipo: "pasar", jugador: quien };
    const siguiente = a && aplicarAccion(r.estado, a);
    if (!siguiente || siguiente.error) {
      break;
    }
    r = siguiente;
  }
  return valorDeMesa(r.estado, j);
}

function valorDeMesa(e: Estado, j: JugadorId): number {
  if (e.fase === "fin") {
    return e.ganador === j ? 10_000 : e.ganador === null ? 0 : -10_000;
  }
  const yo = e.jugadores[j];
  const el = e.jugadores[rival(j)];
  const fuerza = (k: JugadorId) =>
    e.jugadores[k].mesa.reduce((t, v) => t + 2 * ataqueEfectivo(e, v.uid) + v.salud + v.defensa + defDe(e, v.def).habilidades.length, 0);
  const golpe = (k: JugadorId) => e.jugadores[k].mesa.reduce((t, v) => t + ataqueEfectivo(e, v.uid), 0);
  // Quedar a un golpe de perder pesa más que cualquier ventaja en la mesa.
  const peligro = golpe(rival(j)) >= yo.pv ? 25 : 0;
  return fuerza(j) - fuerza(rival(j)) + 1.2 * (yo.pv - el.pv) + 1.5 * (yo.mano.length - el.mano.length) - peligro;
}
