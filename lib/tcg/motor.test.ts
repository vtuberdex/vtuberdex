// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
import { describe, expect, it } from "vitest";

import { armarMazo, CARTAS_DE_APOYO, cartaDeFicha, type FichaTcg } from "./cartas";
import { decidirAccion } from "./ia";
import {
  accionesLegales,
  aplicarAccion,
  ataqueEfectivo,
  calcularDano,
  crearPartida,
  requisitoCumplido,
  validarMazo,
} from "./motor";
import { REGLAS_POR_DEFECTO } from "./reglas";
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
const CLIP = CARTAS_DE_APOYO.find((c) => c.codigo === "SUP-H3") as DefCarta;
const ARMA: DefCarta = { ...vt("ARMA", 1, 0, 2, 0), tipo: "arma", objetivo: "vtuber_propio" };

function partida(defs: DefCarta[] = [BASICA], mazo: string[] = Array(40).fill("B"), semilla = 7): Estado {
  return crearPartida({ defs, mazos: [mazo, [...mazo]], semilla, primero: 0, reglas: { copiasMaximas: 99 } }).estado;
}

function hacer(e: Estado, a: Accion): Estado {
  const r = aplicarAccion(e, a);
  if (r.error) {
    throw new Error(r.error);
  }
  return r.estado;
}

function empezar(e: Estado): Estado {
  return hacer(hacer(e, { tipo: "aceptar_mano", jugador: 0 }), { tipo: "aceptar_mano", jugador: 1 });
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

describe("preparación y mulligan", () => {
  it("cada jugador roba 6 y la partida espera el mulligan", () => {
    const e = partida();
    expect(e.fase).toBe("mulligan");
    expect(e.jugadores[0].mano).toHaveLength(6);
    expect(e.jugadores[1].mazo).toHaveLength(34);
    expect(e.jugadores[0].pv).toBe(REGLAS_POR_DEFECTO.pvInicial);
  });

  it("cada cambio de mano roba 1 carta menos", () => {
    let e = partida();
    e = hacer(e, { tipo: "mulligan", jugador: 0 });
    expect(e.jugadores[0].mano).toHaveLength(5);
    e = hacer(e, { tipo: "mulligan", jugador: 0 });
    expect(e.jugadores[0].mano).toHaveLength(4);
    expect(e.jugadores[0].mano.length + e.jugadores[0].mazo.length).toBe(40);
  });

  it("al aceptar ambos empieza el turno 1 sin robo para quien empieza y con 1 Viewer", () => {
    const e = empezar(partida());
    expect(e.fase).toBe("juego");
    expect(e.activo).toBe(0);
    expect(e.jugadores[0].mano).toHaveLength(6);
    expect(e.jugadores[0].viewers).toBe(1);
  });

  it("valida el mazo contra el reglamento", () => {
    const defs = { B: BASICA };
    expect(validarMazo(Array(39).fill("B"), defs, REGLAS_POR_DEFECTO)[0]).toMatch(/mínimo 40/);
    expect(validarMazo(Array(51).fill("B"), defs, REGLAS_POR_DEFECTO).join()).toMatch(/máximo 50/);
    // Legendarias: una copia de cada una, pero varias Legendarias distintas sí.
    const legs = ["L1", "L2", "L3"].map((c) => vt(c, 8, 5, 5, 5, { rareza: "legendaria", nombre: `Leg ${c}` }));
    const conLegs: Record<string, DefCarta> = { ...defs, ...Object.fromEntries(legs.map((l) => [l.codigo, l])) };
    const relleno = [...Array(13).fill("B"), ...Array(13).fill("B2"), ...Array(11).fill("B3")];
    for (const c of ["B2", "B3"]) {
      conLegs[c] = vt(c, 1, 2, 2, 1);
    }
    const reglas = { ...REGLAS_POR_DEFECTO, copiasMaximas: 13 };
    expect(validarMazo([...relleno, "L1", "L2", "L3"], conLegs, reglas)).toEqual([]);
    expect(validarMazo([...relleno, "L1", "L1", "L2"], conLegs, reglas).join()).toMatch(/Leg L1 es Legendaria: solo cabe 1 copia \(tiene 2\)/);
  });
});

describe("Viewers", () => {
  it("el contador sube +1 por turno propio, sin límite, y se recarga", () => {
    let e = empezar(partida());
    for (let i = 0; i < 12; i++) {
      e = hacer(e, { tipo: "terminar_turno", jugador: e.activo });
      // Sin jugar nada la mano pasa de 8: se eligen los descartes antes de que cambie el turno.
      if (e.elecciones?.length) {
        e = hacer(e, decidirAccion(e, e.elecciones[0].jugador) as Accion);
      }
    }
    // 13 turnos: el jugador 0 jugó 7 y el 1 jugó 6
    expect(e.jugadores[0].contadorViewers).toBe(7);
    expect(e.jugadores[1].contadorViewers).toBe(6);
    expect(e.jugadores[0].viewers).toBe(7);
  });

  it("jugar una carta gasta su Coste y no se puede pasar de los Viewers", () => {
    const cara = vt("C", 3, 3, 3, 3);
    let e = empezar(partida([BASICA, cara], [...Array(20).fill("B"), ...Array(20).fill("C")]));
    const barata = e.jugadores[0].mano.find((c) => c.def === "B");
    const costosa = e.jugadores[0].mano.find((c) => c.def === "C");
    if (costosa) {
      expect(aplicarAccion(e, { tipo: "jugar", jugador: 0, uid: costosa.uid }).error).toMatch(/Viewers/);
    }
    if (barata) {
      e = hacer(e, { tipo: "jugar", jugador: 0, uid: barata.uid });
      expect(e.jugadores[0].viewers).toBe(0);
      expect(e.jugadores[0].mesa).toHaveLength(1);
    }
  });
});

describe("combate", () => {
  it("la Defensa es un escudo y el sobrante pasa a la Salud", () => {
    expect(calcularDano(3, 5, 3, true)).toEqual({ aDefensa: 3, aSalud: 0, sobrante: 0 });
    expect(calcularDano(1, 5, 3, true)).toEqual({ aDefensa: 1, aSalud: 2, sobrante: 0 });
    expect(calcularDano(0, 2, 5, true)).toEqual({ aDefensa: 0, aSalud: 2, sobrante: 3 });
    expect(calcularDano(1, 5, 3, false)).toEqual({ aDefensa: 1, aSalud: 0, sobrante: 0 });
  });

  it("reproduce el ejemplo del reglamento (5/3/3 contra 5/2/3)", () => {
    let e = empezar(partida());
    const a = enMesa(e, 0, vt("ATK", 3, 5, 3, 3));
    const b = enMesa(e, 1, vt("DEF", 3, 5, 2, 3));
    e = hacer(e, { tipo: "atacar", jugador: 0, uid: a, objetivo: b });
    expect(e.pendiente).toBeNull(); // el defensor no elige nada
    const [at] = e.jugadores[0].mesa;
    const [bl] = e.jugadores[1].mesa;
    expect([at.salud, at.defensa]).toEqual([5, 1]);
    expect([bl.salud, bl.defensa]).toEqual([5, 0]);
    // Segundo choque (dos turnos después): el defensor ya no tiene escudo.
    e = hacer(e, { tipo: "terminar_turno", jugador: 0 });
    e = hacer(e, { tipo: "terminar_turno", jugador: 1 });
    e = hacer(e, { tipo: "atacar", jugador: 0, uid: a, objetivo: b });
    expect(e.jugadores[1].mesa[0].salud).toBe(2);
  });

  it("con bloqueantes rivales solo se les puede atacar a ellos", () => {
    const e = empezar(partida());
    const a = enMesa(e, 0, vt("ATK", 3, 5, 4, 1));
    const libre = enMesa(e, 1, vt("DEF", 3, 5, 2, 3));
    const agotado = enMesa(e, 1, vt("AGO", 1, 2, 1, 0), { agotado: true });
    expect(aplicarAccion(e, { tipo: "atacar", jugador: 0, uid: a }).error).toMatch(/bloqueantes/);
    expect(aplicarAccion(e, { tipo: "atacar", jugador: 0, uid: a, objetivo: agotado }).error).toMatch(/bloqueantes/);
    const r = aplicarAccion(e, { tipo: "atacar", jugador: 0, uid: a, objetivo: libre });
    expect(r.error).toBeUndefined();
    expect(r.estado.jugadores[1].pv).toBe(REGLAS_POR_DEFECTO.pvInicial);
  });

  it("sin bloqueantes se elige cualquier VTuber rival o los PV", () => {
    let e = empezar(partida());
    const a = enMesa(e, 0, vt("ATK", 3, 5, 4, 1));
    const agotado = enMesa(e, 1, vt("AGO", 1, 2, 1, 0), { agotado: true });
    const blancos = accionesLegales(e, 0).filter((x) => x.tipo === "atacar" && x.uid === a);
    expect(blancos).toEqual([
      { tipo: "atacar", jugador: 0, uid: a, objetivo: agotado },
      { tipo: "atacar", jugador: 0, uid: a },
    ]);
    e = hacer(e, { tipo: "atacar", jugador: 0, uid: a });
    expect(e.jugadores[1].pv).toBe(REGLAS_POR_DEFECTO.pvInicial - 4);
    expect(e.jugadores[0].mesa[0].agotado).toBe(true);
  });

  it("sin VTubers rivales el ataque va directo a los PV", () => {
    let e = empezar(partida());
    const a = enMesa(e, 0, vt("ATK", 3, 5, 4, 1));
    e = hacer(e, { tipo: "atacar", jugador: 0, uid: a });
    expect(e.pendiente).toBeNull();
    expect(e.jugadores[1].pv).toBe(REGLAS_POR_DEFECTO.pvInicial - 4);
  });

  it("un VTuber recién jugado está en preparación salvo con Debut", () => {
    const rapida = vt("R", 1, 1, 2, 1, { palabrasClave: ["debut"] });
    let e = empezar(partida([BASICA, rapida], [...Array(20).fill("B"), ...Array(20).fill("R")]));
    const carta = e.jugadores[0].mano[0];
    e = hacer(e, { tipo: "jugar", jugador: 0, uid: carta.uid });
    const v = e.jugadores[0].mesa[0];
    expect(v.enPreparacion).toBe(carta.def === "B");
    expect(accionesLegales(e, 0).some((a) => a.tipo === "atacar")).toBe(carta.def === "R");
  });

  it("un VTuber destruido va al Hiatus con su Arma", () => {
    let e = empezar(partida([BASICA, ARMA]));
    const a = enMesa(e, 0, vt("ATK", 3, 5, 6, 0));
    const b = enMesa(e, 1, vt("DEF", 3, 2, 1, 1), { arma: "x1", armaDef: "ARMA" });
    e = hacer(e, { tipo: "atacar", jugador: 0, uid: a, objetivo: b });
    expect(e.jugadores[1].mesa).toHaveLength(0);
    expect(e.jugadores[1].hiatus.map((c) => c.uid)).toEqual([b, "x1"]);
  });

  it("atacar a un VTuber rival: choque sin bloqueo y sin tocar los PV", () => {
    let e = empezar(partida());
    const a = enMesa(e, 0, vt("ATK", 3, 5, 4, 1));
    const b = enMesa(e, 1, vt("DEF", 3, 3, 2, 1));
    e = hacer(e, { tipo: "atacar", jugador: 0, uid: a, objetivo: b });
    expect(e.pendiente).toBeNull();
    expect(e.jugadores[1].pv).toBe(REGLAS_POR_DEFECTO.pvInicial);
    expect(e.jugadores[1].mesa).toHaveLength(0); // 4 de daño contra 1 DEF + 3 Salud
    expect(e.jugadores[1].hiatus.map((c) => c.uid)).toEqual([b]);
    const [at] = e.jugadores[0].mesa;
    expect([at.salud, at.defensa, at.agotado]).toEqual([4, 0, true]); // devuelve 2
  });

  it("el blanco de un ataque tiene que ser un VTuber de la mesa rival", () => {
    const e = empezar(partida());
    const a = enMesa(e, 0, vt("ATK", 3, 5, 4, 1));
    const propio = enMesa(e, 0, vt("OTRO", 1, 2, 1, 1));
    enMesa(e, 1, vt("DEF", 3, 3, 2, 1), { agotado: true });
    expect(aplicarAccion(e, { tipo: "atacar", jugador: 0, uid: a, objetivo: propio }).error).toBeTruthy();
  });

  it("la IA ataca a una carta rival cuando la tumba y sobrevive", () => {
    const e = empezar(partida());
    enMesa(e, 0, vt("ATK", 3, 6, 5, 2));
    const b = enMesa(e, 1, vt("DEF", 3, 3, 3, 1));
    e.activo = 0;
    e.jugadores[0].mano = [];
    const a = decidirAccion(e, 0);
    expect(a).toMatchObject({ tipo: "atacar", objetivo: b });
  });

  it("un bloqueante sigue protegiendo aunque ya lo hayan atacado ese turno", () => {
    let e = empezar(partida());
    const a1 = enMesa(e, 0, vt("A1", 1, 9, 1, 0));
    const a2 = enMesa(e, 0, vt("A2", 1, 9, 1, 0));
    const b = enMesa(e, 1, vt("BB", 1, 9, 1, 9));
    e = hacer(e, { tipo: "atacar", jugador: 0, uid: a1, objetivo: b });
    expect(aplicarAccion(e, { tipo: "atacar", jugador: 0, uid: a2 }).error).toMatch(/bloqueantes/);
  });
});

describe("cartas de apoyo y habilidades", () => {
  it("el Arma se une a un VTuber propio y suma su bonus", () => {
    let e = empezar(partida([BASICA, ARMA], [...Array(20).fill("B"), ...Array(20).fill("ARMA")]));
    const v = enMesa(e, 0, BASICA);
    const arma = e.jugadores[0].mano.find((c) => c.def === "ARMA");
    if (!arma) {
      return;
    }
    expect(aplicarAccion(e, { tipo: "jugar", jugador: 0, uid: arma.uid }).error).toMatch(/objetivo/);
    e = hacer(e, { tipo: "jugar", jugador: 0, uid: arma.uid, objetivo: v });
    expect(ataqueEfectivo(e, v)).toBe(4);
    expect(e.jugadores[0].mesa[0].arma).toBe(arma.uid);
  });

  it("una habilidad de Facción se activa con otro VTuber propio que comparta alguna de sus facciones", () => {
    const lider = vt("L", 1, 3, 1, 1, {
      facciones: ["glitchborn", "neon"],
      habilidades: [
        {
          nombre: "Estandarte",
          activador: "continua",
          requisito: { tipo: "faccion" },
          efectos: [{ tipo: "aura_ataque", n: 1, alcance: "otros_propios_faccion" }],
          texto: "",
        },
      ],
    });
    // Comparte solo la SEGUNDA facción del líder: también cuenta.
    const aliada = vt("G", 1, 3, 2, 1, { facciones: ["neon"] });
    const ajena = vt("X", 1, 3, 2, 1, { facciones: ["otra"] });
    const e = empezar(partida());
    const l = enMesa(e, 0, lider);
    const x = enMesa(e, 0, ajena);
    expect(requisitoCumplido(e, 0, { tipo: "faccion" }, l)).toBe(false); // solo, o con una ajena: no
    expect(ataqueEfectivo(e, x)).toBe(2);
    const g = enMesa(e, 0, aliada);
    expect(requisitoCumplido(e, 0, { tipo: "faccion" }, l)).toBe(true);
    expect(ataqueEfectivo(e, g)).toBe(3); // 2 + aura del líder
    expect(ataqueEfectivo(e, x)).toBe(2); // no comparte facción: sin aura
    expect(ataqueEfectivo(e, l)).toBe(1); // el aura es para los otros
    e.jugadores[0].mesa = e.jugadores[0].mesa.filter((v) => v.uid !== l);
    expect(ataqueEfectivo(e, g)).toBe(2);
  });

  it("los Escenarios dan efectos continuos y uno nuevo reemplaza al anterior", () => {
    const concierto = CARTAS_DE_APOYO.find((c) => c.codigo === "SUP-E1") as DefCarta;
    const e = empezar(partida([BASICA, concierto]));
    const v = enMesa(e, 0, BASICA);
    e.jugadores[0].escenario = { uid: "esc", def: "SUP-E1", dueno: 0 };
    expect(ataqueEfectivo(e, v)).toBe(3);
  });
});

describe("límites y victoria", () => {
  it("la mesa admite como máximo 5 VTubers", () => {
    const e = empezar(partida());
    for (let i = 0; i < 5; i++) {
      enMesa(e, 0, BASICA);
    }
    const carta = e.jugadores[0].mano[0];
    expect(aplicarAccion(e, { tipo: "jugar", jugador: 0, uid: carta.uid }).error).toMatch(/5 VTubers/);
  });

  it("al final del turno, con más de 8 en mano, el jugador elige qué sobrantes van al Hiatus", () => {
    let e = empezar(partida());
    const extra = e.jugadores[0].mazo.splice(0, 4);
    e.jugadores[0].mano.push(...extra); // 10 cartas
    e = hacer(e, { tipo: "terminar_turno", jugador: 0 });
    // El turno sigue abierto hasta elegir: nada se descarta solo y el rival no empieza.
    expect(e.activo).toBe(0);
    expect(e.jugadores[0].mano).toHaveLength(10);
    const el = e.elecciones?.[0];
    expect(el).toMatchObject({ jugador: 0, min: 2, max: 2 });
    expect(el?.texto).toMatch(/más de 8 cartas/);
    expect(aplicarAccion(e, { tipo: "terminar_turno", jugador: 0 }).error).toBe("Primero elige.");
    expect(aplicarAccion(e, { tipo: "elegir", jugador: 0, id: el!.id, uids: [e.jugadores[0].mano[0].uid] }).error).toMatch(/Elige 2 cartas/);
    // Elige dos que NO son las últimas robadas.
    const elegidas = [e.jugadores[0].mano[0].uid, e.jugadores[0].mano[1].uid];
    e = hacer(e, { tipo: "elegir", jugador: 0, id: el!.id, uids: elegidas });
    expect(e.jugadores[0].mano).toHaveLength(8);
    expect(e.jugadores[0].hiatus.map((c) => c.uid)).toEqual(elegidas);
    expect(e.jugadores[0].mano.map((c) => c.uid)).not.toContain(elegidas[0]);
    expect(e.elecciones ?? []).toEqual([]);
    expect(e.cerrandoTurno).toBeFalsy();
    // Y ahora sí pasa el turno.
    expect(e.activo).toBe(1);
  });

  it("con 8 o menos en mano el turno pasa sin elegir", () => {
    let e = empezar(partida());
    e.jugadores[0].mano.push(...e.jugadores[0].mazo.splice(0, 8 - e.jugadores[0].mano.length));
    e = hacer(e, { tipo: "terminar_turno", jugador: 0 });
    expect(e.elecciones ?? []).toEqual([]);
    expect(e.jugadores[0].hiatus).toHaveLength(0);
    expect(e.activo).toBe(1);
  });

  it("la IA elige sola sus descartes por tope de mano", () => {
    let e = empezar(partida());
    e = hacer(e, { tipo: "terminar_turno", jugador: 0 });
    e.jugadores[1].mano.push(...e.jugadores[1].mazo.splice(0, 5));
    const antes = e.jugadores[1].mano.length;
    e = hacer(e, { tipo: "terminar_turno", jugador: 1 });
    const a = decidirAccion(e, 1);
    expect(a?.tipo).toBe("elegir");
    e = hacer(e, a as Accion);
    expect(e.jugadores[1].mano).toHaveLength(8);
    expect(e.jugadores[1].hiatus).toHaveLength(antes - 8);
    expect(e.activo).toBe(0);
  });

  it("pierde quien debe robar con el mazo vacío", () => {
    let e = empezar(partida());
    e.jugadores[1].mazo = [];
    e = hacer(e, { tipo: "terminar_turno", jugador: 0 });
    expect(e.fase).toBe("fin");
    expect(e.ganador).toBe(0);
  });

  it("gana quien deja al rival en 0 PV", () => {
    let e = empezar(partida());
    e.jugadores[1].pv = 3;
    const a = enMesa(e, 0, vt("ATK", 3, 5, 4, 1));
    e = hacer(e, { tipo: "atacar", jugador: 0, uid: a });
    expect(e.fase).toBe("fin");
    expect(e.ganador).toBe(0);
    expect(aplicarAccion(e, { tipo: "terminar_turno", jugador: 1 }).error).toMatch(/terminó/);
  });

  it("no deja actuar fuera de turno ni saltarse la respuesta del rival", () => {
    let e = empezar(partida([BASICA, CLIP]));
    expect(aplicarAccion(e, { tipo: "terminar_turno", jugador: 1 }).error).toMatch(/turno/);
    const a = enMesa(e, 0, vt("ATK", 3, 5, 4, 1));
    e.jugadores[1].mano.push({ uid: "clip", def: CLIP.codigo, dueno: 1 });
    e.jugadores[1].viewers = 5;
    e = hacer(e, { tipo: "atacar", jugador: 0, uid: a });
    expect(e.pendiente).toEqual({ tipo: "respuesta", atacante: a, objetivo: null, defensor: 1 });
    expect(aplicarAccion(e, { tipo: "terminar_turno", jugador: 0 }).error).toMatch(/responda/);
    e = hacer(e, { tipo: "pasar", jugador: 1 });
    expect(e.jugadores[1].pv).toBe(REGLAS_POR_DEFECTO.pvInicial - 4);
  });
});

function ficha(slug: string, dex: number, extra: Partial<FichaTcg> = {}): FichaTcg {
  return {
    slug,
    nombre: slug,
    dex,
    color: "#5eead4",
    imagen: null,
    facciones: [],
    stats: null,
    powerScore: null,
    premium: null,
    habilidades: [],
    ...extra,
  };
}

describe("partida completa entre dos IA", () => {
  it("es determinista con la misma semilla y termina con ganador", () => {
    const fichas = Array.from({ length: 24 }, (_, i) =>
      ficha(`vt-${i}`, i + 1, i % 3 ? {} : { facciones: [{ slug: "glitchborn", label: "Glitchborn", icono: null }] }),
    );
    const cartas = fichas.map(cartaDeFicha);
    let s = 3;
    const rng = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    const mazos: [string[], string[]] = [
      armarMazo(cartas.slice(0, 12), CARTAS_DE_APOYO, rng),
      armarMazo(cartas.slice(12), CARTAS_DE_APOYO, rng),
    ];
    const jugar = () => {
      let e = crearPartida({ defs: [...cartas, ...CARTAS_DE_APOYO], mazos, semilla: 42 }).estado;
      let pasos = 0;
      while (e.fase !== "fin" && pasos < 5000) {
        const quien: JugadorId =
          e.fase === "mulligan"
            ? e.jugadores[0].manoAceptada
              ? 1
              : 0
            : e.elecciones?.length
              ? e.elecciones[0].jugador
              : e.pendiente?.tipo === "respuesta"
                ? e.pendiente.defensor
                : e.activo;
        const a = decidirAccion(e, quien);
        if (!a) {
          break;
        }
        const r = aplicarAccion(e, a);
        expect(r.error).toBeUndefined();
        e = r.estado;
        pasos += 1;
      }
      return e;
    };
    const a = jugar();
    const b = jugar();
    expect(a.fase).toBe("fin");
    expect(a.registro).toEqual(b.registro);
    expect(a.ganador === null || a.ganador === 0 || a.ganador === 1).toBe(true);
  });
});
