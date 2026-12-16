// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

import { leerVolumen, PISTAS, siguientePista, VOLUMEN_INICIAL } from "./musica";

describe("música de fondo", () => {
  it("elige la siguiente al azar, nunca repite la que sonaba y puede salir cualquier otra", () => {
    for (let actual = 0; actual < PISTAS.length; actual++) {
      const salidas = new Set<number>();
      for (let paso = 0; paso < 20; paso++) {
        const n = siguientePista(actual, PISTAS.length, () => paso / 20);
        expect(n).not.toBe(actual);
        expect(n).toBeGreaterThanOrEqual(0);
        expect(n).toBeLessThan(PISTAS.length);
        salidas.add(n);
      }
      expect(salidas.size).toBe(PISTAS.length - 1);
    }
    expect(siguientePista(0, 1)).toBe(0);
  });

  it("cada pista existe en public/ y tiene su crédito", () => {
    const creditos = fs.readFileSync(path.join(process.cwd(), "public/game/musica/CREDITS.md"), "utf8");
    for (const p of PISTAS) {
      expect(fs.existsSync(path.join(process.cwd(), "public", p.archivo))).toBe(true);
      expect(creditos).toContain(path.basename(p.archivo));
      expect(creditos).toContain(p.autor);
    }
  });

  it("el volumen guardado se acota a 0–1 y cae al inicial si no es un número", () => {
    expect(leerVolumen("0.5")).toBe(0.5);
    expect(leerVolumen("3")).toBe(1);
    expect(leerVolumen("-1")).toBe(0);
    expect(leerVolumen(null)).toBe(VOLUMEN_INICIAL);
    expect(leerVolumen("abc")).toBe(VOLUMEN_INICIAL);
    expect(leerVolumen("")).toBe(VOLUMEN_INICIAL);
  });
});
