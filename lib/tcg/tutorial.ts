// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/**
 * Tutorial guiado de la primera partida contra la IA.
 *
 * mad (2026-12-15) pidió un tutorial para quien juega por primera vez. No es una partida guionizada:
 * es la partida normal con una capa de explicaciones que aparecen CUANDO toca (al ver tu mano, al
 * poder jugar, al recibir el primer ataque…). Cada paso se completa solo al hacer lo que pide, o
 * con «Siguiente» si solo explica algo. Puro: lo prueba `tutorial.test.ts`.
 */
import { accionesLegales, crearPartida, defDe, puedeAtacar } from "./motor";
import type { Reglas } from "./reglas";
import type { CartaEnJuego, DefCarta, Estado } from "./tipos";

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
    texto: "Son tu energía, abajo a la izquierda. Cada carta cuesta el número de su círculo de arriba a la derecha. Cada turno tienes 1 más, y lo que gastas vuelve.",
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
    texto: "Arrastra a tu mesa un VTuber que brille: son los que puedes pagar.",
    foco: "mano",
    cuando: (e) => miTurnoLibre(e) && e.jugadores[0].mesa.length === 0,
    hecho: (e) => e.jugadores[0].mesa.length > 0,
  },
  {
    id: "stats",
    titulo: "Vida, Ataque y Defensa",
    texto: "La barra roja es la Vida: en 0, el VTuber se va al Hiatus. La espada es su Ataque, y el escudo es la Defensa, que se gasta antes que la Vida.",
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
    texto: "Mientras tengas VTubers con marco de metal (los que no atacaron), el rival tiene que pegarles a ellos antes que a tus PV.",
    foco: "mesa",
    cuando: (e) => e.pendiente?.tipo === "respuesta" && e.pendiente.defensor === 0,
    hecho: (e) => !e.pendiente,
  },
  {
    id: "atacar",
    titulo: "Ataca",
    texto: "Arrastra tu VTuber hasta un rival. Los de marco de metal van primero; sin ellos, puedes ir directo a sus PV.",
    foco: "mesa",
    cuando: (e) => miTurnoLibre(e) && e.jugadores[0].mesa.some((v) => puedeAtacar(e, v.uid)),
    hecho: (e) => e.jugadores[0].mesa.some((v) => v.agotado),
  },
  {
    id: "fin",
    titulo: "¡Ya sabes jugar!",
    texto: "Deja al rival en 0 PV y el duelo es tuyo. Las reglas y las palabras clave están en el botón «?».",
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
    // Sin haber atacado aún no se despide: cerrar ese paso cierra el tutorial y faltaría lo principal.
    if (p.id === "fin" && !hechos.has("atacar")) {
      return null;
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

/** La primera partida es corta: pocos PV, y un Viewer más de salida para que casi siempre haya algo que jugar. */
export const REGLAS_TUTORIAL: Readonly<Partial<Reglas>> = Object.freeze({ pvInicial: 12, viewersIniciales: 2 });

/** VTubers distintos en cada mazo de la primera partida: 14 × 3 copias da de sobra para 40 cartas. */
const POR_MAZO = 14;

/**
 * La primera partida: solo VTubers (el tutorial no explica Armas, Escenarios ni Canjes) y empieza quien aprende, con
 * los que más pegan por lo que cuestan; al rival le tocan los que menos aguantan. Entre dos mesas parejas se formaba un
 * muro y una de cada diez partidas pasaba de 60 turnos. Medido contra la IA fácil: mediana de 9 turnos. Necesita 14.
 */
export function partidaDeTutorial(vtubers: DefCarta[], semilla: number): Estado {
  const elegibles = vtubers.filter((v) => v.tipo === "vtuber" && v.rareza !== "legendaria");
  const mazo = (peso: (v: DefCarta) => number) =>
    [...elegibles]
      .sort((a, b) => peso(b) - peso(a))
      .slice(0, POR_MAZO)
      .flatMap((v) => [v.codigo, v.codigo, v.codigo])
      .slice(0, 40);
  const mazos: [string[], string[]] = [mazo((v) => v.ataque - v.coste / 2), mazo((v) => -(v.salud + v.defensa))];
  return asegurarManoJugable(crearPartida({ defs: vtubers, mazos, semilla, primero: 0, reglas: REGLAS_TUTORIAL }).estado);
}

/** Un arrastre que enseñar: la carta y adónde va (`null` = el lado del rival, a sus PV; sin `hasta`, a tu mesa). */
export type Arrastre = { carta: string; hasta?: string | null };

/** El gesto del paso que se está mostrando, con una jugada que de verdad se puede hacer ahora. */
export function arrastreDe(e: Estado, paso: string | undefined): Arrastre | null {
  if (paso !== "jugar" && paso !== "atacar") {
    return null;
  }
  const vtubers = new Set(e.jugadores[0].mano.filter((c) => defDe(e, c.def).tipo === "vtuber").map((c) => c.uid));
  for (const a of accionesLegales(e, 0)) {
    if (a.tipo === "atacar" && paso === "atacar") {
      return { carta: a.uid, hasta: a.objetivo ?? null };
    }
    if (a.tipo === "jugar" && paso === "jugar" && vtubers.has(a.uid)) {
      return { carta: a.uid };
    }
  }
  return null;
}

/** De dónde sale el sobre de la primera partida: uno por cuenta, gane o pierda. */
export const ORIGEN_TUTORIAL = "tutorial:1";

export const CLAVE_TUTORIAL = "tcg-tutorial-visto";
