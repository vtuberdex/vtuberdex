// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
import { describe, expect, it } from "vitest";

import { CARTAS_DE_APOYO, type FichaTcg } from "./cartas";
import { leerMazo, mazoDesdeGuardado, problemasDelMazo, totalDe, type MazoGuardado } from "./mazo-guardado";

const ficha = (i: number): FichaTcg => ({
  slug: `v-${i}`,
  nombre: `V${i}`,
  dex: i,
  color: null,
  imagen: null,
  facciones: [],
  stats: null,
  powerScore: null,
  premium: null,
  habilidades: [],
});

function mazoCompleto(): MazoGuardado {
  const vtubers = Object.fromEntries(Array.from({ length: 10 }, (_, i) => [`v-${i + 1}`, 3]));
  const apoyo = Object.fromEntries(CARTAS_DE_APOYO.slice(0, 5).map((c) => [c.codigo, 2]));
  return { nombre: "Prueba", vtubers, apoyo };
}

describe("mazo guardado", () => {
  it("un mazo de 40 con ≤3 copias está listo", () => {
    const m = mazoCompleto();
    expect(totalDe(m)).toBe(40);
    expect(problemasDelMazo(m)).toEqual([]);
  });

  it("señala tamaño, copias, pocas VTubers y apoyo inexistente", () => {
    const m: MazoGuardado = { nombre: "x", vtubers: { a: 4 }, apoyo: { "SUP-ZZ": 1 } };
    const p = problemasDelMazo(m).join(" ");
    expect(p).toMatch(/Faltan 35/);
    expect(p).toMatch(/a: 4 copias/);
    expect(p).toMatch(/al menos 8 VTubers/);
    expect(p).toMatch(/SUP-ZZ/);
  });

  it("leerMazo descarta basura sin romperse", () => {
    expect(leerMazo("{no json")).toBeNull();
    expect(leerMazo(JSON.stringify({ nombre: 3, vtubers: { a: 2, b: -1, c: "x" }, apoyo: [] }))).toEqual({
      nombre: "Mi mazo",
      vtubers: { a: 2 },
      apoyo: {},
    });
  });

  it("recalcula las cartas desde las fichas y cuenta las que faltan", () => {
    const m = mazoCompleto();
    const fichas = Array.from({ length: 9 }, (_, i) => ficha(i + 1)); // falta v-10
    const r = mazoDesdeGuardado(m, fichas);
    expect(r.faltan).toBe(3);
    expect(r.codigos).toHaveLength(37);
    expect(r.defs.find((d) => d.codigo === "VTD-001")?.tipo).toBe("vtuber");
  });
});
