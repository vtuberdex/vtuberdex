// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
import { describe, expect, it } from "vitest";

import { armarMazo, CARTAS_DE_APOYO, cartaDeFicha, type FichaTcg } from "./cartas";
import { aplicarAccion, crearPartida } from "./motor";
import type { Estado, VtuberEnMesa } from "./tipos";
import { CARTA_OCULTA, defParaDibujar, eventosDe, rotar, textoPara, vistaDe } from "./vista";

function ficha(i: number): FichaTcg {
  return { slug: `v-${i}`, nombre: `V${i}`, dex: i, color: null, imagen: null, facciones: [], stats: null, powerScore: null, premium: null, habilidades: [] };
}

function partida(mejoradas = [false, false]): Estado {
  const vt = Array.from({ length: 12 }, (_, i) => cartaDeFicha(ficha(i + 1)));
  let x = 7;
  const azar = () => ((x = (x * 16807) % 2147483647) / 2147483647);
  return crearPartida({
    defs: [...vt, ...CARTAS_DE_APOYO],
    mazos: [armarMazo(vt, CARTAS_DE_APOYO, azar), armarMazo(vt, CARTAS_DE_APOYO, azar)],
    mejoradas: mejoradas.map((si) => (si ? [...vt, ...CARTAS_DE_APOYO].map((d) => d.codigo) : undefined)) as [string[] | undefined, string[] | undefined],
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

  it("la insignia del rival tampoco se deduce de que yo lleve la misma carta, ni siquiera desterrada", () => {
    for (const yo of [0, 1] as const) {
      const e = partida();
      const mia = e.jugadores[yo].mano.pop()!;
      e.jugadores[yo].desterradas = [mia];
      e.jugadores[1 - yo].insignia = mia.def;
      e.jugadores[1 - yo].hiatus.push({ ...e.jugadores[yo].mano[0], uid: "x" });
      const v = vistaDe(e, yo);
      expect([v.jugadores[0].desterradas?.[0].dueno, v.jugadores[1].insignia]).toEqual([0, undefined]);
      e.jugadores[1 - yo].insignia = e.jugadores[1 - yo].mazo[0].def;
      e.jugadores[yo].hiatus.push(...e.jugadores[1 - yo].mazo.splice(0, 1));
      expect(vistaDe(e, yo).jugadores[1].insignia).toBe(e.jugadores[1 - yo].insignia);
    }
  });

  describe("cartas mejoradas", () => {
    /** Los dos llevan el mismo mazo y mejoraron todas sus cartas, salvo lo que se pida. */
    const con = (mejoradas: [boolean, boolean]) => partida(mejoradas);
    const todas = (e: Estado, j: 0 | 1) => [...e.jugadores[j].mano, ...e.jugadores[j].mazo].map((c) => c.uid).sort();

    it("se marcan una a una y barajar no las pierde", () => {
      const e = con([true, false]);
      expect([...e.mejoradas!].sort()).toEqual(todas(e, 0));
      const r = aplicarAccion(aplicarAccion(e, { tipo: "aceptar_mano", jugador: 1 }).estado, { tipo: "mulligan", jugador: 0 });
      expect(r.error).toBeUndefined();
      expect([...r.estado.mejoradas!].sort()).toEqual(todas(r.estado, 0));
      expect(con([false, false]).mejoradas).toBeUndefined();
    });

    it("cada quien ve las suyas de la mano; las del rival, cuando están a la vista", () => {
      const e = con([true, true]);
      for (const yo of [0, 1] as const) {
        const enMano = e.jugadores[yo].mano.map((c) => c.uid);
        expect(vistaDe(e, yo).mejoradas).toEqual(enMano);
        // Con el mismo mazo, tener yo la carta no dice que la del rival esté mejorada.
        const sinMias = { ...e, mejoradas: todas(e, (1 - yo) as 0 | 1) };
        expect(vistaDe(sinMias, yo).mejoradas).toBeUndefined();
        const [suya] = e.jugadores[1 - yo].mazo;
        const v = vistaDe({ ...sinMias, jugadores: e.jugadores.map((p, j) => (j === yo ? p : { ...p, mazo: p.mazo.slice(1), hiatus: [suya] })) as Estado["jugadores"] }, yo);
        expect(v.mejoradas).toEqual([suya.uid]);
        expect([defParaDibujar(v, suya.def, suya.uid).mejorada, defParaDibujar(v, suya.def, "otra").mejorada]).toEqual([true, undefined]);
      }
    });

    it("un Arma mía puesta en un VTuber del rival sigue siendo la mía", () => {
      const e = con([true, true]);
      const deMazo = (j: 0 | 1, tipo: string) => e.jugadores[j].mazo.find((c) => e.defs[c.def].tipo === tipo)!;
      const arma = deMazo(0, "arma");
      const vt = deMazo(1, "vtuber");
      e.jugadores[0].mesa = [{ uid: vt.uid, def: vt.def, dueno: 1, arma: arma.uid, armaDef: arma.def } as VtuberEnMesa];
      const ver = (mejoradas: string[]) => vistaDe({ ...e, mejoradas }, 0).mejoradas;
      expect(ver([arma.uid])).toEqual([arma.uid]);
      expect(ver(e.jugadores[1].mazo.filter((c) => c.def === arma.def).map((c) => c.uid))).toBeUndefined();
    });
  });
});
