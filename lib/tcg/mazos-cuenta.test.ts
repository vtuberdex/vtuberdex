import { describe, expect, it } from "vitest";

import { MAZOS_MAXIMOS } from "@/server/src/tcg-cuentas.mjs";

import type { MazoGuardado } from "./mazo-guardado";
import { leerVinculo, MAZOS_POR_CUENTA, mismoMazo, reconciliar } from "./mazos-cuenta";

const m = (nombre: string, vtubers: Record<string, number> = { luna: 1 }): MazoGuardado => ({ nombre, vtubers, apoyo: {} });
const invitado = { id: null, pendiente: false };

describe("mazo del navegador y mazos de la cuenta", () => {
  it("el mazo de invitado se sube al entrar", () => {
    expect(reconciliar(m("mío"), invitado, [{ id: "a", mazo: m("otro") }])).toEqual({ mazo: m("mío"), id: null, subir: true });
  });

  it("si ya está en la cuenta no se duplica, aunque las cartas estén en otro orden", () => {
    const a = m("x", { luna: 1, sol: 2 });
    const b = m("x", { sol: 2, luna: 1 });
    expect(mismoMazo(a, b)).toBe(true);
    expect(reconciliar(a, invitado, [{ id: "a", mazo: b }])).toMatchObject({ id: "a", subir: false });
  });

  it("manda la cuenta, salvo que la copia tenga cambios sin subir", () => {
    const remotos = [{ id: "a", mazo: m("nuevo en la cuenta") }];
    expect(reconciliar(m("viejo"), { id: "a", pendiente: false }, remotos)).toEqual({ mazo: remotos[0].mazo, id: "a", subir: false });
    expect(reconciliar(m("sin conexión"), { id: "a", pendiente: true }, remotos)).toEqual({ mazo: m("sin conexión"), id: "a", subir: true });
  });

  it("un mazo borrado en otro dispositivo no revive", () => {
    expect(reconciliar(m("borrado"), { id: "z", pendiente: false }, [{ id: "a", mazo: m("queda") }])).toMatchObject({ id: "a", subir: false });
  });

  it("con la cuenta llena el mazo de invitado se conserva sin subirse", () => {
    const llenos = Array.from({ length: MAZOS_POR_CUENTA }, (_, i) => ({ id: `${i}`, mazo: m(`m${i}`) }));
    expect(reconciliar(m("mío"), invitado, llenos)).toEqual({ mazo: m("mío"), id: null, subir: false });
  });

  it("un mazo de invitado con cartas que no tienes no se sube: se abre el de la cuenta", () => {
    const remotos = [{ id: "a", mazo: m("inicial") }];
    expect(reconciliar(m("viejo", { sol: 3 }), invitado, remotos, { vtubers: { luna: 2 }, apoyo: {} })).toEqual({ mazo: m("inicial"), id: "a", subir: false });
    expect(reconciliar(m("mío"), invitado, remotos, { vtubers: { luna: 2 }, apoyo: {} })).toMatchObject({ mazo: m("mío"), subir: true });
  });

  it("un mazo vacío no se sube, y sin nada no se inventa uno", () => {
    expect(reconciliar(m("vacío", {}), invitado, [{ id: "a", mazo: m("a") }])).toMatchObject({ id: "a" });
    expect(reconciliar(null, invitado, [])).toEqual({ mazo: null, id: null, subir: false });
  });

  it("un vínculo ilegible cuenta como invitado, y el tope es el mismo que en el servidor", () => {
    expect(leerVinculo("{roto")).toEqual(invitado);
    expect(leerVinculo(null)).toEqual(invitado);
    expect(MAZOS_POR_CUENTA).toBe(MAZOS_MAXIMOS);
  });
});
