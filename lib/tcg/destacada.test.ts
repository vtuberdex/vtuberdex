// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
import { expect, test } from "vitest";

import { destacadaDe } from "./destacada";
import { jefeDe, type Candidata } from "./jefe";
import type { DefCarta } from "./tipos";

const vtubers = Array.from({ length: 12 }, (_, id): Candidata => ({ id, def: { rareza: id % 2 ? "legendaria" : "rara" } as DefCarta }));
const semanas = Array.from({ length: 40 }, (_, i) => `semana-${i}`);

test("manda la del mantenedor; si ya no es una carta del juego, la del azar", () => {
  expect(destacadaDe("2026-12-21", vtubers, 4)?.id).toBe(4);
  expect(destacadaDe("2026-12-21", vtubers, 99)).toEqual(destacadaDe("2026-12-21", vtubers, null));
  expect(destacadaDe("2026-12-21", [], null)).toBeUndefined();
});

test("al azar cambia de una semana a otra y nunca es el jefe", () => {
  const salen = semanas.map((s) => destacadaDe(s, vtubers, null)?.id);
  expect(new Set(salen).size).toBeGreaterThan(5);
  expect(semanas.filter((s, i) => salen[i] === jefeDe(s, vtubers)?.id)).toEqual([]);
});
