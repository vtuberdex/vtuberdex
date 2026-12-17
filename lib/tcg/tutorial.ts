// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/**
 * Tutorial guiado de la primera partida contra la IA.
 *
 * mad (2026-12-15) pidió un tutorial para quien juega por primera vez. No es una partida guionizada:
 * es la partida normal con una capa de explicaciones que aparecen CUANDO toca (al ver tu mano, al
 * poder jugar, al recibir el primer ataque…). Cada paso se completa solo al hacer lo que pide, o
 * con «Siguiente» si solo explica algo. Puro: lo prueba `tutorial.test.ts`.
 */
import { defDe, puedeAtacar } from "./motor";
import type { CartaEnJuego, Estado } from "./tipos";

/** A qué parte del HUD apunta el foco (las de la mesa 3D ya brillan solas). */
export type FocoTutorial = "mano" | "viewers" | "boton" | "mesa" | null;

export type PasoTutorial = {
  id: string;
  titulo: string;
  texto: string;
  foco: FocoTutorial;
  /** Se muestra cuando esto es cierto. */
  cuando: (e: Estado) => boolean;
  /** Se completa solo cuando esto es cierto; sin `hecho`, se completa con «Siguiente». */
  hecho?: (e: Estado) => boolean;
};

const miTurnoLibre = (e: Estado) => e.fase === "juego" && e.activo === 0 && !e.pendiente && !e.elecciones?.length;

/** ¿Hay en tu mano un VTuber que puedas pagar con los Viewers que tienes? */
const puedesPagarUnVtuber = (e: Estado) => {
  const j = e.jugadores[0];
  return j.mano.some((c) => {
    const d = defDe(e, c.def);
    return d.tipo === "vtuber" && d.coste <= j.viewers;
  });
};

export const PASOS_TUTORIAL: PasoTutorial[] = [
  {
    id: "mano",
    titulo: "Tu mano",
    texto: "Estas son tus cartas. Mantén pulsada cualquiera (o pasa el ratón) para leerla en grande. Si te gusta, acepta la mano.",
    foco: "mano",
    cuando: (e) => e.fase === "mulligan" && !e.jugadores[0].manoAceptada,
    hecho: (e) => e.jugadores[0].manoAceptada,
  },
  {
    id: "viewers",
    titulo: "Viewers",
    texto: "Tu contador de Viewers (abajo a la izquierda) es tu energía para jugar cartas: empiezas con 1 y cada turno sube 1. El número del círculo de arriba a la derecha de cada carta es lo que cuesta. Lo que gastas vuelve en tu próximo turno.",
    foco: "viewers",
    cuando: miTurnoLibre,
  },
  {
    id: "sin_jugada",
    titulo: "No te alcanza",
    texto: "Ningún VTuber de tu mano cuesta tan poco como tus Viewers. No pasa nada: pulsa «Terminar turno» y en tu próximo turno tendrás 1 Viewer más.",
    foco: "boton",
    cuando: (e) => miTurnoLibre(e) && e.jugadores[0].mesa.length === 0 && !puedesPagarUnVtuber(e),
    hecho: (e) => e.activo === 1,
  },
  {
    id: "jugar",
    titulo: "Juega un VTuber",
    texto: "Las cartas que puedes pagar con tus Viewers brillan. Arrastra un VTuber hacia tu mesa: el contador baja lo que cuesta.",
    foco: "mano",
    cuando: (e) => miTurnoLibre(e) && e.jugadores[0].mesa.length === 0,
    hecho: (e) => e.jugadores[0].mesa.length > 0,
  },
  {
    id: "stats",
    titulo: "Vida, Ataque y Defensa",
    texto: "En la mesa, la barra roja con el corazón es la VIDA del VTuber: si llega a 0, se va al Hiatus. La espada es su Ataque y el escudo su Defensa, que se gasta antes que la Vida.",
    foco: "mesa",
    cuando: (e) => e.jugadores[0].mesa.length > 0,
  },
  {
    id: "terminar",
    titulo: "Termina tu turno",
    texto: "Un VTuber recién jugado no ataca hasta tu próximo turno. Cuando no te queden jugadas, pulsa «Terminar turno».",
    foco: "boton",
    cuando: (e) => miTurnoLibre(e) && e.jugadores[0].mesa.length > 0,
    hecho: (e) => e.activo === 1,
  },
  {
    id: "bloquear",
    titulo: "¡Te atacan!",
    texto: "Quien ataca elige el blanco. Mientras tengas VTubers con marco de metal (los que no atacaron), el rival tiene que pegarles a ellos antes que a tus PV. Con una carta Clipped puedes responder antes del golpe.",
    foco: "mesa",
    cuando: (e) => e.pendiente?.tipo === "respuesta" && e.pendiente.defensor === 0,
    hecho: (e) => !e.pendiente,
  },
  {
    id: "atacar",
    titulo: "Ataca",
    texto: "Arrastra tu VTuber y suéltalo sobre un VTuber rival: pelean y los dos se golpean. Los del marco de metal (cartas reforzadas) protegen a su dueño: hay que vencerlos primero. Sin ellos, puedes soltarlo en su lado para ir directo a sus PV.",
    foco: "mesa",
    cuando: (e) => miTurnoLibre(e) && e.jugadores[0].mesa.some((v) => puedeAtacar(e, v.uid)),
    hecho: (e) => e.jugadores[0].mesa.some((v) => v.agotado),
  },
  {
    id: "fin",
    titulo: "¡Ya sabes jugar!",
    texto: "Gana quien deje al rival en 0 PV. Las reglas y las palabras clave están en el botón «?».",
    foco: null,
    cuando: (e) => e.fase === "juego",
  },
];

/** El paso que toca mostrar ahora (o null si no hay ninguno pendiente que aplique). */
export function pasoTutorial(e: Estado, hechos: ReadonlySet<string>): PasoTutorial | null {
  for (const p of PASOS_TUTORIAL) {
    if (hechos.has(p.id)) {
      continue;
    }
    if (p.cuando(e)) {
      return p;
    }
    // Los pasos van en orden: uno que aún no aplica bloquea a los siguientes, salvo el ataque
    // rival (que llega cuando quiere) y el de atacar (que puede adelantarse).
    if (!["bloquear", "atacar", "stats", "sin_jugada"].includes(p.id)) {
      return null;
    }
  }
  return null;
}

/**
 * Marca como hecho el paso que se estaba mostrando si la jugada ya lo cumplió (p. ej. «Juega un
 * VTuber» en cuanto hay uno en tu mesa). Devuelve el mismo conjunto si no cambia nada.
 */
export function avanzarTutorial(e: Estado, hechos: ReadonlySet<string>, mostrado: string | null): ReadonlySet<string> {
  const p = PASOS_TUTORIAL.find((x) => x.id === mostrado);
  if (!p || hechos.has(p.id) || !p.hecho?.(e)) {
    return hechos;
  }
  return new Set([...hechos, p.id]);
}

/**
 * En el tutorial la mano inicial debe traer un VTuber que se pague con los Viewers del primer
 * turno (mad: «no siempre partes con cartas que permitan 1 viewer, entonces no se sabe cómo
 * continuar»). Si no lo trae, cambia la carta más cara de la mano por el VTuber más barato del
 * mazo. Devuelve el mismo estado si no hace falta cambiar nada.
 */
export function asegurarManoJugable(e: Estado): Estado {
  const jug = e.jugadores[0];
  if (e.fase !== "mulligan" || jug.manoAceptada || !jug.mano.length) {
    return e;
  }
  const coste = (c: CartaEnJuego) => defDe(e, c.def).coste;
  const esVtuber = (c: CartaEnJuego) => defDe(e, c.def).tipo === "vtuber";
  const tope = e.reglas.viewersIniciales;
  if (jug.mano.some((c) => esVtuber(c) && coste(c) <= tope)) {
    return e;
  }
  const candidatos = jug.mazo.filter(esVtuber).sort((a, b) => coste(a) - coste(b));
  const entra = candidatos[0];
  if (!entra || coste(entra) > tope) {
    return e;
  }
  const sale = [...jug.mano].sort((a, b) => coste(b) - coste(a))[0];
  const copia = structuredClone(e) as Estado;
  const j0 = copia.jugadores[0];
  j0.mano = j0.mano.map((c) => (c.uid === sale.uid ? { ...entra } : c));
  j0.mazo = j0.mazo.map((c) => (c.uid === entra.uid ? { ...sale } : c));
  return copia;
}

export const CLAVE_TUTORIAL = "tcg-tutorial-visto";
