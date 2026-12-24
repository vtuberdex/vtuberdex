// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/**
 * Catálogo ampliado de habilidades (mad, 2026-12-16): mano y mazo, mesa y zonas, stats, Viewers,
 * control y estados. Cada efecto se prueba con un Canje de Coste 0 o una habilidad mínima.
 */
import { describe, expect, it } from "vitest";

import { armaLegendariaDe, armarMazo, armasLegendarias, CARTAS_DE_APOYO, cartaDeFicha, textoDeEfecto, type FichaTcg } from "./cartas";
import { decidirAccion } from "./ia";
import {
  accionesLegales,
  aplicarAccion,
  bloqueantes,
  blancosDeAtaque,
  costeEfectivo,
  crearPartida,
  marcasDe,
  objetivosDe,
  puedeAtacar,
  respuestaPorDefecto,
} from "./motor";
import type { Accion, DefCarta, Efecto, Estado, Habilidad, JugadorId, VtuberEnMesa } from "./tipos";
import { CARTA_OCULTA, vistaDe } from "./vista";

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

function canje(codigo: string, efectos: Efecto[], extra: Partial<DefCarta> = {}): DefCarta {
  return { ...vt(codigo, 0, 0, 0, 0), tipo: "hechizo", efectos, ...extra };
}

function hab(efectos: Efecto[], activador: Habilidad["activador"] = "al_entrar", requisito: Habilidad["requisito"] = { tipo: "indie" }): Habilidad {
  return { nombre: "H", activador, requisito, efectos, texto: "" };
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

/** Juega un Canje (Coste 0) del jugador 0 y devuelve el resultado. */
function jugarCanje(e: Estado, efectos: Efecto[], extra: Partial<DefCarta> = {}, objetivo?: string) {
  const uid = enMano(e, 0, canje(`C${e.siguienteUid}`, efectos, extra));
  return aplicarAccion(e, { tipo: "jugar", jugador: 0, uid, objetivo });
}

const vtuberEn = (e: Estado, j: JugadorId, uid: string) => e.jugadores[j].mesa.find((v) => v.uid === uid);

/** Responde la elección que está esperando (la del jugador que la tiene). */
function elegir(e: Estado, uids: string[], fondo?: string[]) {
  const el = e.elecciones?.[0];
  if (!el) {
    throw new Error("No hay elección");
  }
  return aplicarAccion(e, { tipo: "elegir", jugador: el.jugador, id: el.id, uids, ...(fondo ? { fondo } : {}) });
}

/** Quién tiene que actuar ahora (para los bucles IA contra IA). */
function quienActua(e: Estado): JugadorId {
  if (e.fase === "mulligan") {
    return e.jugadores[0].manoAceptada ? 1 : 0;
  }
  if (e.elecciones?.length) {
    return e.elecciones[0].jugador;
  }
  return e.pendiente?.tipo === "respuesta" ? e.pendiente.defensor : e.activo;
}

describe("mano y mazo", () => {
  it("Descartar deja elegir qué cartas (no la de mayor Coste) y Descartar rival quita cartas al azar", () => {
    const e = partida();
    const cara = enMano(e, 0, vt("CARA", 7, 3, 3, 3));
    const barata = e.jugadores[0].mano[0].uid;
    const antes = e.jugadores[1].mano.length;
    let r = jugarCanje(e, [{ tipo: "descartar", n: 1 }, { tipo: "descartar_rival", n: 2 }]);
    expect(r.error).toBeUndefined();
    // La habilidad espera: el descarte del rival va después de elegir.
    expect(r.estado.elecciones?.[0]).toMatchObject({ jugador: 0, min: 1, max: 1 });
    expect(r.estado.jugadores[1].mano.length).toBe(antes);
    r = elegir(r.estado, [barata]);
    expect(r.error).toBeUndefined();
    expect(r.estado.elecciones).toEqual([]);
    expect(r.estado.jugadores[0].hiatus.some((c) => c.uid === barata)).toBe(true);
    expect(r.estado.jugadores[0].mano.some((c) => c.uid === cara)).toBe(true);
    expect(r.estado.jugadores[1].mano.length).toBe(antes - 2);
    expect(r.eventos.some((ev) => ev.tipo === "aviso" && ev.texto.includes("descarta"))).toBe(true);
  });

  it("Buscar trae del mazo una carta del tipo pedido y baraja", () => {
    const e = partida();
    const arma = { ...vt("ARMA", 1, 0, 1, 0), tipo: "arma" as const, objetivo: "vtuber_propio" as const };
    e.defs.ARMA = arma;
    e.jugadores[0].mazo.push({ uid: "z1", def: "ARMA", dueno: 0 });
    const r = jugarCanje(e, [{ tipo: "buscar", tipoCarta: "arma" }]);
    expect(r.estado.jugadores[0].mano.some((c) => c.uid === "z1")).toBe(true);
    expect(r.estado.jugadores[0].mazo.some((c) => c.uid === "z1")).toBe(false);
  });

  it("Buscar con varias opciones deja elegir cuál (aunque no sea la más cara)", () => {
    const e = partida();
    e.defs.ARMA = { ...vt("ARMA", 1, 0, 1, 0), tipo: "arma", objetivo: "vtuber_propio" };
    e.defs.ARMA2 = { ...vt("ARMA2", 2, 0, 2, 0), tipo: "arma", objetivo: "vtuber_propio" };
    e.jugadores[0].mazo.push({ uid: "z1", def: "ARMA", dueno: 0 }, { uid: "z2", def: "ARMA2", dueno: 0 });
    let r = jugarCanje(e, [{ tipo: "buscar", tipoCarta: "arma" }]);
    expect(r.estado.elecciones?.[0].cartas?.map((c) => c.uid).sort()).toEqual(["z1", "z2"]);
    expect(respuestaPorDefecto(r.estado)?.uids).toEqual(["z2"]);
    r = elegir(r.estado, ["z1"]);
    expect(r.estado.jugadores[0].mano.some((c) => c.uid === "z1")).toBe(true);
    // Por carta y no por número: buscar baraja, y al barajar las cartas del mazo cambian de número.
    expect(r.estado.jugadores[0].mazo.some((c) => c.def === "ARMA2")).toBe(true);
  });

  it("Scry: el jugador ordena el tope y elige qué va al fondo; Reordenar deja el orden que quiera", () => {
    const e = partida();
    e.defs.CARA = vt("CARA", 8, 1, 1, 1);
    e.jugadores[0].mazo.unshift({ uid: "caro", def: "CARA", dueno: 0 });
    const segunda = e.jugadores[0].mazo[1].uid;
    const total = e.jugadores[0].mazo.length;
    let r = jugarCanje(e, [{ tipo: "mirar_tope", n: 2 }]);
    expect(r.estado.elecciones?.[0]).toMatchObject({ modo: "ordenar", alFondo: true, mazoDe: 0 });
    // Mientras se eligen, las cartas no están en el mazo.
    expect(r.estado.jugadores[0].mazo.length).toBe(total - 2);
    // Se queda la cara arriba (aunque no pueda pagarla) y manda la otra al fondo.
    r = elegir(r.estado, ["caro"], [segunda]);
    expect(r.error).toBeUndefined();
    expect(r.estado.jugadores[0].mazo[0].uid).toBe("caro");
    expect(r.estado.jugadores[0].mazo.at(-1)?.uid).toBe(segunda);
    expect(r.estado.jugadores[0].mazo.length).toBe(total);

    const e2 = partida();
    e2.defs.CARA = vt("CARA", 8, 1, 1, 1);
    e2.jugadores[0].mazo.unshift({ uid: "caro", def: "CARA", dueno: 0 });
    const [a, b, c] = e2.jugadores[0].mazo.slice(0, 3).map((x) => x.uid);
    r = jugarCanje(e2, [{ tipo: "reordenar_tope", n: 3 }]);
    expect(elegir(r.estado, [b, c], [a]).error).toBe("Esta habilidad no manda cartas al fondo.");
    expect(elegir(r.estado, [b, c]).error).toBe("Hay que dejar todas las cartas en algún lugar.");
    r = elegir(r.estado, [b, a, c]);
    expect(r.estado.jugadores[0].mazo.slice(0, 3).map((x) => x.uid)).toEqual([b, a, c]);
    expect(r.estado.jugadores[0].mazo.length).toBe(e2.jugadores[0].mazo.length);
  });

  it("Scry del mazo rival: el jugador decide qué le deja arriba al rival y qué le baja", () => {
    const e = partida();
    const [a, b, c] = e.jugadores[1].mazo.slice(0, 3).map((x) => x.uid);
    let r = jugarCanje(e, [{ tipo: "mirar_tope", n: 3, lado: "rival" }]);
    expect(r.estado.elecciones?.[0]).toMatchObject({ jugador: 0, mazoDe: 1, modo: "ordenar" });
    r = elegir(r.estado, [c, a], [b]);
    expect(r.error).toBeUndefined();
    expect(r.estado.jugadores[1].mazo.slice(0, 2).map((x) => x.uid)).toEqual([c, a]);
    expect(r.estado.jugadores[1].mazo.at(-1)?.uid).toBe(b);
    expect(textoDeEfecto({ tipo: "mirar_tope", n: 3, lado: "rival" })).toContain("del mazo rival");
  });

  it("Filtrar roba y descarta la misma cantidad; Moler manda el tope rival al Hiatus", () => {
    const e = partida();
    const mano = e.jugadores[0].mano.length;
    let r = jugarCanje(e, [{ tipo: "filtrar", n: 2 }, { tipo: "moler", n: 3, lado: "rival" }]);
    // Roba 2 primero y luego pide elegir 2 de la mano para descartar.
    expect(r.estado.jugadores[0].mano.length).toBe(mano + 2);
    expect(r.estado.elecciones?.[0]).toMatchObject({ min: 2, max: 2 });
    const tiradas = r.estado.jugadores[0].mano.slice(0, 2).map((c) => c.uid);
    r = elegir(r.estado, tiradas);
    expect(r.estado.jugadores[0].hiatus.slice(-2).map((c) => c.uid)).toEqual(tiradas);
    expect(r.estado.jugadores[0].mano.length).toBe(mano); // +1 canje −1 jugado, +2 −2
    expect(r.estado.jugadores[1].hiatus.length).toBe(3);
    expect(r.estado.jugadores[1].mazo.length).toBe(e.jugadores[1].mazo.length - 3);
  });

  it("Reciclar devuelve del Hiatus las que elige el jugador al mazo o a la mano; Mirar mano la muestra", () => {
    const e = partida();
    e.jugadores[0].hiatus.push({ uid: "x1", def: "B", dueno: 0 }, { uid: "x2", def: "B", dueno: 0 });
    let r = jugarCanje(e, [{ tipo: "reciclar", n: 1, destino: "arriba" }]);
    // Con más cartas que las que se devuelven, elige el jugador (no «las últimas»).
    expect(r.estado.elecciones?.[0].cartas?.map((c) => c.uid)).toEqual(["x1", "x2"]);
    r = elegir(r.estado, ["x1"]);
    expect(r.estado.jugadores[0].mazo[0].uid).toBe("x1");
    expect(r.estado.jugadores[0].hiatus.some((c) => c.uid === "x2")).toBe(true);
    r = jugarCanje(e, [{ tipo: "reciclar", n: 2, destino: "mano" }, { tipo: "mirar_mano" }]);
    expect(r.estado.jugadores[0].mano.some((c) => c.uid === "x1")).toBe(true);
    // Mirar mano (Ritcher, 2026-12-22): abre la mano rival boca arriba hasta que el jugador cierra.
    const vista = r.estado.elecciones?.[0];
    expect(vista).toMatchObject({ jugador: 0, modo: "ver", min: 0, max: 0 });
    expect(vista?.cartas?.map((c) => c.uid)).toEqual(r.estado.jugadores[1].mano.map((c) => c.uid));
    r = elegir(r.estado, []);
    expect(r.estado.elecciones ?? []).toEqual([]);
  });
});

describe("mesa y zonas", () => {
  it("Invocar pone en juego gratis desde el Hiatus y Token crea Mods que desaparecen al morir", () => {
    const e = partida();
    e.jugadores[0].hiatus.push({ uid: "muerto", def: "B", dueno: 0 });
    let r = jugarCanje(e, [{ tipo: "invocar", n: 3, origen: "hiatus" }, { tipo: "token", n: 2 }]);
    const mesa = r.estado.jugadores[0].mesa;
    expect(mesa.map((v) => v.def)).toEqual(["B", "TOK-MOD", "TOK-MOD"]);
    expect(r.estado.jugadores[0].viewers).toBe(e.jugadores[0].viewers);
    const token = mesa[1].uid;
    r = { ...r, estado: structuredClone(r.estado) };
    r.estado.jugadores[0].mesa[1].salud = 0;
    const r2 = jugarCanje(r.estado, [{ tipo: "robar", n: 1 }]);
    expect(r2.estado.jugadores[0].mesa.some((v) => v.uid === token)).toBe(false);
    expect(r2.estado.jugadores[0].hiatus.some((c) => c.uid === token)).toBe(false);
  });

  it("Destruir, Devolver a la mano y Desterrar sacan al VTuber rival", () => {
    const e = partida();
    const a = enMesa(e, 1, vt("A", 3, 9, 9, 9));
    const b = enMesa(e, 1, vt("BB", 3, 9, 1, 9));
    const c = enMesa(e, 1, vt("CC", 3, 9, 1, 9));
    let r = jugarCanje(e, [{ tipo: "enviar_al_hiatus", alcance: "objetivo" }], { objetivo: "vtuber_rival" }, a);
    expect(r.estado.jugadores[1].hiatus.some((x) => x.uid === a)).toBe(true);
    r = jugarCanje(r.estado, [{ tipo: "devolver", alcance: "objetivo", destino: "mano" }], { objetivo: "vtuber_rival" }, b);
    expect(r.estado.jugadores[1].mano.some((x) => x.uid === b)).toBe(true);
    r = jugarCanje(r.estado, [{ tipo: "desterrar", alcance: "objetivo" }], { objetivo: "vtuber_rival" }, c);
    expect(r.estado.jugadores[1].desterradas?.some((x) => x.uid === c)).toBe(true);
    expect(r.estado.jugadores[1].hiatus.some((x) => x.uid === c)).toBe(false);
  });

  it("Girar deja al rival sin bloqueante y Preparar devuelve el ataque", () => {
    const e = partida();
    const muro = enMesa(e, 1, vt("M", 2, 3, 1, 3));
    const mio = enMesa(e, 0, vt("Y", 2, 3, 2, 1), { agotado: true });
    const r = jugarCanje(e, [{ tipo: "girar", alcance: "todos_rivales" }, { tipo: "preparar", alcance: "todos_propios" }]);
    expect(bloqueantes(r.estado, 1)).toHaveLength(0);
    expect(puedeAtacar(r.estado, mio)).toBe(true);
    expect(blancosDeAtaque(r.estado, mio)).toContain(null);
    expect(vtuberEn(r.estado, 1, muro)?.agotado).toBe(true);
  });

  it("Tomar prestado: ataca con él este turno y vuelve al final; Robar control es para siempre", () => {
    const e = partida();
    const fuerte = enMesa(e, 1, vt("F", 3, 4, 5, 1));
    let r = jugarCanje(e, [{ tipo: "tomar_prestado", n: 5 }]);
    expect(vtuberEn(r.estado, 0, fuerte)?.prestado).toBe(true);
    expect(puedeAtacar(r.estado, fuerte)).toBe(true);
    let s = hacer(r.estado, { tipo: "terminar_turno", jugador: 0 });
    expect(vtuberEn(s, 1, fuerte)).toBeDefined();
    expect(vtuberEn(s, 1, fuerte)?.dueno).toBeUndefined();
    s = hacer(s, { tipo: "terminar_turno", jugador: 1 });
    r = jugarCanje(s, [{ tipo: "robar_control", n: 5 }]);
    const robado = vtuberEn(r.estado, 0, fuerte) as VtuberEnMesa;
    expect(robado.dueno).toBe(1);
    expect(robado.enPreparacion).toBe(true);
    s = hacer(r.estado, { tipo: "terminar_turno", jugador: 0 });
    expect(vtuberEn(s, 0, fuerte)).toBeDefined();
    // Si muere, va al Hiatus de su dueño.
    s.jugadores[0].mesa.find((v) => v.uid === fuerte)!.salud = 0;
    s = hacer(s, { tipo: "terminar_turno", jugador: 1 });
    const t = jugarCanje(s, [{ tipo: "robar", n: 1 }]);
    expect(t.estado.jugadores[1].hiatus.some((c) => c.uid === fuerte)).toBe(true);
  });

  it("Transformar reemplaza al VTuber por uno de la mano de Coste hasta N más", () => {
    const e = partida();
    const grande = vt("GRANDE", 3, 6, 6, 6);
    enMano(e, 0, grande);
    const yo = enMesa(e, 0, vt("CHICO", 1, 1, 1, 1, { habilidades: [hab([{ tipo: "transformar", n: 2, origen: "mano" }], "una_vez_por_turno")] }));
    let s = hacer(e, { tipo: "habilidad", jugador: 0, uid: yo, indice: 0 });
    // En la mano también hay VTubers «B» de Coste 1: elige él.
    expect(s.elecciones?.[0].cartas?.length).toBeGreaterThan(1);
    s = hacer(s, { tipo: "elegir", jugador: 0, id: s.elecciones?.[0].id ?? -1, uids: [s.jugadores[0].mano.find((c) => c.def === "GRANDE")?.uid ?? ""] });
    expect(s.jugadores[0].mesa.map((v) => v.def)).toEqual(["GRANDE"]);
    expect(s.jugadores[0].hiatus.some((c) => c.uid === yo)).toBe(true);
  });
});

describe("stats y daño", () => {
  it("Bajar Ataque: con 0 se va al Hiatus; si no, solo baja", () => {
    const e = partida();
    const debil = enMesa(e, 1, vt("D", 2, 5, 2, 5));
    const fuerte = enMesa(e, 1, vt("F", 2, 5, 5, 5));
    const r = jugarCanje(e, [{ tipo: "bajar_ataque", n: 2, alcance: "todos_rivales" }]);
    expect(vtuberEn(r.estado, 1, debil)).toBeUndefined();
    expect(vtuberEn(r.estado, 1, fuerte)?.ataque).toBe(3);
  });

  it("Bajar Ataque por facción resta 1 por cada VTuber propio de su facción (él incluido)", () => {
    const e = partida();
    const f = { facciones: ["glitch"] };
    enMesa(e, 0, vt("AL1", 1, 2, 1, 1, f));
    enMesa(e, 0, vt("AL2", 1, 2, 1, 1, f));
    const rival3 = enMesa(e, 1, vt("R", 3, 9, 3, 9));
    const fuente = vt("FU", 1, 2, 1, 1, { ...f, habilidades: [hab([{ tipo: "bajar_ataque_faccion", alcance: "rival_mas_fuerte" }], "al_entrar", { tipo: "faccion" })] });
    const uid = enMano(e, 0, fuente);
    const s = hacer(e, { tipo: "jugar", jugador: 0, uid });
    expect(vtuberEn(s, 1, rival3)).toBeUndefined(); // 3 de la facción → −3 → 0
  });

  it("Curar no pasa del máximo; Bajar Defensa respeta Mod Shield", () => {
    const e = partida();
    const herido = enMesa(e, 0, vt("H", 2, 5, 1, 1), { salud: 2 });
    const escudo = enMesa(e, 1, vt("S", 2, 5, 1, 4, { palabrasClave: ["mod_shield"] }));
    const r = jugarCanje(e, [{ tipo: "curar", n: 9, alcance: "todos_propios" }, { tipo: "bajar_defensa", n: 2, alcance: "todos_rivales" }]);
    expect(vtuberEn(r.estado, 0, herido)?.salud).toBe(5);
    expect(vtuberEn(r.estado, 1, escudo)?.defensa).toBe(4);
  });

  it("Inmunidad a Canjes: ni se elige ni le llegan efectos de alcance", () => {
    const e = partida();
    e.jugadores[1].escenario = { uid: "esc", def: "SALA", dueno: 1 };
    e.defs.SALA = {
      ...vt("SALA", 0, 0, 0, 0),
      tipo: "escenario",
      habilidades: [hab([{ tipo: "inmunidad", contra: "hechizo", alcance: "todos_propios" }], "continua")],
    };
    const protegido = enMesa(e, 1, vt("P", 2, 3, 1, 1));
    expect(objetivosDe(e, 0, canje("X", [], { objetivo: "vtuber_rival" }))).toEqual([]);
    const r = jugarCanje(e, [{ tipo: "danar", n: 9, alcance: "todos_rivales" }]);
    expect(vtuberEn(r.estado, 1, protegido)?.salud).toBe(3);
  });

  it("Arrollar pasa el daño sobrante a los PV", () => {
    const e = partida();
    const at = enMesa(e, 0, vt("AT", 3, 5, 6, 1, { palabrasClave: ["arrollar"] }));
    const ob = enMesa(e, 1, vt("OB", 1, 1, 0, 1));
    const pv = e.jugadores[1].pv;
    const s = hacer(e, { tipo: "atacar", jugador: 0, uid: at, objetivo: ob });
    expect(s.jugadores[1].pv).toBe(pv - 4);
  });
});

describe("Viewers", () => {
  it("Impuesto y Descuento cambian el Coste; Drenar quita Viewers al empezar su turno", () => {
    const e = partida();
    const cinco = vt("CINCO", 5, 1, 1, 1);
    const r = jugarCanje(e, [{ tipo: "descuento", n: 2 }, { tipo: "impuesto", n: 1 }, { tipo: "drenar", n: 1 }, { tipo: "viewers_permanentes", n: 1 }]);
    expect(costeEfectivo(r.estado, 0, cinco)).toBe(3);
    expect(costeEfectivo(r.estado, 1, cinco)).toBe(6);
    expect(r.estado.jugadores[0].contadorViewers).toBe(e.jugadores[0].contadorViewers + 1);
    const s = hacer(r.estado, { tipo: "terminar_turno", jugador: 0 });
    expect(marcasDe(s.jugadores[0]).descuento).toBe(0);
    expect(s.jugadores[1].viewers).toBe(s.jugadores[1].contadorViewers - 1);
    expect(costeEfectivo(s, 1, cinco)).toBe(6);
    const t = hacer(s, { tipo: "terminar_turno", jugador: 1 });
    expect(costeEfectivo(t, 1, cinco)).toBe(5);

  });
});

describe("control y estados", () => {
  it("Anular: el próximo Canje del rival se paga pero no hace nada", () => {
    let e = partida();
    e = jugarCanje(e, [{ tipo: "anular" }]).estado;
    e = hacer(e, { tipo: "terminar_turno", jugador: 0 });
    const uid = enMano(e, 1, canje("DANO", [{ tipo: "danar_jugador", n: 5 }]));
    const pv = e.jugadores[0].pv;
    const r = aplicarAccion(e, { tipo: "jugar", jugador: 1, uid });
    expect(r.estado.jugadores[0].pv).toBe(pv);
    expect(r.eventos).toContainEqual({ tipo: "aviso", jugador: 1, uid: undefined, texto: "¡Anulado!" });
  });

  it("Restringir atacar: el rival no ataca en su próximo turno", () => {
    let e = partida();
    const suyo = enMesa(e, 1, vt("S", 1, 3, 3, 1));
    e = jugarCanje(e, [{ tipo: "restringir", que: "atacar" }]).estado;
    e = hacer(e, { tipo: "terminar_turno", jugador: 0 });
    expect(puedeAtacar(e, suyo)).toBe(false);
    e = hacer(hacer(e, { tipo: "terminar_turno", jugador: 1 }), { tipo: "terminar_turno", jugador: 0 });
    expect(puedeAtacar(e, suyo)).toBe(true);
  });

  it("Sellada: no ataca, no bloquea ni usa habilidades hasta el final de su próximo turno; Parálisis no ataca ni bloquea", () => {
    let e = partida();
    const sell = enMesa(e, 1, vt("SE", 1, 3, 3, 1, { habilidades: [hab([{ tipo: "robar", n: 1 }], "una_vez_por_turno")] }));
    const para = enMesa(e, 1, vt("PA", 1, 3, 3, 1));
    e = jugarCanje(e, [{ tipo: "sellar", n: 1, alcance: "objetivo" }], { objetivo: "vtuber_rival" }, sell).estado;
    e = jugarCanje(e, [{ tipo: "paralizar", n: 1, alcance: "objetivo" }], { objetivo: "vtuber_rival" }, para).estado;
    expect(bloqueantes(e, 1)).toHaveLength(0);
    e = hacer(e, { tipo: "terminar_turno", jugador: 0 });
    expect(puedeAtacar(e, sell)).toBe(false);
    expect(puedeAtacar(e, para)).toBe(false);
    expect(accionesLegales(e, 1).some((a) => a.tipo === "habilidad")).toBe(false);
    e = hacer(e, { tipo: "terminar_turno", jugador: 1 });
    expect(bloqueantes(e, 1).map((v) => v.uid).sort()).toEqual([para, sell].sort());
  });

  it("Ceguera marca la mano del rival durante su próximo turno", () => {
    let e = partida();
    e = jugarCanje(e, [{ tipo: "cegar", n: 1 }]).estado;
    expect(marcasDe(e.jugadores[1]).cegado).toBe(1);
    e = hacer(e, { tipo: "terminar_turno", jugador: 0 });
    expect(marcasDe(e.jugadores[1]).cegado).toBe(1);
    e = hacer(e, { tipo: "terminar_turno", jugador: 1 });
    expect(marcasDe(e.jugadores[1]).cegado).toBe(0);
  });

  it("Guardia obliga a atacarla primero (aunque esté agotada); Callout la salta", () => {
    const e = partida();
    const guardia = enMesa(e, 1, vt("G", 2, 3, 1, 3, { palabrasClave: ["guardia"] }), { agotado: true });
    enMesa(e, 1, vt("O", 2, 3, 1, 3));
    const at = enMesa(e, 0, vt("AT", 2, 3, 3, 1));
    const call = enMesa(e, 0, vt("CA", 2, 3, 3, 1, { palabrasClave: ["callout"] }));
    expect(blancosDeAtaque(e, at)).toEqual([guardia]);
    expect(blancosDeAtaque(e, call)).toHaveLength(2);
  });

  it("Ataque múltiple 2: ataca dos veces y luego queda agotado", () => {
    let e = partida();
    const at = enMesa(e, 0, vt("AM", 2, 5, 1, 5, { palabrasClave: ["ataque_multiple"], valoresClave: { ataque_multiple: 2 } }));
    e = hacer(e, { tipo: "atacar", jugador: 0, uid: at });
    expect(puedeAtacar(e, at)).toBe(true);
    e = hacer(e, { tipo: "atacar", jugador: 0, uid: at });
    expect(puedeAtacar(e, at)).toBe(false);
  });

  it("Sacrificio es un coste: sin otro VTuber, el resto no se resuelve", () => {
    let e = partida();
    const sac = vt("SAC", 1, 2, 1, 1, { habilidades: [hab([{ tipo: "sacrificar" }, { tipo: "danar_jugador", n: 5 }], "una_vez_por_turno")] });
    const yo = enMesa(e, 0, sac);
    const pv = e.jugadores[1].pv;
    let s = hacer(e, { tipo: "habilidad", jugador: 0, uid: yo, indice: 0 });
    expect(s.jugadores[1].pv).toBe(pv);
    e = partida();
    const otro = enMesa(e, 0, vt("OT", 1, 2, 1, 1));
    const yo2 = enMesa(e, 0, sac);
    s = hacer(e, { tipo: "habilidad", jugador: 0, uid: yo2, indice: 0 });
    expect(s.jugadores[1].pv).toBe(pv - 5);
    expect(s.jugadores[0].hiatus.some((c) => c.uid === otro)).toBe(true);
  });

  it("Sacrificio con varios candidatos: elige el jugador a cuál manda al Hiatus", () => {
    const e = partida();
    const chico = enMesa(e, 0, vt("CH", 1, 2, 1, 1));
    const grande = enMesa(e, 0, vt("GR", 5, 6, 6, 6));
    const yo = enMesa(e, 0, vt("SAC", 1, 2, 1, 1, { habilidades: [hab([{ tipo: "sacrificar" }, { tipo: "danar_jugador", n: 5 }], "una_vez_por_turno")] }));
    const pv = e.jugadores[1].pv;
    let r = aplicarAccion(e, { tipo: "habilidad", jugador: 0, uid: yo, indice: 0 });
    expect(r.estado.elecciones?.[0].cartas?.map((c) => c.uid).sort()).toEqual([chico, grande].sort());
    expect(r.estado.jugadores[1].pv).toBe(pv);
    r = elegir(r.estado, [grande]);
    expect(r.estado.jugadores[0].hiatus.some((c) => c.uid === grande)).toBe(true);
    expect(vtuberEn(r.estado, 0, chico)).toBeDefined();
    expect(r.estado.jugadores[1].pv).toBe(pv - 5);
  });

  it("Copiar con varios VTubers en mesa deja elegir a cuál copiar", () => {
    const e = partida();
    const caro = enMesa(e, 1, vt("CARO", 6, 7, 6, 5));
    const barato = enMesa(e, 1, vt("BARATO", 2, 3, 2, 2));
    const uid = enMano(e, 0, vt("COP", 1, 1, 1, 1, { habilidades: [hab([{ tipo: "copiar", origen: "mesa" }])] }));
    let r = aplicarAccion(e, { tipo: "jugar", jugador: 0, uid });
    expect(r.estado.elecciones?.[0].cartas?.map((c) => c.uid).sort()).toEqual([barato, caro].sort());
    r = elegir(r.estado, [barato]);
    expect(vtuberEn(r.estado, 0, uid)?.copia).toBe("BARATO");
  });

  it("Tomar prestado con varios rivales posibles deja elegir cuál", () => {
    const e = partida();
    enMesa(e, 1, vt("F", 3, 4, 5, 1));
    const flojo = enMesa(e, 1, vt("FL", 2, 4, 1, 1));
    let r = jugarCanje(e, [{ tipo: "tomar_prestado", n: 5 }]);
    expect(respuestaPorDefecto(r.estado)?.uids).not.toEqual([flojo]);
    r = elegir(r.estado, [flojo]);
    expect(vtuberEn(r.estado, 0, flojo)?.prestado).toBe(true);
  });

  it("Copiar toma stats impresos y habilidades del VTuber elegido en mesa", () => {
    const e = partida();
    const caro = vt("CARO", 6, 7, 6, 5, { habilidades: [hab([{ tipo: "robar", n: 1 }], "una_vez_por_turno")] });
    enMesa(e, 1, caro);
    const copion = vt("COP", 1, 1, 1, 1, { habilidades: [hab([{ tipo: "copiar", origen: "mesa" }])] });
    const uid = enMano(e, 0, copion);
    const s = hacer(e, { tipo: "jugar", jugador: 0, uid });
    const v = vtuberEn(s, 0, uid) as VtuberEnMesa;
    expect([v.salud, v.ataque, v.defensa, v.copia]).toEqual([7, 6, 5, "CARO"]);
    expect(accionesLegales(s, 0)).toContainEqual({ tipo: "habilidad", jugador: 0, uid, indice: 0 });
  });

  it("Disparadores al atacar y al recibir daño", () => {
    const e = partida();
    const at = enMesa(e, 0, vt("AA", 2, 5, 2, 1, { habilidades: [hab([{ tipo: "danar_jugador", n: 1 }], "al_atacar")] }));
    const ob = enMesa(e, 1, vt("RD", 2, 5, 1, 1, { habilidades: [hab([{ tipo: "curar_jugador", n: 3 }], "al_recibir_dano")] }));
    e.jugadores[1].pv = 20;
    const s = hacer(e, { tipo: "atacar", jugador: 0, uid: at, objetivo: ob });
    expect(s.jugadores[1].pv).toBe(20 - 1 + 3);
  });
});

describe("armas legendarias y tipos de carta", () => {
  const ficha = (slug: string, dex: number): FichaTcg => ({
    slug,
    nombre: `VT ${dex}`,
    dex,
    color: null,
    imagen: null,
    facciones: [],
    stats: null,
    powerScore: null,
    premium: null,
    habilidades: [],
  });

  it("el Arma legendaria solo la porta su VTuber", () => {
    const leg = { ...cartaDeFicha(ficha("leg", 1)), rareza: "legendaria" as const, codigo: "VTD-001", slug: "leg" };
    const arma = armaLegendariaDe(leg) as DefCarta;
    expect(arma.rareza).toBe("legendaria");
    expect(arma.portador).toBe("leg");
    expect(arma.texto).toContain(`Equípala a ${leg.nombre}`);
    expect(armaLegendariaDe({ ...leg, rareza: "epica" })).toBeNull();
    const e = partida();
    e.defs[arma.codigo] = arma;
    const otro = enMesa(e, 0, vt("OTRO", 1, 1, 1, 1, { slug: "otro" }));
    expect(objetivosDe(e, 0, arma)).toEqual([]);
    const suyo = enMesa(e, 0, leg);
    expect(objetivosDe(e, 0, arma)).toEqual([suyo]);
    expect(objetivosDe(e, 0, CARTAS_DE_APOYO[0])).toEqual([otro, suyo]);
  });

  it("armarMazo con legendarias suma el Arma de cada Legendario", () => {
    const leg = { ...cartaDeFicha(ficha("leg", 1)), rareza: "legendaria" as const, slug: "leg" };
    const mazo = armarMazo([leg], CARTAS_DE_APOYO, () => 0.3, 40, true);
    expect(mazo).toContain(armasLegendarias([leg])[0].codigo);
    expect(armarMazo([leg], CARTAS_DE_APOYO, () => 0.3)).not.toContain(armasLegendarias([leg])[0].codigo);
  });

  it("todos los efectos tienen texto de carta y las cartas nuevas de apoyo se leen", () => {
    for (const c of CARTAS_DE_APOYO) {
      expect(c.texto.length, c.codigo).toBeGreaterThan(10);
      for (const ef of c.efectos) {
        expect(textoDeEfecto(ef), c.codigo).toMatch(/\.$/);
      }
    }
  });
});

describe("la IA juega con el catálogo ampliado", () => {
  it("partidas IA contra IA con todas las cartas de apoyo terminan sin acciones ilegales", () => {
    const fichas = Array.from({ length: 24 }, (_, i) => ({
      slug: `vt-${i}`,
      nombre: `VT ${i}`,
      dex: i + 1,
      color: null,
      imagen: null,
      facciones: i % 2 ? [{ slug: "glitch", label: "Glitch", icono: null }] : [],
      stats: null,
      powerScore: null,
      premium: i % 5 === 0 ? "legendaria" : null,
      habilidades: [],
    }));
    const cartas = fichas.map(cartaDeFicha);
    for (const semilla of [1, 2, 3, 4, 5]) {
      let s = semilla * 7919;
      const rng = () => ((s = (s * 16807) % 2147483647) / 2147483647);
      const defs = [...cartas, ...armasLegendarias(cartas), ...CARTAS_DE_APOYO];
      const mazos: [string[], string[]] = [
        armarMazo(cartas.slice(0, 12), CARTAS_DE_APOYO, rng, 40, true),
        armarMazo(cartas.slice(12), CARTAS_DE_APOYO, rng, 40, true),
      ];
      let e = crearPartida({ defs, mazos, semilla }).estado;
      let pasos = 0;
      while (e.fase !== "fin" && pasos < 6000) {
        const a = decidirAccion(e, quienActua(e));
        if (!a) {
          break;
        }
        const r = aplicarAccion(e, a);
        expect(r.error, JSON.stringify(a)).toBeUndefined();
        e = r.estado;
        pasos += 1;
      }
      expect(e.fase, `semilla ${semilla}`).toBe("fin");
    }
  });
});

describe("elecciones del jugador", () => {
  it("mientras hay que elegir solo vale «elegir», y solo con una respuesta válida", () => {
    const e = partida();
    const mano = e.jugadores[0].mano.map((c) => c.uid);
    const r = jugarCanje(e, [{ tipo: "descartar", n: 1 }]);
    const el = r.estado.elecciones?.[0];
    expect(el).toBeDefined();
    const s = r.estado;
    expect(aplicarAccion(s, { tipo: "terminar_turno", jugador: 0 }).error).toBe("Primero elige.");
    expect(aplicarAccion(s, { tipo: "terminar_turno", jugador: 1 }).error).toBe("Espera: tu rival está eligiendo.");
    expect(aplicarAccion(s, { tipo: "elegir", jugador: 1, id: el?.id ?? 0, uids: [mano[0]] }).error).toBeDefined();
    expect(aplicarAccion(s, { tipo: "elegir", jugador: 0, id: (el?.id ?? 0) + 99, uids: [mano[0]] }).error).toBeDefined();
    expect(elegir(s, [mano[0], mano[1]]).error).toBe("Elige 1 carta.");
    expect(elegir(s, ["no-existe"]).error).toBe("Esa carta no está entre las opciones.");
    expect(elegir(s, [mano[0]], [mano[1]]).error).toBe("Aquí no se manda nada al fondo.");
    expect(accionesLegales(s, 0)).toEqual([respuestaPorDefecto(s)]);
    expect(accionesLegales(s, 1)).toEqual([]);
    expect(aplicarAccion(partida(), { tipo: "elegir", jugador: 0, id: 1, uids: [] }).error).toBe("No hay nada que elegir.");
  });

  it("sin nada que decidir (una opción o todas) se resuelve sola", () => {
    const e = partida();
    e.jugadores[0].mano = [];
    const r = jugarCanje(e, [{ tipo: "descartar", n: 2 }, { tipo: "robar", n: 1 }]);
    expect(r.estado.elecciones ?? []).toEqual([]);
    expect(r.estado.jugadores[0].mano.length).toBe(1);
  });

  it("un ataque espera a la elección de «al atacar» y después se resuelve", () => {
    const e = partida();
    const at = enMesa(e, 0, vt("AA", 2, 5, 3, 1, { habilidades: [hab([{ tipo: "descartar", n: 1 }], "al_atacar")] }));
    const pv = e.jugadores[1].pv;
    let s = hacer(e, { tipo: "atacar", jugador: 0, uid: at });
    expect(s.elecciones?.length).toBe(1);
    expect(s.jugadores[1].pv).toBe(pv);
    s = hacer(s, { tipo: "elegir", jugador: 0, id: s.elecciones?.[0].id ?? -1, uids: [s.jugadores[0].mano[0].uid] });
    expect(s.elecciones).toEqual([]);
    expect(s.pendiente).toBeNull();
    expect(s.jugadores[1].pv).toBeLessThan(pv);
  });

  it("Tope del mazo rival boca abajo: un 1/1/1 que al irse manda la carta al Hiatus de su dueño", () => {
    const e = partida();
    const tope = e.jugadores[1].mazo[0].uid;
    const r = jugarCanje(e, [{ tipo: "tope_rival_boca_abajo" }]);
    const ficha = r.estado.jugadores[0].mesa.find((v) => v.def === "TOK-BOCA") as VtuberEnMesa;
    expect(ficha).toMatchObject({ salud: 1, ataque: 1, defensa: 1 });
    expect(ficha.oculta?.uid).toBe(tope);
    expect(r.estado.jugadores[1].mazo.some((c) => c.uid === tope)).toBe(false);
    // El rival no ve qué carta es; quien la puso, sí.
    expect(vistaDe(r.estado, 1).jugadores[1].mesa.find((v) => v.uid === ficha.uid)?.oculta?.def).toBe(CARTA_OCULTA);
    expect(vistaDe(r.estado, 0).jugadores[0].mesa.find((v) => v.uid === ficha.uid)?.oculta?.def).not.toBe(CARTA_OCULTA);
    const s = structuredClone(r.estado);
    (vtuberEn(s, 0, ficha.uid) as VtuberEnMesa).salud = 0;
    const t = jugarCanje(s, [{ tipo: "robar", n: 1 }]);
    expect(vtuberEn(t.estado, 0, ficha.uid)).toBeUndefined();
    expect(t.estado.jugadores[1].hiatus.some((c) => c.uid === tope)).toBe(true);
    expect(t.estado.jugadores[0].hiatus.some((c) => c.uid === ficha.uid)).toBe(false);
  });

  it("el rival no ve las opciones de mi elección", () => {
    const e = partida();
    const r = jugarCanje(e, [{ tipo: "descartar", n: 1 }]);
    const suya = vistaDe(r.estado, 1).elecciones?.[0];
    expect(suya?.jugador).toBe(1);
    expect(suya?.cartas?.every((c) => c.def === CARTA_OCULTA)).toBe(true);
    expect(vistaDe(r.estado, 0).elecciones?.[0].cartas?.some((c) => c.def !== CARTA_OCULTA)).toBe(true);
  });

  it("Buscar online: quien busca ve las caras de su mazo (también como jugador 1); el rival no", () => {
    const e = partida();
    const r = jugarCanje(e, [{ tipo: "buscar", tipoCarta: "vtuber" }]);
    const opciones = r.estado.elecciones?.[0].cartas ?? [];
    expect(opciones.length).toBeGreaterThan(1);
    // Copias, no las mismas cartas del mazo: ocultar el mazo no puede ocultar las opciones.
    expect(opciones.some((c) => r.estado.jugadores[0].mazo.includes(c))).toBe(false);
    expect(vistaDe(r.estado, 0).elecciones?.[0].cartas?.every((c) => c.def === "B")).toBe(true);
    expect(vistaDe(r.estado, 0).jugadores[0].mazo.every((c) => c.def === CARTA_OCULTA)).toBe(true);
    expect(vistaDe(r.estado, 1).elecciones?.[0].cartas?.every((c) => c.def === CARTA_OCULTA)).toBe(true);

    // Lo mismo si busca el jugador 1 (su vista va rotada).
    const s = hacer(partida(), { tipo: "terminar_turno", jugador: 0 });
    const uid = enMano(s, 1, canje("BUSCA1", [{ tipo: "buscar", tipoCarta: "vtuber" }]));
    const t = hacer(s, { tipo: "jugar", jugador: 1, uid });
    const suya = vistaDe(t, 1).elecciones?.[0];
    expect(suya?.jugador).toBe(0);
    expect(suya?.cartas?.length).toBeGreaterThan(1);
    expect(suya?.cartas?.every((c) => c.def === "B" && c.dueno === 0)).toBe(true);
  });

  it("«Un VTuber rival que elija el jugador»: elige a cuál manda al Hiatus y el resto de la habilidad sigue", () => {
    const e = partida();
    const debil = enMesa(e, 1, vt("RD", 1, 5, 1, 1));
    const fuerte = enMesa(e, 1, vt("RF", 1, 5, 4, 1));
    let r = jugarCanje(e, [{ tipo: "enviar_al_hiatus", alcance: "rival_elegido" }, { tipo: "robar", n: 1 }]);
    const el = r.estado.elecciones?.[0];
    expect(el?.cartas?.map((c) => c.uid).sort()).toEqual([debil, fuerte].sort());
    // La IA (y la sugerencia) se quedan con el que más pega.
    expect(respuestaPorDefecto(r.estado)?.uids).toEqual([fuerte]);
    const mano = r.estado.jugadores[0].mano.length;
    r = elegir(r.estado, [debil]);
    expect(vtuberEn(r.estado, 1, debil)).toBeUndefined();
    expect(vtuberEn(r.estado, 1, fuerte)).toBeDefined();
    expect(r.estado.jugadores[0].mano.length).toBe(mano + 1);
  });

  it("«Un VTuber propio que elija el jugador»: la mejora va al elegido; con uno solo, se aplica sin preguntar", () => {
    const e = partida();
    const a = enMesa(e, 0, vt("PA", 1, 3, 1, 1));
    const b = enMesa(e, 0, vt("PB", 1, 3, 1, 1));
    let r = jugarCanje(e, [{ tipo: "ataque", n: 2, alcance: "propio_elegido" }]);
    r = elegir(r.estado, [b]);
    expect(vtuberEn(r.estado, 0, a)?.ataque).toBe(1);
    expect(vtuberEn(r.estado, 0, b)?.ataque).toBe(3);

    const s = partida();
    const solo = enMesa(s, 0, vt("PS", 1, 3, 1, 1));
    const t = jugarCanje(s, [{ tipo: "defensa", n: 1, alcance: "propio_elegido" }]);
    expect(t.estado.elecciones ?? []).toEqual([]);
    expect(vtuberEn(t.estado, 0, solo)?.defensa).toBe(2);
  });

  it("Recuperar del Hiatus y Desterrar del Hiatus rival: elige el jugador cuál", () => {
    const e = partida();
    e.jugadores[0].hiatus.push({ uid: "v1", def: "B", dueno: 0 }, { uid: "v2", def: "B", dueno: 0 });
    let r = jugarCanje(e, [{ tipo: "recuperar_del_hiatus" }]);
    r = elegir(r.estado, ["v1"]);
    expect(r.estado.jugadores[0].mano.some((c) => c.uid === "v1")).toBe(true);
    expect(r.estado.jugadores[0].hiatus.some((c) => c.uid === "v2")).toBe(true);

    const s = partida();
    s.jugadores[1].hiatus.push({ uid: "y1", def: "B", dueno: 1 }, { uid: "y2", def: "B", dueno: 1 }, { uid: "y3", def: "B", dueno: 1 });
    let t = jugarCanje(s, [{ tipo: "desterrar_hiatus", n: 2 }]);
    t = elegir(t.estado, ["y1", "y3"]);
    expect(t.estado.jugadores[1].hiatus.map((c) => c.uid)).toEqual(["y2"]);
    expect(t.estado.jugadores[1].desterradas?.map((c) => c.uid)).toEqual(["y1", "y3"]);
  });

  it("los textos de carta dicen que elige el jugador", () => {
    expect(textoDeEfecto({ tipo: "danar", n: 2, alcance: "rival_elegido" })).toBe("Haz 2 de daño a un VTuber rival a tu elección.");
    expect(textoDeEfecto({ tipo: "ataque", n: 1, alcance: "propio_elegido" })).toBe("Uno de tus VTubers a tu elección gana +1 de Ataque.");
    expect(textoDeEfecto({ tipo: "recuperar_del_hiatus", faccion: "x" })).toBe("Elige un VTuber de su facción de tu Hiatus y devuélvelo a tu mano.");
    expect(textoDeEfecto({ tipo: "reciclar", n: 2, destino: "mano" })).toBe("Elige 2 cartas de tu Hiatus y devuélvelas a tu mano.");
    expect(textoDeEfecto({ tipo: "desterrar_hiatus", n: 1 })).toBe("Elige 1 carta del Hiatus rival y destiérrala.");
  });
});
