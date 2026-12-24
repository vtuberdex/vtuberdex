/** Registro de errores que lee el vigía: qué se guarda, qué se oculta y que nunca rompe a quien registra. */
import { existsSync, mkdtempSync, readFileSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ARCHIVO_DE_ERRORES, limpiar, registrarErrores } from "@/lib/errores-app.mjs";

const original = console.error;
let dir: string;
const lineas = () =>
  readFileSync(path.join(dir, ARCHIVO_DE_ERRORES), "utf8")
    .trim()
    .split("\n")
    .map((l) => JSON.parse(l) as { cuando: string; mensaje: string });

describe("registrarErrores", () => {
  beforeEach(() => {
    dir = mkdtempSync(path.join(tmpdir(), "errores-"));
    console.error = vi.fn();
  });
  afterEach(() => {
    console.error = original;
  });

  it("guarda cada console.error y lo sigue mostrando en la consola", () => {
    const consola = console.error;
    registrarErrores(dir);
    console.error("[game] cuenta:", new Error("SQLITE_BUSY"));
    expect(lineas()).toEqual([{ cuando: expect.stringMatching(/^\d{4}-/), mensaje: "[game] cuenta: SQLITE_BUSY" }]);
    expect(consola).toHaveBeenCalledTimes(1);
  });

  it("no guarda correos, enlaces con token ni códigos", () => {
    registrarErrores(dir);
    console.error("a ana.perez+x@gmail.com con https://x.com/verificar#t=AbC123-xyz y ABCD-EFGH-JKMN, token kJ8s0dPq2LmN4bVc6XzA1qWe");
    const [{ mensaje }] = lineas();
    expect(mensaje).not.toMatch(/ana|gmail|AbC123|ABCD|kJ8s/);
  });

  it("si no puede escribir, no lanza: el error original no se pierde por esto", () => {
    const consola = console.error;
    registrarErrores(path.join(dir, "no", "existe"));
    expect(() => console.error("algo")).not.toThrow();
    expect(consola).toHaveBeenCalledWith("algo");
  });

  it("una avalancha no llena el disco: el archivo se recorta y queda una sola copia vieja", () => {
    registrarErrores(dir, { tope: 2000 });
    for (let i = 0; i < 200; i += 1) {
      console.error(`fallo número ${i}`);
    }
    expect(statSync(path.join(dir, ARCHIVO_DE_ERRORES)).size).toBeLessThan(2200);
    expect(existsSync(path.join(dir, `${ARCHIVO_DE_ERRORES}.1`))).toBe(true);
    expect(lineas().at(-1)?.mensaje).toBe("fallo número 199");
  });

  it("los avisos de Node no son errores de la web", () => {
    registrarErrores(dir);
    console.error("(node:594) ExperimentalWarning: SQLite is an experimental feature");
    expect(existsSync(path.join(dir, ARCHIVO_DE_ERRORES))).toBe(false);
  });

  it("registrarlo dos veces no duplica las líneas", () => {
    registrarErrores(dir);
    registrarErrores(dir);
    console.error("uno");
    expect(lineas()).toHaveLength(1);
  });
});

describe("limpiar", () => {
  it("deja una sola línea y recorta lo largo", () => {
    expect(limpiar(`uno\n  dos ${"palabra ".repeat(200)}`)).toMatch(/^uno dos/);
    expect(limpiar("x ".repeat(2000)).length).toBeLessThanOrEqual(400);
  });

  it("respeta lo que sirve para entender el error", () => {
    expect(limpiar("[images] character/gkuro-monochrome.webp: ENOENT /var/lib/vtuberdex/data")).toBe(
      "[images] character/gkuro-monochrome.webp: ENOENT /var/lib/vtuberdex/data",
    );
  });
});
