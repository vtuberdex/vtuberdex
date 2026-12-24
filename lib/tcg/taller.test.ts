// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
import { expect, test } from "vitest";

import { FABRICAR, RECICLAR, sobrantes, usoEnMazos } from "./taller";

test("nunca sobra la última copia ni las que usa un mazo", () => {
  expect([sobrantes(0, 0), sobrantes(1, 0), sobrantes(3, 0), sobrantes(3, 2), sobrantes(2, 3)]).toEqual([0, 0, 2, 1, 0]);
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
