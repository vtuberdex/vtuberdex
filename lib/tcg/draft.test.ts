// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
import { expect, test } from "vitest";

import { DERROTAS_DEL_DRAFT, mazoDeDraft, nivelDelDraft, opcionesDe, origenesDelDraft, PASOS_DEL_DRAFT, serieTerminada, VICTORIAS_DEL_DRAFT, type CartaDeDraft } from "./draft";
import type { DefCarta, Rareza } from "./tipos";

const RAREZAS: Rareza[] = ["normal", "rara", "epica", "legendaria"];
const carta = (i: number, rareza: Rareza): CartaDeDraft => ({
  clave: `v:${i}`,
  def: { codigo: `V${i}`, slug: `v-${i}`, nombre: `V${i}`, tipo: "vtuber", coste: 1, rareza, facciones: [], salud: 1, ataque: 1, defensa: 1, texto: "" } as unknown as DefCarta,
});
const vtubers = Array.from({ length: 80 }, (_, i) => carta(i, RAREZAS[i % 4]));
const apoyos = Array.from({ length: 20 }, (_, i) => ({ codigo: `S${i}`, nombre: `S${i}`, tipo: "hechizo", coste: 1, rareza: "normal", texto: "", facciones: [] }) as unknown as DefCarta);

/** Elige siempre la primera. */
function completo(semilla: string) {
  const elegidas: CartaDeDraft[] = [];
  for (const rareza of PASOS_DEL_DRAFT) {
    const tres = opcionesDe(semilla, elegidas.map((c) => c.clave), vtubers);
    expect(tres.map((c) => c.def.rareza)).toEqual([rareza, rareza, rareza]);
    expect(new Set([...tres, ...elegidas]).size).toBe(3 + elegidas.length);
    elegidas.push(tres[0]);
  }
  return elegidas;
}

test("cada paso ofrece tres de la misma rareza, sin repetir las que ya tiene, y al final ninguna", () => {
  const elegidas = completo("ana");
  expect(opcionesDe("ana", elegidas.map((c) => c.clave), vtubers)).toEqual([]);
});

test("recargar enseña las mismas tres; otro jugador ve otras", () => {
  const de = (semilla: string) => opcionesDe(semilla, [], vtubers).map((c) => c.clave);
  expect(opcionesDe("ana", [], [...vtubers].reverse()).map((c) => c.clave)).toEqual(de("ana"));
  expect(["beto", "caro", "dani"].some((x) => de(x).join() !== de("ana").join())).toBe(true);
  // Si faltan de esa rareza, se completa con otras.
  expect(opcionesDe("ana", [], vtubers.filter((v) => v.def.rareza !== "rara"))).toHaveLength(3);
});

test("el mazo es de 40 y no cambia entre duelos", () => {
  const defs = completo("ana").map((c) => c.def);
  const { codigos } = mazoDeDraft("ana", defs, apoyos);
  expect(codigos).toHaveLength(40);
  expect(defs.every((d) => codigos.includes(d.codigo))).toBe(true);
  expect(mazoDeDraft("ana", defs, apoyos).codigos).toEqual(codigos);
});

test("la serie sube de nivel, acaba por victorias o derrotas y premia desde dos", () => {
  expect([0, 1, 2].map(nivelDelDraft)).toEqual(["normal", "normal", "dificil"]);
  expect(serieTerminada({ victorias: VICTORIAS_DEL_DRAFT, derrotas: 0 })).toBe(true);
  expect(serieTerminada({ victorias: 2, derrotas: DERROTAS_DEL_DRAFT })).toBe(true);
  expect(serieTerminada({ victorias: 2, derrotas: 1 })).toBe(false);
  expect([0, 1, 2, 3].map((v) => origenesDelDraft("2026-12-24", v).length)).toEqual([0, 0, 1, 2]);
});
