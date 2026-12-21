// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/** Catálogo TCG v19 de mad (2026-12-21): datos completos y clasificación contra el motor. */
import { describe, expect, it } from "vitest";

import { ACTIVADORES, validarHabilidad } from "@/shared/tcg-habilidades.mjs";

import {
  CATALOGO,
  EXCEPCIONES_V19,
  entradaCatalogo,
  filtrarCatalogo,
  plantillaDeCatalogo,
  resumenCatalogo,
} from "./catalogo";
import { FILAS_V19 } from "./catalogo-datos";

describe("catálogo v19", () => {
  it("trae los 309 efectos de la planilla, sin ids repetidos ni campos vacíos clave", () => {
    expect(FILAS_V19).toHaveLength(309);
    expect(new Set(FILAS_V19.map((f) => f.id)).size).toBe(309);
    expect(FILAS_V19[0]).toMatchObject({ id: "DCK-0011", excepcion: "Una vez por turno" });
    expect(FILAS_V19.at(-1)).toMatchObject({ id: "CTL-0312", excepcion: "Al ser enviada a Hiatus" });
    for (const f of FILAS_V19) {
      expect(f.accion && f.categoria && f.excepcion).toBeTruthy();
    }
  });

  it("las 20 excepciones: 19 tienen activador en el motor y cada una está en el formulario", () => {
    expect(EXCEPCIONES_V19).toHaveLength(20);
    const ids = new Set(ACTIVADORES.map((a) => a.id));
    for (const x of EXCEPCIONES_V19) {
      if (x.activador) {
        expect(ids.has(x.activador)).toBe(true);
      }
    }
    expect(EXCEPCIONES_V19.filter((x) => !x.activador).map((x) => x.nombre)).toEqual(["Al finalizar cadena"]);
    // Todas las excepciones que usa la planilla están en la tabla.
    const nombres = new Set(EXCEPCIONES_V19.map((x) => x.nombre));
    expect(FILAS_V19.filter((f) => !nombres.has(f.excepcion)).map((f) => f.id)).toEqual([]);
  });

  it("todo queda clasificado: existe, palabra clave, regla o roster con su motivo", () => {
    const r = resumenCatalogo();
    expect(r.existe + r.claves + r.reglas + r.roster).toBe(309);
    expect(r).toMatchObject({ total: 309, claves: 23, reglas: 21, roster: 107, existe: 158 });
    for (const c of CATALOGO) {
      if (c.resultado.estado === "roster") {
        expect(c.resultado.motivo).not.toMatch(/Sin clasificar/);
      }
    }
  });

  it("cada plantilla de lo que existe pasa la validación del mantenedor", () => {
    let plantillas = 0;
    for (const c of CATALOGO) {
      const h = plantillaDeCatalogo(c);
      if (c.resultado.estado === "existe") {
        expect(h ? "ok" : c.id).toBe("ok");
      }
      if (!h) {
        continue;
      }
      plantillas += 1;
      const r = validarHabilidad(h);
      expect(r.ok ? "ok" : `${c.id}: ${JSON.stringify(r.errores)}`).toBe("ok");
    }
    expect(plantillas).toBe(158);
  });

  it("lo que ya existe no cambia: la excepción de la planilla pasa a ser el activador", () => {
    const sts = entradaCatalogo("STS-0091");
    expect(plantillaDeCatalogo(sts!)).toMatchObject({ activador: "una_vez_por_turno", efectos: [{ tipo: "ataque", n: 1, alcance: "propio_elegido" }] });
    const molido = entradaCatalogo("DCK-0017");
    expect(plantillaDeCatalogo(molido!)?.activador).toBe("al_hiatus");
    // Un aura va «Siempre» aunque la planilla diga otra excepción.
    expect(plantillaDeCatalogo(entradaCatalogo("STS-0098")!)).toMatchObject({ activador: "continua", efectos: [{ tipo: "aura_ataque", alcance: "todos_propios" }] });
    // Redirección al lado del atacante.
    expect(plantillaDeCatalogo(entradaCatalogo("RDR-0181")!)).toMatchObject({ activador: "al_ser_atacado", efectos: [{ tipo: "redirigir_ataque", alcance: "rival_elegido" }] });
    expect(entradaCatalogo("KEY-0216")?.resultado).toEqual({ estado: "clave", clave: "guardia" });
  });

  it("lo nuevo va al roster con el motivo", () => {
    expect(entradaCatalogo("CST-0020")?.resultado.estado).toBe("roster");
    expect(entradaCatalogo("RDR-0183")?.resultado.estado).toBe("roster");
    const token = entradaCatalogo("TKN-0250")?.resultado;
    expect(token?.estado === "roster" ? token.motivo : "").toMatch(/2\/2\/2/);
  });

  it("marca las mecánicas nuevas y se puede filtrar por ellas", () => {
    const r = resumenCatalogo();
    expect(r.mecanicas.cadena).toBeGreaterThan(0);
    expect(r.mecanicas.reaccion).toBeGreaterThan(0);
    expect(entradaCatalogo("EXC-0264")?.mecanicas).toContain("reaccion");
    expect(entradaCatalogo("ANL-0198")?.mecanicas).toContain("cadena");
    expect(filtrarCatalogo("", "reaccion").every((c) => c.mecanicas.includes("reaccion"))).toBe(true);
    expect(filtrarCatalogo("redireccionar ataque").map((c) => c.id)).toEqual(["RDR-0179", "RDR-0180", "RDR-0181", "RDR-0182"]);
    expect(filtrarCatalogo("", "", "Tokens Invocables")).toHaveLength(3);
  });
});
