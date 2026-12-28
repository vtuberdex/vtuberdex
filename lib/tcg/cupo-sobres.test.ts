// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
import { expect, test } from "vitest";

import { cupoTras, reloj } from "./cupo-sobres";

const H = 3_600_000;

test("sin sobres ganados hoy están los 10 y no hay nada que esperar", () => {
  expect(cupoTras([], 0)).toEqual({ libres: 10, proximo: null, todos: null });
});

test("los cupos vuelven de a uno mientras pasa el tiempo", () => {
  const cupos = [...Array<number>(8).fill(H), 5 * H, 6 * H];
  expect(cupoTras(cupos, 0)).toEqual({ libres: 0, proximo: H, todos: 6 * H });
  expect(cupoTras(cupos, H - 1)).toEqual({ libres: 0, proximo: 1, todos: 5 * H + 1 });
  expect(cupoTras(cupos, H)).toEqual({ libres: 8, proximo: 4 * H, todos: 5 * H });
  expect(cupoTras(cupos, 5 * H)).toEqual({ libres: 9, proximo: H, todos: H });
  expect(cupoTras(cupos, 7 * H)).toEqual({ libres: 10, proximo: null, todos: null });
});

test("si el tope bajó, el próximo es el que de verdad deja ganar otro", () => {
  expect(cupoTras([H, 2 * H, 3 * H, 4 * H], 0, 2)).toEqual({ libres: 0, proximo: 3 * H, todos: 4 * H });
});

test("el reloj no llega a cero antes de tiempo", () => {
  expect(reloj(24 * H)).toBe("24:00:00");
  expect(reloj(4 * H + 3 * 60_000 + 8_001)).toBe("4:03:09");
  expect(reloj(1)).toBe("0:00:01");
});
