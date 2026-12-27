// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
import { expect, test } from "vitest";

import { FRAGMENTOS_POR_SOBRE, LUNARES_POR_COPIA } from "@/shared/tcg-fragmentos.mjs";

import { SOBRES } from "./coleccion";
import { cabeOtra, extras, FABRICAR, RECICLAR, sePuedeFabricar, sobrantes, usoEnMazos } from "./taller";
import type { Rareza } from "./tipos";

const RAREZAS: Rareza[] = ["normal", "rara", "epica", "legendaria"];

test("nunca sobra la última copia ni las que usa un mazo", () => {
  expect([sobrantes(0, 0), sobrantes(1, 0), sobrantes(3, 0), sobrantes(3, 2), sobrantes(2, 3)]).toEqual([0, 0, 2, 1, 0]);
});

test("la extra es la que ya no cabe en un mazo; se fabrica solo si falta para mejorar la carta", () => {
  expect([3, 4, 6].map((n) => extras(n, "epica"))).toEqual([0, 1, 3]);
  expect([1, 2].map((n) => extras(n, "legendaria"))).toEqual([0, 1]);
  expect([2, 3, 4].map((n) => cabeOtra(n, "normal"))).toEqual([true, true, false]);
  expect([2, 3, 4].map((n) => sePuedeFabricar(n, "normal", false))).toEqual([true, true, false]);
  expect([2, 3].map((n) => sePuedeFabricar(n, "normal", true))).toEqual([true, false]);
});

test("cambiar copias por lunares nunca devuelve el sobre del que salieron", () => {
  const { cartas, probabilidades } = SOBRES.estandar;
  const vale = cartas * RAREZAS.reduce((n, r) => n + probabilidades[r] * LUNARES_POR_COPIA[r], 0);
  expect(vale).toBeLessThan(FRAGMENTOS_POR_SOBRE.lunar / 2);
});

test("de cada carta manda el mazo que más copias lleva", () => {
  const uso = usoEnMazos([
    { vtubers: { luna: 1 }, apoyo: { "SUP-A1": 3 } },
    { vtubers: { luna: 2 }, apoyo: {} },
  ]);
  expect(uso).toEqual({ luna: 2, "SUP-A1": 3 });
});

test("fabricar cuesta siempre varias veces lo que da reciclar: no hay ciclo que cree brillos", () => {
  for (const r of ["normal", "rara", "epica", "legendaria"] as const) {
    expect(FABRICAR[r]).toBeGreaterThanOrEqual(RECICLAR[r] * 5);
  }
});
