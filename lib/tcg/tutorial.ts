// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/**
 * Tutorial guiado de la primera partida contra la IA.
 *
 * mad (2026-12-15) pidió un tutorial para quien juega por primera vez. No es una partida guionizada:
 * es la partida normal con una capa de explicaciones que aparecen CUANDO toca (al ver tu mano, al
 * poder jugar, al recibir el primer ataque…). Cada paso se completa solo al hacer lo que pide, o
 * con «Siguiente» si solo explica algo. Puro: lo prueba `tutorial.test.ts`.
 */
import { puedeAtacar } from "./motor";
import type { Estado } from "./tipos";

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

const miTurnoLibre = (e: Estado) => e.fase === "juego" && e.activo === 0 && !e.pendiente;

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
    texto: "El ojo es tu energía: empiezas con 1 Viewer y ganas uno más cada turno. Cada carta cuesta los Viewers que marca arriba a la derecha.",
    foco: "viewers",
    cuando: miTurnoLibre,
  },
  {
    id: "jugar",
    titulo: "Juega un VTuber",
    texto: "Las cartas que puedes pagar brillan. Arrastra una hacia tu mesa.",
    foco: "mano",
    cuando: (e) => miTurnoLibre(e) && e.jugadores[0].mesa.length === 0,
    hecho: (e) => e.jugadores[0].mesa.length > 0,
  },
  {
    id: "stats",
    titulo: "Salud, Ataque y Defensa",
    texto: "Los tres números de la izquierda. La Defensa es un escudo: el daño la vacía antes de tocar la Salud.",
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
    texto: "Toca uno de tus VTubers con borde dorado para bloquear, o deja pasar el golpe y pierde PV.",
    foco: "mesa",
    cuando: (e) => e.pendiente?.tipo === "bloqueo" && e.pendiente.defensor === 0,
    hecho: (e) => !e.pendiente,
  },
  {
    id: "atacar",
    titulo: "Ataca",
    texto: "Tu VTuber ya puede atacar: arrástralo hacia el lado del rival. Él decide si bloquea.",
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
    if (!["bloquear", "atacar", "stats"].includes(p.id)) {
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

export const CLAVE_TUTORIAL = "tcg-tutorial-visto";
