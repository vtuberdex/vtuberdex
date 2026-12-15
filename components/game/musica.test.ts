// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

import { leerVolumen, PISTAS, siguientePista, VOLUMEN_INICIAL } from "./musica";

describe("música de fondo", () => {
  it("recorre la lista y vuelve a empezar tras la última", () => {
    const orden = [0];
    for (let i = 0; i < PISTAS.length; i++) {
      orden.push(siguientePista(orden[orden.length - 1]));
    }
    expect(orden).toEqual([0, 1, 2, 3, 4, 0]);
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
