// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/**
 * Guía de la partida: qué puede hacer el jugador AHORA, en una frase.
 *
 * mad (2026-12-15): «las alertas deben ser más obvias, o el usuario no va a saber cómo jugar».
 * La mesa ya marca con brillo lo jugable, pero un jugador nuevo no sabe qué significa el brillo.
 * Esto traduce el estado a la siguiente acción posible, en el orden en que conviene hacerlas
 * (jugar → atacar → habilidad → terminar), y la vista la muestra siempre en tu turno.
 * Puro: lo prueba `guia.test.ts` sin DOM.
 */
import { accionesLegales, ataqueEfectivo, bloqueantes, buscarEnMesa, defDe, eleccionActual, hayElecciones } from "./motor";
import { textoPara } from "./vista";
import type { Estado, JugadorId } from "./tipos";

export type Paso =
  | { tipo: "mulligan"; texto: string }
  | { tipo: "jugar"; texto: string; n: number }
  | { tipo: "atacar"; texto: string; n: number }
  | { tipo: "habilidad"; texto: string }
  | { tipo: "terminar"; texto: string }
  | { tipo: "responder"; texto: string; dano: number; blanco: string | null }
  | { tipo: "elegir"; texto: string }
  | { tipo: "esperar"; texto: string }
  | { tipo: "fin"; texto: string };

export function siguientePaso(e: Estado, j: JugadorId = 0): Paso {
  if (e.fase === "fin") {
    return { tipo: "fin", texto: "La partida terminó." };
  }
  if (e.fase === "mulligan") {
    return e.jugadores[j].manoAceptada
      ? { tipo: "esperar", texto: "Esperando a que tu rival elija su mano." }
      : { tipo: "mulligan", texto: "Mira tu mano: acéptala o cámbiala por una nueva con una carta menos." };
  }
  if (hayElecciones(e)) {
    const el = eleccionActual(e);
    return el && el.jugador === j
      ? { tipo: "elegir", texto: `${el.texto ?? "Elige"}.` }
      : { tipo: "esperar", texto: "Tu rival está eligiendo." };
  }
  if (e.pendiente?.tipo === "respuesta") {
    if (e.pendiente.defensor !== j) {
      return { tipo: "esperar", texto: "Tu rival puede responder a tu ataque con una carta Clipped." };
    }
    const at = buscarEnMesa(e, e.pendiente.atacante);
    const dano = at ? ataqueEfectivo(e, at.v.uid) : 0;
    const nombre = at ? defDe(e, at.v.def).nombre : "Un VTuber";
    const ob = e.pendiente.objetivo ? buscarEnMesa(e, e.pendiente.objetivo) : null;
    const blanco = ob ? defDe(e, ob.v.def).nombre : null;
    return {
      tipo: "responder",
      dano,
      blanco,
      texto: `${nombre} ataca ${blanco ? `a tu ${blanco}` : "a tus PV"} con ${dano}. Puedes responder con una carta Clipped o dejarlo pasar.`,
    };
  }
  if (e.activo !== j) {
    return { tipo: "esperar", texto: "Turno del rival: mira lo que juega." };
  }
  const legales = accionesLegales(e, j);
  const jugar = new Set(legales.filter((a) => a.tipo === "jugar").map((a) => (a.tipo === "jugar" ? a.uid : "")));
  if (jugar.size) {
    return {
      tipo: "jugar",
      n: jugar.size,
      texto: "Arrastra a tu mesa una carta que brilla",
    };
  }
  const atacar = new Set(legales.flatMap((a) => (a.tipo === "atacar" ? [a.uid] : []))).size;
  if (atacar) {
    const r = j === 0 ? 1 : 0;
    const muro = bloqueantes(e, r).length > 0;
    const hayCartas = e.jugadores[r].mesa.length > 0;
    return {
      tipo: "atacar",
      n: atacar,
      texto: muro
        ? "Arrastra un VTuber que brilla sobre un VTuber rival con marco de metal: hay que vencerlos antes de ir a sus PV"
        : hayCartas
          ? "Arrastra un VTuber que brilla: suéltalo sobre una carta rival o en su lado para ir a sus PV"
          : "Arrastra un VTuber que brilla hacia el lado del rival: atacas a sus PV",
    };
  }
  if (legales.some((a) => a.tipo === "habilidad")) {
    return { tipo: "habilidad", texto: "Toca un VTuber con brillo lila para usar su habilidad." };
  }
  const jug = e.jugadores[j];
  if (jug.mano.length && jug.mano.every((c) => defDe(e, c.def).coste > jug.viewers)) {
    return {
      tipo: "terminar",
      texto: `Con ${jug.viewers} ${jug.viewers === 1 ? "Viewer" : "Viewers"} no pagas ninguna carta: pulsa «Terminar turno» y tendrás más.`,
    };
  }
  return { tipo: "terminar", texto: "Ya no te quedan jugadas: pulsa «Terminar turno»." };
}

/** Lo último que hizo el rival, en palabras («Rival: juega Sorel (3).»), para el indicador de turno. */
export function ultimaJugadaRival(e: Estado): string | null {
  for (let i = e.registro.length - 1; i >= 0 && i >= e.registro.length - 4; i--) {
    const linea = e.registro[i];
    if (linea.startsWith("Turno ")) {
      return null;
    }
    if (linea.includes("{J1}") || !linea.includes("{J")) {
      return textoPara(linea);
    }
  }
  return null;
}
