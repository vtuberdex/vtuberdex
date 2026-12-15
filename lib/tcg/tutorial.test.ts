// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
import { describe, expect, it } from "vitest";

import { aplicarAccion, crearPartida } from "./motor";
import { asegurarManoJugable, avanzarTutorial, PASOS_TUTORIAL, pasoTutorial } from "./tutorial";
import type { Accion, DefCarta, Estado } from "./tipos";

const B: DefCarta = {
  codigo: "B",
  tipo: "vtuber",
  nombre: "B",
  coste: 1,
  rareza: "normal",
  salud: 3,
  ataque: 2,
  defensa: 0,
  facciones: [],
  habilidades: [],
  palabrasClave: [],
  objetivo: "ninguno",
  efectos: [],
  texto: "",
};

function hacer(e: Estado, a: Accion): Estado {
  const r = aplicarAccion(e, a);
  if (r.error) {
    throw new Error(r.error);
  }
  return r.estado;
}

describe("tutorial", () => {
  it("sigue la partida: mano → Viewers → jugar → stats → terminar", () => {
    let e = crearPartida({ defs: [B], mazos: [Array(40).fill("B"), Array(40).fill("B")], semilla: 1, primero: 0, reglas: { copiasMaximas: 99 } }).estado;
    let hechos: ReadonlySet<string> = new Set();
    const ver = () => pasoTutorial(e, hechos)?.id ?? null;

    expect(ver()).toBe("mano");
    e = hacer(hacer(e, { tipo: "aceptar_mano", jugador: 0 }), { tipo: "aceptar_mano", jugador: 1 });
    hechos = avanzarTutorial(e, hechos, "mano");
    expect(ver()).toBe("viewers");
    hechos = new Set([...hechos, "viewers"]); // «Siguiente»
    expect(ver()).toBe("jugar");

    e = hacer(e, { tipo: "jugar", jugador: 0, uid: e.jugadores[0].mano[0].uid });
    hechos = avanzarTutorial(e, hechos, "jugar");
    expect(hechos.has("jugar")).toBe(true);
    expect(ver()).toBe("stats");
    hechos = new Set([...hechos, "stats"]);
    expect(ver()).toBe("terminar");

    e = hacer(e, { tipo: "terminar_turno", jugador: 0 });
    hechos = avanzarTutorial(e, hechos, "terminar");
    expect(hechos.has("terminar")).toBe(true);
  });

  it("un paso que solo explica no se completa solo", () => {
    const viewers = PASOS_TUTORIAL.find((p) => p.id === "viewers");
    expect(viewers?.hecho).toBeUndefined();
  });

  const CARA: DefCarta = { ...B, codigo: "CARA", nombre: "Cara", coste: 4 };
  const partidaCara = () =>
    crearPartida({
      defs: [B, CARA],
      // Las 6 cartas de arriba del mazo son caras; el único VTuber de 1 Viewer queda en el fondo.
      mazos: [["B", ...Array(39).fill("CARA")], Array(40).fill("B")],
      semilla: 3,
      primero: 0,
      reglas: { copiasMaximas: 99 },
    }).estado;

  it("asegura un VTuber de 1 Viewer en la mano inicial", () => {
    let e = partidaCara();
    if (e.jugadores[0].mano.some((c) => c.def === "B")) {
      // Si la baraja lo dejó en la mano, se saca para forzar el caso.
      const j = e.jugadores[0];
      const i = j.mano.findIndex((c) => c.def === "B");
      const k = j.mazo.findIndex((c) => c.def === "CARA");
      [j.mano[i], j.mazo[k]] = [j.mazo[k], j.mano[i]];
    }
    const antes = e.jugadores[0].mano.length + e.jugadores[0].mazo.length;
    e = asegurarManoJugable(e);
    expect(e.jugadores[0].mano.some((c) => c.def === "B")).toBe(true);
    expect(e.jugadores[0].mano.length + e.jugadores[0].mazo.length).toBe(antes);
    expect(new Set([...e.jugadores[0].mano, ...e.jugadores[0].mazo].map((c) => c.uid)).size).toBe(antes);
    expect(asegurarManoJugable(e)).toBe(e);
  });

  it("si no puedes pagar ningún VTuber, el tutorial dice que termines el turno", () => {
    let e = crearPartida({ defs: [CARA], mazos: [Array(40).fill("CARA"), Array(40).fill("CARA")], semilla: 1, primero: 0, reglas: { copiasMaximas: 99 } }).estado;
    e = hacer(hacer(e, { tipo: "aceptar_mano", jugador: 0 }), { tipo: "aceptar_mano", jugador: 1 });
    const hechos = new Set(["mano", "viewers"]);
    expect(pasoTutorial(e, hechos)?.id).toBe("sin_jugada");
    e = hacer(e, { tipo: "terminar_turno", jugador: 0 });
    expect(avanzarTutorial(e, hechos, "sin_jugada").has("sin_jugada")).toBe(true);
  });
});
