// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
import { expect, test } from "vitest";

import { avancePorRareza, enPaginas, filtrar, type Hueco } from "./album";
import type { DefCarta } from "./tipos";

const carta = {} as DefCarta;
const huecos: Hueco[] = [
  { clave: "x", numero: 1, rareza: "normal", carta, copias: 2 },
  { clave: "x", numero: 2, rareza: "rara" },
  { clave: "x", numero: 3, rareza: "normal" },
  { clave: "x", numero: null, rareza: "rara", carta, copias: 1 },
];
const numeros = (h: Hueco[]) => h.map((x) => x.numero);

test("filtra por lo que se tiene y por rareza", () => {
  expect(numeros(filtrar(huecos, "todas", null))).toEqual([1, 2, 3, null]);
  expect(numeros(filtrar(huecos, "tengo", null))).toEqual([1, null]);
  expect(numeros(filtrar(huecos, "faltan", "normal"))).toEqual([3]);
});

test("cuenta lo que falta de cada rareza", () => {
  expect(avancePorRareza(huecos)).toEqual({
    normal: { tengo: 1, total: 2 },
    rara: { tengo: 1, total: 2 },
    epica: { tengo: 0, total: 0 },
    legendaria: { tengo: 0, total: 0 },
  });
});

test("nueve por página, y la última con lo que quede", () => {
  expect(enPaginas(Array.from({ length: 20 }, () => huecos[0])).map((p) => p.length)).toEqual([9, 9, 2]);
  expect(enPaginas([])).toEqual([]);
});
