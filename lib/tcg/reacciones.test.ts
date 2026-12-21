// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/**
 * Catálogo v19 de mad (2026-12-21): las excepciones que faltaban en el motor y la validación que
 * pidió («probar si los efectos disparados tras resolverse un evento habilitan respuestas de negar,
 * anular o redireccionar»).
 */
import { describe, expect, it } from "vitest";

import { validarHabilidad } from "@/shared/tcg-habilidades.mjs";

import { aplicarAccion, crearPartida, eleccionActual } from "./motor";
import type { Accion, Activador, DefCarta, Efecto, Estado, Habilidad, JugadorId, VtuberEnMesa } from "./tipos";

function carta(codigo: string, extra: Partial<DefCarta> = {}): DefCarta {
  return {
    codigo,
    tipo: "vtuber",
    nombre: codigo,
    coste: 1,
    rareza: "normal",
    salud: 3,
    ataque: 2,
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

const hab = (efectos: Efecto[], activador: Activador = "al_entrar"): Habilidad => ({
  nombre: `H-${activador}`,
  activador,
  requisito: { tipo: "indie" },
  efectos,
  texto: "",
});

const canje = (codigo: string, efectos: Efecto[], extra: Partial<DefCarta> = {}) =>
  carta(codigo, { tipo: "hechizo", salud: 0, ataque: 0, efectos, ...extra });

/** Un VTuber que gana +1 de Ataque cuando pasa `activador` (así se ve si reaccionó y cuántas veces). */
const vigia = (activador: Activador) => carta(`VIGIA-${activador}`, { habilidades: [hab([{ tipo: "ataque", n: 1, alcance: "propio" }], activador)] });

function partida(): Estado {
  const mazo = Array(40).fill("B");
  const e = crearPartida({ defs: [carta("B")], mazos: [mazo, [...mazo]], semilla: 7, primero: 0, reglas: { copiasMaximas: 99 } }).estado;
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

function jugar(e: Estado, j: JugadorId, def: DefCarta, objetivo?: string): Estado {
  const uid = enMano(e, j, def);
  e.jugadores[j].viewers = 10;
  return hacer(e, { tipo: "jugar", jugador: j, uid, objetivo });
}

const ataque = (e: Estado, j: JugadorId, uid: string) => e.jugadores[j].mesa.find((v) => v.uid === uid)?.ataque;

describe("excepciones nuevas del catálogo v19", () => {
  it("Al robar carta: reacciona tras robar, una vez por turno", () => {
    const e = partida();
    const v = enMesa(e, 0, vigia("al_robar"));
    const una = jugar(e, 0, canje("ROBA", [{ tipo: "robar", n: 1 }]));
    expect(ataque(una, 0, v)).toBe(3);
    const dos = jugar(una, 0, canje("ROBA2", [{ tipo: "robar", n: 1 }]));
    expect(ataque(dos, 0, v)).toBe(3);
  });

  it("Al descartar, Al recibir daño directo, Al curar PV, Al ganar Viewers y Al invocar Token", () => {
    const casos: [Activador, JugadorId, Efecto][] = [
      ["al_descartar", 1, { tipo: "descartar_rival", n: 1 }],
      ["al_recibir_dano_directo", 1, { tipo: "danar_jugador", n: 2 }],
      ["al_curar_pv", 0, { tipo: "curar_jugador", n: 3 }],
      ["al_ganar_viewers", 0, { tipo: "viewers", n: 1 }],
      ["al_invocar_token", 0, { tipo: "token", n: 1 }],
    ];
    for (const [activador, lado, ef] of casos) {
      const e = partida();
      e.jugadores[0].pv = 20;
      const v = enMesa(e, lado, vigia(activador));
      const tras = jugar(e, 0, canje(`C-${activador}`, [ef]));
      expect(`${activador}: ${ataque(tras, lado, v)}`).toBe(`${activador}: 3`);
    }
  });

  it("Al activar un Escenario reacciona en los dos lados y Al equipar un Arma en quien la equipa", () => {
    const e = partida();
    const mio = enMesa(e, 0, vigia("al_activar_escenario"));
    const suyo = enMesa(e, 1, vigia("al_activar_escenario"));
    const con = jugar(e, 0, carta("PLAZA", { tipo: "escenario", salud: 0, ataque: 0, defensa: 0 }));
    expect([ataque(con, 0, mio), ataque(con, 1, suyo)]).toEqual([3, 3]);

    const f = partida();
    const portador = enMesa(f, 0, vigia("al_equipar_arma"));
    const armada = jugar(f, 0, carta("ESPADA", { tipo: "arma", salud: 0, ataque: 0, defensa: 0, objetivo: "vtuber_propio" }), portador);
    expect(ataque(armada, 0, portador)).toBe(3);
  });

  it("Al final del turno: VTubers y Escenario de quien cierra", () => {
    const e = partida();
    const v = enMesa(e, 0, vigia("al_final_turno"));
    const rival = enMesa(e, 1, vigia("al_final_turno"));
    const mano = e.jugadores[0].mano.length;
    e.defs.FIN = carta("FIN", { tipo: "escenario", salud: 0, ataque: 0, defensa: 0, habilidades: [hab([{ tipo: "robar", n: 1 }], "al_final_turno")] });
    e.jugadores[0].escenario = { uid: "esc", def: "FIN", dueno: 0 };
    const tras = hacer(e, { tipo: "terminar_turno", jugador: 0 });
    expect(ataque(tras, 0, v)).toBe(3);
    expect(ataque(tras, 1, rival)).toBe(2);
    expect(tras.jugadores[0].mano.length).toBe(mano + 1);
    expect(tras.activo).toBe(1);
    expect(tras.finalDisparado).toBeUndefined();
  });

  it("Al ser desterrado (Graduados): se resuelve tras salir de la mesa", () => {
    const e = partida();
    enMesa(e, 1, carta("ADIOS", { habilidades: [hab([{ tipo: "danar_jugador", n: 2 }], "al_graduar")] }));
    const pv = e.jugadores[0].pv;
    const tras = jugar(e, 0, canje("FUERA", [{ tipo: "desterrar", alcance: "todos_rivales" }]));
    expect(tras.jugadores[1].mesa).toHaveLength(0);
    expect(tras.jugadores[0].pv).toBe(pv - 2);
  });

  it("las excepciones nuevas validan en el mantenedor y una de Escenario acepta «Al final del turno»", () => {
    for (const activador of ["al_robar", "al_descartar", "al_recibir_dano_directo", "al_curar_pv", "al_ganar_viewers", "al_anular", "al_equipar_arma", "al_activar_escenario", "al_invocar_token", "al_graduar", "al_final_turno"]) {
      const r = validarHabilidad({ nombre: "X", activador, requisito: { tipo: "indie" }, efectos: [{ tipo: "robar", n: 1 }] });
      expect(`${activador}: ${r.ok}`).toBe(`${activador}: true`);
    }
  });
});

describe("validación: ¿se puede responder a un efecto disparado?", () => {
  const trampa = () => canje("TRAMPA", [], { palabrasClave: ["contra_efecto"] });
  const alMorirRoba = () => carta("ULTIMO", { salud: 1, habilidades: [hab([{ tipo: "robar", n: 2 }], "al_hiatus")] });

  it("Contra-efecto anula un «Al ir al Hiatus» (antes se resolvía sin ventana)", () => {
    const e = partida();
    enMesa(e, 1, alMorirRoba());
    const t = enMano(e, 0, trampa());
    const mano1 = e.jugadores[1].mano.length;
    const abierta = jugar(e, 0, canje("BOMBA", [{ tipo: "enviar_al_hiatus", alcance: "todos_rivales" }]));
    const el = eleccionActual(abierta);
    expect(el?.jugador).toBe(0);
    const tras = hacer(abierta, { tipo: "elegir", jugador: 0, id: el!.id, uids: [t] });
    expect(tras.jugadores[1].mano.length).toBe(mano1);
  });

  it("un Anular del rival niega el «Al ir al Hiatus»", () => {
    const e = partida();
    enMesa(e, 1, alMorirRoba());
    const mano1 = e.jugadores[1].mano.length;
    const marcado = jugar(e, 0, canje("SILENCIO", [{ tipo: "anular" }]));
    const tras = jugar(marcado, 0, canje("BOMBA", [{ tipo: "enviar_al_hiatus", alcance: "todos_rivales" }]));
    expect(tras.jugadores[1].mano.length).toBe(mano1);
    expect(tras.jugadores[1].marcas?.anular ?? 0).toBe(0);
  });

  it("una reacción (Al robar carta) también abre Contra-efecto, y anularla dispara «Al anular»", () => {
    const e = partida();
    const v = enMesa(e, 0, vigia("al_robar"));
    const vigiaAnula = enMesa(e, 1, vigia("al_anular"));
    const t = enMano(e, 1, trampa());
    const abierta = jugar(e, 0, canje("ROBA", [{ tipo: "robar", n: 1 }]));
    // Primero la ventana sobre el Canje: la deja pasar.
    const pasa = hacer(abierta, { tipo: "elegir", jugador: 1, id: eleccionActual(abierta)!.id, uids: [] });
    // Robó: la reacción pide su ventana y el rival la anula.
    const el = eleccionActual(pasa);
    expect(el?.jugador).toBe(1);
    const tras = hacer(pasa, { tipo: "elegir", jugador: 1, id: el!.id, uids: [t] });
    expect(ataque(tras, 0, v)).toBe(2);
    expect(ataque(tras, 1, vigiaAnula)).toBe(3);
  });

  it("redireccionar solo cambia ataques: en una reacción sin ataque no hace nada", () => {
    const e = partida();
    enMesa(e, 0, carta("DESVIA", { habilidades: [hab([{ tipo: "redirigir_ataque", alcance: "propio_aleatorio" }], "al_robar")] }));
    const otro = enMesa(e, 0, carta("OTRO"));
    const tras = jugar(e, 0, canje("ROBA", [{ tipo: "robar", n: 1 }]));
    expect(tras.golpe).toBeUndefined();
    expect(tras.pendiente).toBeNull();
    expect(ataque(tras, 0, otro)).toBe(2);
  });
});
