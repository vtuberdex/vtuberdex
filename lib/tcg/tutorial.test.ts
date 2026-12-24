// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
import { describe, expect, it } from "vitest";

import { decidirAccion } from "./ia";
import { aplicarAccion, crearPartida, defDe } from "./motor";
import { decidirConNivel } from "./niveles-ia";
import { arrastreDe, asegurarManoJugable, avanzarTutorial, partidaDeTutorial, PASOS_TUTORIAL, pasoTutorial } from "./tutorial";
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

  it("no se despide hasta que atacaste", () => {
    const e = crearPartida({ defs: [B], mazos: [Array(40).fill("B"), Array(40).fill("B")], semilla: 1, primero: 0, reglas: { copiasMaximas: 99 } }).estado;
    const jugando: Estado = { ...e, fase: "juego", pendiente: null, activo: 1 };
    const hechos = new Set(PASOS_TUTORIAL.map((p) => p.id).filter((id) => id !== "atacar" && id !== "fin"));
    expect(pasoTutorial(jugando, hechos)).toBeNull();
    expect(pasoTutorial(jugando, new Set([...hechos, "atacar"]))?.id).toBe("fin");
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

  // 24 VTubers de fuerza parecida a la de verdad, más una Legendaria que no debe salir.
  const FICHAS: DefCarta[] = Array.from({ length: 24 }, (_, i) => ({ ...B, codigo: `V${i}`, nombre: `V${i}`, coste: 1 + (i % 5), ataque: 1 + (i % 4), salud: 2 + (i % 4), defensa: i % 3 }));
  const LEGENDARIA: DefCarta = { ...B, codigo: "L", nombre: "L", rareza: "legendaria", ataque: 9 };

  it("la primera partida empieza con algo que jugar y sin Legendarias", () => {
    for (let semilla = 1; semilla < 30; semilla++) {
      const e = partidaDeTutorial([...FICHAS, LEGENDARIA], semilla);
      const { mano, mazo } = e.jugadores[0];
      expect(e.activo).toBe(0);
      expect(mano.some((c) => defDe(e, c.def).coste <= e.reglas.viewersIniciales)).toBe(true);
      expect([...mano, ...mazo].some((c) => c.def === "L")).toBe(false);
    }
  });

  it("la mano enseña un arrastre que se puede hacer: primero a la mesa, luego contra el rival", () => {
    let e = partidaDeTutorial(FICHAS, 7);
    expect(arrastreDe(e, "jugar")).toBeNull();
    const vistos = { jugar: 0, atacar: 0 };
    for (let i = 0; i < 400 && e.fase !== "fin"; i++) {
      for (const paso of ["jugar", "atacar"] as const) {
        const a = arrastreDe(e, paso);
        if (a) {
          vistos[paso] += 1;
          const accion: Accion = paso === "jugar" ? { tipo: "jugar", jugador: 0, uid: a.carta } : { tipo: "atacar", jugador: 0, uid: a.carta, ...(a.hasta ? { objetivo: a.hasta } : {}) };
          expect(aplicarAccion(e, accion).error).toBeUndefined();
        }
      }
      expect(arrastreDe(e, "viewers")).toBeNull();
      e = hacer(e, (decidirAccion(e, 0) ?? decidirConNivel(e, 1, "facil", () => 0.9)) as Accion);
    }
    expect(e.fase).toBe("fin");
    expect(vistos.jugar).toBeGreaterThan(0);
    expect(vistos.atacar).toBeGreaterThan(0);
  });
});
