// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/**
 * Glosario de habilidades y combinaciones (planilla de mad, 2026-12-19): las 55 habilidades, las 1485
 * combinaciones numeradas como la planilla, que cada plantilla y cada combinación con soporte pase la
 * validación del mantenedor, y los efectos nuevos que trajo (Robo de vida, Reacción de combate, Tomar
 * de la mano rival, Rescate del destierro y Debut otorgado) en una partida.
 */
import { describe, expect, it } from "vitest";

import { validarHabilidad } from "@/shared/tcg-habilidades.mjs";

import { textoDeHabilidad } from "./cartas";
import {
  COMBINACIONES,
  GLOSARIO,
  coberturaDelGlosario,
  combinacionDe,
  entradaGlosario,
  habilidadDeGlosario,
  habilidadesDeCombinacion,
  type HabilidadDeGlosario,
} from "./glosario";
import { aplicarAccion, crearPartida, puedeAtacar } from "./motor";
import type { Accion, DefCarta, Efecto, Estado, Habilidad, JugadorId, VtuberEnMesa } from "./tipos";

/** Inmunidad por facción necesita la facción: en el mantenedor la elige quien la crea. */
const conFaccion = (h: HabilidadDeGlosario) => ({
  ...h,
  efectos: h.efectos.map((e) => (e.tipo === "inmunidad" && e.contra === "faccion" ? { ...e, faccion: "hololive" } : e)),
});

describe("glosario de la planilla", () => {
  it("trae las 55 habilidades, de H-01 a H-56 (Copiar junta H-37 y H-38)", () => {
    expect(GLOSARIO).toHaveLength(55);
    const ids = GLOSARIO.flatMap((g) => g.ids);
    expect(ids).toEqual(Array.from({ length: 56 }, (_, i) => `H-${String(i + 1).padStart(2, "0")}`));
    expect(entradaGlosario("H-38")?.nombre).toBe("Copiar");
  });

  it("numera las 1485 combinaciones como la planilla", () => {
    expect(COMBINACIONES).toHaveLength(1485);
    const nombres = (id: string) => {
      const c = COMBINACIONES.find((x) => x.id === id);
      return [c?.a.nombre, c?.b.nombre];
    };
    expect(nombres("P-0001")).toEqual(["Robar", "Descartar"]);
    expect(nombres("P-0100")).toEqual(["Descartar", "Invocar desde el Hiatus"]);
    expect(nombres("P-0500")).toEqual(["Destruir / Enviar al Hiatus", "Robar control"]);
    // En la hoja de combinaciones H-35 se llama «Prisa / Carga»; en la de habilidades, «Debut».
    expect(nombres("P-1000")).toEqual(["Inmunidad por tipo de carta", "Debut"]);
    expect(nombres("P-1485")).toEqual(["Redirección de Objetivo / Daño", "Sacrificio Preventivo (Escudo de Mesa)"]);
    expect(combinacionDe("H-02", "H-01")?.id).toBe("P-0001");
    expect(combinacionDe("H-01", "H-01")).toBeUndefined();
  });

  it("cada plantilla con soporte pasa la validación del mantenedor y se puede leer", () => {
    for (const g of GLOSARIO) {
      const h = habilidadDeGlosario(g);
      if (!g.plantilla) {
        expect(h).toBeNull();
        expect(g.sinSoporte).toBeTruthy();
        continue;
      }
      const r = validarHabilidad(conFaccion(h as HabilidadDeGlosario));
      expect(r.ok ? "ok" : `${g.id}: ${JSON.stringify(r.errores)}`).toBe("ok");
      expect(textoDeHabilidad(h as Omit<Habilidad, "texto">)).toMatch(/: \S/);
    }
  });

  it("cada combinación con soporte arma habilidades válidas (una, o dos si no caben juntas)", () => {
    let validas = 0;
    let dobles = 0;
    for (const c of COMBINACIONES) {
      const hs = habilidadesDeCombinacion(c);
      if (!c.a.plantilla || !c.b.plantilla) {
        expect(hs).toBeNull();
        continue;
      }
      expect(hs?.length === 1 || hs?.length === 2).toBe(true);
      for (const h of hs as HabilidadDeGlosario[]) {
        const r = validarHabilidad(conFaccion(h));
        expect(r.ok ? "ok" : `${c.id}: ${JSON.stringify(r.errores)}`).toBe("ok");
      }
      validas += 1;
      dobles += (hs as HabilidadDeGlosario[]).length === 2 ? 1 : 0;
    }
    const cob = coberturaDelGlosario();
    expect(validas).toBe(cob.combinaciones);
    expect(cob).toMatchObject({ total: 55, conSoporte: 52, totalCombinaciones: 1485 });
    // 3 sin soporte: quedan C(52, 2) = 1326 combinaciones.
    expect(validas).toBe(1326);
    expect(dobles).toBeGreaterThan(0);
    expect(dobles).toBeLessThan(validas / 4);
  });

  it("una combinación junta los efectos con el coste primero y el activador que no es «Al entrar»", () => {
    const [h] = habilidadesDeCombinacion(combinacionDe("H-01", "H-36") as NonNullable<ReturnType<typeof combinacionDe>>) ?? [];
    expect(h.efectos.map((e) => e.tipo)).toEqual(["sacrificar", "robar", "robar"]);
    expect(h.activador).toBe("una_vez_por_turno");
    const [r] = habilidadesDeCombinacion(combinacionDe("H-01", "H-47") as NonNullable<ReturnType<typeof combinacionDe>>) ?? [];
    expect(r.activador).toBe("al_ser_atacado");
    // «Disparadores» pone su momento a la otra.
    const [d] = habilidadesDeCombinacion(combinacionDe("H-07", "H-40") as NonNullable<ReturnType<typeof combinacionDe>>) ?? [];
    expect(d).toMatchObject({ activador: "al_hiatus", efectos: [{ tipo: "moler" }] });
    // Una continua (inmunidad) no se mezcla con efectos de una sola vez: dos habilidades.
    expect(habilidadesDeCombinacion(combinacionDe("H-01", "H-24") as NonNullable<ReturnType<typeof combinacionDe>>)).toHaveLength(2);
  });

  it("el formulario no comparte objetos con la plantilla", () => {
    const g = entradaGlosario("H-01");
    const h = habilidadDeGlosario(g as NonNullable<typeof g>) as HabilidadDeGlosario;
    (h.efectos[0] as { n: number }).n = 9;
    expect((g?.plantilla?.efectos[0] as { n: number }).n).toBe(1);
  });
});

// --- efectos nuevos en partida ------------------------------------------------------------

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

const hab = (efectos: Efecto[], activador: Habilidad["activador"] = "al_entrar"): Habilidad => ({
  nombre: "H",
  activador,
  requisito: { tipo: "indie" },
  efectos,
  texto: "",
});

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

function jugar(e: Estado, def: DefCarta): Estado {
  const uid = enMano(e, 0, def);
  e.jugadores[0].viewers = 10;
  return hacer(e, { tipo: "jugar", jugador: 0, uid });
}

describe("efectos del glosario en partida", () => {
  it("Robo de vida: el golpe directo vuelve como PV a su controlador", () => {
    const e = partida();
    e.jugadores[0].pv = 20;
    const uid = enMesa(e, 0, vt("LADRON", 3, 3, 4, 0, { palabrasClave: ["robo_de_vida"] }));
    e.jugadores[1].mesa = [];
    const tras = hacer(e, { tipo: "atacar", jugador: 0, uid });
    expect(tras.jugadores[1].pv).toBe(26);
    expect(tras.jugadores[0].pv).toBe(24);
  });

  it("Robo de vida otorgado: en un choque recupera lo que pegó", () => {
    const e = partida();
    e.jugadores[0].pv = 20;
    const uid = enMesa(e, 0, vt("A", 3, 9, 3, 0), { clavesOtorgadas: [{ clave: "robo_de_vida" }] });
    const blanco = enMesa(e, 1, vt("D", 1, 9, 0, 1));
    const tras = hacer(e, { tipo: "atacar", jugador: 0, uid, objetivo: blanco });
    expect(tras.jugadores[0].pv).toBe(23);
  });

  it("Reacción de combate: al ser atacado manda al atacante al Hiatus y el ataque se corta", () => {
    const e = partida();
    const uid = enMesa(e, 0, vt("A", 3, 3, 5, 0));
    const reacciona = vt("R", 2, 2, 0, 0, { habilidades: [hab([{ tipo: "enviar_al_hiatus", alcance: "atacante" }], "al_ser_atacado")] });
    const blanco = enMesa(e, 1, reacciona);
    const tras = hacer(e, { tipo: "atacar", jugador: 0, uid, objetivo: blanco });
    expect(tras.jugadores[0].mesa.some((v) => v.uid === uid)).toBe(false);
    expect(tras.jugadores[0].hiatus.some((c) => c.uid === uid)).toBe(true);
    // El blanco sigue entero: no llegó el golpe.
    expect(tras.jugadores[1].mesa.find((v) => v.uid === blanco)?.salud).toBe(2);
  });

  it("el alcance «atacante» fuera de combate no toca a nadie", () => {
    const e = partida();
    const rival = enMesa(e, 1, vt("X", 1, 3, 1, 0));
    const tras = jugar(e, vt("F", 1, 1, 1, 0, { habilidades: [hab([{ tipo: "enviar_al_hiatus", alcance: "atacante" }])] }));
    expect(tras.jugadores[1].mesa.some((v) => v.uid === rival)).toBe(true);
  });

  it("Tomar de la mano rival: lo pone en tu mesa y, al caer, vuelve al Hiatus de su dueño", () => {
    const e = partida();
    e.jugadores[1].mano = [];
    const presa = enMano(e, 1, vt("PRESA", 2, 1, 1, 0));
    enMano(e, 1, vt("CARA", 6, 5, 5, 5));
    const tras = jugar(e, vt("T", 1, 1, 1, 0, { habilidades: [hab([{ tipo: "invocar_de_mano_rival", n: 3 }])] }));
    expect(tras.jugadores[0].mesa.find((v) => v.uid === presa)?.dueno).toBe(1);
    expect(tras.jugadores[1].mano.some((c) => c.uid === presa)).toBe(false);
    // Un golpe a toda tu mesa lo tumba: va al Hiatus del rival, que es su dueño.
    const fin = jugar(tras, vt("GOLPE", 1, 9, 1, 0, { habilidades: [hab([{ tipo: "danar", n: 5, alcance: "todos_propios" }])] }));
    expect(fin.jugadores[0].mesa.some((v) => v.uid === presa)).toBe(false);
    expect(fin.jugadores[1].hiatus.some((c) => c.uid === presa)).toBe(true);
    expect(fin.jugadores[0].hiatus.some((c) => c.uid === presa)).toBe(false);
  });

  it("Rescate desde el Destierro: la carta desterrada vuelve a la mano", () => {
    const e = partida();
    e.defs.EXIL = vt("EXIL", 1, 1, 1, 0);
    e.jugadores[0].desterradas = [{ uid: "fuera1", def: "EXIL", dueno: 0 }];
    const tras = jugar(e, vt("RES", 1, 1, 1, 0, { habilidades: [hab([{ tipo: "rescatar_desterrada", n: 1, destino: "mano" }])] }));
    expect(tras.jugadores[0].desterradas).toEqual([]);
    expect(tras.jugadores[0].mano.some((c) => c.uid === "fuera1")).toBe(true);
  });

  it("Debut otorgado al entrar: puede atacar el mismo turno", () => {
    const e = partida();
    e.jugadores[1].mesa = [];
    const def = vt("DEB", 1, 2, 2, 0, { habilidades: [hab([{ tipo: "otorgar_clave", clave: "debut", duracion: "turno", alcance: "propio" }])] });
    const uid = enMano(e, 0, def);
    e.jugadores[0].viewers = 10;
    const tras = hacer(e, { tipo: "jugar", jugador: 0, uid });
    expect(puedeAtacar(tras, uid)).toBe(true);
  });
});

describe("validación de lo nuevo", () => {
  it("«El VTuber que lo ataca» solo vale en habilidades de combate", () => {
    const base = { nombre: "R", requisito: { tipo: "indie" }, efectos: [{ tipo: "enviar_al_hiatus", alcance: "atacante" }] };
    expect(validarHabilidad({ ...base, activador: "al_ser_atacado" }).ok).toBe(true);
    expect(validarHabilidad({ ...base, activador: "al_recibir_dano" }).ok).toBe(true);
    expect(validarHabilidad({ ...base, activador: "al_entrar" }).ok).toBe(false);
  });

  it("los efectos y la palabra clave nuevos validan", () => {
    const h = (efectos: unknown[]) => validarHabilidad({ nombre: "N", activador: "al_entrar", requisito: { tipo: "indie" }, efectos });
    expect(h([{ tipo: "invocar_de_mano_rival", n: 3 }]).ok).toBe(true);
    expect(h([{ tipo: "rescatar_desterrada", n: 2, destino: "barajar" }]).ok).toBe(true);
    expect(h([{ tipo: "otorgar_clave", clave: "robo_de_vida", duracion: "permanente", alcance: "propio" }]).ok).toBe(true);
    expect(h([{ tipo: "otorgar_clave", clave: "debut", duracion: "turno", alcance: "propio" }]).ok).toBe(true);
  });
});
