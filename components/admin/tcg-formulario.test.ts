// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
import { describe, expect, it } from "vitest";

import {
  ACTIVADORES,
  EFECTOS_CONTINUOS,
  GRUPOS_DE_ACTIVADOR,
  motivoHabilidadDeEscenario,
  TIPOS_DE_EFECTO,
  validarHabilidad,
} from "@/shared/tcg-habilidades.mjs";

import { textoDeEfecto } from "@/lib/tcg/cartas";
import type { Efecto } from "@/lib/tcg/tipos";

import {
  BORRADOR_VACIO,
  asignacionResuelta,
  borradorDesdeGlosario,
  efectoDeTipo,
  filtrarHabilidades,
  habilidadesBaseQueFaltan,
  habilidadesParaCrear,
  faccionAjena,
  usosPorHabilidad,
  vistaPrevia,
} from "./tcg-formulario";

/** El bono de Escenario por Facción no tiene facción por defecto: el mantenedor obliga a elegirla. */
const conFaccionObligatoria = <T extends { tipo: string }>(ef: T) => (ef.tipo === "bono_faccion" ? { ...ef, faccion: "abyssal" } : ef);

describe("formulario de habilidades TCG", () => {
  it("el borrador vacío ya es una habilidad válida salvo por el nombre", () => {
    expect(validarHabilidad(BORRADOR_VACIO).ok).toBe(false);
    expect(validarHabilidad({ ...BORRADOR_VACIO, nombre: "Saludo" }).ok).toBe(true);
  });

  it("al cambiar de tipo conserva número y alcance si el nuevo los pide", () => {
    expect(efectoDeTipo("defensa", { tipo: "ataque", n: 3, alcance: "todos_propios" })).toEqual({
      tipo: "defensa",
      n: 3,
      alcance: "todos_propios",
    });
    expect(efectoDeTipo("robar", { tipo: "danar", n: 2, alcance: "rival_aleatorio" })).toEqual({ tipo: "robar", n: 2 });
    expect(efectoDeTipo("danar")).toEqual({ tipo: "danar", n: 1, alcance: "rival_aleatorio" });
    expect(efectoDeTipo("aura_ataque")).toEqual({ tipo: "aura_ataque", n: 1, alcance: "otros_propios_faccion" });
  });

  it("cada tipo de efecto nace válido para el servidor", async () => {
    const { EFECTOS_CONTINUOS, TIPOS_DE_EFECTO } = await import("@/shared/tcg-habilidades.mjs");
    for (const t of TIPOS_DE_EFECTO) {
      const activador = EFECTOS_CONTINUOS.has(t.id) ? "continua" : "al_entrar";
      const ef = conFaccionObligatoria(efectoDeTipo(t.id));
      const r = validarHabilidad({ ...BORRADOR_VACIO, nombre: "x", activador, efectos: [ef] });
      expect(r.ok, t.id).toBe(true);
      // Y su texto de carta se genera (ningún efecto queda sin redactar).
      expect(vistaPrevia({ ...BORRADOR_VACIO, nombre: "x", activador, efectos: [ef] }), t.id).toMatch(/\.$/);
    }
  });

  it("la vista previa es el texto de la carta", () => {
    expect(vistaPrevia({ ...BORRADOR_VACIO, nombre: "Saludo" })).toBe("Al entrar · Indie: Roba 1 carta.");
  });

  it("el texto propio reemplaza solo la descripción del efecto, no el cuándo ni el requisito", () => {
    expect(vistaPrevia({ ...BORRADOR_VACIO, nombre: "Saludo", textoPropio: "Saluda al chat y roba." })).toBe(
      "Al entrar · Indie: Saluda al chat y roba.",
    );
    expect(vistaPrevia({ ...BORRADOR_VACIO, nombre: "Saludo", textoPropio: "   " })).toBe("Al entrar · Indie: Roba 1 carta.");
  });

  it("cuenta en cuántas cartas está cada habilidad", () => {
    const usos = usosPorHabilidad([{ habilidades: [1, 2] }, { habilidades: [2] }, { habilidades: null }]);
    expect(usos.get(1)).toBe(1);
    expect(usos.get(2)).toBe(2);
  });

  it("avisa de una habilidad de Facción en un VTuber sin facciones (Indie nunca)", () => {
    const deFaccion = { requisito: { tipo: "faccion" as const } };
    expect(faccionAjena(deFaccion, [])).toBe(true);
    expect(faccionAjena(deFaccion, ["abyssal"])).toBe(false);
    expect(faccionAjena({ requisito: { tipo: "indie" } }, [])).toBe(false);
  });

  it("resuelve los ids marcados en habilidades, en orden y sin las que ya no existen", () => {
    const h = (id: number, nombre: string) => ({ ...BORRADOR_VACIO, id, nombre, actualizado: "" });
    const r = asignacionResuelta([2, 9, 1], null, [h(1, "Uno"), h(2, "Dos")]);
    expect(r.habilidades?.map((x) => x.nombre)).toEqual(["Dos", "Uno"]);
    expect(r.claves).toBeNull();
    expect(asignacionResuelta(null, [], []).habilidades).toBeNull();
  });
});

describe("partir del glosario de la planilla", () => {
  it("una habilidad sola llena un borrador válido y con texto", () => {
    const r = borradorDesdeGlosario("H-46");
    expect(r?.borrador.efectos[0]).toMatchObject({ tipo: "otorgar_clave", clave: "robo_de_vida" });
    expect(validarHabilidad(r?.borrador).ok).toBe(true);
    expect(vistaPrevia(r?.borrador as NonNullable<typeof r>["borrador"])).toMatch(/Robo de vida/);
    expect(r?.aproximada?.[0]).toMatch(/Drenaje de Vida/);
  });

  it("una combinación dice su código y avisa si va en dos habilidades", () => {
    const junta = borradorDesdeGlosario("H-01", "H-02");
    expect(junta?.combinacion).toBe("P-0001");
    expect(junta?.borrador.efectos.map((e) => e.tipo)).toEqual(["robar", "descartar_rival"]);
    expect(junta?.aviso).toBeUndefined();
    const doble = borradorDesdeGlosario("H-01", "H-24");
    expect(doble?.aviso).toMatch(/dos habilidades/);
  });

  it("lo que el motor no soporta no llena nada", () => {
    expect(borradorDesdeGlosario("H-52")).toBeNull();
    expect(borradorDesdeGlosario("H-01", "H-56")).toBeNull();
    expect(borradorDesdeGlosario("H-99")).toBeNull();
  });
});

describe("crear habilidades desde el glosario", () => {
  it("una combinación da las habilidades listas para guardar", () => {
    const r = habilidadesParaCrear("H-01", "H-02");
    expect(r?.combinacion).toBe("P-0001");
    expect(r?.habilidades).toHaveLength(1);
    expect(r?.habilidades.every((h) => validarHabilidad(h).ok)).toBe(true);
    expect(habilidadesParaCrear("H-01", "H-24")?.habilidades).toHaveLength(2);
    expect(habilidadesParaCrear("H-56")).toBeNull();
  });

  it("la inmunidad a una facción pide pasar por el formulario", () => {
    expect(habilidadesParaCrear("H-25")?.pideFaccion).toBe(true);
    expect(habilidadesParaCrear("H-24")?.pideFaccion).toBe(false);
  });

  it("las base que faltan son las del glosario que no están por nombre (y todas validan)", () => {
    const todas = habilidadesBaseQueFaltan([]);
    // 53 con soporte, menos la inmunidad a una facción.
    expect(todas).toHaveLength(52);
    expect(todas.every((h) => validarHabilidad(h).ok)).toBe(true);
    expect(habilidadesBaseQueFaltan([{ nombre: "robar" }, { nombre: "Ceguera" }])).toHaveLength(50);
  });

  it("buscar filtra por nombre o texto sin tildes y conserva las marcadas", () => {
    const lista = [
      { id: 1, nombre: "Robar" },
      { id: 2, nombre: "Parálisis" },
      { id: 3, nombre: "Escudo" },
    ];
    expect(filtrarHabilidades(lista, "paralisis").map((h) => h.id)).toEqual([2]);
    expect(filtrarHabilidades(lista, "paralisis", [3]).map((h) => h.id)).toEqual([2, 3]);
    expect(filtrarHabilidades(lista, "defensa", [], (h) => (h.id === 3 ? "+2 de Defensa" : "")).map((h) => h.id)).toEqual([3]);
    expect(filtrarHabilidades(lista, "  ")).toHaveLength(3);
  });
});

describe("lista de efectos (catálogo v19 sumado al desplegable)", () => {
  it("cada efecto de la lista nace válido con sus valores por defecto y se lee en la carta", () => {
    for (const t of TIPOS_DE_EFECTO) {
      const ef = conFaccionObligatoria(efectoDeTipo(t.id));
      const activador = EFECTOS_CONTINUOS.has(t.id) ? "continua" : "al_entrar";
      const r = validarHabilidad({ nombre: "X", activador, requisito: { tipo: "indie" }, efectos: [ef] });
      expect(r.ok ? "ok" : `${t.id}: ${JSON.stringify(r.errores)}`).toBe("ok");
      expect(textoDeEfecto(ef as Efecto).length).toBeGreaterThan(5);
    }
  });

  it("los nuevos van en los grupos de siempre y en grupos nuevos: Control por Coste, Cadena y reacción, Escenarios por Facción", () => {
    const grupos = new Set(TIPOS_DE_EFECTO.map((t) => ("grupo" in t ? t.grupo : "Básicos")));
    expect(grupos.has("Control por Coste")).toBe(true);
    expect(grupos.has("Cadena y reacción")).toBe(true);
    expect(grupos.has("Escenarios por Facción")).toBe(true);
    // 57 que ya estaban (sin cambios), 31 del catálogo v19, el bono de Escenario por Facción y
    // «Robar cartas de la mano rival» (Ritcher, 2026-12-22).
    expect(TIPOS_DE_EFECTO.length).toBe(90);
  });

  it("el bono de Escenario por Facción pide la facción", () => {
    const sin = validarHabilidad({ nombre: "X", activador: "continua", requisito: { tipo: "indie" }, efectos: [efectoDeTipo("bono_faccion")] });
    expect(sin.ok).toBe(false);
    expect(efectoDeTipo("bono_faccion")).toEqual({ tipo: "bono_faccion", n: 1, stats: "todos" });
    const ef: Efecto = { tipo: "bono_faccion", n: 1, stats: "ataque_salud", faccion: "abyssal" };
    expect(textoDeEfecto(ef)).toBe("Tus VTubers de la facción abyssal tienen +1 de Ataque y Salud.");
  });

  it("«Se activa» va agrupado como la hoja Excepciones_Reglas: Base, Nuevas (v15) y Del motor", () => {
    expect(GRUPOS_DE_ACTIVADOR).toEqual(["Base", "Nuevas (v15)", "Del motor"]);
    expect(ACTIVADORES.every((a) => GRUPOS_DE_ACTIVADOR.includes(a.grupo))).toBe(true);
    expect(ACTIVADORES.filter((a) => a.grupo === "Nuevas (v15)").map((a) => a.id)).toEqual([
      "al_robar",
      "al_descartar",
      "al_curar_pv",
      "al_ganar_viewers",
      "al_anular",
      "al_equipar_arma",
      "al_activar_escenario",
      "al_invocar_token",
      "al_finalizar_cadena",
    ]);
  });

  it("acepta el requisito Insignia (y un Escenario también puede llevarlo)", () => {
    const h = { nombre: "Emote", activador: "al_entrar", requisito: { tipo: "insignia" }, efectos: [{ tipo: "robar", n: 1 }] };
    expect(validarHabilidad(h).ok).toBe(true);
    expect(motivoHabilidadDeEscenario(h)).toBeNull();
    expect(motivoHabilidadDeEscenario({ ...h, requisito: { tipo: "faccion" } })).not.toBeNull();
  });
});
