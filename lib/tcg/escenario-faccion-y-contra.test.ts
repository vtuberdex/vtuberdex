// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/**
 * Pedidos de Ritcher del 2026-12-20 tras el glosario: Escenarios que dan stats a una facción
 * (auras de Ataque, Defensa y Salud con «Solo a la facción») y cartas de Contra-efecto (desde la
 * mano, el rival las descarta para anular lo que activas).
 */
import { describe, expect, it } from "vitest";

import { validarCartaCreada, validarHabilidad } from "@/shared/tcg-habilidades.mjs";

import { textoDeEfecto } from "./cartas";
import { aplicarAccion, ataqueEfectivo, crearPartida, eleccionActual } from "./motor";
import type { Accion, DefCarta, Efecto, Estado, Habilidad, JugadorId, VtuberEnMesa } from "./tipos";

function carta(codigo: string, extra: Partial<DefCarta> = {}): DefCarta {
  return {
    codigo,
    tipo: "vtuber",
    nombre: codigo,
    coste: 1,
    rareza: "normal",
    salud: 2,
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

const hab = (efectos: Efecto[], activador: Habilidad["activador"] = "al_entrar"): Habilidad => ({
  nombre: "H",
  activador,
  requisito: { tipo: "indie" },
  efectos,
  texto: "",
});

function partida(): Estado {
  const mazo = Array(40).fill("B");
  const e = crearPartida({ defs: [carta("B")], mazos: [mazo, [...mazo]], semilla: 11, primero: 0, reglas: { copiasMaximas: 99 } }).estado;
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

function jugar(e: Estado, j: JugadorId, def: DefCarta): Estado {
  const uid = enMano(e, j, def);
  e.jugadores[j].viewers = 10;
  return hacer(e, { tipo: "jugar", jugador: j, uid });
}

const mesa = (e: Estado, j: JugadorId, uid: string) => e.jugadores[j].mesa.find((v) => v.uid === uid) as VtuberEnMesa;

const escenario = (codigo: string, efectos: Efecto[]) =>
  carta(codigo, { tipo: "escenario", salud: 0, ataque: 0, defensa: 0, habilidades: [hab(efectos, "continua")] });

describe("Escenario que da stats a una facción", () => {
  it("el aura de Ataque con facción solo sube a los de esa facción", () => {
    const e = partida();
    const aliado = enMesa(e, 0, carta("ALIADO", { facciones: ["hololive"] }));
    const otro = enMesa(e, 0, carta("OTRO", { facciones: ["nijisanji"] }));
    const tras = jugar(e, 0, escenario("TEMPLO", [{ tipo: "aura_ataque", n: 2, alcance: "todos_propios", faccion: "hololive" }]));
    expect(ataqueEfectivo(tras, aliado)).toBe(4);
    expect(ataqueEfectivo(tras, otro)).toBe(2);
  });

  it("las auras de Defensa y Salud se suman al entrar el Escenario y se van al cambiarlo", () => {
    const e = partida();
    const aliado = enMesa(e, 0, carta("ALIADO", { facciones: ["hololive"], salud: 3, defensa: 1 }));
    const otro = enMesa(e, 0, carta("OTRO", { salud: 3, defensa: 1 }));
    const con = jugar(
      e,
      0,
      escenario("FORTALEZA", [
        { tipo: "aura_defensa", n: 2, alcance: "todos_propios", faccion: "hololive" },
        { tipo: "aura_salud", n: 1, alcance: "todos_propios", faccion: "hololive" },
      ]),
    );
    expect(mesa(con, 0, aliado)).toMatchObject({ defensa: 3, salud: 4 });
    expect(mesa(con, 0, otro)).toMatchObject({ defensa: 1, salud: 3 });
    // Otro Escenario reemplaza al primero: el aura se va.
    const sin = jugar(con, 0, escenario("PLAZA", [{ tipo: "aura_ataque", n: 1, alcance: "todos_propios" }]));
    expect(mesa(sin, 0, aliado)).toMatchObject({ defensa: 1, salud: 3 });
    expect(mesa(sin, 0, aliado).auraAplicada).toBeUndefined();
  });

  it("un VTuber de la facción que entra después también recibe el aura", () => {
    const e = partida();
    const con = jugar(e, 0, escenario("FORTALEZA", [{ tipo: "aura_defensa", n: 2, alcance: "todos_propios", faccion: "hololive" }]));
    const uid = enMano(con, 0, carta("NUEVO", { facciones: ["hololive"], defensa: 0 }));
    con.jugadores[0].viewers = 10;
    const tras = hacer(con, { tipo: "jugar", jugador: 0, uid });
    expect(mesa(tras, 0, uid).defensa).toBe(2);
  });

  it("el texto nombra la facción y la habilidad valida en un Escenario", () => {
    const ef: Efecto = { tipo: "aura_defensa", n: 1, alcance: "todos_propios", faccion: "hololive" };
    expect(textoDeEfecto(ef)).toBe("Tus VTubers de la facción hololive tienen +1 de Defensa.");
    expect(validarHabilidad({ nombre: "Fortaleza", activador: "continua", requisito: { tipo: "indie" }, efectos: [ef] }).ok).toBe(true);
    expect(validarHabilidad({ nombre: "Mal", activador: "al_entrar", requisito: { tipo: "indie" }, efectos: [ef] }).ok).toBe(false);
  });
});

describe("Escenario asociado a una facción (Ritcher, 2026-12-21)", () => {
  // «El Escenario puede ser para todas las cartas o a una facción en específico»: la facción es del
  // propio Escenario, y sus efectos solo tocan a tus VTubers de esa facción.
  const deFaccion = (codigo: string, faccion: string | undefined, efectos: Efecto[], habilidades: Habilidad[] = []) =>
    carta(codigo, { tipo: "escenario", salud: 0, ataque: 0, defensa: 0, efectos, habilidades, faccionEscenario: faccion });

  it("sus auras solo tocan a tus VTubers de esa facción (sin elegir facción en el efecto)", () => {
    const e = partida();
    const aliado = enMesa(e, 0, carta("ALIADO", { facciones: ["hololive"], salud: 3, defensa: 1 }));
    const otro = enMesa(e, 0, carta("OTRO", { facciones: ["nijisanji"], salud: 3, defensa: 1 }));
    const tras = jugar(
      e,
      0,
      deFaccion("SEDE", "hololive", [], [
        hab(
          [
            { tipo: "aura_ataque", n: 2, alcance: "todos_propios" },
            { tipo: "aura_defensa", n: 1, alcance: "todos_propios" },
          ],
          "continua",
        ),
      ]),
    );
    expect(ataqueEfectivo(tras, aliado)).toBe(4);
    expect(ataqueEfectivo(tras, otro)).toBe(2);
    expect(mesa(tras, 0, aliado).defensa).toBe(2);
    expect(mesa(tras, 0, otro).defensa).toBe(1);
  });

  it("sus efectos al jugarlo y sus habilidades «Al entrar» también", () => {
    const e = partida();
    const aliado = enMesa(e, 0, carta("ALIADO", { facciones: ["hololive"], salud: 3 }));
    const otro = enMesa(e, 0, carta("OTRO", { facciones: ["nijisanji"], salud: 3 }));
    const tras = jugar(
      e,
      0,
      deFaccion("SEDE", "hololive", [{ tipo: "salud", n: 2, alcance: "todos_propios" }], [hab([{ tipo: "ataque", n: 1, alcance: "todos_propios" }])]),
    );
    expect(mesa(tras, 0, aliado)).toMatchObject({ salud: 5, ataque: 3 });
    expect(mesa(tras, 0, otro)).toMatchObject({ salud: 3, ataque: 2 });
  });

  it("al elegir, solo ofrece tus VTubers de esa facción", () => {
    const e = partida();
    const aliado = enMesa(e, 0, carta("ALIADO", { facciones: ["hololive"] }));
    enMesa(e, 0, carta("OTRO", { facciones: ["nijisanji"] }));
    const tras = jugar(e, 0, deFaccion("SEDE", "hololive", [{ tipo: "curar", n: 1, alcance: "propio_elegido" }]));
    const el = eleccionActual(tras);
    expect(el?.cartas?.map((c) => c.uid) ?? [aliado]).toEqual([aliado]);
  });

  it("sin facción es para todas, como siempre", () => {
    const e = partida();
    const a = enMesa(e, 0, carta("A", { facciones: ["hololive"] }));
    const b = enMesa(e, 0, carta("B2", { facciones: ["nijisanji"] }));
    const tras = jugar(e, 0, deFaccion("PLAZA", undefined, [], [hab([{ tipo: "aura_ataque", n: 1, alcance: "todos_propios" }], "continua")]));
    expect(ataqueEfectivo(tras, a)).toBe(3);
    expect(ataqueEfectivo(tras, b)).toBe(3);
  });

  it("lo que hace a los rivales no se filtra", () => {
    const e = partida();
    const rivalUid = enMesa(e, 1, carta("R", { facciones: ["nijisanji"], salud: 3, defensa: 0 }));
    const tras = jugar(e, 0, deFaccion("SEDE", "hololive", [{ tipo: "danar", n: 1, alcance: "todos_rivales" }]));
    expect(mesa(tras, 1, rivalUid).salud).toBe(2);
  });

  it("el mantenedor acepta un Escenario para todas o para una sola facción", () => {
    const base = { tipo: "escenario", nombre: "Sede", rareza: "rara", coste: 2, efectos: [{ tipo: "robar", n: 1 }] };
    expect(validarCartaCreada(base).ok).toBe(true);
    const una = validarCartaCreada({ ...base, facciones: ["hololive"] });
    expect(una.ok && una.carta.facciones).toEqual(["hololive"]);
    expect(validarCartaCreada({ ...base, facciones: ["hololive", "nijisanji"] }).ok).toBe(false);
  });
});

describe("Contra-efecto desde la mano", () => {
  const roba2 = () => carta("ROBA2", { habilidades: [hab([{ tipo: "robar", n: 2 }])] });

  it("el rival lo descarta y la habilidad no se resuelve", () => {
    const e = partida();
    const trampa = enMano(e, 1, carta("TRAMPA", { tipo: "hechizo", palabrasClave: ["contra_efecto"] }));
    const mano0 = e.jugadores[0].mano.length;
    const abierta = jugar(e, 0, roba2());
    const el = eleccionActual(abierta);
    expect(el?.jugador).toBe(1);
    expect(el?.min).toBe(0);
    const tras = hacer(abierta, { tipo: "elegir", jugador: 1, id: el?.id as number, uids: [trampa] });
    // Jugó una carta y no robó ninguna.
    expect(tras.jugadores[0].mano.length).toBe(mano0);
    expect(tras.jugadores[1].hiatus.some((c) => c.uid === trampa)).toBe(true);
    expect(tras.elecciones ?? []).toHaveLength(0);
  });

  it("si lo deja pasar, el efecto se resuelve y la carta sigue en su mano", () => {
    const e = partida();
    const trampa = enMano(e, 1, carta("TRAMPA", { tipo: "hechizo", palabrasClave: ["contra_efecto"] }));
    const mano0 = e.jugadores[0].mano.length;
    const abierta = jugar(e, 0, roba2());
    const el = eleccionActual(abierta);
    const tras = hacer(abierta, { tipo: "elegir", jugador: 1, id: el?.id as number, uids: [] });
    expect(tras.jugadores[0].mano.length).toBe(mano0 + 2);
    expect(tras.jugadores[1].mano.some((c) => c.uid === trampa)).toBe(true);
  });

  it("es una por turno: después de usarla no vuelve a preguntar", () => {
    const e = partida();
    const una = enMano(e, 1, carta("TRAMPA", { tipo: "hechizo", palabrasClave: ["contra_efecto"] }));
    enMano(e, 1, carta("TRAMPA2", { tipo: "hechizo", palabrasClave: ["contra_efecto"] }));
    const abierta = jugar(e, 0, roba2());
    const usada = hacer(abierta, { tipo: "elegir", jugador: 1, id: eleccionActual(abierta)?.id as number, uids: [una] });
    const segunda = jugar(usada, 0, roba2());
    expect(eleccionActual(segunda)).toBeNull();
  });

  it("un Canje con solo Contra-efecto es una carta válida", () => {
    const r = validarCartaCreada({
      tipo: "hechizo",
      nombre: "Ctrl+Z",
      rareza: "rara",
      coste: 2,
      salud: 0,
      ataque: 0,
      defensa: 0,
      efectos: [],
      habilidades: [],
      claves: [{ id: "contra_efecto" }],
    });
    expect(r.ok ? "ok" : JSON.stringify(r.errores)).toBe("ok");
  });
});
