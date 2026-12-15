// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/**
 * IA básica del rival: elige UNA acción legal cada vez (la vista la llama en bucle con pausas
 * para que se vea jugar). Heurística codiciosa, sin búsqueda: suficiente para una partida de
 * práctica. Solo lee el estado público y su propia mano; no mira la mano ni el mazo del jugador.
 */
import {
  accionesLegales,
  ataqueEfectivo,
  buscarEnMesa,
  defDe,
  rival,
} from "./motor";
import { tiene, valorClave } from "./palabras-clave";
import type { Accion, DefCarta, Estado, JugadorId, VtuberEnMesa } from "./tipos";

const aguante = (v: VtuberEnMesa) => v.salud + v.defensa;

function puntuarJugada(e: Estado, j: JugadorId, a: Extract<Accion, { tipo: "jugar" }>): number {
  const jug = e.jugadores[j];
  const carta = jug.mano.find((c) => c.uid === a.uid) ?? jug.hiatus.find((c) => c.uid === a.uid);
  if (!carta) {
    return -1;
  }
  const def = defDe(e, carta.def);
  const objetivo = a.objetivo ? buscarEnMesa(e, a.objetivo)?.v : undefined;
  const rivales = e.jugadores[rival(j)].mesa;
  switch (def.tipo) {
    case "vtuber":
      return 20 + def.coste * 3 + def.salud + def.ataque + def.defensa;
    case "arma":
      return objetivo ? 12 + ataqueEfectivo(e, objetivo.uid) + def.ataque * 2 : -1;
    case "escenario":
      return jug.escenario ? -1 : 15;
    case "hechizo":
      return puntuarHechizo(e, j, def, objetivo, rivales);
  }
}

function puntuarHechizo(
  e: Estado,
  j: JugadorId,
  def: DefCarta,
  objetivo: VtuberEnMesa | undefined,
  rivales: VtuberEnMesa[],
): number {
  const jug = e.jugadores[j];
  let total = 0;
  if (tiene(def, "donacion")) {
    const n = valorClave(def, "donacion", 2);
    total += objetivo ? (objetivo.salud < defDe(e, objetivo.def).salud ? 8 : -5) : jug.pv <= e.reglas.pvInicial - n ? 9 : -5;
  }
  if (tiene(def, "resub")) {
    total += jug.mazo.length < 15 && jug.hiatus.length ? 6 : 1;
  }
  for (const ef of def.efectos) {
    switch (ef.tipo) {
      case "danar":
        if (ef.alcance === "objetivo" && objetivo) {
          total += ef.n >= aguante(objetivo) ? 18 + ataqueEfectivo(e, objetivo.uid) * 2 : 4;
        } else if (ef.alcance === "todos_rivales") {
          total += rivales.length >= 2 ? 8 * rivales.length : -5;
        }
        break;
      case "destruir":
        total += objetivo ? 14 + aguante(objetivo) + ataqueEfectivo(e, objetivo.uid) * 2 : -1;
        break;
      case "robar":
        total += jug.mano.length <= 4 ? 10 : 2;
        break;
      case "curar_jugador":
        total += jug.pv <= e.reglas.pvInicial - ef.n ? 9 : -5;
        break;
      case "viewers": {
        const despues = jug.viewers - def.coste + ef.n;
        const habilita = jug.mano.some((c) => {
          const d = defDe(e, c.def);
          return d.codigo !== def.codigo && d.coste > jug.viewers - def.coste && d.coste <= despues;
        });
        total += habilita ? 12 : -10;
        break;
      }
      case "ataque_temporal": {
        const listos = jug.mesa.filter((v) => !v.agotado && !v.enPreparacion).length;
        total += listos >= 2 ? 6 * listos : -5;
        break;
      }
      case "defensa":
      case "salud":
        total += objetivo ? 5 : -1;
        break;
      default:
        total += 1;
    }
  }
  return total;
}

/**
 * Puntos de un ataque: a los PV vale su daño (y todo si remata); contra un VTuber, tumbarlo vale
 * su Ataque y Coste, y sobrevivir suma. Un cambio desfavorable (muere el atacante sin tumbar, o
 * cambia caro por barato) resta. La IA solo ataca con puntos > 0.
 */
function puntuarAtaque(e: Estado, j: JugadorId, a: Extract<Accion, { tipo: "atacar" }>): number {
  const at = buscarEnMesa(e, a.uid)?.v;
  if (!at) {
    return -1;
  }
  const atk = ataqueEfectivo(e, at.uid);
  if (!a.objetivo) {
    return e.jugadores[rival(j)].pv <= atk ? 1000 : 3 + atk;
  }
  const ob = buscarEnMesa(e, a.objetivo)?.v;
  if (!ob) {
    return -1;
  }
  const vuelta = ataqueEfectivo(e, ob.uid);
  const mata = atk >= aguante(ob);
  const muere = vuelta >= aguante(at);
  const costeAt = defDe(e, at.def).coste;
  const costeOb = defDe(e, ob.def).coste;
  if (mata) {
    return muere ? (costeOb >= costeAt ? 2 + costeOb : -1) : 8 + vuelta + costeOb;
  }
  return muere ? -6 : atk > ob.defensa ? 1 : -1; // lo desgasta sin perder nada
}

/** Clipped: si una respuesta vale la pena (p. ej. tumbar al atacante), se juega; si no, pasa. */
function decidirRespuesta(e: Estado, j: JugadorId, legales: Accion[]): Accion {
  const respuesta = legales
    .filter((a): a is Extract<Accion, { tipo: "jugar" }> => a.tipo === "jugar")
    .map((a) => ({ a, puntos: puntuarJugada(e, j, a) }))
    .sort((x, y) => y.puntos - x.puntos)[0];
  return respuesta && respuesta.puntos >= 10 ? respuesta.a : { tipo: "pasar", jugador: j };
}

export function decidirAccion(e: Estado, j: JugadorId): Accion | null {
  const legales = accionesLegales(e, j);
  if (!legales.length) {
    return null;
  }
  if (e.fase === "mulligan") {
    const baratas = e.jugadores[j].mano.filter((c) => defDe(e, c.def).coste <= 3).length;
    const quiere = e.jugadores[j].mulligans === 0 && baratas < 2;
    return legales.find((a) => a.tipo === (quiere ? "mulligan" : "aceptar_mano")) ?? legales[0];
  }
  if (e.pendiente?.tipo === "respuesta") {
    return decidirRespuesta(e, j, legales);
  }

  let mejor: { a: Accion; puntos: number } | null = null;
  for (const a of legales) {
    if (a.tipo !== "jugar") {
      continue;
    }
    const puntos = puntuarJugada(e, j, a);
    if (puntos > 0 && (!mejor || puntos > mejor.puntos)) {
      mejor = { a, puntos };
    }
  }
  if (mejor) {
    return mejor.a;
  }
  const habilidad = legales.find((a) => a.tipo === "habilidad");
  if (habilidad) {
    return habilidad;
  }
  let ataque: { a: Accion; puntos: number } | null = null;
  for (const a of legales) {
    if (a.tipo !== "atacar") {
      continue;
    }
    const puntos = puntuarAtaque(e, j, a);
    if (puntos > 0 && (!ataque || puntos > ataque.puntos)) {
      ataque = { a, puntos };
    }
  }
  if (ataque) {
    return ataque.a;
  }
  return { tipo: "terminar_turno", jugador: j };
}
