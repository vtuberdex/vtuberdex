// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
import { describe, expect, it } from "vitest";

import {
  armarMazo,
  CARTAS_DE_APOYO,
  cartaDeFicha,
  cartasDeApoyo,
  claveDeApoyo,
  costeDe,
  fichaJugable,
  filasJugables,
  rarezaDe,
  presupuestoBase,
  repartir,
  textoDeEfecto,
  topesDeStats,
  type FichaTcg,
} from "./cartas";
import { validarMazo } from "./motor";
import { REGLAS_POR_DEFECTO } from "./reglas";

function ficha(slug: string, extra: Partial<FichaTcg> = {}): FichaTcg {
  return {
    slug,
    nombre: slug,
    dex: 1,
    color: null,
    imagen: null,
    facciones: [],
    stats: null,
    powerScore: null,
    premium: null,
    habilidades: [],
    ...extra,
  };
}

describe("reparto de stats", () => {
  it("suma el presupuesto con cada stat entre 1 y su tope por Coste", () => {
    for (let coste = 1; coste <= 8; coste++) {
      const total = presupuestoBase(coste);
      const topes = topesDeStats(coste);
      for (const pesos of [[1, 1, 1], [1, 1.6, 0.6], [0.7, 1.8, 0.5], [9, 0.1, 0.1]]) {
        const r = repartir(total, pesos, topes);
        expect(r.reduce((a, b) => a + b, 0)).toBe(total);
        expect(Math.min(...r)).toBeGreaterThanOrEqual(1);
        r.forEach((v, i) => expect(v).toBeLessThanOrEqual(topes[i]));
      }
    }
  });

  it("el presupuesto crece 1,5 por Coste y el Ataque nunca pasa de Coste + 1", () => {
    expect([1, 2, 3, 4, 5, 6, 7, 8].map(presupuestoBase)).toEqual([5, 7, 8, 10, 11, 13, 14, 16]);
    expect(topesDeStats(1)).toEqual([3, 2, 3]);
    expect(topesDeStats(5)).toEqual([7, 6, 7]);
    expect(topesDeStats(8)).toEqual([9, 9, 9]);
    for (let i = 0; i < 300; i++) {
      const c = cartaDeFicha(ficha(`tope-${i}`, { stats: { hp: 900, attack: 900, defense: 50 }, powerScore: 1700 + i }));
      expect(c.ataque).toBeLessThanOrEqual(c.coste + 1);
    }
  });

  it("Equilibrado con Coste 4 da 5/4/4 como el ejemplo del reglamento", () => {
    expect(repartir(13, [1, 1, 1])).toEqual([5, 4, 4]);
  });
});

describe("carta desde ficha", () => {
  it("es determinista por slug", () => {
    expect(cartaDeFicha(ficha("nyx-aurelia"))).toEqual(cartaDeFicha(ficha("nyx-aurelia")));
  });

  it("usa los stats RPG cuando existen y el percentil de poder para el Coste", () => {
    const fuerte = ficha("x", { stats: { hp: 3000, attack: 400, defense: 100 }, powerScore: 3100 });
    const carta = cartaDeFicha(fuerte);
    expect(carta.coste).toBe(8);
    expect(carta.origenStats).toBe("rpg");
    expect(carta.ataque).toBeGreaterThan(carta.defensa);
    expect(costeDe(ficha("y", { stats: { hp: 1, attack: 1, defense: 1 }, powerScore: 1000 }))).toBe(1);
  });

  it("sin stats usa las facciones y, sin facciones, un arquetipo", () => {
    const conFaccion = cartaDeFicha(ficha("a", { facciones: [{ slug: "mutant", label: "Mutant", icono: null }] }));
    expect(conFaccion.origenStats).toBe("atributos");
    expect(cartaDeFicha(ficha("b")).origenStats).toBe("arquetipo");
  });

  it("la curva de Costes de las fichas sin stats se parece a la objetivo", () => {
    const cuenta = Array(9).fill(0);
    for (let i = 0; i < 2000; i++) {
      cuenta[costeDe(ficha(`ficha-${i}`))] += 1;
    }
    expect(cuenta[0]).toBe(0);
    expect(cuenta[3] / 2000).toBeGreaterThan(0.12); // objetivo 20 %
    expect(cuenta[8] / 2000).toBeLessThan(0.08); // objetivo 4 %
  });

  it("los stats impresos respetan el presupuesto (−1 por habilidad o palabra clave fuerte)", () => {
    const clavesFuertes = ["debut", "shadowban", "raid", "callout"];
    for (let i = 0; i < 200; i++) {
      const c = cartaDeFicha(ficha(`f-${i}`));
      // Nivel 3 de Facción = Coste 7+ (ver `habilidadDe`).
      const fuerte = c.habilidades.some((h) => h.requisito.tipo === "faccion") && c.coste > 6;
      const clave = c.palabrasClave.some((p) => clavesFuertes.includes(p));
      expect(c.salud + c.ataque + c.defensa).toBe(Math.max(3, presupuestoBase(c.coste) - (fuerte ? 1 : 0) - (clave ? 1 : 0)));
    }
  });

  it("la rareza es estética y sale del Coste", () => {
    expect(rarezaDe(1, null)).toBe("normal");
    expect(rarezaDe(4, null)).toBe("rara");
    expect(rarezaDe(6, null)).toBe("epica");
    expect(rarezaDe(8, null)).toBe("legendaria");
    expect(rarezaDe(1, "8")).toBe("epica");
  });
});

describe("fichas que entran al juego", () => {
  const f = (slug: string, grado: string | null, conImagen = true) => fichaJugable({ slug, grado, conImagen });
  it("quedan fuera las Black Label (VTubers fallecidos), las de baja y las sin arte", () => {
    expect(f("kohne", null)).toBe(true);
    expect(f("kohne", "10")).toBe(true);
    expect(f("kohne", "BL")).toBe(false);
    expect(f("kohne", "1")).toBe(false);
    expect(f("deteriorada-kohne", null)).toBe(false);
    expect(f("kohne", null, false)).toBe(false);
  });

  it("el arte del mantenedor cuenta: una ficha creada en el admin entra aunque la base no tenga su imagen", async () => {
    type Fila = { slug: string; premium: { grade: string } | null; images: { character: string | null } };
    const fila = (slug: string, grade: string | null, character: string | null): Fila => ({
      slug,
      premium: grade ? { grade } : null,
      images: { character },
    });
    const filas = [
      fila("de-siempre", null, "/a.webp"),
      fila("nueva-del-admin", null, null),
      fila("sin-arte", null, null),
      fila("fallecida", "BL", "/b.webp"),
      fila("de-baja", "1", "/c.webp"),
    ];
    const superpuestas: string[] = [];
    const jugables = await filasJugables(filas, async (lista) => {
      superpuestas.push(...lista.map((c) => c.slug));
      return lista.map((c) => (c.slug === "nueva-del-admin" ? { ...c, images: { character: "/turso.webp" } } : c));
    });
    expect(jugables.map((c) => c.slug)).toEqual(["de-siempre", "nueva-del-admin"]);
    // Las Black Label y las de baja ni siquiera se superponen: no llegan al juego por ningún lado.
    expect(superpuestas).toEqual(["de-siempre", "nueva-del-admin", "sin-arte"]);
  });
});

describe("mazos", () => {
  it("arma un mazo legal de 40 con 12 VTubers × 2", () => {
    const cartas = Array.from({ length: 12 }, (_, i) => cartaDeFicha(ficha(`v${i}`, { dex: i + 1 })));
    let s = 1;
    const mazo = armarMazo(cartas, CARTAS_DE_APOYO, () => ((s = (s * 16807) % 2147483647) / 2147483647));
    const defs = Object.fromEntries([...cartas, ...CARTAS_DE_APOYO].map((c) => [c.codigo, c]));
    expect(mazo).toHaveLength(40);
    expect(validarMazo(mazo, defs, REGLAS_POR_DEFECTO)).toEqual([]);
  });
});

describe("habilidades asignadas desde el mantenedor", () => {
  const colab = {
    nombre: "Colab improvisada",
    activador: "al_entrar" as const,
    requisito: { tipo: "faccion" as const, faccion: "netherbane", n: 3 },
    efectos: [{ tipo: "robar" as const, n: 2 }],
  };

  it("sin asignación la carta es la generada de siempre", () => {
    const base = cartaDeFicha(ficha("alguien"));
    expect(cartaDeFicha(ficha("alguien", { tcg: null }))).toEqual(base);
    expect(cartaDeFicha(ficha("alguien", { tcg: { habilidades: null, claves: null } }))).toEqual(base);
  });

  it("las habilidades y palabras clave asignadas reemplazan a las generadas", () => {
    const f = ficha("alguien", {
      facciones: [{ slug: "netherbane", label: "Netherbane", icono: null }],
      tcg: { habilidades: [colab], claves: [{ id: "raid", n: 2 }, { id: "debut" }] },
    });
    const carta = cartaDeFicha(f);
    expect(carta.habilidades).toHaveLength(1);
    expect(carta.habilidades[0].nombre).toBe("Colab improvisada");
    expect(carta.habilidades[0].texto).toBe("Al entrar · Facción: Roba 2 cartas.");
    expect(carta.palabrasClave).toEqual(["raid", "debut"]);
    expect(carta.valoresClave).toEqual({ raid: 2 });
  });

  it("las habilidades generadas y de apoyo pasan la validación del mantenedor", async () => {
    const { validarHabilidad } = await import("@/shared/tcg-habilidades.mjs");
    const facciones = [{ slug: "netherbane", label: "Netherbane", icono: null }];
    const generadas = Array.from({ length: 200 }, (_, i) => cartaDeFicha(ficha(`v-${i}`, { facciones: i % 2 ? facciones : [] })));
    for (const carta of [...generadas, ...CARTAS_DE_APOYO]) {
      for (const h of carta.habilidades) {
        expect(validarHabilidad(h)).toMatchObject({ ok: true });
      }
    }
  });

  it("la rareza fijada a mano manda y no cambia el Coste; sin ella sale del Coste", () => {
    const base = cartaDeFicha(ficha("alguien"));
    for (const rareza of ["normal", "rara", "epica", "legendaria"] as const) {
      const carta = cartaDeFicha(ficha("alguien", { tcg: { habilidades: null, claves: null, rareza } }));
      expect(carta.rareza).toBe(rareza);
      expect(carta.coste).toBe(base.coste);
    }
    expect(cartaDeFicha(ficha("alguien", { tcg: { habilidades: null, claves: null, rareza: null } })).rareza).toBe(base.rareza);
  });

  it("listas vacías dejan la carta sin habilidad ni palabra clave", () => {
    const carta = cartaDeFicha(ficha("alguien", { tcg: { habilidades: [], claves: [] } }));
    expect(carta.habilidades).toEqual([]);
    expect(carta.palabrasClave).toEqual([]);
    expect(carta.texto).toBe("");
  });
});

describe("cartas de apoyo con lo asignado en el mantenedor", () => {
  const aura = {
    nombre: "Público entregado",
    activador: "continua" as const,
    requisito: { tipo: "indie" as const },
    efectos: [{ tipo: "aura_ataque" as const, n: 2, alcance: "todos_propios" as const }],
  };

  it("sin asignaciones son las de diseño", () => {
    expect(cartasDeApoyo()).toEqual(CARTAS_DE_APOYO);
    expect(cartasDeApoyo({})).toEqual(CARTAS_DE_APOYO);
  });

  it("un Escenario toma las habilidades asignadas", () => {
    const e1 = cartasDeApoyo({ asignaciones: { [claveDeApoyo("SUP-E1")]: { habilidades: [aura], claves: null } } }).find((c) => c.codigo === "SUP-E1")!;
    expect(e1.habilidades.map((h) => h.nombre)).toEqual(["Público entregado"]);
    expect(e1.texto).toContain("Siempre: Tus VTubers tienen +2 de Ataque.");
  });

  it("un Hechizo ignora habilidades pero cambia sus palabras clave y suelta el texto que las explicaba", () => {
    const original = CARTAS_DE_APOYO.find((c) => c.codigo === "SUP-H6")!;
    const h6 = cartasDeApoyo({ asignaciones: { "sup-h6": { habilidades: [aura], claves: [{ id: "clipped" }, { id: "donacion", n: 2 }] } } }).find(
      (c) => c.codigo === "SUP-H6",
    )!;
    expect(h6.habilidades).toEqual(original.habilidades);
    expect(h6.palabrasClave).toEqual(["clipped", "donacion"]);
    expect(h6.valoresClave).toEqual({ donacion: 2 });
    expect(h6.texto).not.toContain("Recuperas 5 PV.");
  });
});

describe("redacción de los efectos", () => {
  it("cada efecto es una oración con verbo y concuerda en número", () => {
    expect(textoDeEfecto({ tipo: "defensa", n: 2, alcance: "propio" })).toBe("Este VTuber gana +2 de Defensa.");
    expect(textoDeEfecto({ tipo: "ataque_temporal", n: 1, alcance: "todos_propios" })).toBe(
      "Tus VTubers ganan +1 de Ataque este turno.",
    );
    expect(textoDeEfecto({ tipo: "danar", n: 3, alcance: "rival_aleatorio" })).toBe("Haz 3 de daño a un VTuber rival al azar.");
    expect(textoDeEfecto({ tipo: "danar", n: 3, alcance: "objetivo" })).toBe("Haz 3 de daño al VTuber elegido.");
    expect(textoDeEfecto({ tipo: "destruir", maxAtaque: 4, alcance: "objetivo" })).toBe(
      "Manda al Hiatus al VTuber elegido si su Ataque es 4 o menos.",
    );
  });

  it("los escenarios no imprimen «Indie» (no tienen requisito)", () => {
    const e1 = CARTAS_DE_APOYO.find((c) => c.codigo === "SUP-E1")!;
    expect(e1.texto).toBe("Siempre: Tus VTubers tienen +1 de Ataque.");
  });
});
