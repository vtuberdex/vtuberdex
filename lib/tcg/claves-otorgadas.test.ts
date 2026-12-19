// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/**
 * Fase 1 de la matriz de Ritcher (2026-12-19): palabras clave que da una habilidad («Gana
 * Provocación hasta tu próximo turno», «Puede atacar una segunda vez este turno», «Gana Arrollar»)
 * y Defensa temporal. Lo que da el efecto dura lo que dice y luego se va solo.
 */
import { describe, expect, it } from "vitest";

import { textoDeEfecto } from "./cartas";
import { HABILIDADES_DE_MATRIZ } from "./habilidades-matriz";
import { aplicarAccion, blancosDeAtaque, crearPartida, puedeAtacar } from "./motor";
import { explicacionesEnMesa } from "./palabras-clave";
import type { Accion, DefCarta, Efecto, Estado, Habilidad, JugadorId, VtuberEnMesa } from "./tipos";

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

function hab(efectos: Efecto[], activador: Habilidad["activador"] = "al_entrar"): Habilidad {
  return { nombre: "H", activador, requisito: { tipo: "indie" }, efectos, texto: "" };
}

const BASICA = vt("B", 1, 2, 2, 1);

function partida(): Estado {
  const mazo = Array(40).fill("B");
  const e = crearPartida({ defs: [BASICA], mazos: [mazo, [...mazo]], semilla: 7, primero: 0, reglas: { copiasMaximas: 99 } }).estado;
  return hacer(hacer(e, { tipo: "aceptar_mano", jugador: 0 }), { tipo: "aceptar_mano", jugador: 1 });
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

const vtuberEn = (e: Estado, j: JugadorId, uid: string) => e.jugadores[j].mesa.find((v) => v.uid === uid);
const pasarTurno = (e: Estado) => hacer(e, { tipo: "terminar_turno", jugador: e.activo });

/** El jugador 0 juega gratis un VTuber con esta habilidad «Al entrar». */
function jugarConHabilidad(e: Estado, efectos: Efecto[], extra: Partial<DefCarta> = {}): { e: Estado; uid: string } {
  const uid = enMano(e, 0, vt(`G${e.siguienteUid}`, 0, 3, 1, 1, { habilidades: [hab(efectos)], ...extra }));
  return { e: hacer(e, { tipo: "jugar", jugador: 0, uid }), uid };
}

describe("Provocación (Guardia) otorgada", () => {
  it("«hasta tu próximo turno» obliga al rival a atacarla y se va al empezar tu turno", () => {
    const base = partida();
    enMesa(base, 0, vt("X", 1, 3, 1, 0));
    const atacante = enMesa(base, 1, vt("A", 1, 5, 2, 0));
    const { e: e0, uid: g } = jugarConHabilidad(base, [{ tipo: "otorgar_clave", clave: "guardia", duracion: "hasta_tu_turno", alcance: "propio" }]);
    expect(vtuberEn(e0, 0, g)?.clavesOtorgadas).toEqual([{ clave: "guardia", vence: e0.turno + 2 }]);
    const e1 = pasarTurno(e0);
    // Turno rival: solo puede ir contra la que tiene Provocación.
    expect(blancosDeAtaque(e1, atacante)).toEqual([g]);
    const e2 = pasarTurno(e1);
    expect(vtuberEn(e2, 0, g)?.clavesOtorgadas).toBeUndefined();
    const e3 = pasarTurno(e2);
    expect(blancosDeAtaque(e3, atacante).sort()).toEqual(e3.jugadores[0].mesa.map((v) => v.uid).sort());
  });

  it("la permanente sigue turno tras turno y se explica como «por efecto»", () => {
    let e = partida();
    enMesa(e, 0, vt("X", 1, 3, 1, 0));
    const atacante = enMesa(e, 1, vt("A", 1, 5, 2, 0));
    const r = jugarConHabilidad(e, [{ tipo: "otorgar_clave", clave: "guardia", duracion: "permanente", alcance: "propio" }]);
    e = r.e;
    for (let i = 0; i < 4; i++) {
      e = pasarTurno(e);
    }
    e = pasarTurno(e); // turno del rival
    expect(blancosDeAtaque(e, atacante)).toEqual([r.uid]);
    const v = vtuberEn(e, 0, r.uid);
    expect(explicacionesEnMesa(e.defs[v?.def ?? ""], v).map((x) => x.titulo)).toEqual(["Guardia (por efecto)"]);
  });
});

describe("ataque doble otorgado", () => {
  it("«Al atacar: puede atacar una segunda vez este turno» da dos ataques, no más", () => {
    let e = partida();
    const d = enMesa(e, 0, vt("D", 1, 3, 1, 0, { habilidades: [hab([{ tipo: "otorgar_clave", clave: "ataque_multiple", duracion: "turno", alcance: "propio" }], "al_atacar")] }));
    const pv = e.jugadores[1].pv;
    e = hacer(e, { tipo: "atacar", jugador: 0, uid: d });
    expect(puedeAtacar(e, d)).toBe(true);
    e = hacer(e, { tipo: "atacar", jugador: 0, uid: d });
    expect(puedeAtacar(e, d)).toBe(false);
    expect(e.jugadores[1].pv).toBe(pv - 2);
    // Al empezar el turno siguiente ya no la tiene.
    e = pasarTurno(e);
    expect(vtuberEn(e, 0, d)?.clavesOtorgadas).toBeUndefined();
  });
});

describe("Arrollar otorgado", () => {
  it("«Gana +2 ATK y Arrollar este combate» pasa el daño que sobra a los PV", () => {
    let e = partida();
    const habil = hab(
      [
        { tipo: "ataque_temporal", n: 2, alcance: "propio" },
        { tipo: "otorgar_clave", clave: "arrollar", duracion: "turno", alcance: "propio" },
      ],
      "al_atacar",
    );
    const a = enMesa(e, 0, vt("R", 1, 5, 3, 0, { habilidades: [habil] }));
    const blanco = enMesa(e, 1, vt("T", 1, 1, 0, 0));
    const pv = e.jugadores[1].pv;
    e = hacer(e, { tipo: "atacar", jugador: 0, uid: a, objetivo: blanco });
    expect(vtuberEn(e, 1, blanco)).toBeUndefined();
    expect(e.jugadores[1].pv).toBe(pv - 4);
  });
});

describe("Defensa temporal", () => {
  it("suma Defensa hasta tu próximo turno; el daño gasta primero la temporal", () => {
    let e = partida();
    const x = enMesa(e, 0, vt("X", 1, 5, 1, 1));
    const r = jugarConHabilidad(e, [{ tipo: "defensa_temporal", n: 2, hasta: "hasta_tu_turno", alcance: "todos_propios" }]);
    e = r.e;
    expect(vtuberEn(e, 0, x)?.defensa).toBe(3);
    // 1 de daño: sale de la temporal (queda 1 temporal + 1 propia).
    const c = enMano(e, 0, { ...vt("C", 0, 0, 0, 0), tipo: "hechizo", efectos: [{ tipo: "danar", n: 1, alcance: "todos_propios" }] });
    e = hacer(e, { tipo: "jugar", jugador: 0, uid: c });
    expect(vtuberEn(e, 0, x)?.defensa).toBe(2);
    e = pasarTurno(e);
    expect(vtuberEn(e, 0, x)?.defensa).toBe(2);
    e = pasarTurno(e);
    // Al volver tu turno se va lo que quedaba de la temporal; la impresa no se toca.
    expect(vtuberEn(e, 0, x)?.defensa).toBe(1);
    expect(vtuberEn(e, 0, x)?.defensaTemporal).toBeUndefined();
  });
});

describe("texto y validación", () => {
  it("la carta dice qué palabra clave da y cuánto dura", () => {
    expect(textoDeEfecto({ tipo: "otorgar_clave", clave: "guardia", duracion: "hasta_tu_turno", alcance: "propio" })).toBe(
      "Este VTuber gana Guardia hasta tu próximo turno.",
    );
    expect(textoDeEfecto({ tipo: "otorgar_clave", clave: "ataque_multiple", duracion: "turno", alcance: "propio" })).toBe(
      "Este VTuber gana Ataque doble (ataca 2 veces por turno) este turno.",
    );
    expect(textoDeEfecto({ tipo: "defensa_temporal", n: 1, hasta: "hasta_tu_turno", alcance: "todos_propios" })).toBe(
      "Tus VTubers ganan +1 de Defensa hasta tu próximo turno.",
    );
  });

  it("el mantenedor acepta los dos efectos nuevos y rechaza una duración que no existe", async () => {
    const { validarHabilidad } = await import("@/shared/tcg-habilidades.mjs");
    const ok = validarHabilidad({
      nombre: "Muro",
      activador: "al_entrar",
      requisito: { tipo: "indie" },
      efectos: [
        { tipo: "otorgar_clave", clave: "guardia", duracion: "permanente", alcance: "propio" },
        { tipo: "defensa_temporal", n: 2, hasta: "turno", alcance: "propio" },
      ],
    });
    expect(ok.ok).toBe(true);
    const mal = validarHabilidad({
      nombre: "Muro",
      activador: "al_entrar",
      requisito: { tipo: "indie" },
      efectos: [{ tipo: "defensa_temporal", n: 2, hasta: "permanente", alcance: "propio" }],
    });
    expect(mal.ok).toBe(false);
  });

  it("la matriz ya carga las Provocaciones que antes quedaban fuera", () => {
    const akumu = HABILIDADES_DE_MATRIZ["akumu"]?.[0];
    expect(akumu?.efectos).toEqual([{ tipo: "otorgar_clave", clave: "guardia", duracion: "permanente", alcance: "propio" }]);
  });
});
