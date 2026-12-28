// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/** Lo que hizo un jugador en una partida, contado de los eventos del motor. De aquí salen las misiones y el perfil. Puro. */
import type { DefCarta, Estado, Evento, JugadorId } from "./tipos";

export type Conteo = {
  cartas: number;
  vtubers: number;
  apoyo: number;
  ataques: number;
  /** PV que perdió el rival. */
  dano: number;
  /** VTubers rivales que fueron al Hiatus. */
  hiatus: number;
};
export type Metrica = keyof Conteo;

/**
 * `slugs`: los VTubers del catálogo que bajó a la mesa, para la maestría de cada carta. `apoyos`: los códigos de lo
 * demás que jugó, para el balance.
 */
export type Actuacion = { conteo: Conteo; slugs: string[]; apoyos: string[] };

export const actuacionVacia = (): Actuacion => ({
  conteo: { cartas: 0, vtubers: 0, apoyo: 0, ataques: 0, dano: 0, hiatus: 0 },
  slugs: [],
  apoyos: [],
});

/** La carta con ese uid, esté donde esté: al contar, el evento ya pasó y pudo cambiar de zona. */
function definicion(e: Estado, uid: string): DefCarta | undefined {
  for (const j of e.jugadores) {
    const zonas: ({ uid: string; def: string } | null)[][] = [j.mesa, j.hiatus, j.mano, j.mazo, [j.escenario], j.desterradas ?? []];
    const carta = zonas.flat().find((c) => c?.uid === uid);
    if (carta) {
      return e.defs[carta.def];
    }
  }
  return undefined;
}

/** Suma los eventos de una jugada a lo de cada jugador (`actuaciones` se modifica). */
export function contar(actuaciones: [Actuacion, Actuacion], estado: Estado, eventos: Evento[]): void {
  const rival = (j: JugadorId) => actuaciones[j === 0 ? 1 : 0].conteo;
  for (const ev of eventos) {
    if (ev.tipo === "jugar") {
      const { conteo, slugs, apoyos } = actuaciones[ev.jugador];
      const def = definicion(estado, ev.uid);
      conteo.cartas += 1;
      conteo[def?.tipo === "vtuber" ? "vtubers" : "apoyo"] += 1;
      if (def?.tipo === "vtuber" && def.slug && !slugs.includes(def.slug)) {
        slugs.push(def.slug);
      } else if (def && !def.slug && !apoyos.includes(def.codigo)) {
        apoyos.push(def.codigo);
      }
    } else if (ev.tipo === "ataque") {
      actuaciones[ev.jugador].conteo.ataques += 1;
    } else if (ev.tipo === "dano_jugador") {
      rival(ev.jugador).dano += ev.n;
    } else if (ev.tipo === "hiatus" && definicion(estado, ev.uid)?.tipo === "vtuber") {
      rival(ev.jugador).hiatus += 1;
    }
  }
}
