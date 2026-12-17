// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
import { afterEach, describe, expect, it } from "vitest";

import { armarMazo, CARTAS_DE_APOYO, cartaDeFicha, type FichaTcg } from "./cartas";
import { __vaciarSalas, accionValida, actuarEnSala, crearSala, DESCONECTADO_MS, leerSala, unirseASala, type MazoDeSala } from "./salas";
import { CARTA_OCULTA } from "./vista";

const ficha = (i: number): FichaTcg => ({
  slug: `v-${i}`,
  nombre: `V${i}`,
  dex: i,
  color: null,
  imagen: null,
  facciones: [],
  stats: null,
  powerScore: null,
  premium: null,
  habilidades: [],
});

function azar(semilla: number) {
  let x = semilla;
  return () => (x = (x * 16807) % 2147483647) / 2147483647;
}

function mazo(desde: number): MazoDeSala {
  const vt = Array.from({ length: 12 }, (_, i) => cartaDeFicha(ficha(desde + i)));
  return { defs: [...vt, ...CARTAS_DE_APOYO], codigos: armarMazo(vt, CARTAS_DE_APOYO, azar(desde)) };
}

afterEach(() => __vaciarSalas());

describe("salas online", () => {
  it("crear, esperar, unirse y ver cada uno su lado sin la mano del otro", () => {
    const a = crearSala(mazo(1), 1000);
    const espera = leerSala(a.codigo, a.token, 0, 1000);
    expect(espera.estado).toBeNull();
    expect(espera.rivalUnido).toBe(false);

    const b = unirseASala(a.codigo.toLowerCase(), mazo(50), 2000, 7);
    const va = leerSala(a.codigo, a.token, 0, 2100);
    const vb = leerSala(a.codigo, b.token, 0, 2100);
    expect(va.estado?.fase).toBe("mulligan");
    expect(va.rivalUnido && vb.rivalUnido).toBe(true);
    // Cada uno ve su mano y la del otro oculta; las manos son distintas.
    expect(va.estado?.jugadores[0].mano.some((c) => c.def === CARTA_OCULTA)).toBe(false);
    expect(va.estado?.jugadores[1].mano.every((c) => c.def === CARTA_OCULTA)).toBe(true);
    expect(va.estado?.jugadores[0].mano.map((c) => c.uid)).toEqual(vb.estado?.jugadores[1].mano.map((c) => c.uid));
    expect(() => unirseASala(a.codigo, mazo(80), 2200)).toThrow(/dos jugadores/);
  });

  it("la acción se aplica como el jugador del token y devuelve los eventos nuevos", () => {
    const a = crearSala(mazo(1), 0);
    const b = unirseASala(a.codigo, mazo(50), 0, 3);
    const v0 = leerSala(a.codigo, b.token, 0, 10).version;
    const r = actuarEnSala(a.codigo, b.token, { tipo: "aceptar_mano", jugador: 0 }, v0, 20);
    expect(r.error).toBeUndefined();
    expect(r.version).toBe(v0 + 1);
    // Desde el lado de A, quien aceptó es el rival (1).
    const va = leerSala(a.codigo, a.token, 0, 30);
    expect(va.estado?.jugadores[1].manoAceptada).toBe(true);
    expect(va.estado?.jugadores[0].manoAceptada).toBe(false);
    expect(() => leerSala(a.codigo, "token-falso-del-mismo-largo-xxxxx", 0, 40)).toThrow(/no es tuya/);
  });

  it("solo se reclama la victoria con el rival desconectado", () => {
    const a = crearSala(mazo(1), 0);
    const b = unirseASala(a.codigo, mazo(50), 0, 3);
    leerSala(a.codigo, b.token, 0, 100);
    expect(() => actuarEnSala(a.codigo, a.token, { tipo: "reclamar" }, 0, 200)).toThrow(/sigue conectado/);
    const r = actuarEnSala(a.codigo, a.token, { tipo: "reclamar" }, 0, 100 + DESCONECTADO_MS + 1);
    expect(r.estado?.fase).toBe("fin");
    expect(r.estado?.ganador).toBe(0);
  });

  it("accionValida solo deja pasar los campos de cada tipo", () => {
    expect(accionValida({ tipo: "jugar", uid: "c3", jugador: 1, extra: true })).toEqual({ tipo: "jugar", jugador: 0, uid: "c3", objetivo: undefined });
    expect(accionValida({ tipo: "hackear" })).toBeNull();
    expect(accionValida({ tipo: "habilidad", uid: "c1", indice: -1 })).toBeNull();
    expect(accionValida({ tipo: "pasar" })).toEqual({ tipo: "pasar", jugador: 0 });
    expect(accionValida({ tipo: "atacar", uid: "a", objetivo: "b", x: 1 })).toEqual({ tipo: "atacar", jugador: 0, uid: "a", objetivo: "b" });
    expect(accionValida({ tipo: "elegir", id: 4, uids: ["c1"], fondo: ["c2"], jugador: 1 })).toEqual({ tipo: "elegir", jugador: 0, id: 4, uids: ["c1"], fondo: ["c2"] });
    expect(accionValida({ tipo: "elegir", id: 4, uids: ["c1"] })).toEqual({ tipo: "elegir", jugador: 0, id: 4, uids: ["c1"] });
    expect(accionValida({ tipo: "elegir", id: "4", uids: [] })).toBeNull();
    expect(accionValida({ tipo: "elegir", id: 4, uids: [3] })).toBeNull();
    expect(accionValida({ tipo: "elegir", id: 4, uids: Array(41).fill("c") })).toBeNull();
  });
});
