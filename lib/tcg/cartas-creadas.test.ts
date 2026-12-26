// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/**
 * Cartas creadas en el mantenedor por tipo (Ritcher Code vía mad, 2026-12-17: «dame la opción de crear
 * nuevas cartas: VTubers, escenarios y cartas de canjes»): la validación compartida, la carta que sale
 * de cada tipo, los mazos guardados con los códigos nuevos y lo que hace cada una en la partida.
 */
import { describe, expect, it } from "vitest";

import {
  codigoDeCartaCreada,
  enFechas,
  motivoHabilidadDeEscenario,
  rarezaDeCoste,
  sinEstrenar,
  validarCartaCreada,
} from "@/shared/tcg-habilidades.mjs";

import {
  armarMazo,
  avisosDeBalance,
  CARTAS_DE_APOYO,
  cartaDeArmaCreada,
  cartaDeCartaCreada,
  cartaDeFicha,
  cartasDeApoyo,
  rarezaDe,
  type CartaCreada,
  type FichaTcg,
} from "./cartas";
import { creadosFueraDeFaccion, mazoDesdeGuardado, mazoVacio, problemasDelMazo, type MazoGuardado } from "./mazo-guardado";
import { aplicarAccion, crearPartida } from "./motor";
import { REGLAS_POR_DEFECTO } from "./reglas";
import type { Accion, DefCarta, Estado } from "./tipos";

const base: CartaCreada = {
  id: 1,
  tipo: "vtuber",
  codigo: "VTC-1",
  nombre: "Neo Kat",
  rareza: "rara",
  coste: 4,
  salud: 4,
  ataque: 3,
  defensa: 2,
  efectos: [],
  habilidades: [],
  claves: [],
  portador: null,
  portadorNombre: null,
  imagen: null,
  facciones: [],
};

const creada = (extra: Partial<CartaCreada>): CartaCreada => ({ ...base, ...extra });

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

/** Una subfacción con su madre, como la completa `cargarApoyoTcg`. */
const elfos = { slug: "glove-elfs", label: "Glovecaller (Elfs)", icono: "/images/faction/elfs.png", madres: ["glove"], madreLabel: "Glovecaller" };

describe("validarCartaCreada (shared)", () => {
  it("sin tipo es un Arma (como antes) y el código de cada tipo tiene su prefijo", () => {
    const r = validarCartaCreada({ nombre: "Mic", rareza: "rara", coste: 2, salud: 0, ataque: 2, defensa: 0 });
    expect(r.ok && r.carta.tipo).toBe("arma");
    expect(["arma", "vtuber", "escenario", "hechizo"].map((t) => codigoDeCartaCreada(t, 7))).toEqual([
      "ARM-7",
      "VTC-7",
      "ESC-7",
      "CNJ-7",
    ]);
  });

  it("VTuber: la rareza sale del Coste, Salud ≥ 1 y hasta 2 facciones", () => {
    const r = validarCartaCreada({ tipo: "vtuber", nombre: "Neo", rareza: "", coste: 8, salud: 5, ataque: 4, defensa: 3, facciones: ["a"] });
    expect(r.ok && r.carta).toMatchObject({ rareza: "legendaria", facciones: ["a"], efectos: [], portador: null });
    expect(validarCartaCreada({ tipo: "vtuber", nombre: "Neo", coste: 2, salud: 0, ataque: 1, defensa: 1 }).ok).toBe(false);
    expect(validarCartaCreada({ tipo: "vtuber", nombre: "Neo", coste: 2, salud: 2, ataque: 1, defensa: 1, facciones: ["a", "b", "c"] }).ok).toBe(false);
    expect(validarCartaCreada({ tipo: "vtuber", nombre: "Neo", coste: 2, salud: 2, ataque: 1, defensa: 1, facciones: ["a", "a"] }).ok).toBe(false);
  });

  it("VTuber: la rareza fijada a mano manda sobre la del Coste; una inventada no pasa", () => {
    const base = { tipo: "vtuber", nombre: "Neo", coste: 2, salud: 2, ataque: 1, defensa: 1 };
    for (const rareza of ["normal", "rara", "epica", "legendaria"]) {
      const r = validarCartaCreada({ ...base, rareza });
      expect(r.ok && r.carta.rareza).toBe(rareza);
    }
    const sinRareza = validarCartaCreada(base);
    expect(sinRareza.ok && sinRareza.carta.rareza).toBe("normal");
    expect(validarCartaCreada({ ...base, rareza: "mitica" }).ok).toBe(false);
  });

  it("evento: dos días que existen, en orden, y nunca sobre una carta de diseño", () => {
    const base = { tipo: "hechizo", nombre: "Ban", rareza: "epica", coste: 3, efectos: [{ tipo: "robar", n: 1 }] };
    const evento = { desde: "2026-12-28", hasta: "2027-01-10" };
    const con = (cambios: object) => validarCartaCreada({ ...base, ...cambios });
    expect(con({ evento })).toMatchObject({ ok: true, carta: { evento } });
    expect(con({ evento: { ...evento, hasta: evento.desde } }).ok).toBe(true);
    expect(con({})).toMatchObject({ ok: true, carta: { evento: null } });
    for (const mal of [{ evento: { ...evento, hasta: "2026-12-27" } }, { evento: { desde: "2026-02-30", hasta: "2026-03-01" } }, { evento: { desde: "", hasta: "" } }, { evento: "ya" }, { evento, reemplaza: "SUP-H1" }]) {
      const r = con(mal);
      expect(r.ok ? [] : r.errores.map((e) => e.ruta)).toContain("evento");
    }
  });

  it("evento: se consigue del primer al último día, y solo se esconde la que nunca salió", () => {
    const evento = { desde: "2026-12-28", hasta: "2027-01-10" };
    const dias = ["2026-12-27", "2026-12-28", "2027-01-10", "2027-01-11"];
    expect(dias.map((d) => enFechas(evento, d))).toEqual([false, true, true, false]);
    expect(dias.map((d) => sinEstrenar(evento, d))).toEqual([true, false, false, false]);
    expect(sinEstrenar({ ...evento, yaSalio: true }, dias[0])).toBe(false);
    expect([enFechas(null, dias[0]), sinEstrenar(null, dias[0])]).toEqual([true, false]);
  });

  it("una carta de evento no entra en los mazos al azar", () => {
    const vt = Array.from({ length: 12 }, (_, i) =>
      cartaDeFicha({ slug: `v-${i}`, nombre: `V${i}`, dex: i, color: null, imagen: null, facciones: [], stats: null, powerScore: null, premium: null, habilidades: [] }),
    );
    const apoyos = CARTAS_DE_APOYO.map((c) => (c.tipo === "hechizo" ? { ...c, evento: { desde: "2026-12-01", hasta: "2026-12-02" } } : c));
    let x = 7;
    const mazo = armarMazo(vt, apoyos, () => (x = (x * 16807) % 2147483647) / 2147483647);
    expect(mazo.length).toBeGreaterThan(30);
    expect(mazo.filter((codigo) => apoyos.find((c) => c.codigo === codigo)?.evento)).toEqual([]);
  });

  it("la rareza por Coste es la misma regla que `rarezaDe` (duplicada a propósito en shared/)", () => {
    for (let coste = 0; coste <= 9; coste++) {
      expect(rarezaDeCoste(coste)).toBe(rarezaDe(coste, null));
    }
  });

  it("Escenario: necesita una habilidad o un efecto, y sus efectos no pueden depender de un VTuber", () => {
    const esc = { tipo: "escenario", nombre: "Plaza", rareza: "rara", coste: 2 };
    expect(validarCartaCreada(esc).ok).toBe(false);
    expect(validarCartaCreada({ ...esc, habilidades: [3] }).ok).toBe(true);
    expect(validarCartaCreada({ ...esc, efectos: [{ tipo: "robar", n: 1 }] }).ok).toBe(true);
    expect(validarCartaCreada({ ...esc, efectos: [{ tipo: "salud", n: 1, alcance: "propio" }] }).ok).toBe(false);
    expect(validarCartaCreada({ ...esc, efectos: [{ tipo: "aura_ataque", n: 1, alcance: "todos_propios" }] }).ok).toBe(false);
  });

  it("Escenario: solo sirven habilidades Indie al entrar, al inicio del turno o siempre", () => {
    const h = { activador: "inicio_turno", requisito: { tipo: "indie" }, efectos: [{ tipo: "robar", n: 1 }] };
    expect(motivoHabilidadDeEscenario(h)).toBeNull();
    expect(motivoHabilidadDeEscenario({ ...h, activador: "al_atacar" })).toMatch(/solo dispara/);
    expect(motivoHabilidadDeEscenario({ ...h, requisito: { tipo: "faccion" } })).toMatch(/Indie/);
    expect(motivoHabilidadDeEscenario({ ...h, efectos: [{ tipo: "defensa", n: 1, alcance: "propio" }] })).toMatch(/Este VTuber/);
  });

  it("Canje: 1 a 3 efectos sin fuente, palabras clave y nada de habilidades", () => {
    const cnj = { tipo: "hechizo", nombre: "Ban", rareza: "epica", coste: 3, claves: [{ id: "clipped" }] };
    expect(validarCartaCreada(cnj).ok).toBe(false);
    const r = validarCartaCreada({ ...cnj, habilidades: [1], efectos: [{ tipo: "danar", n: 3, alcance: "rival_elegido" }] });
    expect(r.ok && r.carta).toMatchObject({ habilidades: [], claves: [{ id: "clipped" }], salud: 0, ataque: 0, defensa: 0 });
    expect(validarCartaCreada({ ...cnj, efectos: [{ tipo: "transformar", n: 1, origen: "mano" }] }).ok).toBe(false);
  });
});

describe("La carta de cada tipo", () => {
  it("VTuber: stats impresos, facciones como linaje (con la madre), emblema y habilidades con su requisito", () => {
    const def = cartaDeCartaCreada(
      creada({
        facciones: [elfos],
        claves: [{ id: "raid", n: 2 }],
        habilidades: [{ nombre: "Grito", activador: "al_entrar", requisito: { tipo: "faccion" }, efectos: [{ tipo: "robar", n: 1 }] }],
        imagen: "/api/game/armas/1/imagen?v=a",
      }),
    );
    expect(def).toMatchObject({
      codigo: "VTC-1",
      tipo: "vtuber",
      coste: 4,
      salud: 4,
      ataque: 3,
      defensa: 2,
      objetivo: "ninguno",
      palabrasClave: ["raid"],
      valoresClave: { raid: 2 },
      imagen: "/api/game/armas/1/imagen?v=a",
      origenStats: "manual",
    });
    expect(def.facciones).toEqual(["glove-elfs", "glove"]);
    expect(def.nombresFaccion).toEqual(["Glovecaller › Elfs"]);
    expect(def.emblemas).toEqual([{ faccion: "Glovecaller (Elfs)", icono: "/images/faction/elfs.png" }]);
    expect(def.texto).toBe("Al entrar · Facción: Roba 1 carta.");
    // No es una ficha del catálogo: sin slug ni dex (no trae Insignia ni puede ser portador).
    expect(def.slug).toBeUndefined();
    expect(def.dex).toBeUndefined();
    expect(avisosDeBalance(def)).toEqual([]);
  });

  it("Escenario: habilidades sin «Indie/Facción» (como las de diseño) y efectos al jugarlo", () => {
    const def = cartaDeCartaCreada(
      creada({
        tipo: "escenario",
        codigo: "ESC-2",
        salud: 0,
        ataque: 0,
        defensa: 0,
        efectos: [{ tipo: "robar", n: 1 }],
        habilidades: [{ nombre: "Luces", activador: "continua", requisito: { tipo: "indie" }, efectos: [{ tipo: "aura_ataque", n: 1, alcance: "todos_propios" }] }],
      }),
    );
    expect(def).toMatchObject({ codigo: "ESC-2", tipo: "escenario", rareza: "rara", objetivo: "ninguno", efectos: [{ tipo: "robar", n: 1 }] });
    expect(def.texto).toBe("Roba 1 carta.\nSiempre: Tus VTubers tienen +1 de Ataque.");
  });

  it("Escenario de una facción: lo dice en la carta y guarda la facción para el motor", () => {
    const def = cartaDeCartaCreada(
      creada({
        tipo: "escenario",
        codigo: "ESC-3",
        salud: 0,
        ataque: 0,
        defensa: 0,
        efectos: [{ tipo: "curar", n: 1, alcance: "todos_propios" }],
        habilidades: [],
        facciones: [{ slug: "hololive", label: "Hololive", icono: null }],
      }),
    );
    expect(def.faccionEscenario).toBe("hololive");
    expect(def.texto).toMatch(/^Solo para tus VTubers de la facción Hololive.\nCura 1 de Salud a tus VTubers/);
  });

  it("Canje: sus efectos, sus palabras clave y sin objetivo al jugarlo", () => {
    const def = cartaDeCartaCreada(
      creada({
        tipo: "hechizo",
        codigo: "CNJ-3",
        efectos: [{ tipo: "danar", n: 3, alcance: "rival_elegido" }],
        claves: [{ id: "clipped" }],
        habilidades: [{ nombre: "Sobra", activador: "al_entrar", requisito: { tipo: "indie" }, efectos: [{ tipo: "robar", n: 1 }] }],
      }),
    );
    expect(def).toMatchObject({ codigo: "CNJ-3", tipo: "hechizo", objetivo: "ninguno", palabrasClave: ["clipped"], habilidades: [] });
    expect(def.texto).toBe("Haz 3 de daño a un VTuber rival a tu elección.");
  });

  it("un Arma sin tipo sale igual que con `cartaDeArmaCreada`", () => {
    const arma = creada({ tipo: undefined, codigo: "ARM-1", salud: 1, ataque: 2, defensa: 0 });
    expect(cartaDeCartaCreada(arma)).toEqual(cartaDeArmaCreada(arma));
    expect(cartasDeApoyo({ asignaciones: {}, armas: [arma] }).at(-1)?.tipo).toBe("arma");
  });
});

describe("Mazos con cartas creadas", () => {
  const vtc = cartaDeCartaCreada(creada({ facciones: [elfos] }));
  const esc = cartaDeCartaCreada(creada({ tipo: "escenario", codigo: "ESC-2", efectos: [{ tipo: "robar", n: 1 }] }));
  const cnj = cartaDeCartaCreada(creada({ tipo: "hechizo", codigo: "CNJ-3", efectos: [{ tipo: "robar", n: 2 }] }));
  const apoyos = [...CARTAS_DE_APOYO, vtc, esc, cnj];

  it("un VTuber creado cuenta como VTuber para el mínimo; ESC y CNJ valen como apoyo", () => {
    const apoyo = { "ESC-2": 2, "CNJ-3": 2 };
    // 5 VTubers de ficha + 3 copias del creado = 8: justo el mínimo.
    const mazo: MazoGuardado = { nombre: "Creadas", vtubers: { "v-0": 2, "v-1": 2, "v-2": 1 }, apoyo: { ...apoyo, "VTC-1": 3 } };
    const p = problemasDelMazo(mazo, REGLAS_POR_DEFECTO, apoyos).join(" ");
    expect(p).not.toMatch(/al menos 8 VTubers/);
    expect(p).not.toMatch(/ya no existe/);
    // Con una copia menos ya no llega.
    const corto = { ...mazo, apoyo: { ...apoyo, "VTC-1": 2 } };
    expect(problemasDelMazo(corto, REGLAS_POR_DEFECTO, apoyos).join(" ")).toMatch(/al menos 8 VTubers/);
    // Con las de diseño solas, los códigos nuevos «no existen» (lo que pasaría con apoyos viejos).
    expect(problemasDelMazo(mazo, REGLAS_POR_DEFECTO, [...CARTAS_DE_APOYO]).join(" ")).toMatch(/VTC-1 ya no existe/);
  });

  it("mazoDesdeGuardado mete las cartas creadas con su carta", () => {
    const m: MazoGuardado = { ...mazoVacio(), vtubers: { luna: 2 }, apoyo: { "VTC-1": 2, "CNJ-3": 1 } };
    const r = mazoDesdeGuardado(m, [ficha("luna")], apoyos);
    expect(r.faltan).toBe(0);
    expect(r.codigos.filter((c) => c === "VTC-1")).toHaveLength(2);
    expect(r.defs.find((d) => d.codigo === "VTC-1")?.tipo).toBe("vtuber");
    expect(r.defs.find((d) => d.codigo === "CNJ-3")?.tipo).toBe("hechizo");
  });

  it("en modo Facción, un VTuber creado tiene que compartir facción con la insignia (la madre cuenta)", () => {
    const insignia = ficha("reina", { facciones: [{ slug: "glove", label: "Glovecaller", icono: null }] });
    const otra = ficha("otra", { facciones: [{ slug: "neon", label: "Neon", icono: null }] });
    const ajeno = cartaDeCartaCreada(creada({ id: 9, codigo: "VTC-9", nombre: "Ajena", facciones: [{ slug: "neon", label: "Neon", icono: null }] }));
    const m: MazoGuardado = { ...mazoVacio(), modo: "faccion", insignia: "reina", vtubers: { reina: 1 }, apoyo: { "VTC-1": 1, "VTC-9": 1 } };
    expect(creadosFueraDeFaccion(m, [insignia, otra], [...apoyos, ajeno])).toEqual(["VTC-9"]);
    expect(problemasDelMazo(m, REGLAS_POR_DEFECTO, [...apoyos, ajeno], [insignia]).join(" ")).toMatch(
      /No comparten facción con la insignia: Ajena\./,
    );
  });

  it("los mazos al azar también pueden llevarlas", () => {
    const vtubers = Array.from({ length: 12 }, (_, i) => cartaDeFicha(ficha(`v-${i}`, { dex: 100 + i })));
    let s = 7;
    const mazo = armarMazo(vtubers, [vtc, esc, cnj], () => ((s = (s * 16807) % 2147483647) / 2147483647));
    expect(new Set(mazo.filter((c) => /^(VTC|ESC|CNJ)-/.test(c)))).toEqual(new Set(["VTC-1", "ESC-2", "CNJ-3"]));
  });
});

describe("Cartas creadas en la partida", () => {
  function hacer(e: Estado, a: Accion): Estado {
    const r = aplicarAccion(e, a);
    if (r.error) {
      throw new Error(r.error);
    }
    return r.estado;
  }

  function partida(defs: DefCarta[]): Estado {
    const relleno = cartaDeCartaCreada(creada({ id: 50, codigo: "VTC-50", nombre: "Relleno", coste: 1 }));
    const mazo = Array(40).fill(relleno.codigo);
    const e = crearPartida({
      defs: [relleno, ...defs],
      mazos: [mazo, [...mazo]],
      semilla: 3,
      primero: 0,
      reglas: { copiasMaximas: 99 },
    }).estado;
    const listo = hacer(hacer(e, { tipo: "aceptar_mano", jugador: 0 }), { tipo: "aceptar_mano", jugador: 1 });
    listo.jugadores[0].viewers = 9;
    return listo;
  }

  function enMano(e: Estado, def: DefCarta): string {
    e.defs[def.codigo] = def;
    const uid = `h${e.siguienteUid++}`;
    e.jugadores[0].mano.push({ uid, def: def.codigo, dueno: 0 });
    return uid;
  }

  it("un VTuber creado entra a la mesa con sus stats y dispara su «Al entrar»", () => {
    const v = cartaDeCartaCreada(
      creada({ habilidades: [{ nombre: "Saludo", activador: "al_entrar", requisito: { tipo: "indie" }, efectos: [{ tipo: "danar_jugador", n: 2 }] }] }),
    );
    const e = partida([v]);
    const uid = enMano(e, v);
    const pv = e.jugadores[1].pv;
    const r = hacer(e, { tipo: "jugar", jugador: 0, uid });
    expect(r.jugadores[0].mesa.find((x) => x.uid === uid)).toMatchObject({ salud: 4, ataque: 3, defensa: 2 });
    expect(r.jugadores[1].pv).toBe(pv - 2);
  });

  it("un Escenario creado resuelve sus efectos al jugarlo y queda en juego", () => {
    const esc = cartaDeCartaCreada(creada({ tipo: "escenario", codigo: "ESC-2", coste: 1, efectos: [{ tipo: "robar", n: 2 }] }));
    const e = partida([esc]);
    const uid = enMano(e, esc);
    const mano = e.jugadores[0].mano.length;
    const r = hacer(e, { tipo: "jugar", jugador: 0, uid });
    expect(r.jugadores[0].escenario?.uid).toBe(uid);
    expect(r.jugadores[0].mano.length).toBe(mano - 1 + 2);
  });

  it("un Canje creado con «a tu elección» pregunta a quién y va al Hiatus", () => {
    const cnj = cartaDeCartaCreada(creada({ tipo: "hechizo", codigo: "CNJ-3", coste: 1, efectos: [{ tipo: "danar", n: 9, alcance: "rival_elegido" }] }));
    const e = partida([cnj]);
    e.jugadores[1].mesa.push({
      uid: "r1",
      def: "VTC-50",
      salud: 4,
      ataque: 3,
      defensa: 2,
      ataqueTemporal: 0,
      agotado: false,
      enPreparacion: false,
      arma: null,
      armaDef: null,
      habilidadesUsadas: [],
    });
    const uid = enMano(e, cnj);
    const r = hacer(e, { tipo: "jugar", jugador: 0, uid });
    // Con un solo VTuber rival se resuelve sin preguntar; con más, queda la elección.
    expect(r.jugadores[1].mesa.find((x) => x.uid === "r1")).toBeUndefined();
    expect(r.jugadores[0].hiatus.some((c) => c.uid === uid)).toBe(true);
  });
});

describe("encuadre del dibujo", () => {
  const encuadre = { x: 0.1, y: -0.05, zoom: 1.3 };
  it("llega a la carta del juego en cada tipo creado y en las fichas del catálogo", () => {
    for (const tipo of ["arma", "vtuber", "escenario", "hechizo"] as const) {
      const extra: Partial<CartaCreada> =
        tipo === "vtuber" ? { salud: 3 } : tipo === "arma" ? {} : { efectos: [{ tipo: "robar", n: 1 }] };
      expect(cartaDeCartaCreada(creada({ tipo, encuadre, ...extra })).encuadre, tipo).toEqual(encuadre);
    }
    expect(cartaDeCartaCreada(creada({ encuadre: null })).encuadre).toBeUndefined();
    const ficha: FichaTcg = {
      slug: "luna",
      nombre: "Luna",
      dex: 1,
      color: null,
      imagen: "/luna.webp",
      facciones: [],
      stats: null,
      powerScore: null,
      premium: null,
      habilidades: [],
    };
    expect(cartaDeFicha({ ...ficha, encuadre }).encuadre).toEqual(encuadre);
    expect(cartaDeFicha(ficha).encuadre).toBeUndefined();
  });

  it("validarCartaCreada lo redondea y el neutro queda en null", () => {
    const r = validarCartaCreada({ ...base, encuadre: { x: 0.12345, y: 0, zoom: 1 } });
    expect(r.ok && r.carta.encuadre).toEqual({ x: 0.123, y: 0, zoom: 1 });
    const n = validarCartaCreada({ ...base, encuadre: { x: 0, y: 0, zoom: 1 } });
    expect(n.ok && n.carta.encuadre).toBeNull();
  });
});
