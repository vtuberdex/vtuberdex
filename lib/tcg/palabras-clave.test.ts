// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
import { describe, expect, it } from "vitest";

import { CARTAS_DE_APOYO, cartaDeFicha, type FichaTcg } from "./cartas";
import { decidirAccion } from "./ia";
import { accionesLegales, aplicarAccion, costeEfectivo, crearPartida } from "./motor";
import { explicaciones, lineaDeClaves, PALABRAS_CLAVE } from "./palabras-clave";
import type { Accion, DefCarta, Estado, JugadorId, VtuberEnMesa } from "./tipos";

function vt(codigo: string, coste: number, salud: number, ataque: number, defensa: number, extra: Partial<DefCarta> = {}): DefCarta {
  return {
    codigo,
    tipo: "vtuber",
    nombre: codigo,
    coste,
    rareza: "normal",
    salud,
    ataque,
    defensa,
    facciones: [],
    habilidades: [],
    palabrasClave: [],
    objetivo: "ninguno",
    efectos: [],
    texto: "",
    ...extra,
  };
}

const BASICA = vt("B", 1, 2, 2, 1);

function partida(defs: DefCarta[] = [BASICA], mazo: string[] = Array(40).fill("B")): Estado {
  const e = crearPartida({ defs, mazos: [mazo, [...mazo]], semilla: 7, primero: 0, reglas: { copiasMaximas: 99 } }).estado;
  return hacer(hacer(e, { tipo: "aceptar_mano", jugador: 0 }), { tipo: "aceptar_mano", jugador: 1 });
}

function intentar(e: Estado, a: Accion) {
  return aplicarAccion(e, a);
}

function hacer(e: Estado, a: Accion): Estado {
  const r = aplicarAccion(e, a);
  if (r.error) {
    throw new Error(r.error);
  }
  return r.estado;
}

function enMesa(e: Estado, j: JugadorId, def: DefCarta, cambios: Partial<VtuberEnMesa> = {}): string {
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
    bloqueoUsado: false,
    arma: null,
    armaDef: null,
    habilidadesUsadas: [],
    ...cambios,
  });
  return uid;
}

function enMano(e: Estado, j: JugadorId, def: DefCarta): string {
  e.defs[def.codigo] = def;
  const uid = `h${e.siguienteUid++}`;
  e.jugadores[j].mano.push({ uid, def: def.codigo, dueno: j });
  return uid;
}

describe("palabras clave", () => {
  it("cada una tiene nombre y explicación, y la carta imprime solo el nombre", () => {
    for (const info of Object.values(PALABRAS_CLAVE)) {
      expect(info.nombre.length).toBeGreaterThan(2);
      expect(info.efecto.length).toBeGreaterThan(20);
    }
    const d = vt("X", 3, 3, 3, 3, { palabrasClave: ["debut", "raid"], valoresClave: { raid: 2 } });
    expect(lineaDeClaves(d)).toBe("Debut · Raid 2");
    expect(explicaciones(d)[1].efecto).toContain("Coste 2 o menos");
  });

  it("Debut: ataca el turno en que entra", () => {
    const rapida = vt("R", 1, 1, 2, 1, { palabrasClave: ["debut"] });
    let e = partida([BASICA, rapida]);
    e.jugadores[0].viewers = 5;
    const uid = enMano(e, 0, rapida);
    e = hacer(e, { tipo: "jugar", jugador: 0, uid });
    expect(accionesLegales(e, 0)).toContainEqual({ tipo: "atacar", jugador: 0, uid });
  });

  it("Shadowban: solo lo bloquea quien tiene Mod Shield", () => {
    let e = partida();
    const sombra = enMesa(e, 0, vt("S", 2, 3, 3, 1, { palabrasClave: ["shadowban"] }));
    enMesa(e, 1, BASICA);
    e = hacer(e, { tipo: "atacar", jugador: 0, uid: sombra });
    expect(e.pendiente).toBeNull(); // nadie podía bloquear: entra directo
    let f = partida();
    const s2 = enMesa(f, 0, vt("S", 2, 3, 3, 1, { palabrasClave: ["shadowban"] }));
    const mod = enMesa(f, 1, vt("M", 2, 3, 1, 3, { palabrasClave: ["mod_shield"] }));
    enMesa(f, 1, BASICA);
    f = hacer(f, { tipo: "atacar", jugador: 0, uid: s2 });
    const bloqueos = accionesLegales(f, 1).filter((a) => a.tipo === "bloquear" && a.uid);
    expect(bloqueos).toEqual([{ tipo: "bloquear", jugador: 1, uid: mod }]);
  });

  it("Mod Shield: el daño de un efecto no le gasta la Defensa", () => {
    const trolls = CARTAS_DE_APOYO.find((c) => c.codigo === "SUP-H3") as DefCarta;
    let e = partida([BASICA, trolls]);
    e.jugadores[0].viewers = 5;
    const mod = enMesa(e, 1, vt("M", 2, 4, 1, 2, { palabrasClave: ["mod_shield"] }));
    const uid = enMano(e, 0, trolls);
    e = hacer(e, { tipo: "jugar", jugador: 0, uid, objetivo: mod });
    const v = e.jugadores[1].mesa.find((x) => x.uid === mod) as VtuberEnMesa;
    expect(v.defensa).toBe(2);
    expect(v.salud).toBe(3); // 3 de daño: 2 los para el escudo sin gastarse, 1 pasa
  });

  it("Callout: el rival no puede dejar pasar el ataque si tiene bloqueador", () => {
    let e = partida();
    const c = enMesa(e, 0, vt("C", 2, 3, 3, 1, { palabrasClave: ["callout"] }));
    enMesa(e, 1, BASICA);
    e = hacer(e, { tipo: "atacar", jugador: 0, uid: c });
    expect(intentar(e, { tipo: "bloquear", jugador: 1, uid: null }).error).toMatch(/Callout/);
    const ia = decidirAccion(e, 1);
    expect(ia?.tipo === "bloquear" && ia.uid).toBeTruthy();
  });

  it("Hype Train: cuesta 1 menos desde la segunda carta del turno", () => {
    const tren = vt("T", 3, 3, 3, 3, { palabrasClave: ["hype_train"] });
    let e = partida([BASICA, tren]);
    expect(costeEfectivo(e, 0, tren)).toBe(3);
    e.jugadores[0].viewers = 10;
    e = hacer(e, { tipo: "jugar", jugador: 0, uid: e.jugadores[0].mano[0].uid });
    expect(costeEfectivo(e, 0, tren)).toBe(2);
  });

  it("Raid: trae de la mano un VTuber de Coste ≤ N pagándolo", () => {
    const jefa = vt("J", 4, 4, 4, 4, { palabrasClave: ["raid"], valoresClave: { raid: 2 } });
    const chica = vt("C2", 2, 2, 2, 2);
    let e = partida([BASICA, jefa, chica]);
    e.jugadores[0].viewers = 6;
    const uid = enMano(e, 0, jefa);
    enMano(e, 0, chica);
    e = hacer(e, { tipo: "jugar", jugador: 0, uid });
    expect(e.jugadores[0].mesa.map((v) => v.def)).toEqual(["J", "C2"]);
    expect(e.jugadores[0].viewers).toBe(0);
  });

  it("VOD: vuelve a jugarse desde el Hiatus una sola vez", () => {
    const vod = vt("V", 1, 2, 2, 1, { palabrasClave: ["vod"] });
    let e = partida([BASICA, vod]);
    e.jugadores[0].viewers = 5;
    e.defs.V = vod;
    e.jugadores[0].hiatus.push({ uid: "hv", def: "V", dueno: 0 });
    expect(accionesLegales(e, 0)).toContainEqual({ tipo: "jugar", jugador: 0, uid: "hv" });
    e = hacer(e, { tipo: "jugar", jugador: 0, uid: "hv" });
    expect(e.jugadores[0].mesa.some((v) => v.uid === "hv")).toBe(true);
    const v = e.jugadores[0].mesa.find((x) => x.uid === "hv") as VtuberEnMesa;
    v.salud = 0;
    e.jugadores[0].mesa = e.jugadores[0].mesa.filter((x) => x.uid !== "hv");
    e.jugadores[0].hiatus.push({ uid: "hv", def: "V", dueno: 0 });
    expect(intentar(e, { tipo: "jugar", jugador: 0, uid: "hv" }).error).toBeTruthy();
  });

  it("Clipped: el defensor responde antes de bloquear y puede cortar el ataque", () => {
    const trolls = CARTAS_DE_APOYO.find((c) => c.codigo === "SUP-H3") as DefCarta;
    let e = partida([BASICA, trolls]);
    const atacante = enMesa(e, 0, vt("A", 2, 2, 3, 0));
    enMesa(e, 1, BASICA);
    e.jugadores[1].viewers = 3;
    const uid = enMano(e, 1, trolls);
    e = hacer(e, { tipo: "atacar", jugador: 0, uid: atacante });
    expect(e.pendiente?.tipo).toBe("bloqueo");
    // Una carta sin Clipped no se puede jugar ahora.
    const normal = enMano(e, 1, BASICA);
    expect(intentar(e, { tipo: "jugar", jugador: 1, uid: normal }).error).toMatch(/Clipped/);
    e = hacer(e, { tipo: "jugar", jugador: 1, uid, objetivo: atacante });
    expect(e.pendiente).toBeNull();
    expect(e.jugadores[1].pv).toBe(e.reglas.pvInicial);
  });

  it("Donación: cura sin pasar del valor inicial (VTuber o PV)", () => {
    const msg = CARTAS_DE_APOYO.find((c) => c.codigo === "SUP-H10") as DefCarta;
    const pv = CARTAS_DE_APOYO.find((c) => c.codigo === "SUP-H6") as DefCarta;
    let e = partida([BASICA, msg, pv]);
    e.jugadores[0].viewers = 9;
    const herida = enMesa(e, 0, vt("H", 2, 5, 1, 1), { salud: 1 });
    e = hacer(e, { tipo: "jugar", jugador: 0, uid: enMano(e, 0, msg), objetivo: herida });
    expect(e.jugadores[0].mesa.find((v) => v.uid === herida)?.salud).toBe(4);
    e.jugadores[0].pv = e.reglas.pvInicial - 2;
    e = hacer(e, { tipo: "jugar", jugador: 0, uid: enMano(e, 0, pv) });
    expect(e.jugadores[0].pv).toBe(e.reglas.pvInicial);
  });

  it("Resub: baraja N cartas del Hiatus en el mazo", () => {
    const ola = CARTAS_DE_APOYO.find((c) => c.codigo === "SUP-H9") as DefCarta;
    let e = partida([BASICA, ola]);
    e.jugadores[0].viewers = 5;
    for (let i = 0; i < 6; i++) {
      e.jugadores[0].hiatus.push({ uid: `x${i}`, def: "B", dueno: 0 });
    }
    const mazo = e.jugadores[0].mazo.length;
    e = hacer(e, { tipo: "jugar", jugador: 0, uid: enMano(e, 0, ola) });
    // 4 vuelven, la propia carta se va al Hiatus y roba 1.
    expect(e.jugadores[0].hiatus.length).toBe(3);
    expect(e.jugadores[0].mazo.length).toBe(mazo + 4 - 1);
  });

  it("las cartas de ficha reparten palabras clave y no imprimen su explicación", () => {
    const fichas: FichaTcg[] = Array.from({ length: 300 }, (_, i) => ({
      slug: `v-${i}`, nombre: `V${i}`, dex: i + 1, color: null, imagen: null, facciones: [], stats: null, powerScore: null, premium: null, habilidades: [],
    }));
    const cartas = fichas.map(cartaDeFicha);
    const con = cartas.filter((c) => c.palabrasClave.length);
    expect(con.length / cartas.length).toBeGreaterThan(0.4);
    expect(con.length / cartas.length).toBeLessThan(0.7);
    expect(cartas.some((c) => c.palabrasClave.includes("clipped"))).toBe(false);
    for (const c of con) {
      expect(c.texto).not.toContain(PALABRAS_CLAVE[c.palabrasClave[0]].efecto);
    }
  });
});
