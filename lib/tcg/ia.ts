// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/**
 * IA básica del rival: elige UNA acción legal cada vez (la vista la llama en bucle con pausas
 * para que se vea jugar). Heurística codiciosa, sin búsqueda: suficiente para una partida de
 * práctica. Solo lee el estado público y su propia mano; no mira la mano ni el mazo del jugador.
 */
import {
  accionesLegales,
  ataqueEfectivo,
  bloqueadoresPosibles,
  bloqueoObligatorio,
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

function decidirBloqueo(e: Estado, j: JugadorId, atacanteUid: string): Accion {
  const at = buscarEnMesa(e, atacanteUid)?.v;
  const atk = ataqueEfectivo(e, atacanteUid);
  const pv = e.jugadores[j].pv;
  let mejor: { uid: string; puntos: number } | null = null;
  for (const b of bloqueadoresPosibles(e, j, atacanteUid)) {
    const sobrevive = aguante(b) > atk;
    const mata = at ? ataqueEfectivo(e, b.uid) >= aguante(at) : false;
    let puntos = (sobrevive ? 6 : -4) + (mata ? 6 : 0);
    if (!sobrevive && mata && at && defDe(e, at.def).coste >= defDe(e, b.def).coste) {
      puntos += 3; // cambio favorable
    }
    if (pv - atk <= 0) {
      puntos += 50; // sin bloqueo se pierde
    } else if (pv - atk <= 6) {
      puntos += 5;
    }
    if (!mejor || puntos > mejor.puntos) {
      mejor = { uid: b.uid, puntos };
    }
  }
  const obligado = bloqueoObligatorio(e, j, atacanteUid);
  return { tipo: "bloquear", jugador: j, uid: mejor && (mejor.puntos >= 5 || obligado) ? mejor.uid : null };
}

function convieneAtacar(e: Estado, j: JugadorId, uid: string): boolean {
  const en = buscarEnMesa(e, uid);
  if (!en) {
    return false;
  }
  const r = rival(j);
  const bloqueadores = bloqueadoresPosibles(e, r, uid);
  if (!bloqueadores.length || e.jugadores[r].pv <= 10) {
    return true;
  }
  const peor = Math.max(...bloqueadores.map((b) => ataqueEfectivo(e, b.uid)));
  return aguante(en.v) > peor || defDe(e, en.v.def).coste <= 3;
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
  if (e.pendiente?.tipo === "bloqueo") {
    // Clipped: si una respuesta vale la pena (p. ej. tumbar al atacante), se juega antes de bloquear.
    const respuesta = legales
      .filter((a): a is Extract<Accion, { tipo: "jugar" }> => a.tipo === "jugar")
      .map((a) => ({ a, puntos: puntuarJugada(e, j, a) }))
      .sort((x, y) => y.puntos - x.puntos)[0];
    if (respuesta && respuesta.puntos >= 10) {
      return respuesta.a;
    }
    return decidirBloqueo(e, j, e.pendiente.atacante);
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
  const ataque = legales.find((a) => a.tipo === "atacar" && convieneAtacar(e, j, a.uid));
  if (ataque) {
    return ataque;
  }
  return { tipo: "terminar_turno", jugador: j };
}
