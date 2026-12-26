// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
import { describe, expect, it } from "vitest";

import { armarMazo, CARTAS_DE_APOYO, cartaDeFicha, type FichaTcg } from "./cartas";
import { aplicarAccion, crearPartida } from "./motor";
import type { Estado } from "./tipos";
import { CARTA_OCULTA, defParaDibujar, eventosDe, rotar, textoPara, vistaDe } from "./vista";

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

  it("los números de carta no delatan qué carta es (se numeran DESPUÉS de barajar)", () => {
    const e = partida();
    // Antes: `c<n>` = posición en la lista del mazo, y la lista la conoce el navegador de su dueño.
    const vt = Array.from({ length: 12 }, (_, i) => cartaDeFicha(ficha(i + 1)));
    let x = 7;
    const azar = () => ((x = (x * 16807) % 2147483647) / 2147483647);
    const lista = armarMazo(vt, CARTAS_DE_APOYO, azar);
    const todas = [...e.jugadores[0].mano, ...e.jugadores[0].mazo];
    const numeros = todas.map((c) => Number(c.uid.slice(1))).sort((a, b) => a - b);
    const aciertos = todas.filter((c) => lista[Number(c.uid.slice(1)) - numeros[0]] === c.def).length;
    expect(aciertos).toBeLessThan(todas.length / 2);
    expect(new Set([...todas, ...e.jugadores[1].mano, ...e.jugadores[1].mazo].map((c) => c.uid)).size).toBe(80);
  });

  it("al volver a barajar, las cartas que ya viste pierden su número", () => {
    const e = partida();
    const vistas = e.jugadores[1].mano.map((c) => c.uid);
    const r = aplicarAccion(e, { tipo: "mulligan", jugador: 1 }).estado;
    const ahora = [...r.jugadores[1].mano, ...r.jugadores[1].mazo].map((c) => c.uid);
    expect(ahora).toHaveLength(40);
    expect(ahora.filter((u) => vistas.includes(u))).toEqual([]);
  });

  it("solo viajan las definiciones de las cartas a la vista, y los mazos sin número real", () => {
    const e = partida();
    const v = vistaDe(e, 0);
    const mias = new Set(e.jugadores[0].mano.map((c) => c.def));
    expect(new Set(Object.keys(v.defs))).toEqual(new Set([...mias, CARTA_OCULTA]));
    const reales = new Set(e.jugadores.flatMap((p) => p.mazo.map((c) => c.uid)));
    expect([...v.jugadores[0].mazo, ...v.jugadores[1].mazo].some((c) => reales.has(c.uid))).toBe(false);
  });

  it("la insignia del rival no se sabe hasta que esa carta está a la vista", () => {
    const e = partida();
    const oculta = e.jugadores[1].mazo.find((c) => c.def.startsWith("VTD-") && !e.jugadores[0].mano.some((m) => m.def === c.def));
    e.jugadores[1].insignia = oculta?.def;
    e.jugadores[0].insignia = e.jugadores[0].mazo[0].def;
    const v = vistaDe(e, 0);
    expect(v.jugadores[1].insignia).toBeUndefined();
    expect(v.jugadores[0].insignia).toBe(e.jugadores[0].insignia);
  });

  it("de las mejoradas del rival solo se saben las que están a la vista; las tuyas, todas", () => {
    const e = partida();
    const [jugada, oculta] = [...new Set(e.jugadores[1].mazo.map((c) => c.def))].filter((d) => !e.jugadores[0].mano.some((m) => m.def === d));
    e.jugadores[1].mejoradas = [jugada, oculta];
    e.jugadores[0].mejoradas = [e.jugadores[0].mazo[0].def];
    expect(vistaDe(e, 0).jugadores[1].mejoradas).toBeUndefined();
    const i = e.jugadores[1].mazo.findIndex((c) => c.def === jugada);
    e.jugadores[1].hiatus.push(...e.jugadores[1].mazo.splice(i, 1));
    const v = vistaDe(e, 0);
    expect(v.jugadores[1].mejoradas).toEqual([jugada]);
    expect(v.jugadores[0].mejoradas).toEqual(e.jugadores[0].mejoradas);
    expect([defParaDibujar(v, jugada, 1).mejorada, defParaDibujar(v, jugada, 0).mejorada]).toEqual([true, undefined]);
  });

  it("que yo lleve o haya mejorado la misma carta no dice nada de la del rival, ni de su insignia", () => {
    const e = partida();
    const todas = [...new Set([...e.jugadores[0].mano, ...e.jugadores[0].mazo].map((c) => c.def))];
    e.jugadores[0].mejoradas = todas;
    e.jugadores[1].mejoradas = todas;
    e.jugadores[1].insignia = e.jugadores[0].mano[0].def;
    const v = vistaDe(e, 0);
    expect([v.jugadores[1].mejoradas, v.jugadores[1].insignia]).toEqual([undefined, undefined]);
    // Una carta suya en mi Hiatus (o en mi mesa) sigue siendo suya; una mía en el suyo, mía.
    const [suya] = e.jugadores[1].mazo.splice(0, 1);
    e.jugadores[0].hiatus.push(suya);
    e.jugadores[1].hiatus.push({ ...e.jugadores[0].mano[0], uid: "x" });
    expect(vistaDe(e, 0).jugadores[1].mejoradas).toEqual([suya.def].filter((d) => todas.includes(d)));
  });

  it("tampoco una mía desterrada, desde ninguno de los dos lados", () => {
    for (const yo of [0, 1] as const) {
      const e = partida();
      const mia = e.jugadores[yo].mano.pop()!;
      e.jugadores[yo].desterradas = [mia];
      const rival = e.jugadores[1 - yo];
      rival.mejoradas = [mia.def];
      rival.insignia = mia.def;
      const v = vistaDe(e, yo);
      expect(v.jugadores[0].desterradas?.[0].dueno).toBe(0);
      expect([v.jugadores[1].mejoradas, v.jugadores[1].insignia]).toEqual([undefined, undefined]);
    }
  });
});
