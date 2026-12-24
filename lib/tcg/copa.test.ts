// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
import { expect, test } from "vitest";

import { armarCuadro, campeonDe, conSiguienteRonda, copaDe, cruceDe, DESCANSO_MS, inicioDe, JUGADORES_MAXIMOS, nombreDeRonda, sobresDe, type Cuadro } from "./copa";

const gente = (n: number) => Array.from({ length: n }, (_, i) => ({ cuenta: `c${i}`, nombre: `V${i}`, slug: `v-${i}` }));
const personas = (c: Cuadro) => c.jugadores.filter((j) => j.cuenta).length;

test("es el sábado de esa semana a las 21 de Chile, en verano y en invierno", () => {
  expect(["2026-12-21", "2026-12-26", "2026-12-27", "2026-12-28"].map(copaDe)).toEqual(["2026-12-26", "2026-12-26", "2026-12-26", "2027-01-02"]);
  expect(new Date(inicioDe("2026-12-26")).toISOString()).toBe("2026-12-27T00:00:00.000Z");
  expect(new Date(inicioDe("2026-07-04")).toISOString()).toBe("2026-07-05T01:00:00.000Z");
});

test("la IA completa hasta 4, 8, 16 o 32, y nadie se queda sin jugar", () => {
  const tamanos = [1, 4, 5, 9, 32, 40].map((n) => armarCuadro("x", gente(n), 0));
  expect(tamanos.map((c) => c.jugadores.length)).toEqual([4, 4, 8, 16, 32, 32]);
  expect(tamanos.map(personas)).toEqual([1, 4, 5, 9, 32, JUGADORES_MAXIMOS]);
  // Con cinco en un cuadro de ocho hay una persona en cada cruce, y va primero.
  const cinco = tamanos[2];
  expect(cinco.rondas[0].cruces.every((c) => cinco.jugadores[c.j[0]].cuenta)).toBe(true);
  // El sorteo no depende del orden en que se apuntaron.
  expect(armarCuadro("x", gente(5).reverse(), 0)).toEqual(cinco);
});

test("quien gana pasa, la siguiente ronda espera el descanso y al final hay campeón y premios", () => {
  let cuadro = armarCuadro("x", gente(8), 0);
  expect(conSiguienteRonda(cuadro, 5)).toBeNull();
  for (const [i, ronda] of [4, 2, 1].entries()) {
    const actual = cuadro.rondas[i];
    expect(actual.cruces).toHaveLength(ronda);
    expect(campeonDe(cuadro)).toBeNull();
    const [uno] = actual.cruces;
    expect(cruceDe(cuadro, uno.j[1])).toBe(uno);
    actual.cruces.forEach((c) => (c.ganador = c.j[0]));
    expect(cruceDe(cuadro, uno.j[1])).toBeUndefined();
    const sigue = conSiguienteRonda(cuadro, 1000);
    if (sigue) {
      expect(sigue.rondas[i + 1].abre).toBe(1000 + DESCANSO_MS);
      cuadro = sigue;
    }
  }
  const campeon = campeonDe(cuadro) as number;
  expect(sobresDe(cuadro, campeon)).toBe(5);
  expect(cuadro.jugadores.map((_, i) => sobresDe(cuadro, i)).sort()).toEqual([0, 0, 0, 0, 1, 1, 3, 5]);
  expect([4, 2, 1].map(nombreDeRonda)).toEqual(["Cuartos", "Semifinales", "Final"]);
});
