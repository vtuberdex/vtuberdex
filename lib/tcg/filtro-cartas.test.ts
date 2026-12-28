// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
import { describe, expect, test } from "vitest";

import { cartaDeFicha, CARTAS_DE_APOYO, type FichaTcg } from "./cartas";
import { filtrarCartas, opcionesDeEfecto, opcionesDeFaccion, SIN_FILTRO, type FiltroDeCartas } from "./filtro-cartas";
import type { DefCarta, Efecto, PalabraClave } from "./tipos";

const base = cartaDeFicha({ slug: "x", nombre: "X", dex: 1, color: null, imagen: null, facciones: [], stats: null, powerScore: null, premium: null, habilidades: [] });
const carta = (nombre: string, extra: Partial<DefCarta> = {}, efectos: Efecto[] = [], palabrasClave: PalabraClave[] = []) => ({
  def: {
    ...base,
    nombre,
    ...extra,
    palabrasClave,
    habilidades: efectos.length ? [{ nombre: "h", activador: "al_entrar" as const, requisito: { tipo: "indie" as const }, efectos, texto: "" }] : [],
  },
});

const luna = carta("Luna", { coste: 5, ataque: 2, defensa: 7, salud: 4, facciones: ["elfs", "glove"] }, [{ tipo: "robar", n: 1 }]);
const mizu = carta("Mizu", { coste: 2, ataque: 6, defensa: 1, salud: 4, facciones: ["glove"] }, [{ tipo: "pagar_viewers", n: 1 }, { tipo: "robar", n: 2 }]);
const nero = carta("Nero", { coste: 2, ataque: 2, defensa: 3, salud: 9, facciones: ["nether"] }, [], ["guardia"]);
const todas = [luna, mizu, nero];
const nombres = (f: Partial<FiltroDeCartas>) => filtrarCartas(todas, { ...SIN_FILTRO, ...f }).map((c) => c.def.nombre);

describe("filtrar", () => {
  test("sin nada elegido salen todas, en su orden", () => {
    expect(nombres({})).toEqual(["Luna", "Mizu", "Nero"]);
  });

  test("una facción madre incluye a sus subfacciones; la subfacción, solo a las suyas", () => {
    expect(nombres({ faccion: "glove" })).toEqual(["Luna", "Mizu"]);
    expect(nombres({ faccion: "elfs" })).toEqual(["Luna"]);
  });

  test("por efecto mira todos los de la carta, también las palabras clave y los de un Canje", () => {
    expect(nombres({ efecto: "efecto:robar" })).toEqual(["Luna", "Mizu"]);
    expect(nombres({ efecto: "clave:guardia" })).toEqual(["Nero"]);
    expect(nombres({ efecto: "efecto:robar", faccion: "elfs" })).toEqual(["Luna"]);
    const canje = CARTAS_DE_APOYO.find((c) => c.tipo === "hechizo" && c.efectos.length)!;
    expect(filtrarCartas([{ def: canje }, luna], { ...SIN_FILTRO, efecto: `efecto:${canje.efectos[0].tipo}` }).map((c) => c.def)).toContain(canje);
  });
});

test("ordena por cada número en los dos sentidos; los empates, por Coste y nombre", () => {
  expect(nombres({ orden: "coste" })).toEqual(["Mizu", "Nero", "Luna"]);
  expect(nombres({ orden: "ataque", mayorPrimero: true })).toEqual(["Mizu", "Nero", "Luna"]);
  expect(nombres({ orden: "defensa", mayorPrimero: true })).toEqual(["Luna", "Nero", "Mizu"]);
  expect(nombres({ orden: "salud", mayorPrimero: true })).toEqual(["Nero", "Mizu", "Luna"]);
  expect(nombres({ orden: "salud" })).toEqual(["Mizu", "Luna", "Nero"]);
  expect(todas[0]).toBe(luna);
});

test("las facciones se ofrecen una vez, por nombre y con su madre", () => {
  const f = (slug: string, label: string, extra = {}): FichaTcg["facciones"][number] => ({ slug, label, icono: null, ...extra });
  const elfs = f("elfs", "Glovecaller (Elfs)", { madres: ["glove"], madreLabel: "Glovecaller" });
  expect(opcionesDeFaccion([f("nether", "Netherbane"), elfs, elfs])).toEqual([
    { id: "glove", nombre: "Glovecaller" },
    { id: "elfs", nombre: "Glovecaller › Elfs" },
    { id: "nether", nombre: "Netherbane" },
  ]);
});

test("solo se ofrecen los efectos que alguna carta tiene, con su grupo", () => {
  expect(opcionesDeEfecto(todas.map((c) => c.def))).toEqual([
    { grupo: "Básicos", opciones: [{ id: "efecto:robar", nombre: "Robar cartas" }] },
    { grupo: "Viewers", opciones: [{ id: "efecto:pagar_viewers", nombre: "Pagar Viewers (coste)" }] },
    { grupo: "Palabras clave", opciones: [{ id: "clave:guardia", nombre: "Guardia (Provocación)" }] },
  ]);
});
