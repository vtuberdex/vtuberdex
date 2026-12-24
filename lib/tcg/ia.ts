// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/**
 * IA básica del rival: elige UNA acción legal cada vez (la vista la llama en bucle con pausas
 * para que se vea jugar). Heurística codiciosa, sin búsqueda: suficiente para una partida de
 * práctica. Solo lee el estado público y su propia mano; no mira la mano ni el mazo del jugador.
 */
import {
  accionesLegales,
  aliadosDeFaccion,
  ataqueEfectivo,
  buscarEnMesa,
  defDe,
  habilidadesDe,
  hayElecciones,
  respuestaPorDefecto,
  rival,
} from "./motor";
import { tiene, valorClave } from "./palabras-clave";
import { pvMaximo } from "./reglas";
import type { Accion, Alcance, DefCarta, Efecto, Estado, JugadorId, VtuberEnMesa } from "./tipos";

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
    case "arma": {
      if (!objetivo) {
        return -1;
      }
      // Bonus (el Ataque pesa doble), efectos al equiparla y habilidades que suma a quien la porta.
      const efectos = def.efectos.reduce((t, ef) => t + valorEfecto(e, j, ef, objetivo, objetivo), 0);
      return 12 + ataqueEfectivo(e, objetivo.uid) + def.ataque * 2 + def.defensa + def.salud + def.habilidades.length * 3 + efectos;
    }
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
    total += objetivo ? (objetivo.salud < defDe(e, objetivo.def).salud ? 8 : -5) : jug.pv <= pvMaximo(e.reglas, j) - n ? 9 : -5;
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
        total += jug.pv <= pvMaximo(e.reglas, j) - ef.n ? 9 : -5;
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
        total += valorEfecto(e, j, ef, objetivo, null);
    }
  }
  return total;
}

/** VTubers rivales a los que llegaría un efecto (para saber si vale la pena jugarlo). */
function rivalesAlcanzados(e: Estado, j: JugadorId, alcance: Alcance, objetivo: VtuberEnMesa | undefined): VtuberEnMesa[] {
  const rivales = e.jugadores[rival(j)].mesa;
  if (alcance === "objetivo") {
    return objetivo && rivales.includes(objetivo) ? [objetivo] : [];
  }
  if (alcance === "todos_rivales") {
    return rivales;
  }
  if (alcance === "rival_aleatorio" || alcance === "rival_mas_fuerte" || alcance === "rival_elegido") {
    return [...rivales].sort((a, b) => ataqueEfectivo(e, b.uid) - ataqueEfectivo(e, a.uid)).slice(0, 1);
  }
  return [];
}

/**
 * Cuánto vale un efecto del catálogo ampliado ahora mismo (negativo = no jugarlo todavía). Sirve
 * para Canjes y para decidir si activar una habilidad «1 vez por turno». `fuente` = el VTuber que
 * la usa (null en Canjes).
 */
export function valorEfecto(
  e: Estado,
  j: JugadorId,
  ef: Efecto,
  objetivo: VtuberEnMesa | undefined,
  fuente: VtuberEnMesa | null,
): number {
  const jug = e.jugadores[j];
  const r = e.jugadores[rival(j)];
  const amenaza = (v: VtuberEnMesa) => ataqueEfectivo(e, v.uid) * 2 + aguante(v) + defDe(e, v.def).coste;
  const sobreRivales = (alcance: Alcance, porCada: (v: VtuberEnMesa) => number) => {
    const lista = rivalesAlcanzados(e, j, alcance, objetivo);
    return lista.length ? lista.reduce((t, v) => t + porCada(v), 0) : -6;
  };
  switch (ef.tipo) {
    case "descartar":
      return jug.mano.length > 5 ? 1 : -4;
    case "descartar_rival":
      return r.mano.length ? 4 + ef.n * 2 : -4;
    case "mirar_mano":
      return r.mano.length ? 1 : 0;
    case "buscar":
      return jug.mazo.some((c) => defDe(e, c.def).tipo === ef.tipoCarta) ? 9 : -6;
    case "mirar_tope":
    case "reordenar_tope":
      return 2;
    case "filtrar":
      return jug.mano.length <= 6 ? 5 : 1;
    case "moler":
      return ef.lado === "rival" ? (r.mazo.length <= ef.n + 3 ? 15 : 3) : jug.mazo.length > 20 ? 1 : -8;
    case "reciclar":
      return jug.hiatus.length ? (ef.destino === "mano" ? 6 : jug.mazo.length < 15 ? 5 : 1) : -5;
    case "invocar": {
      const zona = ef.origen === "mano" ? jug.mano : ef.origen === "mazo" ? jug.mazo : jug.hiatus;
      const hay = zona.some((c) => {
        const d = defDe(e, c.def);
        return d.tipo === "vtuber" && d.coste <= ef.n;
      });
      return hay && jug.mesa.length < e.reglas.mesaMaxima ? 10 + ef.n * 2 : -8;
    }
    case "token":
      return jug.mesa.length < e.reglas.mesaMaxima ? 5 * Math.min(ef.n, e.reglas.mesaMaxima - jug.mesa.length) : -8;
    case "enviar_al_hiatus":
    case "desterrar":
      return sobreRivales(ef.alcance, (v) => 10 + amenaza(v));
    case "devolver":
      return sobreRivales(ef.alcance, (v) => 6 + defDe(e, v.def).coste * 2);
    case "girar":
      return sobreRivales(ef.alcance, (v) => (v.agotado ? 0 : 4));
    case "preparar":
      return fuente && fuente.agotado ? 6 : jug.mesa.some((v) => v.agotado) ? 4 : -4;
    case "tomar_prestado":
    case "robar_control": {
      const v = r.mesa.filter((x) => defDe(e, x.def).coste <= ef.n).sort((a, b) => amenaza(b) - amenaza(a))[0];
      if (!v || jug.mesa.length >= e.reglas.mesaMaxima) {
        return -8;
      }
      return ef.tipo === "robar_control" ? 14 + amenaza(v) : 6 + ataqueEfectivo(e, v.uid) * 2;
    }
    case "desterrar_hiatus":
      return r.hiatus.length ? 2 : -3;
    case "transformar":
      return 6;
    case "bajar_ataque":
      return sobreRivales(ef.alcance, (v) => (ataqueEfectivo(e, v.uid) <= ef.n ? 12 + amenaza(v) : 3 + ef.n));
    case "bajar_ataque_faccion": {
      const n = fuente ? 1 + aliadosDeFaccion(e, j, fuente.uid).length : 0;
      return n ? sobreRivales(ef.alcance, (v) => (ataqueEfectivo(e, v.uid) <= n ? 12 + amenaza(v) : 3 + n)) : -6;
    }
    case "bajar_defensa":
      return sobreRivales(ef.alcance, (v) => Math.min(v.defensa, ef.n) * 2);
    case "curar":
      return jug.mesa.some((v) => v.salud < defDe(e, v.def).salud) ? 5 : -3;
    case "viewers_permanentes":
      return 8;
    case "descuento":
      return jug.mano.some((c) => defDe(e, c.def).coste > jug.viewers && defDe(e, c.def).coste <= jug.viewers + ef.n) ? 6 : -3;
    case "impuesto":
    case "drenar":
      return 3 + ef.n * 2;
    case "anular":
      return r.mano.length >= 2 ? 5 : 1;
    case "restringir":
      return ef.que === "atacar" ? (r.mesa.some((v) => ataqueEfectivo(e, v.uid) > 0) ? 8 : -2) : 3;
    case "sellar":
    case "paralizar":
      return sobreRivales(ef.alcance, (v) => (v.agotado ? 3 : 6) + ataqueEfectivo(e, v.uid));
    case "cegar":
      return 3;
    case "sacrificar": {
      const otros = jug.mesa.filter((v) => v.uid !== fuente?.uid);
      return otros.length >= 2 ? -3 : -12;
    }
    case "copiar":
      return 5;
    case "pagar_viewers":
      // Los Viewers que paga dejan de servir para jugar cartas este turno; sin ellos, no pasa nada.
      return jug.viewers >= ef.n ? -2 * ef.n : -12;
    case "otorgar_clave":
      // Dar Guardia, Arrollar o ataque doble a quien ya está en mesa: vale si hay a quién.
      return fuente || jug.mesa.length ? 4 : -4;
    case "defensa_temporal":
      return jug.mesa.length ? 2 + ef.n : -4;
    case "invocar_de_mano_rival": {
      const hay = r.mano.some((c) => {
        const d = defDe(e, c.def);
        return d.tipo === "vtuber" && d.coste <= ef.n;
      });
      return hay && jug.mesa.length < e.reglas.mesaMaxima ? 12 + ef.n * 2 : 2;
    }
    case "aura_defensa":
    case "aura_salud":
      return jug.mesa.length ? 2 + ef.n * 2 : 1;
    case "contra_efecto":
      return 0;
    case "redirigir_ataque":
      // Solo sirve con un ataque rival en curso y otro VTuber propio que lo reciba.
      return jug.mesa.length > 1 ? 3 : -2;
    case "rescatar_desterrada":
      return jug.desterradas?.length ? (ef.destino === "mano" ? 6 : 3) : -4;
    case "tope_rival_boca_abajo":
      return r.mazo.length && jug.mesa.length < e.reglas.mesaMaxima ? 5 + (r.mazo.length <= 5 ? 4 : 0) : -6;
    default:
      return 1;
  }
}

/** ¿Vale la pena activar ahora esta habilidad «1 vez por turno»? (la IA no activa las que restan). */
function vale(e: Estado, j: JugadorId, a: Extract<Accion, { tipo: "habilidad" }>): boolean {
  const v = buscarEnMesa(e, a.uid)?.v;
  const h = v ? habilidadesDe(e, v)[a.indice] : undefined;
  if (!v || !h) {
    return false;
  }
  const basicos = new Set(["robar", "danar_jugador", "curar_jugador", "danar", "ataque_temporal", "ataque", "defensa", "salud", "viewers", "destruir", "recuperar_del_hiatus", "aura_ataque"]);
  const total = h.efectos.reduce((t, ef) => t + (basicos.has(ef.tipo) ? 2 : valorEfecto(e, j, ef, undefined, v)), 0);
  return total > 0;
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
  if (hayElecciones(e)) {
    // Elige con la regla fija de antes (la carta de mayor Coste que puede pagar, etc.).
    const eleccion = respuestaPorDefecto(e);
    return eleccion && eleccion.jugador === j ? eleccion : null;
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
  const habilidad = legales.find(
    (a): a is Extract<Accion, { tipo: "habilidad" }> => a.tipo === "habilidad" && vale(e, j, a),
  );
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
