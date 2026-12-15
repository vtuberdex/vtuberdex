import { describe, expect, it } from "vitest";
import { curvaEmbestida, pulsoAterrizaje } from "./mesa-3d";

describe("curvas de animación", () => {
  it("la embestida carga hacia atrás, golpea hacia delante y vuelve a su sitio", () => {
    expect(curvaEmbestida(0)).toEqual({ avance: -0, altura: 0 });
    expect(curvaEmbestida(0.27).avance).toBeLessThan(0);
    expect(curvaEmbestida(0.42).avance).toBeCloseTo(1, 5);
    const fin = curvaEmbestida(0.9999);
    expect(Math.abs(fin.avance)).toBeLessThan(0.01);
    expect(fin.altura).toBeLessThan(0.01);
  });

  it("la embestida no da saltos entre tramos", () => {
    for (const borde of [0.28, 0.42]) {
      const a = curvaEmbestida(borde - 1e-6);
      const b = curvaEmbestida(borde + 1e-6);
      expect(Math.abs(a.avance - b.avance)).toBeLessThan(1e-3);
      expect(Math.abs(a.altura - b.altura)).toBeLessThan(1e-3);
    }
  });

  it("el aterrizaje empieza y termina en escala normal", () => {
    expect(pulsoAterrizaje(0)).toBe(1);
    expect(pulsoAterrizaje(1)).toBe(1);
    expect(pulsoAterrizaje(0.2)).toBeGreaterThan(1);
  });
});
