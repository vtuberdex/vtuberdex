// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
import { expect, test } from "vitest";

import { reversoPorId, tableroPorId } from "@/components/game/cosmeticos";
import { COLECCIONES, cosmeticoPorId, PRECIO_DE_COSMETICO, TIPOS_DE_COSMETICO } from "@/shared/tcg-cosmeticos.mjs";
import { CENTAVOS_POR_PAQUETE, solaresPor } from "@/shared/tcg-fragmentos.mjs";

import { LOGROS, tituloDe } from "./logros";

test("cada colección tiene sus cuatro piezas, y lo que no existe no es un cosmético", () => {
  for (const { id, titulo } of COLECCIONES) {
    for (const tipo of TIPOS_DE_COSMETICO) {
      expect(cosmeticoPorId(`${tipo}:${id}`)).toMatchObject({ id: `${tipo}:${id}`, tipo, coleccion: id, precio: PRECIO_DE_COSMETICO[tipo] });
    }
    expect(tituloDe(`titulo:${id}`)).toBe(titulo);
    expect(reversoPorId(`reverso:${id}`)).toBeTypeOf("function");
    expect(tableroPorId(`tablero:${id}`)?.pintar).toBeTypeOf("function");
  }
  for (const raro of [null, undefined, "", "marco", "marco:", "marco:nada", "eclipse", "clip", "marco:eclipse ", "constructor:eclipse", ["marco:eclipse", "x"], 7]) {
    expect(cosmeticoPorId(raro)).toBeNull();
  }
  // Una pieza en el sitio de otra se pinta como si no llevara nada.
  expect(reversoPorId("tablero:luna")).toBeNull();
  expect(tableroPorId("reverso:luna")).toBeNull();
});

test("el paquete más pequeño alcanza justo para una pieza grande", () => {
  expect(PRECIO_DE_COSMETICO.marco % solaresPor(CENTAVOS_POR_PAQUETE)).toBe(0);
  expect(solaresPor(CENTAVOS_POR_PAQUETE) % PRECIO_DE_COSMETICO.titulo).toBe(0);
});

test("ningún título de la tienda se confunde con uno que se gana jugando", () => {
  const ganados = new Set(LOGROS.map((l) => l.titulo.toLowerCase()));
  expect(COLECCIONES.filter((c) => ganados.has(c.titulo.toLowerCase()))).toEqual([]);
  expect(tituloDe("clip")).toBe("Primer clip");
  expect(tituloDe("marco:luna:x")).toBeUndefined();
});
