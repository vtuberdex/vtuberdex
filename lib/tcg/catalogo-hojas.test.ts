// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/**
 * Las 5 hojas del catálogo v19 que no son la lista de efectos (Excepciones, Tokens, Decks y Escenarios,
 * Habilidades Clave y Dashboard), cada una contra el motor y el mantenedor. Reglas de mad: lo que existe
 * no cambia; lo nuevo se suma a la lista del mantenedor.
 */
import { describe, expect, it } from "vitest";

import { ACTIVADORES, OPCIONES_DE_CAMPO, TIPOS_DE_EFECTO } from "@/shared/tcg-habilidades.mjs";

import { CATALOGO, EXCEPCIONES_V19 } from "./catalogo";
import { DASHBOARD_HOJA, DECKS_Y_ESCENARIOS_HOJA, EXCEPCIONES_HOJA, HABILIDADES_CLAVE_HOJA, TOKENS_HOJA } from "./catalogo-hojas";
import { aplicarAccion, ataqueEfectivo, crearPartida, requisitoCumplido, TOKENS } from "./motor";
import { PALABRAS_CLAVE } from "./palabras-clave";
import type { DefCarta, Efecto, Estado, Habilidad, JugadorId, PalabraClave, Requisito, VtuberEnMesa } from "./tipos";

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

const hab = (efectos: Efecto[], activador: Habilidad["activador"], requisito: Requisito = { tipo: "indie" }): Habilidad => ({
  nombre: "H",
  activador,
  requisito,
  efectos,
  texto: "",
});

function partida(insignias?: [string | undefined, string | undefined]): Estado {
  const mazo = [...Array(39).fill("B"), "INS"];
  const defs = [carta("B"), carta("INS", { facciones: ["abyssal"] })];
  let e = crearPartida({ defs, mazos: [mazo, [...mazo]], semilla: 7, primero: 0, reglas: { copiasMaximas: 99 }, insignias }).estado;
  for (const jugador of [0, 1] as const) {
    const r = aplicarAccion(e, { tipo: "aceptar_mano", jugador });
    e = r.estado;
  }
  return e;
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

describe("hoja Excepciones_Reglas", () => {
  it("las 20 están en el motor y en «Se activa», agrupadas como Base o Nuevas (v15)", () => {
    expect(EXCEPCIONES_HOJA.map((x) => x.nombre)).toEqual(EXCEPCIONES_V19.map((x) => x.nombre));
    const grupo = new Map(ACTIVADORES.map((a) => [a.id, a.grupo]));
    for (const x of EXCEPCIONES_HOJA) {
      const activador = EXCEPCIONES_V19.find((v) => v.nombre === x.nombre)?.activador;
      expect(activador, x.nombre).toBeTruthy();
      expect(grupo.get(activador as string), x.nombre).toBe(x.tipo === "Base" ? "Base" : "Nuevas (v15)");
    }
  });
});

describe("hoja Tokens_Invocables", () => {
  it("los 3 tokens tienen los stats de la hoja y se eligen en «Invocar tokens»", () => {
    const porNombre = new Map(Object.values(TOKENS).map((t) => [t.nombre, t]));
    for (const t of TOKENS_HOJA) {
      expect(porNombre.get(t.token), t.token).toMatchObject({ ataque: t.ataque, defensa: t.defensa, salud: t.salud });
    }
    expect(OPCIONES_DE_CAMPO.token.opciones).toHaveLength(TOKENS_HOJA.length);
  });
});

describe("hoja Habilidades_Clave", () => {
  const CLAVE: Record<string, PalabraClave> = {
    DEBUT: "debut",
    SHADOWBAN: "shadowban",
    VOD: "vod",
    RESUB: "resub",
    "MOD SHIELD": "mod_shield",
    CALLOUT: "callout",
    "HYPE TRAIN": "hype_train",
    RAID: "raid",
    CLIPPED: "clipped",
    DONACION: "donacion",
    GUARDIA: "guardia",
    ARROLLAR: "arrollar",
    "ROBO DE VIDA": "robo_de_vida",
    "CONTRA EFECTO": "contra_efecto",
    "ATAQUE MULTIPLE": "ataque_multiple",
  };

  it("las 15 existen y ganaron su excepción y su velocidad (el efecto no cambió)", () => {
    expect(HABILIDADES_CLAVE_HOJA).toHaveLength(15);
    for (const h of HABILIDADES_CLAVE_HOJA) {
      const clave = CLAVE[h.clave.replace(/\s*\(.*$/, "")];
      expect(clave, h.clave).toBeTruthy();
      expect(PALABRAS_CLAVE[clave], h.clave).toMatchObject({ excepcion: h.excepcion, velocidad: h.velocidad });
    }
  });
});

describe("hoja Decks_y_Escenarios", () => {
  it("cada combinación de stats del Escenario por Facción está en el bono", () => {
    const escenarios = DECKS_Y_ESCENARIOS_HOJA.filter((d) => d.tipo === "Escenario");
    expect(escenarios).toHaveLength(3);
    // ATK+DEF+Salud, los 3 sueltos y los 3 pares = 7 opciones.
    expect(OPCIONES_DE_CAMPO.statsBono.opciones.map((o) => o.id)).toEqual([
      "todos",
      "ataque",
      "defensa",
      "salud",
      "ataque_defensa",
      "ataque_salud",
      "defensa_salud",
    ]);
    expect(TIPOS_DE_EFECTO.find((t) => t.id === "bono_faccion")).toMatchObject({ grupo: "Escenarios por Facción" });
  });

  it("el bono solo sube a los VTubers de la facción asignada", () => {
    const e = partida();
    const deFaccion = enMesa(e, 0, carta("A", { facciones: ["abyssal"], ataque: 2, defensa: 0, salud: 3 }));
    const otra = enMesa(e, 0, carta("O", { facciones: ["terran"], ataque: 2, defensa: 0, salud: 3 }));
    e.defs.ESC = carta("ESC", {
      tipo: "escenario",
      salud: 0,
      ataque: 0,
      habilidades: [hab([{ tipo: "bono_faccion", n: 2, stats: "ataque_defensa", faccion: "abyssal" }], "continua")],
    });
    const uid = `h${e.siguienteUid++}`;
    e.jugadores[0].mano.push({ uid, def: "ESC", dueno: 0 });
    e.jugadores[0].viewers = 10;
    const r = aplicarAccion(e, { tipo: "jugar", jugador: 0, uid });
    expect(r.error).toBeUndefined();
    expect(ataqueEfectivo(r.estado, deFaccion)).toBe(4);
    expect(ataqueEfectivo(r.estado, otra)).toBe(2);
    const a = r.estado.jugadores[0].mesa.find((v) => v.uid === deFaccion);
    expect(a).toMatchObject({ defensa: 2, salud: 3 });
  });

  it("el Deck de Facción (doble facción por Insignia) es el mazo de Facción, y la Insignia ya es requisito", () => {
    expect(CATALOGO.find((c) => c.id === "DCK-0247")?.resultado.estado).toBe("regla");
    expect(CATALOGO.find((c) => c.id === "STR-0280")?.resultado).toMatchObject({ estado: "existe", requisito: { tipo: "insignia" } });
    expect(CATALOGO.filter((c) => c.resultado.estado === "roster")).toEqual([]);
  });

  it("requisito Insignia: solo con la insignia del mazo en tu mesa", () => {
    const sinInsignia = partida();
    expect(requisitoCumplido(sinInsignia, 0, { tipo: "insignia" }, null)).toBe(false);
    const e = partida(["INS", undefined]);
    expect(e.jugadores[0].insignia).toBe("INS");
    expect(requisitoCumplido(e, 0, { tipo: "insignia" }, null)).toBe(false);
    enMesa(e, 0, e.defs.INS);
    expect(requisitoCumplido(e, 0, { tipo: "insignia" }, null)).toBe(true);
    // El rival no tiene insignia: a él no le vale la tuya.
    expect(requisitoCumplido(e, 1, { tipo: "insignia" }, null)).toBe(false);
  });

  it("una insignia que no está en el mazo no se toma", () => {
    expect(partida(["B-QUE-NO-ESTA", undefined]).jugadores[0].insignia).toBeUndefined();
  });
});

describe("hoja Dashboard", () => {
  it("sus 31 categorías son las de la lista de efectos", () => {
    expect(DASHBOARD_HOJA.categorias).toHaveLength(31);
    expect(new Set(DASHBOARD_HOJA.categorias)).toEqual(new Set(CATALOGO.map((c) => c.categoria)));
  });
});
