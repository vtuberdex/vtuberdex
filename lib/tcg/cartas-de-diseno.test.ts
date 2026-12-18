// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/**
 * Cartas de DISEÑO editables en el mantenedor (mad, 2026-12-18: «necesito crear y editar las cartas
 * antiguas de canjes y escenario»): cada una se convierte en un borrador de carta creada que pasa la
 * validación compartida, y la editada ocupa el lugar y el código de la original.
 */
import { describe, expect, it } from "vitest";

import {
  motivoHabilidadDeEscenario,
  tipoDeCartaDeDiseno,
  validarCartaCreada,
  validarHabilidad,
} from "@/shared/tcg-habilidades.mjs";

import {
  borradorDeDiseno,
  CARTAS_DE_APOYO,
  cartasDeApoyo,
  CODIGOS_DE_DISENO,
  type CartaCreada,
} from "./cartas";

describe("borradorDeDiseno", () => {
  it("todas las cartas de diseño se convierten en un borrador que el servidor acepta", () => {
    for (const def of CARTAS_DE_APOYO) {
      const b = borradorDeDiseno(def);
      expect(b, def.codigo).not.toBeNull();
      if (!b) {
        continue;
      }
      expect(tipoDeCartaDeDiseno(def.codigo)).toBe(b.tipo);
      // Las habilidades van al catálogo del mantenedor: tienen que pasar su validación (y servir en un Escenario).
      for (const h of b.habilidades) {
        const v = validarHabilidad(h);
        expect(v.ok, `${def.codigo} ${h.nombre}`).toBe(true);
        if (b.tipo === "escenario") {
          expect(motivoHabilidadDeEscenario(h), def.codigo).toBeNull();
        }
      }
      const r = validarCartaCreada({ ...b, habilidades: b.habilidades.map((_, i) => i + 1) });
      expect(r.ok ? null : r.errores, def.codigo).toBeNull();
      if (r.ok) {
        expect(r.carta.reemplaza).toBe(def.codigo);
      }
    }
  });

  it("el objetivo de un Canje pasa a «a tu elección»", () => {
    const trolls = CARTAS_DE_APOYO.find((c) => c.codigo === "SUP-H3")!;
    expect(borradorDeDiseno(trolls)?.efectos).toEqual([{ tipo: "danar", n: 3, alcance: "rival_elegido" }]);
    const hidratarse = CARTAS_DE_APOYO.find((c) => c.codigo === "SUP-H5")!;
    expect(borradorDeDiseno(hidratarse)?.efectos.every((e) => "alcance" in e && e.alcance === "propio_elegido")).toBe(true);
  });

  it("trae las palabras clave con su número y lo asignado en el mantenedor", () => {
    const donacion = CARTAS_DE_APOYO.find((c) => c.codigo === "SUP-H6")!;
    expect(borradorDeDiseno(donacion)?.claves).toEqual([{ id: "donacion", n: 5 }]);
    const [conCoste] = cartasDeApoyo({
      asignaciones: { "sup-a1": { habilidades: null, claves: null, stats: { coste: 3 } } },
    });
    expect(borradorDeDiseno(conCoste)?.coste).toBe(3);
  });

  it("no convierte lo que no es de diseño", () => {
    const [creada] = cartasDeApoyo({ armas: [canje({ codigo: "CNJ-9", reemplaza: null })] }).slice(-1);
    expect(borradorDeDiseno(creada)).toBeNull();
  });
});

function canje(extra: Partial<CartaCreada>): CartaCreada {
  return {
    id: 9,
    tipo: "hechizo",
    codigo: "SUP-H1",
    nombre: "Clip viral (remasterizado)",
    rareza: "rara",
    coste: 3,
    salud: 0,
    ataque: 0,
    defensa: 0,
    efectos: [{ tipo: "robar", n: 3 }],
    habilidades: [],
    claves: [],
    portador: null,
    portadorNombre: null,
    imagen: "/api/game/armas/9/imagen?v=a",
    reemplaza: "SUP-H1",
    ...extra,
  };
}

describe("cartasDeApoyo con cartas de diseño editadas", () => {
  it("la editada ocupa el lugar y el código de la original", () => {
    const original = cartasDeApoyo();
    const conEditada = cartasDeApoyo({ armas: [canje({})] });
    expect(conEditada).toHaveLength(original.length);
    const i = original.findIndex((c) => c.codigo === "SUP-H1");
    expect(conEditada[i]).toMatchObject({
      codigo: "SUP-H1",
      nombre: "Clip viral (remasterizado)",
      coste: 3,
      imagen: "/api/game/armas/9/imagen?v=a",
    });
    expect(conEditada.filter((c) => c.codigo === "SUP-H1")).toHaveLength(1);
  });

  it("una carta nueva y una que reemplaza a un código inexistente se suman al final", () => {
    const original = cartasDeApoyo();
    const lista = cartasDeApoyo({
      armas: [canje({ id: 10, codigo: "CNJ-10", reemplaza: null }), canje({ id: 11, codigo: "SUP-H99", reemplaza: "SUP-H99" })],
    });
    expect(lista.map((c) => c.codigo).slice(original.length)).toEqual(["CNJ-10", "SUP-H99"]);
    expect(CODIGOS_DE_DISENO.has("SUP-H99")).toBe(false);
  });
});

describe("Canje de diseño con Donación a un VTuber propio", () => {
  it("la editada sigue curando al VTuber elegido mientras no elija con sus efectos", () => {
    const mensaje = cartasDeApoyo().find((c) => c.codigo === "SUP-H10")!;
    const b = borradorDeDiseno(mensaje)!;
    const editada = canje({ codigo: "SUP-H10", reemplaza: "SUP-H10", efectos: b.efectos, claves: b.claves });
    expect(cartasDeApoyo({ armas: [editada] }).find((c) => c.codigo === "SUP-H10")?.objetivo).toBe("vtuber_propio");
    const conEleccion = canje({
      codigo: "SUP-H10",
      reemplaza: "SUP-H10",
      efectos: [{ tipo: "salud", n: 1, alcance: "propio_elegido" }],
      claves: b.claves,
    });
    expect(cartasDeApoyo({ armas: [conEleccion] }).find((c) => c.codigo === "SUP-H10")?.objetivo).toBe("ninguno");
  });
});
