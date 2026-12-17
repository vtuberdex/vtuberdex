// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/**
 * Habilidades de la matriz de Ritcher Code (2026-12-17) y el coste «Pagar Viewers» que trajo
 * (su «Transformar»: pagar Viewers para subir stats).
 */
import { describe, expect, it } from "vitest";

import { asignacionConMatriz } from "./asignacion-matriz";
import { cartaDeFicha, textoDeEfecto, type AsignacionTcg, type FichaTcg } from "./cartas";
import { HABILIDADES_DE_MATRIZ } from "./habilidades-matriz";
import { accionesLegales, aplicarAccion, crearPartida } from "./motor";
import type { Accion, DefCarta, Efecto, Estado, Habilidad, JugadorId } from "./tipos";

/** Las 14 cartas que Ritcher pidió no tocar (habilidades y coste). */
const PROTEGIDAS = [
  "yeicokp-harv",
  "corny-holocean",
  "el-pibe-sekiro",
  "crimson-kalo",
  "drawchii",
  "pipa-hiyoko",
  "mizuno-arkss",
  "ritcher-code",
  "falnikvt",
  "luka-lightwing",
  "dany-dark-kat",
  "raylog",
  "nero-schiffer",
  "ravenyer",
];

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

describe("tabla de la matriz", () => {
  it("cada habilidad pasa la validación del mantenedor sin cambios", async () => {
    const { validarHabilidad } = await import("@/shared/tcg-habilidades.mjs");
    for (const [slug, habilidades] of Object.entries(HABILIDADES_DE_MATRIZ)) {
      expect(habilidades.length, slug).toBeGreaterThan(0);
      expect(habilidades.length, slug).toBeLessThanOrEqual(2);
      for (const h of habilidades) {
        const r = validarHabilidad(h);
        expect(r.ok ? r.habilidad : r.errores, slug).toEqual(h);
      }
    }
  });

  it("deja fuera las 14 cartas protegidas", () => {
    for (const slug of PROTEGIDAS) {
      expect(HABILIDADES_DE_MATRIZ[slug], slug).toBeUndefined();
    }
  });

  it("la Indie va primero y la de Facción después", () => {
    for (const [slug, habilidades] of Object.entries(HABILIDADES_DE_MATRIZ)) {
      const tipos = habilidades.map((h) => h.requisito.tipo);
      expect(["indie", "faccion", "indie,faccion"], slug).toContain(tipos.join(","));
    }
  });
});

describe("asignacionConMatriz", () => {
  const slug = Object.keys(HABILIDADES_DE_MATRIZ)[0];

  it("sin nada del mantenedor, usa la matriz", () => {
    const a = asignacionConMatriz(slug, null);
    expect(a?.habilidades).toEqual(HABILIDADES_DE_MATRIZ[slug]);
    expect(a?.claves).toBeNull();
    expect(a?.stats).toBeNull();
  });

  it("lo asignado en el admin manda sobre la matriz", () => {
    const propia: AsignacionTcg = {
      habilidades: [{ nombre: "Del admin", activador: "al_entrar", requisito: { tipo: "indie" }, efectos: [{ tipo: "robar", n: 1 }] }],
      claves: null,
    };
    expect(asignacionConMatriz(slug, propia)).toBe(propia);
  });

  it("si el admin solo fijó claves o stats, las respeta y pone las habilidades de la matriz", () => {
    const soloClaves: AsignacionTcg = { habilidades: null, claves: [{ id: "mod_shield" }], stats: { coste: 3 } };
    const a = asignacionConMatriz(slug, soloClaves);
    expect(a?.habilidades).toEqual(HABILIDADES_DE_MATRIZ[slug]);
    expect(a?.claves).toEqual([{ id: "mod_shield" }]);
    expect(a?.stats).toEqual({ coste: 3 });
  });

  it("una carta fuera de la matriz queda como estaba", () => {
    expect(asignacionConMatriz("no-esta-en-la-matriz", null)).toBeNull();
    expect(asignacionConMatriz(PROTEGIDAS[0], null)).toBeNull();
  });

  it("no comparte objetos con la tabla", () => {
    const a = asignacionConMatriz(slug, null);
    a!.habilidades![0].efectos.push({ tipo: "robar", n: 1 });
    expect(asignacionConMatriz(slug, null)?.habilidades).toEqual(HABILIDADES_DE_MATRIZ[slug]);
  });

  it("la carta sale con las habilidades de la matriz y su texto", () => {
    const def = cartaDeFicha(ficha(slug, { tcg: asignacionConMatriz(slug, null) }));
    expect(def.habilidades.map((h) => h.nombre)).toEqual(HABILIDADES_DE_MATRIZ[slug].map((h) => h.nombre));
    expect(def.habilidades.every((h) => h.texto.length > 0)).toBe(true);
  });
});

// --- Pagar Viewers ---------------------------------------------------------------------------

function vt(codigo: string, extra: Partial<DefCarta> = {}): DefCarta {
  return {
    codigo,
    tipo: "vtuber",
    nombre: codigo,
    coste: 1,
    rareza: "normal",
    salud: 2,
    ataque: 1,
    defensa: 1,
    facciones: [],
    habilidades: [],
    palabrasClave: [],
    objetivo: "ninguno",
    efectos: [],
    texto: "",
    ...extra,
  };
}

function hab(efectos: Efecto[], activador: Habilidad["activador"]): Habilidad {
  return { nombre: "Transformar", activador, requisito: { tipo: "indie" }, efectos, texto: "" };
}

function hacer(e: Estado, a: Accion): Estado {
  const r = aplicarAccion(e, a);
  if (r.error) {
    throw new Error(r.error);
  }
  return r.estado;
}

function partida(): Estado {
  const mazo = Array(40).fill("B");
  const e = crearPartida({ defs: [vt("B")], mazos: [mazo, [...mazo]], semilla: 7, primero: 0, reglas: { copiasMaximas: 99 } }).estado;
  return hacer(hacer(e, { tipo: "aceptar_mano", jugador: 0 }), { tipo: "aceptar_mano", jugador: 1 });
}

function enMesa(e: Estado, j: JugadorId, def: DefCarta): string {
  e.defs[def.codigo] = def;
  const uid = `m${e.siguienteUid++}`;
  e.jugadores[j].mesa.push({
    uid,
    def: def.codigo,
    salud: def.salud,
    ataque: def.ataque,
    defensa: def.defensa,
    ataqueTemporal: 0,
    agotado: false,
    enPreparacion: false,
    arma: null,
    armaDef: null,
    habilidadesUsadas: [],
  });
  return uid;
}

const TRANSFORMAR = hab(
  [
    { tipo: "pagar_viewers", n: 2 },
    { tipo: "ataque", n: 2, alcance: "propio" },
    { tipo: "defensa", n: 2, alcance: "propio" },
    { tipo: "salud", n: 1, alcance: "propio" },
  ],
  "una_vez_por_turno",
);

describe("Pagar Viewers", () => {
  it("cobra los Viewers y resuelve el resto", () => {
    const e = partida();
    e.jugadores[0].viewers = 3;
    const yo = enMesa(e, 0, vt("TR", { habilidades: [TRANSFORMAR] }));
    const s = hacer(e, { tipo: "habilidad", jugador: 0, uid: yo, indice: 0 });
    const v = s.jugadores[0].mesa.find((x) => x.uid === yo)!;
    expect(s.jugadores[0].viewers).toBe(1);
    expect([v.ataque, v.defensa, v.salud]).toEqual([3, 3, 3]);
  });

  it("sin Viewers suficientes no se activa a mano ni aparece entre las acciones", () => {
    const e = partida();
    e.jugadores[0].viewers = 1;
    const yo = enMesa(e, 0, vt("TR", { habilidades: [TRANSFORMAR] }));
    expect(aplicarAccion(e, { tipo: "habilidad", jugador: 0, uid: yo, indice: 0 }).error).toMatch(/Viewers/);
    expect(accionesLegales(e, 0).some((a) => a.tipo === "habilidad" && a.uid === yo)).toBe(false);
    e.jugadores[0].viewers = 2;
    expect(accionesLegales(e, 0).some((a) => a.tipo === "habilidad" && a.uid === yo)).toBe(true);
  });

  it("al entrar sin Viewers no resuelve nada más", () => {
    const e = partida();
    const def = vt("TE", { coste: 0, habilidades: [hab([{ tipo: "pagar_viewers", n: 9 }, { tipo: "danar_jugador", n: 5 }], "al_entrar")] });
    e.defs[def.codigo] = def;
    const uid = `h${e.siguienteUid++}`;
    e.jugadores[0].mano.push({ uid, def: def.codigo, dueno: 0 });
    const pv = e.jugadores[1].pv;
    const viewers = e.jugadores[0].viewers;
    const s = hacer(e, { tipo: "jugar", jugador: 0, uid });
    expect(s.jugadores[1].pv).toBe(pv);
    expect(s.jugadores[0].viewers).toBe(viewers);
  });

  it("su texto dice que es un coste", () => {
    expect(textoDeEfecto({ tipo: "pagar_viewers", n: 2 })).toBe("Como coste, paga 2 Viewers; si no te alcanzan, no pasa nada más.");
  });

  it("el mantenedor lo acepta solo como primer efecto, sin contar para el máximo", async () => {
    const { validarHabilidad } = await import("@/shared/tcg-habilidades.mjs");
    const base = { nombre: "T", activador: "al_entrar", requisito: { tipo: "indie" } };
    const cuatro = [
      { tipo: "pagar_viewers", n: 2 },
      { tipo: "ataque", n: 2, alcance: "propio" },
      { tipo: "defensa", n: 2, alcance: "propio" },
      { tipo: "robar", n: 1 },
    ];
    expect(validarHabilidad({ ...base, efectos: cuatro }).ok).toBe(true);
    expect(validarHabilidad({ ...base, efectos: [cuatro[1], cuatro[0]] }).ok).toBe(false);
    expect(validarHabilidad({ ...base, efectos: [...cuatro.slice(1), { tipo: "robar", n: 2 }] }).ok).toBe(false);
  });
});
