// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/**
 * Armas creadas en el mantenedor y Coste/stats fijados a mano (mad, 2026-12-16: «crear nuevas armas
 * con imágenes y efectos, y poder modificar los stats y coste»): la carta que sale, el balance, los
 * mazos al azar, el constructor y el motor (equiparla, sus habilidades y su portador).
 */
import { describe, expect, it } from "vitest";

import {
  armarMazo,
  avisosDeBalance,
  CARTAS_DE_APOYO,
  cartaDeArmaCreada,
  cartaDeFicha,
  cartasDeApoyo,
  costeDe,
  type ArmaCreada,
  type FichaTcg,
} from "./cartas";
import { decidirAccion } from "./ia";
import { mazoVacio, problemasDelMazo, type MazoGuardado } from "./mazo-guardado";
import { aplicarAccion, ataqueEfectivo, crearPartida, habilidadesDe, objetivosDe } from "./motor";
import { REGLAS_POR_DEFECTO } from "./reglas";
import type { Accion, DefCarta, Estado, JugadorId, VtuberEnMesa } from "./tipos";

const ficha = (slug: string, extra: Partial<FichaTcg> = {}): FichaTcg => ({
  slug,
  nombre: slug,
  dex: 7,
  color: null,
  imagen: null,
  facciones: [],
  stats: null,
  powerScore: null,
  premium: null,
  habilidades: [],
  ...extra,
});

const arma = (extra: Partial<ArmaCreada> = {}): ArmaCreada => ({
  id: 1,
  codigo: "ARM-1",
  nombre: "Micrófono dorado",
  rareza: "epica",
  coste: 3,
  salud: 1,
  ataque: 2,
  defensa: 0,
  efectos: [],
  habilidades: [],
  claves: [],
  portador: null,
  portadorNombre: null,
  imagen: null,
  ...extra,
});

describe("Coste y stats fijados a mano", () => {
  it("solo mandan los campos fijados; el resto sale como siempre y la carta dice «manual»", () => {
    const base = cartaDeFicha(ficha("luna"));
    const ajustada = cartaDeFicha(ficha("luna", { tcg: { habilidades: null, claves: null, stats: { ataque: 9 } } }));
    expect(ajustada.ataque).toBe(9);
    expect([ajustada.coste, ajustada.salud, ajustada.defensa]).toEqual([base.coste, base.salud, base.defensa]);
    expect(ajustada.origenStats).toBe("manual");
    expect(base.origenStats).not.toBe("manual");
  });

  it("el Coste manda la rareza pero no vuelve a repartir los stats", () => {
    const base = cartaDeFicha(ficha("sol"));
    const cara = cartaDeFicha(ficha("sol", { tcg: { habilidades: null, claves: null, stats: { coste: 8 } } }));
    expect(costeDe(ficha("sol"))).toBe(base.coste);
    expect(cara.coste).toBe(8);
    expect(cara.rareza).toBe("legendaria");
    expect([cara.salud, cara.ataque, cara.defensa]).toEqual([base.salud, base.ataque, base.defensa]);
  });

  it("la Salud de un VTuber nunca baja de 1", () => {
    expect(cartaDeFicha(ficha("x", { tcg: { habilidades: null, claves: null, stats: { salud: 0 } } })).salud).toBe(1);
  });

  it("en las cartas de apoyo cambia el Coste y, en las Armas, el bonus", () => {
    const apoyos = cartasDeApoyo({
      asignaciones: {
        "sup-h1": { habilidades: null, claves: null, stats: { coste: 0, ataque: 5 } },
        "sup-a1": { habilidades: null, claves: null, stats: { ataque: 3, defensa: 1 } },
      },
    });
    const h1 = apoyos.find((c) => c.codigo === "SUP-H1")!;
    const a1 = apoyos.find((c) => c.codigo === "SUP-A1")!;
    expect(h1.coste).toBe(0);
    expect(h1.ataque).toBe(0); // un Canje no tiene stats: solo cambia su Coste
    expect([a1.ataque, a1.defensa]).toEqual([3, 1]);
    expect(a1.texto).toContain("+3 de Ataque, +1 de Defensa");
  });

  it("avisa cuando pasa el presupuesto o el tope de su Coste, sin bloquear", () => {
    expect(avisosDeBalance({ tipo: "vtuber", coste: 3, salud: 3, ataque: 3, defensa: 2 })).toEqual([]);
    const avisos = avisosDeBalance({ tipo: "vtuber", coste: 3, salud: 5, ataque: 6, defensa: 2 });
    expect(avisos.join(" ")).toMatch(/Suma 13 puntos y el presupuesto de Coste 3 es 8/);
    expect(avisos.join(" ")).toMatch(/Ataque 6 pasa el tope de Coste 3 \(4\)/);
    expect(avisosDeBalance({ tipo: "arma", coste: 2, salud: 1, ataque: 2, defensa: 1 })).toHaveLength(1);
    expect(avisosDeBalance({ tipo: "arma", coste: 2, salud: 1, ataque: 2, defensa: 1, portador: "luna" })).toEqual([]);
    expect(avisosDeBalance({ tipo: "hechizo", coste: 0, salud: 0, ataque: 0, defensa: 0 })).toEqual([]);
  });
});

describe("Armas creadas", () => {
  it("un mazo guardado con un Arma del mantenedor está listo si se valida con las cartas vigentes", () => {
    const vtubers = Object.fromEntries(Array.from({ length: 10 }, (_, i) => [`v-${i + 1}`, 3]));
    const apoyo = { ...Object.fromEntries(CARTAS_DE_APOYO.slice(0, 4).map((c) => [c.codigo, 2])), "ARM-1": 2 };
    const mazo: MazoGuardado = { nombre: "Con arma", vtubers, apoyo };
    // Con las de diseño solas el Arma «no existe»: era lo que hacía el menú y por eso se jugaba al azar.
    expect(problemasDelMazo(mazo).join(" ")).toMatch(/ARM-1 ya no existe/);
    expect(problemasDelMazo(mazo, REGLAS_POR_DEFECTO, cartasDeApoyo({ asignaciones: {}, armas: [arma()] }))).toEqual([]);
  });

  it("salen como cartas de apoyo detrás de las de diseño, con su arte y su texto", () => {
    const apoyos = cartasDeApoyo({ asignaciones: {}, armas: [arma({ imagen: "/api/game/armas/1/imagen?v=a" })] });
    expect(apoyos.slice(0, CARTAS_DE_APOYO.length)).toEqual(CARTAS_DE_APOYO);
    const a = apoyos.at(-1)!;
    expect(a).toMatchObject({ codigo: "ARM-1", tipo: "arma", rareza: "epica", coste: 3, objetivo: "vtuber_propio" });
    expect(a.imagen).toBe("/api/game/armas/1/imagen?v=a");
    expect(a.texto).toContain("Equípala a uno de tus VTubers: +1 de Salud, +2 de Ataque.");
  });

  it("con portador lo dice en la carta, aunque no dé bonus", () => {
    const a = cartaDeArmaCreada(arma({ salud: 0, ataque: 0, efectos: [{ tipo: "robar", n: 1 }], portador: "luna", portadorNombre: "Luna" }));
    expect(a.portador).toBe("luna");
    expect(a.texto).toContain("Solo la puede portar Luna.");
    expect(a.texto).toContain("Roba 1 carta.");
  });

  it("un mazo al azar solo lleva un Arma con portador si su VTuber está en el mazo", () => {
    const luna = cartaDeFicha(ficha("luna"));
    const otros = Array.from({ length: 11 }, (_, i) => cartaDeFicha(ficha(`v-${i}`, { dex: 100 + i })));
    const suya = cartaDeArmaCreada(arma({ id: 2, codigo: "ARM-2", portador: "luna" }));
    const ajena = cartaDeArmaCreada(arma({ id: 3, codigo: "ARM-3", portador: "nadie" }));
    const apoyos = [...CARTAS_DE_APOYO, suya, ajena];
    const mazo = armarMazo([luna, ...otros], apoyos, () => 0.99, 40, true);
    expect(mazo.filter((c) => c === "ARM-2")).toHaveLength(1);
    expect(mazo).not.toContain("ARM-3");
    const sinLuna = armarMazo(otros, apoyos, () => 0.99, 40, true);
    expect(sinLuna).not.toContain("ARM-2");
  });

  it("el constructor avisa de un Arma sin su portador y de una que ya no existe", () => {
    const suya = cartaDeArmaCreada(arma({ codigo: "ARM-2", portador: "luna", portadorNombre: "Luna" }));
    const m = { ...mazoVacio(), apoyo: { "ARM-2": 1, "ARM-9": 1 } };
    const p = problemasDelMazo(m, undefined, [...CARTAS_DE_APOYO, suya]).join(" ");
    expect(p).toContain("solo la porta Luna");
    expect(p).toContain("La carta ARM-9 ya no existe.");
    expect(problemasDelMazo({ ...m, vtubers: { luna: 1 } }, undefined, [...CARTAS_DE_APOYO, suya]).join(" ")).not.toContain("solo la porta");
  });
});

// --- motor ---------------------------------------------------------------------------------

function vt(codigo: string, extra: Partial<DefCarta> = {}): DefCarta {
  return {
    codigo,
    tipo: "vtuber",
    nombre: codigo,
    coste: 1,
    rareza: "normal",
    salud: 3,
    ataque: 2,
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

function hacer(e: Estado, a: Accion): Estado {
  const r = aplicarAccion(e, a);
  if (r.error) {
    throw new Error(r.error);
  }
  return r.estado;
}

function partida(): Estado {
  const mazo = Array(40).fill("B");
  const e = crearPartida({ defs: [vt("B")], mazos: [mazo, [...mazo]], semilla: 3, primero: 0, reglas: { copiasMaximas: 99 } }).estado;
  const listo = hacer(hacer(e, { tipo: "aceptar_mano", jugador: 0 }), { tipo: "aceptar_mano", jugador: 1 });
  listo.jugadores[0].viewers = 9;
  return listo;
}

function enMesa(e: Estado, j: JugadorId, def: DefCarta): VtuberEnMesa {
  e.defs[def.codigo] = def;
  const v: VtuberEnMesa = {
    uid: `m${e.siguienteUid++}`,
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
  };
  e.jugadores[j].mesa.push(v);
  return v;
}

function enMano(e: Estado, def: DefCarta): string {
  e.defs[def.codigo] = def;
  const uid = `h${e.siguienteUid++}`;
  e.jugadores[0].mano.push({ uid, def: def.codigo, dueno: 0 });
  return uid;
}

describe("Armas creadas en la partida", () => {
  const conHabilidades = cartaDeArmaCreada(
    arma({
      ataque: 1,
      efectos: [{ tipo: "robar", n: 1 }],
      habilidades: [
        { nombre: "Grito", activador: "al_entrar", requisito: { tipo: "indie" }, efectos: [{ tipo: "danar_jugador", n: 2 }] },
        { nombre: "Eco", activador: "continua", requisito: { tipo: "indie" }, efectos: [{ tipo: "aura_ataque", n: 1, alcance: "propio" }] },
      ],
    }),
  );

  it("al equiparla da su bonus, resuelve sus efectos y dispara sus «Al entrar»; sus continuas las usa quien la porta", () => {
    const e = partida();
    const v = enMesa(e, 0, vt("LUNA"));
    const uid = enMano(e, conHabilidades);
    const mano = e.jugadores[0].mano.length;
    const pvRival = e.jugadores[1].pv;
    const r = hacer(e, { tipo: "jugar", jugador: 0, uid, objetivo: v.uid });
    const despues = r.jugadores[0].mesa[0];
    expect(despues.armaDef).toBe("ARM-1");
    expect(r.jugadores[0].mano.length).toBe(mano); // jugó una y robó una
    expect(r.jugadores[1].pv).toBe(pvRival - 2);
    expect(habilidadesDe(r, despues).map((h) => h.nombre)).toEqual(["Grito", "Eco"]);
    expect(ataqueEfectivo(r, despues.uid)).toBe(2 + 1 + 1); // impreso + bonus + aura del Arma
  });

  it("un Arma con portador solo se equipa a ese VTuber", () => {
    const e = partida();
    const luna = enMesa(e, 0, vt("LUNA", { slug: "luna" }));
    const otro = enMesa(e, 0, vt("SOL", { slug: "sol" }));
    const suya = cartaDeArmaCreada(arma({ codigo: "ARM-5", portador: "luna", portadorNombre: "Luna" }));
    e.defs[suya.codigo] = suya;
    expect(objetivosDe(e, 0, suya)).toEqual([luna.uid]);
    const uid = enMano(e, suya);
    expect(aplicarAccion(e, { tipo: "jugar", jugador: 0, uid, objetivo: otro.uid }).error).toBeTruthy();
  });

  it("la IA la juega sobre uno de sus VTubers", () => {
    const e = partida();
    enMesa(e, 0, vt("LUNA"));
    e.jugadores[0].mano = [];
    enMano(e, conHabilidades);
    const a = decidirAccion(e, 0);
    expect(a).toMatchObject({ tipo: "jugar" });
  });
});
