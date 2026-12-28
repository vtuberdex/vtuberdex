// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
import { expect, test } from "vitest";

import { clasificar, diasDeTemporada, DIVISIONES, FANS_POR_DIA, marcaDe, nivelDeDivision, nombreDeTemporada, premiosDeTemporadas, type DiaDeJuego } from "./temporadas";

const dia = (d: string, p: Partial<DiaDeJuego> = {}): DiaDeJuego => ({ dia: d, persona: 0, ia: 0, empates: 0, derrotas: 0, ...p });

test("ganar a una persona vale el doble que a la IA, y perder también suma", () => {
  expect(marcaDe([dia("2026-12-01", { persona: 1, ia: 1, empates: 1, derrotas: 1 })])).toEqual({ fans: 60, victorias: 2 });
  // La IA fácil suma menos que la normal, y la difícil más.
  expect(marcaDe([dia("2026-12-01", { facil: 1, dificil: 1 })])).toEqual({ fans: 30, victorias: 2 });
});

test("hay un tope de fans por día, no por temporada", () => {
  const maraton = { persona: 50 };
  expect(marcaDe([dia("2026-12-01", maraton), dia("2026-12-02", maraton)])).toEqual({ fans: 2 * FANS_POR_DIA, victorias: 100 });
});

test("divisiones por fans", () => {
  expect([0, 99, 100, 2000, 9999].map((f) => DIVISIONES[nivelDeDivision(f)].nombre)).toEqual(["Debut", "Debut", "Indie", "Estrella", "Estrella"]);
});

test("días que quedan del mes, con hoy, también en febrero bisiesto", () => {
  expect(["2026-12-24", "2026-12-31", "2028-02-01"].map(diasDeTemporada)).toEqual([8, 1, 29]);
  expect(nombreDeTemporada("2026-12")).toBe("diciembre de 2026");
});

test("la clasificación desempata por victorias y quien empata en todo comparte puesto", () => {
  const de = (cuenta: string, p: Partial<DiaDeJuego>) => ({ cuenta, ...dia("2026-12-01", p) });
  const r = clasificar([de("a", { ia: 2 }), de("b", { persona: 1 }), de("c", { ia: 2 }), de("d", { derrotas: 1 }), de("e", { persona: 2 })]);
  expect(r.map((p) => [p.cuenta, p.puesto])).toEqual([["e", 1], ["a", 2], ["c", 2], ["b", 4], ["d", 5]]);
});

test("premia las temporadas cerradas según su división, no la que está en curso", () => {
  const jugados = [dia("2026-10-05", { persona: 4 }), dia("2026-11-01", { persona: 9 }), dia("2026-11-02", { persona: 9 }), dia("2026-12-01", { persona: 9 })];
  expect(premiosDeTemporadas(jugados, "2026-12-24")).toEqual(["temporada:2026-10:1", "temporada:2026-11:1", "temporada:2026-11:2"]);
  expect(premiosDeTemporadas([dia("2026-11-01", { ia: 1 })], "2026-12-24")).toEqual([]);
});
