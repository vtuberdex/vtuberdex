// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/**
 * Vista de una partida desde un jugador.
 *
 * La interfaz siempre se dibuja con «tú» = jugador 0 (abajo) y el rival = 1 (arriba). En una partida
 * online el jugador 1 recibe la partida ROTADA (`rotar`): se intercambian los dos jugadores y cada
 * campo que nombra a uno. Antes de mandarla por la red se OCULTA lo que ese jugador no debe ver
 * (mano del rival, orden de los dos mazos, las opciones de lo que el rival está eligiendo y las
 * cartas boca abajo que él controla), para que no se pueda leer en las herramientas del navegador. Todo puro: lo usan el servidor de salas y los tests.
 */
import type { Accion, DefCarta, Estado, Evento, JugadorId } from "./tipos";

export const CARTA_OCULTA = "OCULTA";

const DEF_OCULTA: DefCarta = {
  codigo: CARTA_OCULTA,
  tipo: "hechizo",
  nombre: "Carta oculta",
  coste: 0,
  rareza: "normal",
  salud: 0,
  ataque: 0,
  defensa: 0,
  facciones: [],
  habilidades: [],
  palabrasClave: [],
  objetivo: "ninguno",
  efectos: [],
  texto: "",
};

const otro = (j: JugadorId): JugadorId => (j === 0 ? 1 : 0);

/** Cambia `{J0}`↔`{J1}` y `{PV0}`↔`{PV1}` en un texto del motor. */
function rotarTexto(t: string): string {
  return t.replace(/\{(J|PV)([01])\}/g, (_, k: string, n: string) => `{${k}${n === "0" ? 1 : 0}}`);
}

/** Texto del motor listo para quien mira como jugador 0. */
export function textoPara(t: string, rivalNombre = "Rival"): string {
  return t
    .replace(/\{PV0\}/g, "Tus PV llegaron a 0.")
    .replace(/\{PV1\}/g, `Los PV de ${rivalNombre === "Rival" ? "tu rival" : rivalNombre} llegaron a 0.`)
    .replace(/\{J0\}/g, "Tú")
    .replace(/\{J1\}/g, rivalNombre);
}

/** La partida vista desde el jugador 1, con él abajo (índice 0). */
export function rotar(e: Estado): Estado {
  const r: Estado = structuredClone(e);
  r.jugadores = [r.jugadores[1], r.jugadores[0]];
  for (const jug of r.jugadores) {
    for (const c of [...jug.mazo, ...jug.mano, ...jug.hiatus, ...(jug.escenario ? [jug.escenario] : [])]) {
      c.dueno = otro(c.dueno);
    }
  }
  for (const jug of r.jugadores) {
    for (const v of jug.mesa) {
      if (v.dueno !== undefined) {
        v.dueno = otro(v.dueno);
      }
      if (v.oculta) {
        v.oculta.dueno = otro(v.oculta.dueno);
      }
    }
  }
  for (const el of r.elecciones ?? []) {
    el.jugador = otro(el.jugador);
    el.ctx.jugador = otro(el.ctx.jugador);
    if (el.mazoDe !== undefined) {
      el.mazoDe = otro(el.mazoDe);
    }
    for (const c of el.cartas ?? []) {
      c.dueno = otro(c.dueno);
    }
  }
  r.activo = otro(r.activo);
  r.primero = otro(r.primero);
  r.ganador = r.ganador === null ? null : otro(r.ganador);
  if (r.pendiente?.tipo === "respuesta") {
    r.pendiente = { ...r.pendiente, defensor: otro(r.pendiente.defensor) };
  }
  r.registro = r.registro.map(rotarTexto);
  r.motivoFin = r.motivoFin === null ? null : rotarTexto(r.motivoFin);
  return r;
}

export function rotarEventos(eventos: Evento[]): Evento[] {
  return eventos.map((ev) => {
    const copia = { ...ev } as Evento & { jugador?: JugadorId; ganador?: JugadorId | null; motivo?: string };
    if (copia.jugador !== undefined) {
      copia.jugador = otro(copia.jugador);
    }
    if (copia.tipo === "fin") {
      copia.ganador = copia.ganador === null || copia.ganador === undefined ? null : otro(copia.ganador);
      copia.motivo = rotarTexto(copia.motivo ?? "");
    }
    return copia as Evento;
  });
}

/** Una acción hecha en la vista de `j` (siempre como jugador 0) pasada al jugador real. */
export function accionReal(a: Accion, j: JugadorId): Accion {
  return { ...a, jugador: j };
}

/**
 * Lo que `j` puede ver de la partida, desde su lado (rotada si es el 1): la mano del rival y los
 * dos mazos pasan a cartas ocultas (mismo uid y número, sin código) y se borra la semilla.
 */
export function vistaDe(e: Estado, j: JugadorId): Estado {
  const r = j === 0 ? structuredClone(e) : rotar(e);
  // Copias tapadas, nunca el mismo objeto: si una carta estuviera a la vez en el mazo y en las
  // opciones de MI elección (Buscar), taparla en el mazo me la taparía también en la elección.
  const tapada = <T extends { def: string }>(c: T): T => ({ ...c, def: CARTA_OCULTA });
  r.jugadores[1].mano = r.jugadores[1].mano.map(tapada);
  r.jugadores[0].mazo = r.jugadores[0].mazo.map(tapada);
  r.jugadores[1].mazo = r.jugadores[1].mazo.map(tapada);
  // Las opciones de una elección del rival (su mano, su mazo…) y la carta boca abajo que él controla.
  for (const el of r.elecciones ?? []) {
    if (el.jugador !== 0 && el.cartas) {
      el.cartas = el.cartas.map(tapada);
    }
  }
  for (const v of r.jugadores[1].mesa) {
    if (v.oculta) {
      v.oculta = tapada(v.oculta);
    }
  }
  r.semilla = 0;
  r.defs = { ...r.defs, [CARTA_OCULTA]: DEF_OCULTA };
  return r;
}

/** Eventos para `j`: rotados si hace falta. Los robos del rival no dicen qué carta fue (solo el uid). */
export function eventosDe(eventos: Evento[], j: JugadorId): Evento[] {
  return j === 0 ? eventos : rotarEventos(eventos);
}
