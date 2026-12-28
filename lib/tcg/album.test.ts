// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
import { expect, test } from "vitest";

import { avancePorRareza, enPaginas, filtrar, mejorable, reciclables, type Hueco } from "./album";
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

test("una copia extra mejora la carta: mientras no lo haga, «Reciclar repetidas» no la toca", () => {
  const base = { clave: "v:1", numero: 1, rareza: "normal" as const, copias: 4, sobran: 3, extra: true as const };
  const sin = { ...base, carta: { codigo: "x" } } as Hueco;
  const con = { ...base, carta: { codigo: "x", mejorada: true } } as Hueco;
  expect([mejorable(sin), reciclables(sin)]).toEqual([true, 0]);
  expect([mejorable(con), reciclables(con)]).toEqual([false, 3]);
  expect([mejorable({ ...sin, extra: undefined }), reciclables({ ...sin, extra: undefined })]).toEqual([false, 3]);
  expect(filtrar([sin, { ...sin, extra: undefined }], "extra", null)).toEqual([sin]);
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
