// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/**
 * Glosario H-55 «Redirección de Objetivo / Daño» (mad, 2026-12-20, captura de P-1448 = H-47 + H-55):
 * el ataque rival en curso cambia de blanco a otro VTuber propio. Se dispara «Al ser atacado» o con
 * una Clipped jugada en la ventana de respuesta.
 */
import { describe, expect, it } from "vitest";

import { validarHabilidad } from "@/shared/tcg-habilidades.mjs";

import { textoDeEfecto } from "./cartas";
import { combinacionDe, habilidadesDeCombinacion } from "./glosario";
import { aplicarAccion, crearPartida, eleccionActual } from "./motor";
import type { Accion, DefCarta, Efecto, Estado, Habilidad, JugadorId, VtuberEnMesa } from "./tipos";

function carta(codigo: string, extra: Partial<DefCarta> = {}): DefCarta {
  return {
    codigo,
    tipo: "vtuber",
    nombre: codigo,
    coste: 1,
    rareza: "normal",
    salud: 4,
    ataque: 3,
    defensa: 0,
    facciones: [],
    habilidades: [],
    palabrasClave: [],
    objetivo: "ninguno",
    efectos: [],
    texto: "",
    ...extra,
  };
}

const hab = (efectos: Efecto[], activador: Habilidad["activador"] = "al_ser_atacado"): Habilidad => ({
  nombre: "H",
  activador,
  requisito: { tipo: "indie" },
  efectos,
  texto: "",
});

function partida(): Estado {
  const mazo = Array(40).fill("B");
  const e = crearPartida({ defs: [carta("B")], mazos: [mazo, [...mazo]], semilla: 5, primero: 0, reglas: { copiasMaximas: 99 } }).estado;
  return hacer(hacer(e, { tipo: "aceptar_mano", jugador: 0 }), { tipo: "aceptar_mano", jugador: 1 });
}

function hacer(e: Estado, a: Accion): Estado {
  const r = aplicarAccion(e, a);
  if (r.error) {
    throw new Error(r.error);
  }
  return r.estado;
}

function enMesa(e: Estado, j: JugadorId, def: DefCarta): string {
  e.defs[def.codigo] = def;
  const uid = `m${e.siguienteUid++}`;
  const v: VtuberEnMesa = {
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
  };
  e.jugadores[j].mesa.push(v);
  return uid;
}

function enMano(e: Estado, j: JugadorId, def: DefCarta): string {
  e.defs[def.codigo] = def;
  const uid = `h${e.siguienteUid++}`;
  e.jugadores[j].mano.push({ uid, def: def.codigo, dueno: j });
  return uid;
}

const salud = (e: Estado, j: JugadorId, uid: string) => e.jugadores[j].mesa.find((v) => v.uid === uid)?.salud;

describe("Redirección (H-55)", () => {
  it("al ser atacado, el defensor elige a cuál de sus VTubers va el golpe", () => {
    const e = partida();
    const atacante = enMesa(e, 0, carta("A"));
    const blanco = enMesa(e, 1, carta("R", { habilidades: [hab([{ tipo: "redirigir_ataque", alcance: "propio_elegido" }])] }));
    const muro = enMesa(e, 1, carta("MURO", { salud: 9 }));
    const otro = enMesa(e, 1, carta("OTRO"));
    const espera = hacer(e, { tipo: "atacar", jugador: 0, uid: atacante, objetivo: blanco });
    const el = eleccionActual(espera);
    expect(el?.jugador).toBe(1);
    // El blanco de ahora no es opción: desviarlo a él no cambia nada.
    expect(el?.cartas?.map((c) => c.uid).sort()).toEqual([muro, otro].sort());
    const tras = hacer(espera, { tipo: "elegir", jugador: 1, id: el!.id, uids: [muro] });
    expect(salud(tras, 1, blanco)).toBe(4);
    expect(salud(tras, 1, muro)).toBe(6);
    expect(salud(tras, 1, otro)).toBe(4);
    expect(tras.pendiente).toBeNull();
    expect(tras.golpe).toBeUndefined();
  });

  it("al azar desvía a otro VTuber propio sin preguntar", () => {
    const e = partida();
    const atacante = enMesa(e, 0, carta("A"));
    const blanco = enMesa(e, 1, carta("R", { habilidades: [hab([{ tipo: "redirigir_ataque", alcance: "propio_aleatorio" }])] }));
    const muro = enMesa(e, 1, carta("MURO", { salud: 9 }));
    const tras = hacer(e, { tipo: "atacar", jugador: 0, uid: atacante, objetivo: blanco });
    expect(salud(tras, 1, blanco)).toBe(4);
    expect(salud(tras, 1, muro)).toBe(6);
  });

  it("una Clipped jugada en la respuesta también desvía el ataque", () => {
    const e = partida();
    const atacante = enMesa(e, 0, carta("A"));
    const blanco = enMesa(e, 1, carta("R"));
    const muro = enMesa(e, 1, carta("MURO", { salud: 9 }));
    const desvio: Efecto = { tipo: "redirigir_ataque", alcance: "propio_aleatorio" };
    const clip = enMano(e, 1, carta("DESVIO", { tipo: "hechizo", palabrasClave: ["clipped"], efectos: [desvio] }));
    e.jugadores[1].viewers = 10;
    const ventana = hacer(e, { tipo: "atacar", jugador: 0, uid: atacante, objetivo: blanco });
    expect(ventana.pendiente).toMatchObject({ tipo: "respuesta", objetivo: blanco });
    const desviado = hacer(ventana, { tipo: "jugar", jugador: 1, uid: clip });
    expect(desviado.pendiente).toMatchObject({ tipo: "respuesta", objetivo: muro });
    const tras = hacer(desviado, { tipo: "pasar", jugador: 1 });
    expect(salud(tras, 1, blanco)).toBe(4);
    expect(salud(tras, 1, muro)).toBe(6);
  });

  it("sin un ataque rival en curso no hace nada", () => {
    const e = partida();
    const propio = enMesa(e, 0, carta("P"));
    enMesa(e, 0, carta("Q"));
    const uid = enMano(e, 0, carta("DESVIO", { tipo: "hechizo", efectos: [{ tipo: "redirigir_ataque", alcance: "propio_aleatorio" }] }));
    e.jugadores[0].viewers = 10;
    const tras = hacer(e, { tipo: "jugar", jugador: 0, uid });
    expect(salud(tras, 0, propio)).toBe(4);
    expect(tras.golpe).toBeUndefined();
  });

  it("valida con un VTuber de a uno y se lee en la carta", () => {
    const base = { nombre: "Redirección", activador: "al_ser_atacado", requisito: { tipo: "indie" } };
    expect(validarHabilidad({ ...base, efectos: [{ tipo: "redirigir_ataque", alcance: "propio_elegido" }] }).ok).toBe(true);
    expect(validarHabilidad({ ...base, efectos: [{ tipo: "redirigir_ataque", alcance: "todos_rivales" }] }).ok).toBe(false);
    expect(textoDeEfecto({ tipo: "redirigir_ataque", alcance: "propio_elegido" })).toBe(
      "Si el rival te está atacando, el ataque va a uno de tus VTubers a tu elección en su lugar.",
    );
  });

  it("P-1448 (Reacción + Redirección) arma una habilidad «Al ser atacado» válida", () => {
    const c = combinacionDe("H-47", "H-55");
    expect(c?.id).toBe("P-1448");
    const hs = habilidadesDeCombinacion(c!);
    expect(hs).toHaveLength(1);
    expect(hs![0].activador).toBe("al_ser_atacado");
    expect(hs![0].efectos.map((ef) => ef.tipo)).toEqual(["enviar_al_hiatus", "redirigir_ataque"]);
    expect(validarHabilidad(hs![0]).ok).toBe(true);
  });
});

describe("Redirección al lado del atacante (catálogo v19, RDR-0181/0182)", () => {
  it("el golpe va a un aliado del atacante: chocan entre ellos", () => {
    const e = partida();
    const atacante = enMesa(e, 0, carta("A"));
    const aliado = enMesa(e, 0, carta("ALIADO"));
    const blanco = enMesa(e, 1, carta("R", { habilidades: [hab([{ tipo: "redirigir_ataque", alcance: "rival_aleatorio" }])] }));
    const tras = hacer(e, { tipo: "atacar", jugador: 0, uid: atacante, objetivo: blanco });
    expect(salud(tras, 1, blanco)).toBe(4);
    expect(salud(tras, 0, aliado)).toBe(1);
    expect(salud(tras, 0, atacante)).toBe(1);
  });

  it("si el atacante no tiene aliados, el ataque sigue como iba", () => {
    const e = partida();
    const atacante = enMesa(e, 0, carta("A"));
    const blanco = enMesa(e, 1, carta("R", { habilidades: [hab([{ tipo: "redirigir_ataque", alcance: "rival_aleatorio" }])] }));
    const tras = hacer(e, { tipo: "atacar", jugador: 0, uid: atacante, objetivo: blanco });
    expect(salud(tras, 1, blanco)).toBe(1);
  });
});
