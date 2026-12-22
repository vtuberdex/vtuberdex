// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/**
 * Ritcher (2026-12-22): «Robar cartas y quitar viewers al oponente, y todas las habilidades
 * relacionadas con mirar la mano del oponente: he activado esa habilidad y no pasa nada».
 *  - Mirar la mano rival solo hacía flotar un texto un segundo: ahora abre la mano rival.
 *  - Bajar (o subir) los Viewers del rival «este turno» se perdía: sus Viewers se rellenan al empezar
 *    su turno. Ahora se le aplica en su próximo turno.
 */
import { describe, expect, it } from "vitest";

import { validarHabilidad } from "@/shared/tcg-habilidades.mjs";

import { textoDeEfecto } from "./cartas";
import { accionesLegales, aplicarAccion, crearPartida, eleccionActual, marcasDe } from "./motor";
import { vistaDe } from "./vista";
import type { Accion, DefCarta, Efecto, Estado, Habilidad } from "./tipos";

function carta(codigo: string, extra: Partial<DefCarta> = {}): DefCarta {
  return {
    codigo,
    tipo: "vtuber",
    nombre: codigo,
    coste: 1,
    rareza: "normal",
    salud: 3,
    ataque: 1,
    defensa: 0,
    facciones: [],
    habilidades: [],
    palabrasClave: [],
    objetivo: "ninguno",
    efectos: [],
    texto: "",
    ...extra,
  };
}

const hab = (efectos: Efecto[], activador: Habilidad["activador"]): Habilidad => ({ nombre: "H", activador, requisito: { tipo: "indie" }, efectos, texto: "" });

function hacer(e: Estado, a: Accion): Estado {
  const r = aplicarAccion(e, a);
  if (r.error) {
    throw new Error(r.error);
  }
  return r.estado;
}

/** Juega un VTuber con la habilidad «Una vez por turno» y la activa, como en la mesa. */
function activar(efectos: Efecto[]): Estado {
  const X = carta("X", { habilidades: [hab(efectos, "una_vez_por_turno")] });
  const mazo = Array(40).fill("B");
  let e = crearPartida({ defs: [carta("B"), X], mazos: [mazo, [...mazo]], semilla: 5, primero: 0, reglas: { copiasMaximas: 99 } }).estado;
  e = hacer(hacer(e, { tipo: "aceptar_mano", jugador: 0 }), { tipo: "aceptar_mano", jugador: 1 });
  e.jugadores[0].mano.push({ uid: "hx", def: "X", dueno: 0 });
  e.jugadores[0].viewers = 10;
  e = hacer(e, { tipo: "jugar", jugador: 0, uid: "hx" });
  const usar = accionesLegales(e, 0).find((a) => a.tipo === "habilidad");
  expect(usar).toBeTruthy();
  return hacer(e, usar as Accion);
}

describe("mirar la mano rival", () => {
  it("abre la mano rival boca arriba para quien la activa, y se cierra con «Listo»", () => {
    const e = activar([{ tipo: "mirar_mano" }]);
    const el = eleccionActual(e);
    expect(el).toMatchObject({ jugador: 0, modo: "ver", texto: "La mano del rival" });
    expect(el?.cartas).toHaveLength(e.jugadores[1].mano.length);
    // En la vista de quien mira se ven las cartas; el rival no ve lo que se le mira.
    expect(vistaDe(e, 0).elecciones?.[0].cartas?.every((c) => c.def === "B")).toBe(true);
    expect(vistaDe(e, 1).elecciones?.[0].cartas?.every((c) => c.def !== "B")).toBe(true);
    const tras = hacer(e, { tipo: "elegir", jugador: 0, id: el?.id as number, uids: [] });
    expect(eleccionActual(tras)).toBeNull();
  });

  it("con la mano rival vacía no espera nada", () => {
    const X = carta("X", { habilidades: [hab([{ tipo: "mirar_mano" }], "una_vez_por_turno")] });
    const mazo = Array(40).fill("B");
    let e = crearPartida({ defs: [carta("B"), X], mazos: [mazo, [...mazo]], semilla: 5, primero: 0, reglas: { copiasMaximas: 99 } }).estado;
    e = hacer(hacer(e, { tipo: "aceptar_mano", jugador: 0 }), { tipo: "aceptar_mano", jugador: 1 });
    e.jugadores[1].mano = [];
    e.jugadores[0].mano.push({ uid: "hx", def: "X", dueno: 0 });
    e.jugadores[0].viewers = 10;
    e = hacer(e, { tipo: "jugar", jugador: 0, uid: "hx" });
    const usar = accionesLegales(e, 0).find((a) => a.tipo === "habilidad") as Accion;
    expect(eleccionActual(hacer(e, usar))).toBeNull();
  });
});

describe("robar cartas de la mano rival", () => {
  it("ve la mano rival, elige y se las lleva a la suya (pasan a ser suyas)", () => {
    const e = activar([{ tipo: "robar_mano_rival", n: 2 }]);
    const el = eleccionActual(e);
    expect(el).toMatchObject({ jugador: 0, min: 2, max: 2 });
    expect(vistaDe(e, 0).elecciones?.[0].cartas?.every((c) => c.def === "B")).toBe(true);
    const manoRival = e.jugadores[1].mano.length;
    const mia = e.jugadores[0].mano.length;
    const uids = (el?.cartas ?? []).slice(0, 2).map((c) => c.uid);
    const tras = hacer(e, { tipo: "elegir", jugador: 0, id: el?.id as number, uids });
    expect(tras.jugadores[1].mano).toHaveLength(manoRival - 2);
    expect(tras.jugadores[0].mano).toHaveLength(mia + 2);
    expect(tras.jugadores[0].mano.filter((c) => uids.includes(c.uid)).every((c) => c.dueno === 0)).toBe(true);
  });

  it("se valida en el mantenedor y se lee en la carta", () => {
    expect(validarHabilidad({ nombre: "Atraco", activador: "al_entrar", requisito: { tipo: "indie" }, efectos: [{ tipo: "robar_mano_rival", n: 1 }] }).ok).toBe(true);
    expect(textoDeEfecto({ tipo: "robar_mano_rival", n: 1 })).toBe("Mira la mano del rival y llévate 1 carta a tu elección a tu mano.");
  });
});

describe("Viewers del rival", () => {
  it("bajarle Viewers «este turno» se le cobra al empezar su turno", () => {
    const e = activar([{ tipo: "ajustar_viewers", n: 2, quien: "rival", sentido: "baja", modoViewers: "turno" }]);
    expect(marcasDe(e.jugadores[1]).drenaje).toBe(2);
    const suyo = hacer(e, { tipo: "terminar_turno", jugador: 0 });
    expect(suyo.jugadores[1].viewers).toBe(Math.max(0, suyo.jugadores[1].contadorViewers - 2));
    expect(suyo.jugadores[1].contadorViewers).toBeGreaterThan(0);
  });

  it("subirle Viewers «este turno» le llega al empezar su turno", () => {
    const e = activar([{ tipo: "ajustar_viewers", n: 1, quien: "rival", sentido: "sube", modoViewers: "turno" }]);
    const suyo = hacer(e, { tipo: "terminar_turno", jugador: 0 });
    expect(suyo.jugadores[1].viewers).toBe(suyo.jugadores[1].contadorViewers + 1);
  });

  it("Drenar avisa también al rival de lo que pierde", () => {
    const X = carta("X", { habilidades: [hab([{ tipo: "drenar", n: 1 }], "una_vez_por_turno")] });
    const mazo = Array(40).fill("B");
    let e = crearPartida({ defs: [carta("B"), X], mazos: [mazo, [...mazo]], semilla: 5, primero: 0, reglas: { copiasMaximas: 99 } }).estado;
    e = hacer(hacer(e, { tipo: "aceptar_mano", jugador: 0 }), { tipo: "aceptar_mano", jugador: 1 });
    e.jugadores[0].mano.push({ uid: "hx", def: "X", dueno: 0 });
    e.jugadores[0].viewers = 10;
    e = hacer(e, { tipo: "jugar", jugador: 0, uid: "hx" });
    const r = aplicarAccion(e, accionesLegales(e, 0).find((a) => a.tipo === "habilidad") as Accion);
    expect(r.eventos).toContainEqual({ tipo: "aviso", jugador: 1, uid: undefined, texto: "−1 Viewers en su próximo turno" });
    expect(r.estado.jugadores[0].viewers).toBe(e.jugadores[0].viewers + 1);
  });

  it("robar cartas sigue robando al activarla", () => {
    const sinRobar = activar([{ tipo: "danar_jugador", n: 1 }]);
    const conRobar = activar([{ tipo: "robar", n: 2 }]);
    expect(conRobar.jugadores[0].mano.length).toBe(sinRobar.jugadores[0].mano.length + 2);
  });
});
