// @vitest-environment node
import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import {
  ESQUEMA,
  revisarEntorno,
  validarEntorno,
  variable,
} from "@/lib/entorno.mjs";

const registroMudo = () => ({ warn: vi.fn(), error: vi.fn() });

describe("revisarEntorno", () => {
  it("un entorno vacío es válido (la app arranca en local sin nada)", () => {
    expect(revisarEntorno({}).ok).toBe(true);
  });

  it("las vacías cuentan como ausentes", () => {
    expect(revisarEntorno({ TURSO_DATABASE_URL: "  " }).ok).toBe(true);
  });

  it("nombra la variable y el problema sin mostrar el valor", () => {
    const r = revisarEntorno({
      TURSO_DATABASE_URL: "base-sin-esquema",
      VTUBERDEX_SMTP_PORT: "veinticinco",
      VTUBERDEX_ADMIN_EMAILS: "a@b.cl, sin-arroba",
    });
    expect(r.ok).toBe(false);
    const texto = r.errores.join("\n");
    expect(texto).toMatch(/TURSO_DATABASE_URL/);
    expect(texto).toMatch(/VTUBERDEX_SMTP_PORT/);
    expect(texto).toMatch(/VTUBERDEX_ADMIN_EMAILS/);
    expect(texto).not.toMatch(/base-sin-esquema|veinticinco|sin-arroba/);
  });

  it("acepta las URL de base que usa la app", () => {
    for (const url of [
      "libsql://x.turso.io",
      "https://x.turso.io",
      "file:/var/lib/vtuberdex/ediciones.db",
    ]) {
      expect(revisarEntorno({ VTUBERDEX_DB_URL: url }).ok).toBe(true);
    }
  });

  it("avisa de lo que no rompe pero conviene revisar", () => {
    const r = revisarEntorno({
      VTUBERDEX_STATS_TOKEN: "corto",
      VTUBERDEX_MC_AGENTE_SOCKET: "/run/agente.sock",
    });
    expect(r.ok).toBe(true);
    expect(r.advertencias.join("\n")).toMatch(/VTUBERDEX_LIKES_SAL/);
    expect(r.advertencias.join("\n")).toMatch(/VTUBERDEX_STATS_TOKEN/);
    expect(r.advertencias.join("\n")).toMatch(/VTUBERDEX_MC_AGENTE_TOKEN/);
  });
});

describe("validarEntorno", () => {
  const roto = { VTUBERDEX_BLOB_BASE: "no-es-url" };

  it("en producción lanza con la configuración rota", () => {
    expect(() =>
      validarEntorno({ ...roto, NODE_ENV: "production" }, registroMudo()),
    ).toThrow(/VTUBERDEX_BLOB_BASE/);
  });

  it("fuera de producción solo lo registra", () => {
    const registro = registroMudo();
    expect(validarEntorno(roto, registro).ok).toBe(false);
    expect(registro.error).toHaveBeenCalledOnce();
  });
});

describe("variable", () => {
  it("devuelve el valor validado, o undefined si falta o está mal", () => {
    expect(variable("VTUBERDEX_DB", { VTUBERDEX_DB: " /tmp/a.db " })).toBe(
      "/tmp/a.db",
    );
    expect(variable("VTUBERDEX_DB", {})).toBeUndefined();
    expect(
      variable("VTUBERDEX_BLOB_BASE", { VTUBERDEX_BLOB_BASE: "no-es-url" }),
    ).toBeUndefined();
  });

  it("rechaza nombres fuera del esquema (una errata no pasa en silencio)", () => {
    expect(() => variable("VTUBERDEX_DBB", {})).toThrow(/desconocida/);
  });

  it("lee process.env en cada llamada, sin caché", () => {
    const antes = process.env.VTUBERDEX_VOCES_DIR;
    try {
      process.env.VTUBERDEX_VOCES_DIR = "/uno";
      expect(variable("VTUBERDEX_VOCES_DIR")).toBe("/uno");
      process.env.VTUBERDEX_VOCES_DIR = "/dos";
      expect(variable("VTUBERDEX_VOCES_DIR")).toBe("/dos");
    } finally {
      if (antes === undefined) {
        delete process.env.VTUBERDEX_VOCES_DIR;
      } else {
        process.env.VTUBERDEX_VOCES_DIR = antes;
      }
    }
  });
});

describe("el esquema cubre todo lo que lee la web", () => {
  function fuentes(dir: string): string[] {
    return readdirSync(dir).flatMap((nombre) => {
      const ruta = path.join(dir, nombre);
      if (statSync(ruta).isDirectory()) {
        return fuentes(ruta);
      }
      return /\.(m?js|tsx?)$/.test(nombre) && !/\.test\./.test(nombre)
        ? [ruta]
        : [];
    });
  }

  it("cada `env.X` de app/ y lib/ está en el esquema", () => {
    const conocidas = new Set(Object.keys(ESQUEMA.shape));
    const faltan = new Set<string>();
    for (const archivo of [...fuentes("app"), ...fuentes("lib")]) {
      const codigo = readFileSync(archivo, "utf8");
      for (const m of codigo.matchAll(/\benv\.([A-Z][A-Z0-9_]+)/g)) {
        if (!conocidas.has(m[1]) && !m[0].includes("VITE_")) {
          faltan.add(`${m[1]} (${archivo})`);
        }
      }
      for (const m of codigo.matchAll(/variable\("([A-Z0-9_]+)"/g)) {
        if (!conocidas.has(m[1])) {
          faltan.add(`${m[1]} (${archivo})`);
        }
      }
    }
    expect([...faltan]).toEqual([]);
  });
});
