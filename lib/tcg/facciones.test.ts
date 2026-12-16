// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
import { describe, expect, it } from "vitest";

import { mapaDeMadres } from "@/shared/facciones-madre.mjs";

import { cartaDeFicha, type FichaTcg } from "./cartas";
import { compartenFaccion, linajeDeFicha, nombreDeFaccion, madresDe, raizDe } from "./facciones";
import { encajaEnMazo, fueraDeFaccion, problemasDelMazo, type MazoGuardado } from "./mazo-guardado";
import { aplicarAccion, crearPartida, requisitoCumplido } from "./motor";
import type { DefCarta, Estado } from "./tipos";

/** Catálogo de ejemplo: Glovecaller con dos hijas (Elfs, Orcs) y una nieta (Elfs Reales). */
const MADRES: Record<string, string> = {
  "glovecaller-elfs": "glovecaller",
  "glovecaller-orcs": "glovecaller",
  "elfs-reales": "glovecaller-elfs",
};

const faccion = (slug: string) => ({ slug, label: slug, icono: null, ...(madresDe(slug, MADRES).length ? { madres: madresDe(slug, MADRES) } : {}) });

let dex = 0;
const ficha = (slug: string, ...facciones: string[]): FichaTcg => ({
  slug,
  nombre: slug.toUpperCase(),
  dex: ++dex, // único: el código de la carta sale del número de dex
  color: null,
  imagen: null,
  facciones: facciones.map(faccion),
  stats: null,
  powerScore: null,
  premium: null,
  habilidades: [],
});

describe("subfacciones en el TCG", () => {
  it("una subfacción hereda la cadena de madres, sin colgarse con un ciclo", () => {
    expect(madresDe("elfs-reales", MADRES)).toEqual(["glovecaller-elfs", "glovecaller"]);
    expect(madresDe("glovecaller", MADRES)).toEqual([]);
    expect(madresDe("a", { a: "b", b: "a" })).toEqual(["b"]);
  });

  it("el linaje de la ficha lleva sus facciones y sus madres; la raíz es la madre más lejana", () => {
    const f = ficha("x", "elfs-reales", "terran");
    expect(linajeDeFicha(f)).toEqual(["elfs-reales", "terran", "glovecaller-elfs", "glovecaller"]);
    expect(raizDe(f.facciones[0])).toBe("glovecaller");
    expect(raizDe(f.facciones[1])).toBe("terran");
  });

  it("madre e hija comparten facción, y dos hermanas por la madre común", () => {
    const madre = linajeDeFicha(ficha("m", "glovecaller", "terran"));
    const elfa = linajeDeFicha(ficha("e", "glovecaller-elfs", "abyssal"));
    const orca = linajeDeFicha(ficha("o", "glovecaller-orcs", "necrotic"));
    const ajena = linajeDeFicha(ficha("a", "mutant", "inspirae"));
    expect(compartenFaccion(madre, elfa)).toBe(true);
    expect(compartenFaccion(elfa, madre)).toBe(true);
    expect(compartenFaccion(elfa, orca)).toBe(true);
    expect(compartenFaccion(elfa, ajena)).toBe(false);
    expect(compartenFaccion([], elfa)).toBe(false);
  });

  it("la carta de una subfacción lleva las facciones madre (motor e IA comparan con ellas)", () => {
    const def = cartaDeFicha(ficha("e", "glovecaller-elfs", "abyssal"));
    expect(def.facciones).toEqual(["glovecaller-elfs", "abyssal", "glovecaller"]);
    // Los emblemas siguen siendo los de la ficha: la madre no se pinta.
    expect(def.emblemas ?? []).toEqual([]);
  });

  it("la habilidad de Facción se activa con una VTuber de la facción madre", () => {
    const elfa = cartaDeFicha(ficha("elfa", "glovecaller-elfs", "abyssal"));
    const madre = cartaDeFicha(ficha("madre", "glovecaller", "terran"));
    const ajena = cartaDeFicha(ficha("ajena", "mutant", "inspirae"));
    let e: Estado = crearPartida({
      defs: [elfa, madre, ajena],
      mazos: [Array(40).fill(ajena.codigo), Array(40).fill(ajena.codigo)],
      semilla: 3,
      primero: 0,
      reglas: { copiasMaximas: 99 },
    }).estado;
    for (const jugador of [0, 1] as const) {
      e = aplicarAccion(e, { tipo: "aceptar_mano", jugador }).estado;
    }
    const poner = (def: DefCarta): string => {
      const uid = `t${e.siguienteUid++}`;
      e.jugadores[0].mesa.push({
        uid,
        def: def.codigo,
        salud: def.salud,
        ataque: def.ataque,
        defensa: def.defensa,
        ataqueTemporal: 0,
        agotado: false,
        enPreparacion: false,
        arma: null,
        armaDef: null,
        habilidadesUsadas: [],
      });
      return uid;
    };
    e.jugadores[0].mesa = [];
    const uElfa = poner(elfa);
    poner(ajena);
    expect(requisitoCumplido(e, 0, { tipo: "faccion" }, uElfa)).toBe(false);
    const uMadre = poner(madre);
    expect(requisitoCumplido(e, 0, { tipo: "faccion" }, uElfa)).toBe(true);
    expect(requisitoCumplido(e, 0, { tipo: "faccion" }, uMadre)).toBe(true);
  });

  it("modo Facción: con una insignia de subfacción valen la madre y las hermanas, no las ajenas", () => {
    const fichas = [
      ficha("insignia", "glovecaller-elfs", "abyssal"),
      ficha("madre", "glovecaller", "terran"),
      ficha("hermana", "glovecaller-orcs", "necrotic"),
      ficha("nieta", "elfs-reales", "mutant"),
      ficha("ajena", "mutant", "inspirae"),
    ];
    const m: MazoGuardado = {
      nombre: "x",
      modo: "faccion",
      insignia: "insignia",
      vtubers: Object.fromEntries(fichas.map((f) => [f.slug, 1])),
      apoyo: {},
    };
    expect(fueraDeFaccion(m, fichas)).toEqual(["ajena"]);
    expect(problemasDelMazo(m, undefined, undefined, fichas).join(" ")).toMatch(/No comparten facción con la insignia: AJENA\./);
    // Y al revés: con la MADRE como insignia valen todas sus subfacciones.
    expect(fueraDeFaccion({ ...m, insignia: "madre" }, fichas)).toEqual(["ajena"]);
    expect(encajaEnMazo(fichas[3], linajeDeFicha(fichas[1]))).toBe(true);
  });

  it("una subfacción se nombra «Madre › Hija» sin repetir la madre", () => {
    const sub = (label: string, madreLabel?: string) => ({ slug: "x", label, icono: null, madres: ["m"], madreLabel });
    expect(nombreDeFaccion(sub("Glovecaller (Elfs)", "Glovecaller"))).toBe("Glovecaller › Elfs");
    expect(nombreDeFaccion(sub("Glovecaller Orcs", "Glovecaller"))).toBe("Glovecaller › Orcs");
    expect(nombreDeFaccion(sub("Dragones rojos", "Mythical Legacy"))).toBe("Mythical Legacy › Dragones rojos");
    expect(nombreDeFaccion(sub("Glovecaller", "Glovecaller"))).toBe("Glovecaller › Glovecaller");
    expect(nombreDeFaccion({ slug: "terran", label: "Terran", icono: null })).toBe("Terran");
    const def = cartaDeFicha({ ...ficha("n", "terran"), facciones: [sub("Glovecaller (Elfs)", "Glovecaller"), { slug: "terran", label: "Terran", icono: null }] });
    expect(def.nombresFaccion).toEqual(["Glovecaller › Elfs", "Terran"]);
  });

  it("«Netherbane» y «Netherbane (Oni)» comparten facción aunque falte la madre guardada", () => {
    const madreDe = mapaDeMadres([
      { slug: "netherbane", label: "Netherbane" },
      { slug: "netherbane-oni", label: "Netherbane (Oni)" },
    ]);
    const conMadres = (slug: string, ...fs: string[]): FichaTcg => ({
      ...ficha(slug),
      facciones: fs.map((s) => ({ slug: s, label: s, icono: null, madres: madresDe(s, madreDe) })),
    });
    const oni = cartaDeFicha(conMadres("oni", "netherbane-oni", "abyssal"));
    const nether = cartaDeFicha(conMadres("nether", "netherbane", "terran"));
    expect(compartenFaccion(oni.facciones, nether.facciones)).toBe(true);
  });

  it("sin datos de madres (base vieja) cada facción vale sola, como antes", () => {
    const sola = (slug: string, ...fs: string[]): FichaTcg => ({ ...ficha(slug), facciones: fs.map((s) => ({ slug: s, label: s, icono: null })) });
    expect(compartenFaccion(linajeDeFicha(sola("a", "glovecaller-elfs")), linajeDeFicha(sola("b", "glovecaller")))).toBe(false);
  });
});
