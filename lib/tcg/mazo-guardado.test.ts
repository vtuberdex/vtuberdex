// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
import { describe, expect, it } from "vitest";

import { CARTAS_DE_APOYO, type FichaTcg } from "./cartas";
import {
  fueraDeFaccion,
  leerMazo,
  mazoDesdeGuardado,
  modoDe,
  problemasDelMazo,
  sinFichasRetiradas,
  totalDe,
  type MazoGuardado,
} from "./mazo-guardado";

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

const conFacciones = (f: FichaTcg, ...slugs: string[]): FichaTcg => ({
  ...f,
  facciones: slugs.map((slug) => ({ slug, label: slug.toUpperCase(), icono: null })),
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

  it("quita del mazo guardado las VTubers que el servidor ya no devuelve (Black Label, bajas)", () => {
    const m = mazoCompleto();
    const vigentes = Object.keys(m.vtubers).filter((s) => s !== "v-3"); // v-3: Black Label
    const { mazo, quitadas } = sinFichasRetiradas(m, vigentes);
    expect(quitadas).toBe(3);
    expect(mazo.vtubers["v-3"]).toBeUndefined();
    expect(totalDe(mazo)).toBe(37);
    expect(mazo.apoyo).toEqual(m.apoyo);
    // Sin nada que quitar devuelve el mismo mazo (no dispara un guardado de más).
    expect(sinFichasRetiradas(m, Object.keys(m.vtubers))).toEqual({ mazo: m, quitadas: 0 });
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

  describe("modos Indie y Facción", () => {
    // v-1 (insignia) es de A y B; v-2..v-9 comparten A o B; v-10 es de C.
    const fichas = Array.from({ length: 10 }, (_, i) =>
      conFacciones(ficha(i + 1), ...(i === 0 ? ["a", "b"] : i === 9 ? ["c", "d"] : i % 2 ? ["a", "x"] : ["b", "y"])),
    );
    const faccion = (): MazoGuardado => ({ ...mazoCompleto(), modo: "faccion", insignia: "v-1" });

    it("los mazos sin modo son Indie y no se filtran", () => {
      const m = mazoCompleto();
      expect(modoDe(m)).toBe("indie");
      expect(fueraDeFaccion(m, fichas)).toEqual([]);
      expect(problemasDelMazo(m, undefined, undefined, fichas)).toEqual([]);
    });

    it("Facción marca las VTubers que no comparten facción con la insignia", () => {
      const m = faccion();
      expect(fueraDeFaccion(m, fichas)).toEqual(["v-10"]);
      expect(problemasDelMazo(m, undefined, undefined, fichas).join(" ")).toMatch(/No comparten facción con la insignia: V10/);
      delete m.vtubers["v-10"];
      m.vtubers["v-2"] = 3;
      m.apoyo[CARTAS_DE_APOYO[5].codigo] = 3;
      expect(problemasDelMazo(m, undefined, undefined, fichas)).toEqual([]);
    });

    it("Facción exige insignia, y que vaya en el mazo y siga en el juego", () => {
      expect(problemasDelMazo({ ...faccion(), insignia: undefined }).join(" ")).toMatch(/Elige la carta insignia/);
      const sinCopia = faccion();
      delete sinCopia.vtubers["v-1"];
      expect(problemasDelMazo(sinCopia).join(" ")).toMatch(/tiene que ir en el mazo/);
      expect(problemasDelMazo(faccion(), undefined, undefined, fichas.slice(1)).join(" ")).toMatch(/ya no está en el juego/);
    });

    it("leerMazo conserva modo e insignia y descarta valores raros", () => {
      expect(leerMazo(JSON.stringify(faccion()))).toMatchObject({ modo: "faccion", insignia: "v-1" });
      const raro = leerMazo(JSON.stringify({ ...mazoCompleto(), modo: "otro", insignia: "v-1" }));
      expect(raro?.modo).toBeUndefined();
      expect(raro?.insignia).toBeUndefined();
    });
  });
});
