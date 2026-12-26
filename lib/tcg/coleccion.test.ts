// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/** Colección del jugador: qué sale en un sobre, el mazo inicial y qué cartas de un mazo no tiene. */
import { describe, expect, test } from "vitest";

import { FRAGMENTOS_POR_SOBRE, LUNARES_POR_COPIA } from "@/shared/tcg-fragmentos.mjs";

import { cartaDeFicha, CARTAS_DE_APOYO, type FichaTcg } from "./cartas";
import {
  armarInicial,
  cartasQueFaltan,
  CARTAS_POR_SOBRE,
  PARTE_DE_EVENTO,
  PROBABILIDADES,
  problemaDeColeccion,
  SOBRES,
  soloPropias,
  sortearSobre,
  type CartaSorteable,
} from "./coleccion";
import { problemasDelMazo, totalDe } from "./mazo-guardado";
import { copiasPermitidas } from "./reglas";
import type { Rareza } from "./tipos";

/** Azar con semilla (mulberry32): una prueba que falla se puede repetir. */
function azarCon(semilla: number) {
  let a = semilla;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const RAREZAS: Rareza[] = ["normal", "rara", "epica", "legendaria"];
const catalogo: CartaSorteable[] = RAREZAS.flatMap((rareza) => [
  ...Array.from({ length: 30 }, (_, i) => ({ clave: `v:${rareza}${i}`, rareza, vtuber: true })),
  ...Array.from({ length: 6 }, (_, i) => ({ clave: `a:${rareza}${i}`, rareza, vtuber: false })),
]);
const rarezaDe = new Map(catalogo.map((c) => [c.clave, c.rareza]));
/** Las que caben en un mazo y la extra. */
const todas = (r: Rareza) => copiasPermitidas(r) + 1;
const sobres = (n: number, extra = {}) =>
  Array.from({ length: n }, (_, i) => sortearSobre({ catalogo, tengo: {}, legendariaSegura: false, azar: azarCon(i + 1), ...extra }));

describe("sobre", () => {
  test("trae 5 cartas distintas y al menos una Rara o mejor", () => {
    for (const s of sobres(400)) {
      expect(new Set(s).size).toBe(CARTAS_POR_SOBRE);
      expect(s.some((c) => rarezaDe.get(c) !== "normal")).toBe(true);
    }
  });

  test("las rarezas salen con su probabilidad", () => {
    const salen = sobres(4000).flat();
    const parte = (r: Rareza) => salen.filter((c) => rarezaDe.get(c) === r).length / salen.length;
    // La Rara garantizada cambia una Común por una Rara en el 7,8 % de los sobres: 1,6 puntos.
    expect(parte("normal")).toBeCloseTo(PROBABILIDADES.normal - 0.016, 1);
    expect(parte("epica")).toBeCloseTo(PROBABILIDADES.epica, 1);
    expect(Math.abs(parte("legendaria") - PROBABILIDADES.legendaria)).toBeLessThan(0.006);
    const vtubers = salen.filter((c) => c.startsWith("v:")).length / salen.length;
    expect(Math.abs(vtubers - 0.7)).toBeLessThan(0.03);
  });

  test("la destacada sale mucho más dentro de su rareza, sin cambiar cuánto sale cada rareza", () => {
    const con = sobres(2000, { destacada: "v:rara3" });
    const raras = con.flat().filter((c) => rarezaDe.get(c) === "rara");
    const suyas = raras.filter((c) => c === "v:rara3").length;
    // Una vez por sobre como mucho, así que queda algo por debajo de 1 de cada 4.
    expect(suyas / raras.length).toBeGreaterThan(0.17);
    expect(suyas / raras.length).toBeLessThan(0.27);
    expect(Math.abs(raras.length / 10_000 - sobres(2000).flat().filter((c) => rarezaDe.get(c) === "rara").length / 10_000)).toBeLessThan(0.02);
    // Quien ya tiene todas sus copias no la recibe más.
    expect(sobres(200, { destacada: "v:rara3", tengo: { "v:rara3": todas("rara") } }).flat()).not.toContain("v:rara3");
  });

  test("las de evento salen una de cada cuatro en su rareza, sin quitarle su parte a la destacada ni cambiar cuánto sale cada rareza", () => {
    const conEvento = catalogo.map((c) => (["a:rara1", "a:rara2"].includes(c.clave) ? { ...c, evento: true } : c));
    const con = sobres(3000, { catalogo: conEvento, destacada: "v:rara3" }).flat();
    const raras = con.filter((c) => rarezaDe.get(c) === "rara");
    const parte = (claves: string[]) => raras.filter((c) => claves.includes(c)).length / raras.length;
    // Son dos, así que casi nunca se agotan en un sobre.
    expect(Math.abs(parte(["a:rara1", "a:rara2"]) - PARTE_DE_EVENTO)).toBeLessThan(0.02);
    expect(parte(["v:rara3"])).toBeGreaterThan(0.17);
    expect(Math.abs(raras.length / con.length - sobres(3000).flat().filter((c) => rarezaDe.get(c) === "rara").length / con.length)).toBeLessThan(0.02);
  });

  test("una Legendaria no sale repetida mientras falte alguna", () => {
    const tengo = Object.fromEntries(catalogo.filter((c) => c.rareza === "legendaria" && c.clave !== "a:legendaria2").map((c) => [c.clave, 1]));
    for (const s of sobres(50, { tengo, legendariaSegura: true })) {
      expect(s.filter((c) => rarezaDe.get(c) === "legendaria")[0]).toBe("a:legendaria2");
    }
    for (const s of sobres(50, { tengo, clase: "legendaria" })) {
      expect(s).toEqual(["a:legendaria2"]);
    }
  });

  test("con la Legendaria segura siempre trae una", () => {
    for (const s of sobres(200, { legendariaSegura: true })) {
      expect(s.some((c) => rarezaDe.get(c) === "legendaria")).toBe(true);
    }
  });

  test("el solar trae más Épicas y Legendarias que el estándar, según lo publicado", () => {
    const solares = sobres(6000, { clase: "solar" });
    const parte = (lista: string[][], r: Rareza) => lista.flat().filter((c) => rarezaDe.get(c) === r).length / lista.flat().length;
    expect(Math.abs(parte(solares, "epica") - SOBRES.solar.probabilidades.epica)).toBeLessThan(0.012);
    expect(Math.abs(parte(solares, "legendaria") - SOBRES.solar.probabilidades.legendaria)).toBeLessThan(0.005);
    expect(solares.every((s) => s.length === 5 && s.some((c) => rarezaDe.get(c) !== "normal"))).toBe(true);
    for (const r of ["epica", "legendaria"] as const) {
      expect(SOBRES.solar.probabilidades[r]).toBeGreaterThan(PROBABILIDADES[r]);
    }
  });

  test("lo publicado de cada clase suma 100 %", () => {
    for (const { probabilidades } of Object.values(SOBRES)) {
      expect(Object.values(probabilidades).reduce((a, b) => a + b, 0)).toBeCloseTo(1, 10);
    }
  });

  test("los de regalo traen una carta de su rareza, y la Legendaria segura no los toca", () => {
    for (const clase of ["epica", "legendaria"] as const) {
      const cartas = sobres(100, { clase, legendariaSegura: true });
      expect(cartas.every((s) => s.length === 1 && rarezaDe.get(s[0]) === clase)).toBe(true);
    }
    // Quien ya tiene todas las Épicas que caben en un mazo recibe algo mejor, no una extra.
    const tengo = Object.fromEntries(catalogo.filter((c) => c.rareza === "epica").map((c) => [c.clave, copiasPermitidas("epica")]));
    expect(rarezaDe.get(sobres(1, { clase: "epica", tengo })[0][0])).toBe("legendaria");
    // Con todas las Legendarias, una extra; y con todas las extras, nada peor: el sobre se guarda.
    const legendarias = (n: number) => Object.fromEntries(catalogo.filter((c) => c.rareza === "legendaria").map((c) => [c.clave, n]));
    expect(sobres(20, { clase: "legendaria", tengo: legendarias(1) }).every((s) => rarezaDe.get(s[0]) === "legendaria")).toBe(true);
    expect(sobres(20, { clase: "legendaria", tengo: legendarias(todas("legendaria")) }).flat()).toEqual([]);
  });

  test("de cada carta salen las copias que caben en un mazo y una extra; ni una más", () => {
    const enMazo = Object.fromEntries(catalogo.map((c) => [c.clave, copiasPermitidas(c.rareza)]));
    expect(sobres(1, { tengo: enMazo })[0]).toHaveLength(CARTAS_POR_SOBRE);
    const tengo = Object.fromEntries(
      catalogo.filter((c) => c.clave !== "v:normal0" && c.clave !== "v:rara0").map((c) => [c.clave, todas(c.rareza)]),
    );
    const s = sobres(1, { tengo })[0];
    expect([...s].sort()).toEqual(["v:normal0", "v:rara0"]);
  });

  test("un hueco que sube de rareza no trae una extra: con lo demás al tope, un sobre no se paga solo en lunares", () => {
    // Cuáles admiten todavía una extra, de más a menos raras: el peor caso es que solo queden Legendarias.
    for (const [abiertas, tope] of [[["legendaria"], 0.9], [["legendaria", "epica"], 0.4]] as [Rareza[], number][]) {
      const tengo = Object.fromEntries(catalogo.map((c) => [c.clave, copiasPermitidas(c.rareza) + (abiertas.includes(c.rareza) ? 0 : 1)]));
      const abiertos = sobres(3000, { tengo });
      const salen = abiertos.flat();
      expect(salen.every((c) => abiertas.includes(rarezaDe.get(c) as Rareza))).toBe(true);
      // Ninguno sale vacío: sería un sobre que no se gasta y se puede volver a tirar.
      expect(abiertos.every((s) => s.length > 0)).toBe(true);
      const lunares = salen.reduce((n, c) => n + LUNARES_POR_COPIA[rarezaDe.get(c) as Rareza], 0) / abiertos.length;
      expect(lunares).toBeLessThan(FRAGMENTOS_POR_SOBRE.lunar * tope);
    }
  });

  test("con la colección completa sale vacío", () => {
    const tengo = Object.fromEntries(catalogo.map((c) => [c.clave, todas(c.rareza)]));
    expect(sobres(1, { tengo })[0]).toEqual([]);
  });

  test("un Arma con portador solo sale si tienes a su VTuber", () => {
    const pocas: CartaSorteable[] = [
      { clave: "v:1", rareza: "legendaria", vtuber: true },
      { clave: "a:ARM-1", rareza: "legendaria", vtuber: false, portador: "v:1" },
    ];
    const abrir = (tengo: Record<string, number>) => sortearSobre({ catalogo: pocas, tengo, legendariaSegura: true, azar: azarCon(3) });
    expect(abrir({ "v:1": 2 })).toEqual(["a:ARM-1"]);
    expect(abrir({})[0]).toBe("v:1");
  });

  test("de menor a mayor rareza, para que lo mejor se descubra al final", () => {
    for (const s of sobres(100)) {
      const orden = s.map((c) => RAREZAS.indexOf(rarezaDe.get(c) as Rareza));
      expect(orden).toEqual([...orden].sort((a, b) => a - b));
    }
  });
});

const ficha = (i: number, extra: Partial<FichaTcg> = {}): FichaTcg => ({
  slug: `vt-${i}`,
  nombre: `VTuber ${i}`,
  dex: i,
  color: null,
  imagen: "x.webp",
  facciones: [],
  stats: null,
  powerScore: null,
  premium: null,
  habilidades: [],
  ...extra,
});
const fichas = Array.from({ length: 200 }, (_, i) => ficha(i + 1));
const defs = fichas.map(cartaDeFicha);

describe("mazo inicial", () => {
  test("es un mazo de 40 que se puede jugar, con tu VTuber y sin regalar Legendarias", () => {
    const rarezas = new Map([...defs, ...CARTAS_DE_APOYO].map((d) => [d.tipo === "vtuber" && d.slug ? d.slug : d.codigo, d.rareza]));
    for (let s = 1; s <= 50; s++) {
      const propia = defs.find((d) => d.rareza === "legendaria") ?? defs[0];
      const m = armarInicial([propia], defs, CARTAS_DE_APOYO, azarCon(s));
      expect(problemasDelMazo(m, undefined, CARTAS_DE_APOYO, fichas)).toEqual([]);
      expect(totalDe(m)).toBe(40);
      expect(m.vtubers[propia.slug as string]).toBeGreaterThan(0);
      for (const clave of [...Object.keys(m.vtubers), ...Object.keys(m.apoyo)]) {
        expect(clave === propia.slug || rarezas.get(clave) !== "legendaria").toBe(true);
      }
    }
  });
});

describe("jugar solo con lo que se tiene", () => {
  const mazo = { nombre: "x", vtubers: { luna: 2, sol: 1 }, apoyo: { "SUP-A1": 3 } };

  test("dice qué falta y cuántas copias", () => {
    expect(cartasQueFaltan(mazo, { vtubers: { luna: 1, sol: 3 }, apoyo: {} })).toEqual([
      { tipo: "vtubers", clave: "luna", faltan: 1 },
      { tipo: "apoyo", clave: "SUP-A1", faltan: 3 },
    ]);
    expect(cartasQueFaltan(mazo, { vtubers: { luna: 2, sol: 1 }, apoyo: { "SUP-A1": 3 } })).toEqual([]);
  });

  test("se queda solo con lo que se tiene, y no toca un mazo que ya vale", () => {
    expect(soloPropias(mazo, { vtubers: { luna: 1, sol: 3 }, apoyo: {} })).toEqual({ nombre: "x", vtubers: { luna: 1, sol: 1 }, apoyo: {} });
    expect(soloPropias(mazo, { vtubers: { luna: 2, sol: 1 }, apoyo: { "SUP-A1": 3 } })).toBe(mazo);
  });

  test("lo explica con los nombres", () => {
    const nombres = (clave: string) => ({ luna: "Luna", "SUP-A1": "Micrófono" })[clave];
    expect(problemaDeColeccion(mazo, { vtubers: { luna: 1, sol: 3 }, apoyo: {} }, nombres)).toBe(
      "No tienes todas las cartas de este mazo: te faltan 1 de Luna y 3 de Micrófono.",
    );
    expect(problemaDeColeccion(mazo, { vtubers: { luna: 2, sol: 1 }, apoyo: { "SUP-A1": 3 } }, nombres)).toBeNull();
    const muchas = { nombre: "x", vtubers: { a: 1, b: 1, c: 1, d: 1, e: 1 }, apoyo: {} };
    expect(problemaDeColeccion(muchas, { vtubers: {}, apoyo: {} })).toBe(
      "No tienes todas las cartas de este mazo: te faltan 1 de a, 1 de b, 1 de c y 2 más.",
    );
  });
});
