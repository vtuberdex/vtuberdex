// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
import { expect, test } from "vitest";

import { crearPartida, TOKEN_MOD } from "@/lib/tcg/motor";
import type { DefCarta, Estado, VtuberEnMesa } from "@/lib/tcg/tipos";

import { protagonistas } from "./cartel";

const vtuber = (codigo: string, ataque: number): DefCarta => ({
  codigo,
  slug: codigo.toLowerCase(),
  tipo: "vtuber",
  nombre: codigo,
  coste: 1,
  rareza: "normal",
  salud: 1,
  ataque,
  defensa: 0,
  facciones: [],
  habilidades: [],
  palabrasClave: [],
  objetivo: "ninguno",
  efectos: [],
  texto: "",
});
const DEFS = [vtuber("A", 1), vtuber("B", 2), vtuber("C", 3), vtuber("D", 4)];
const enMesa = (def: string, ataque: number) => ({ uid: `${def}${ataque}`, def, ataque, salud: 1, defensa: 0 }) as VtuberEnMesa;

function partida(mesa: VtuberEnMesa[], hiatus: string[]): Estado {
  const e = crearPartida({ defs: DEFS, mazos: [Array(40).fill("A"), Array(40).fill("A")], semilla: 1, reglas: { copiasMaximas: 99 } }).estado;
  return { ...e, jugadores: [{ ...e.jugadores[0], mesa, hiatus: hiatus.map((def, i) => ({ uid: `h${i}`, def, dueno: 0 as const })) }, e.jugadores[1]] };
}
const nombres = (e: Estado) => protagonistas(e).map((d) => d.nombre);

test("van delante las de la mesa, por la fuerza con la que terminaron y no por la de su carta", () => {
  expect(nombres(partida([enMesa("C", 3), enMesa("A", 12), enMesa("B", 5)], ["D"]))).toEqual(["A", "B", "C"]);
});

test("las repetidas y los tokens no ocupan sitio, y se completa con las caídas", () => {
  expect(nombres(partida([enMesa("A", 2), enMesa("A", 1), enMesa(TOKEN_MOD.codigo, 30)], ["B", "D"]))).toEqual(["A", "D", "B"]);
});

test("sin ninguna VTuber jugada no hay protagonistas", () => {
  expect(protagonistas(partida([], []))).toEqual([]);
});
