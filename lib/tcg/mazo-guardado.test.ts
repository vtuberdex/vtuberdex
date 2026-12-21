// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
import { describe, expect, it } from "vitest";

import { armarMazo, CARTAS_DE_APOYO, cartaDeFicha, type FichaTcg } from "./cartas";
import {
  fueraDeFaccion,
  legendariasDeMas,
  leerMazo,
  mazoDesdeGuardado,
  modoDe,
  problemasDelMazo,
  sinFichasRetiradas,
  sinLegendariasDeMas,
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
  // Coste fijo: sin stats el Coste sale de un hash del slug y alguna saldría Legendaria (1 copia).
  tcg: { habilidades: null, claves: null, stats: { coste: 3 } },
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

    it("el mazo de partida lleva el código de la insignia (requisito «Insignia»); Indie no", () => {
      expect(mazoDesdeGuardado(faccion(), fichas).insignia).toBe("VTD-001");
      expect(mazoDesdeGuardado(mazoCompleto(), fichas).insignia).toBeUndefined();
    });

    it("leerMazo conserva modo e insignia y descarta valores raros", () => {
      expect(leerMazo(JSON.stringify(faccion()))).toMatchObject({ modo: "faccion", insignia: "v-1" });
      const raro = leerMazo(JSON.stringify({ ...mazoCompleto(), modo: "otro", insignia: "v-1" }));
      expect(raro?.modo).toBeUndefined();
      expect(raro?.insignia).toBeUndefined();
    });
  });
});

describe("una copia por Legendaria (Ritcher Code, 2026-12-19)", () => {
  const legendaria = (i: number): FichaTcg => ({ ...ficha(i), tcg: { habilidades: null, claves: null, stats: { coste: 8 } } });
  // 3 Legendarias distintas + 9 VTubers comunes × 3 + 5 apoyos × 2 = 40.
  const fichas = [legendaria(1), legendaria(2), legendaria(3), ...Array.from({ length: 9 }, (_, i) => ficha(i + 4))];
  const mazo = (copiasLeg: number): MazoGuardado => ({
    nombre: "Leg",
    vtubers: {
      "v-1": copiasLeg,
      "v-2": 1,
      "v-3": 1,
      ...Object.fromEntries(Array.from({ length: 9 }, (_, i) => [`v-${i + 4}`, 3])),
    },
    apoyo: Object.fromEntries(CARTAS_DE_APOYO.filter((c) => c.rareza !== "legendaria").slice(0, 5).map((c) => [c.codigo, 2])),
  });

  it("las fichas de prueba son Legendarias", () => {
    expect(cartaDeFicha(legendaria(1)).rareza).toBe("legendaria");
  });

  it("una copia de cada Legendaria distinta vale", () => {
    expect(totalDe(mazo(1))).toBe(40);
    expect(problemasDelMazo(mazo(1), undefined, undefined, fichas)).toEqual([]);
    expect(legendariasDeMas(mazo(1), fichas)).toEqual([]);
  });

  it("dos o tres copias de la misma Legendaria no valen, aunque quepan en el tope general", () => {
    const m = { ...mazo(3), vtubers: { ...mazo(3).vtubers, "v-4": 1 } };
    const p = problemasDelMazo(m, undefined, undefined, fichas).join(" ");
    expect(p).toMatch(/V1 es Legendaria: solo cabe 1 copia por mazo \(tiene 3\)/);
    expect(p).not.toMatch(/V2|V3/);
  });

  it("el constructor deja cada Legendaria en 1 copia con un botón (mazos guardados de antes)", () => {
    const m = mazo(3);
    expect(legendariasDeMas(m, fichas)).toEqual([{ tipo: "vtubers", clave: "v-1", tope: 1 }]);
    const arreglado = sinLegendariasDeMas(m, fichas);
    expect(arreglado.vtubers["v-1"]).toBe(1);
    expect(arreglado.vtubers["v-4"]).toBe(3);
    expect(legendariasDeMas(arreglado, fichas)).toEqual([]);
    // Sin Legendarias de más, devuelve el mismo mazo.
    const bien = mazo(1);
    expect(sinLegendariasDeMas(bien, fichas)).toBe(bien);
  });

  it("también cuenta para las cartas de apoyo Legendarias", () => {
    const leg = CARTAS_DE_APOYO.find((c) => c.rareza === "legendaria");
    expect(leg).toBeDefined();
    const m = { ...mazo(1), apoyo: { ...mazo(1).apoyo, [leg!.codigo]: 2 } };
    expect(problemasDelMazo(m, undefined, undefined, fichas).join(" ")).toMatch(/es Legendaria: solo cabe 1 copia/);
  });

  it("los mazos al azar llevan una sola copia de cada Legendaria", () => {
    const cartas = fichas.map(cartaDeFicha);
    let s = 5;
    const codigos = armarMazo(cartas, CARTAS_DE_APOYO, () => ((s = (s * 16807) % 2147483647) / 2147483647));
    const cuenta = new Map<string, number>();
    for (const c of codigos) {
      cuenta.set(c, (cuenta.get(c) ?? 0) + 1);
    }
    for (const c of [...cartas, ...CARTAS_DE_APOYO].filter((d) => d.rareza === "legendaria")) {
      expect(cuenta.get(c.codigo) ?? 0, c.codigo).toBeLessThanOrEqual(1);
    }
    expect(codigos).toHaveLength(40);
  });
});
