// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
import { expect, test } from "vitest";

import { maestriaDe, nivelRecien, rachasDe, type Resultado } from "./maestria";

test.each([
  [0, 0, 0, 5],
  [4, 0, 0, 5],
  [3, 2, 1, 15],
  [75, 75, 5, null],
])("%i partidas y %i victorias: nivel %i", (partidas, victorias, nivel, siguiente) => {
  expect(maestriaDe({ partidas, victorias })).toEqual({ nivel, puntos: partidas + victorias, siguiente });
});

test("avisa del nivel solo en la partida en que se alcanza", () => {
  expect(nivelRecien({ partidas: 5, victorias: 0 }, false)).toBe(1);
  expect(nivelRecien({ partidas: 4, victorias: 2 }, true)).toBe(1);
  expect(nivelRecien({ partidas: 5, victorias: 1 }, false)).toBeNull();
  expect(nivelRecien({ partidas: 5, victorias: 2 }, true)).toBeNull();
});

test("rachas de victorias: un empate también las corta", () => {
  const r = (s: string) => [...s].map((c) => ({ v: "victoria", d: "derrota", e: "empate" })[c] as Resultado);
  expect(rachasDe(r("vvdvvvev"))).toEqual({ actual: 2, mejor: 3 });
  expect(rachasDe(r("dv"))).toEqual({ actual: 0, mejor: 1 });
  expect(rachasDe(r("vvv"))).toEqual({ actual: 3, mejor: 3 });
  expect(rachasDe([])).toEqual({ actual: 0, mejor: 0 });
});
