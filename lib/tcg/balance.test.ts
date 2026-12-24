// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
import { expect, test } from "vitest";

import { intervalo, loNormal, veredicto } from "./balance";

test("el intervalo se estrecha con más partidas y siempre contiene el porcentaje visto", () => {
  const [a, b] = intervalo({ partidas: 20, victorias: 12 });
  const [c, d] = intervalo({ partidas: 2000, victorias: 1200 });
  expect(a).toBeLessThan(0.6);
  expect(b).toBeGreaterThan(0.6);
  expect(d - c).toBeLessThan((b - a) / 5);
  // Valores de referencia de Wilson al 99 %.
  expect(a).toBeCloseTo(0.33, 2);
  expect(b).toBeCloseTo(0.82, 2);
  expect(intervalo({ partidas: 0, victorias: 0 })).toEqual([0, 1]);
});

test("solo señala lo que no puede ser suerte", () => {
  expect(veredicto({ partidas: 5, victorias: 5 }, 0.5)).toBe("pocas");
  expect(veredicto({ partidas: 30, victorias: 19 }, 0.5)).toBe("normal");
  expect(veredicto({ partidas: 300, victorias: 190 }, 0.5)).toBe("gana");
  expect(veredicto({ partidas: 300, victorias: 110 }, 0.5)).toBe("pierde");
});

test("se compara con las demás cartas: si todas ganan 60 de cada 100, ganar 60 es lo normal", () => {
  const usos = [{ partidas: 500, victorias: 300 }, { partidas: 100, victorias: 60 }];
  expect(loNormal(usos)).toBeCloseTo(0.6);
  expect(veredicto(usos[0], loNormal(usos))).toBe("normal");
  expect(loNormal([])).toBe(0.5);
});
