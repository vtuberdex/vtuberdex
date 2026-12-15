// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
import { describe, expect, it } from "vitest";

import { armarMazo, CARTAS_DE_APOYO, cartaDeFicha, type FichaTcg } from "./cartas";
import { aplicarAccion, crearPartida } from "./motor";
import type { Estado } from "./tipos";
import { CARTA_OCULTA, eventosDe, rotar, textoPara, vistaDe } from "./vista";

function ficha(i: number): FichaTcg {
  return { slug: `v-${i}`, nombre: `V${i}`, dex: i, color: null, imagen: null, facciones: [], stats: null, powerScore: null, premium: null, habilidades: [] };
}

function partida(): Estado {
  const vt = Array.from({ length: 12 }, (_, i) => cartaDeFicha(ficha(i + 1)));
  let x = 7;
  const azar = () => ((x = (x * 16807) % 2147483647) / 2147483647);
  return crearPartida({
    defs: [...vt, ...CARTAS_DE_APOYO],
    mazos: [armarMazo(vt, CARTAS_DE_APOYO, azar), armarMazo(vt, CARTAS_DE_APOYO, azar)],
    semilla: 99,
    primero: 1,
  }).estado;
}

describe("vista de un jugador", () => {
  it("rotar intercambia jugadores y todo lo que nombra a uno", () => {
    const e = partida();
    const r = rotar(e);
    expect(r.jugadores[0].mano.map((c) => c.uid)).toEqual(e.jugadores[1].mano.map((c) => c.uid));
    expect(r.primero).toBe(0);
    expect(r.jugadores[0].mano.every((c) => c.dueno === 0)).toBe(true);
    expect(rotar(r)).toEqual(e);
  });

  it("oculta la mano del rival, los dos mazos y la semilla", () => {
    const e = partida();
    for (const j of [0, 1] as const) {
      const v = vistaDe(e, j);
      expect(v.jugadores[1].mano.every((c) => c.def === CARTA_OCULTA)).toBe(true);
      expect(v.jugadores[0].mano.some((c) => c.def === CARTA_OCULTA)).toBe(false);
      expect(v.jugadores[0].mazo.every((c) => c.def === CARTA_OCULTA)).toBe(true);
      expect(v.jugadores[1].mazo.length).toBe(e.jugadores[j === 0 ? 1 : 0].mazo.length);
      expect(v.semilla).toBe(0);
      expect(v.defs[CARTA_OCULTA]).toBeTruthy();
    }
    // La original no se toca.
    expect(e.jugadores[1].mano.some((c) => c.def === CARTA_OCULTA)).toBe(false);
  });

  it("los textos dicen «Tú» a cada uno según su lado", () => {
    const e = partida();
    const r = aplicarAccion(e, { tipo: "rendirse", jugador: 1 });
    const fin = r.estado.motivoFin ?? "";
    expect(textoPara(fin)).toBe("Rendición: Rival.");
    expect(textoPara(rotar(r.estado).motivoFin ?? "")).toBe("Rendición: Tú.");
    const [ev] = eventosDe(
      r.eventos.filter((x) => x.tipo === "fin"),
      1,
    );
    expect(ev).toMatchObject({ tipo: "fin", ganador: 1 });
    expect(textoPara("{PV0}")).toBe("Tus PV llegaron a 0.");
  });
});
