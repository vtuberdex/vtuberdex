// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
import { expect, test } from "vitest";

import { avancesDe, cumplidos, LOGROS, type Totales } from "./logros";

const NADA: Totales = { duelos: 0, victorias: 0, aPersonas: 0, aDificil: 0, seguidas: 0, dias: 0, dano: 0, hiatus: 0, cartas: 0, legendarias: 0, maestrias: 0, division: 0, podios: 0, jefes: 0, copas: 0 };

test("cada logro tiene un id y un título propios, y quien no ha jugado no cumple ninguno", () => {
  expect(new Set(LOGROS.map((l) => l.id)).size).toBe(LOGROS.length);
  expect(new Set(LOGROS.map((l) => l.titulo)).size).toBe(LOGROS.length);
  expect(cumplidos(NADA)).toEqual([]);
});

test("se cumple justo al llegar a la meta", () => {
  const ids = (t: Partial<Totales>) => cumplidos({ ...NADA, ...t }).map((l) => l.id);
  expect(ids({ victorias: 24 })).toEqual(["clip"]);
  expect(ids({ victorias: 25 })).toEqual(["clip", "habitual"]);
});

test("salen primero los conseguidos, el más nuevo delante, y luego el que está más cerca", () => {
  const a = avancesDe({ ...NADA, duelos: 3, victorias: 1, cartas: 90, dano: 100 }, { debut: 10, clip: 20 });
  expect(a.slice(0, 3).map((l) => l.id)).toEqual(["clip", "debut", "coleccion"]);
  expect(a[2]).toMatchObject({ hecho: 90, meta: 100, desde: null });
});

test("uno conseguido sigue completo aunque la cuenta baje después", () => {
  expect(avancesDe(NADA, { coleccion: 5 })[0]).toMatchObject({ id: "coleccion", hecho: 100, desde: 5 });
});
