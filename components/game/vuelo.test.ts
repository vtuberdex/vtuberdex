// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
import { describe, expect, it } from "vitest";

import { curvaVuelo } from "./vuelo";

describe("vuelos entre zonas", () => {
  it.each(["mano", "mesa", "escenario", "hiatus"] as const)("sale y aterriza sin desplazamientos extra en %s", (ruta) => {
    const inicio = curvaVuelo(ruta, -0.25, 0, false);
    const fin = curvaVuelo(ruta, 1.1, 0, false);
    expect(inicio.avance).toBe(0);
    expect(fin.avance).toBe(1);
    for (const pose of [inicio, fin]) {
      expect(pose.centrado).toBeCloseTo(0);
      expect(pose.altura).toBeCloseTo(0);
      expect(pose.desvio).toBeCloseTo(0);
      expect(pose.inclinacion).toBeCloseTo(0);
      expect(Math.cos(pose.giro)).toBeCloseTo(1);
    }
  });

  it("curva ambos repartos hacia el centro y reduce la altura en vertical", () => {
    const propia = curvaVuelo("mano", 0.5, 0, false);
    const rival = curvaVuelo("mano", 0.5, 1, false);
    expect(propia.desvio).toBeLessThan(0);
    expect(rival.desvio).toBe(-propia.desvio);
    expect(propia.altura).toBeGreaterThan(0);
    expect(curvaVuelo("mano", 0.5, 0, true).altura).toBeLessThan(propia.altura);
    expect(curvaVuelo("mano", 0.5, 0, true).centrado).toBeGreaterThan(propia.centrado);
  });

  it("gira una vuelta en sentidos opuestos al entrar y salir del Escenario", () => {
    expect(curvaVuelo("escenario", 1, 0, false).giro).toBeCloseTo(2 * Math.PI);
    expect(curvaVuelo("hiatus", 1, 0, false).giro).toBeCloseTo(-2 * Math.PI);
  });
});
