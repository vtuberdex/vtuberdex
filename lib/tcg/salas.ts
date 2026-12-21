// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/**
 * Salas de partidas online (PvP) — solo servidor.
 *
 * El servidor es la autoridad: guarda la partida REAL, aplica cada acción con el motor puro y a
 * cada jugador le manda solo su vista (`vistaDe`: rotada si es el 1, sin la mano del rival ni el
 * orden de los mazos). Los navegadores preguntan cada segundo (`leerSala` con `desde`): nada de
 * WebSockets, que la VPS (nginx + `node server.js`) y cualquier proxy sirven sin configurar nada.
 *
 * Memoria del proceso (`globalThis`): producción es UN proceso Node en la VPS, así que basta. Si
 * algún día hay varias instancias, esto pasa a una tabla (Turso) con la misma interfaz. Una sala se
 * borra a las 2 h sin movimiento y hay un tope de salas vivas para que nadie llene la memoria.
 */
import { randomBytes, randomInt, timingSafeEqual } from "node:crypto";

import { aplicarAccion, crearPartida } from "./motor";
import type { Accion, DefCarta, Estado, Evento, JugadorId } from "./tipos";
import { eventosDe, vistaDe } from "./vista";

export const SALAS_MAXIMAS = 300;
export const SALA_INACTIVA_MS = 2 * 60 * 60 * 1000;
/** Sin preguntar en este tiempo, el rival se da por desconectado y se puede reclamar la victoria. */
export const DESCONECTADO_MS = 45_000;
const EVENTOS_GUARDADOS = 300;

/** `insignia`: código de la carta insignia del mazo de Facción (requisito «Insignia»). */
export type MazoDeSala = { defs: DefCarta[]; codigos: string[]; insignia?: string };

type Sala = {
  codigo: string;
  tokens: [string, string | null];
  mazos: [MazoDeSala, MazoDeSala | null];
  estado: Estado | null;
  version: number;
  eventos: { version: number; ev: Evento }[];
  visto: [number, number];
  tocada: number;
};

type Almacen = { salas: Map<string, Sala> };

const almacen: Almacen = ((globalThis as unknown as { __vtdSalas?: Almacen }).__vtdSalas ??= { salas: new Map() });

const LETRAS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

/** `randomInt` reparte sin sesgo (un byte % 31 favorecería las primeras letras). */
function codigoNuevo(): string {
  return Array.from({ length: 6 }, () => LETRAS[randomInt(LETRAS.length)]).join("");
}

const tokenNuevo = () => randomBytes(24).toString("base64url");

function mismoToken(a: string | null, b: string): boolean {
  if (!a || a.length !== b.length) {
    return false;
  }
  return timingSafeEqual(Buffer.from(a), Buffer.from(b));
}

function podar(ahora: number) {
  for (const [codigo, s] of almacen.salas) {
    if (ahora - s.tocada > SALA_INACTIVA_MS) {
      almacen.salas.delete(codigo);
    }
  }
}

export class ErrorDeSala extends Error {
  constructor(
    public codigoError: string,
    public status: number,
    mensaje: string,
  ) {
    super(mensaje);
  }
}

export function crearSala(mazo: MazoDeSala, ahora = Date.now()): { codigo: string; token: string } {
  podar(ahora);
  if (almacen.salas.size >= SALAS_MAXIMAS) {
    throw new ErrorDeSala("demasiadas_salas", 503, "Hay muchas partidas abiertas. Prueba en unos minutos.");
  }
  let codigo = codigoNuevo();
  while (almacen.salas.has(codigo)) {
    codigo = codigoNuevo();
  }
  const token = tokenNuevo();
  almacen.salas.set(codigo, {
    codigo,
    tokens: [token, null],
    mazos: [mazo, null],
    estado: null,
    version: 1,
    eventos: [],
    visto: [ahora, 0],
    tocada: ahora,
  });
  return { codigo, token };
}

export function normalizarCodigo(codigo: string): string {
  return codigo.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 12);
}

function sala(codigo: string): Sala {
  const s = almacen.salas.get(normalizarCodigo(codigo));
  if (!s) {
    throw new ErrorDeSala("sala_no_encontrada", 404, "No existe una sala con ese código (o ya cerró).");
  }
  return s;
}

function jugadorDe(s: Sala, token: string): JugadorId {
  if (mismoToken(s.tokens[0], token)) {
    return 0;
  }
  if (mismoToken(s.tokens[1], token)) {
    return 1;
  }
  throw new ErrorDeSala("token_invalido", 403, "Esta sala no es tuya.");
}

function anotar(s: Sala, eventos: Evento[], ahora: number) {
  s.version += 1;
  for (const ev of eventos) {
    s.eventos.push({ version: s.version, ev });
  }
  if (s.eventos.length > EVENTOS_GUARDADOS) {
    s.eventos.splice(0, s.eventos.length - EVENTOS_GUARDADOS);
  }
  s.tocada = ahora;
}

export function unirseASala(
  codigo: string,
  mazo: MazoDeSala,
  ahora = Date.now(),
  // Semilla del barajado: no es un secreto criptográfico (nunca sale del servidor: `vistaDe` la borra)
  // y el motor la mezcla con sumas (mulberry32), que CodeQL marca como «sesgo» si viene de crypto.
  semilla = Math.floor(Math.random() * 2 ** 31),
): { codigo: string; token: string } {
  const s = sala(codigo);
  if (s.tokens[1]) {
    throw new ErrorDeSala("sala_llena", 409, "Esa sala ya tiene dos jugadores.");
  }
  const token = tokenNuevo();
  const defs = new Map<string, DefCarta>();
  for (const d of [...s.mazos[0].defs, ...mazo.defs]) {
    defs.set(d.codigo, d);
  }
  let r;
  try {
    r = crearPartida({
      defs: [...defs.values()],
      mazos: [s.mazos[0].codigos, mazo.codigos],
      insignias: [s.mazos[0].insignia, mazo.insignia],
      semilla,
      primero: (semilla & 1) as JugadorId,
    });
  } catch (error) {
    throw new ErrorDeSala("mazo_invalido", 400, (error as Error).message);
  }
  s.tokens[1] = token;
  s.mazos[1] = mazo;
  s.estado = r.estado;
  s.visto[1] = ahora;
  anotar(s, r.eventos, ahora);
  return { codigo: s.codigo, token };
}

export type VistaDeSala = {
  codigo: string;
  version: number;
  /** null mientras se espera al segundo jugador. */
  estado: Estado | null;
  eventos: Evento[];
  rivalConectado: boolean;
  rivalUnido: boolean;
};

function vista(s: Sala, j: JugadorId, desde: number, ahora: number): VistaDeSala {
  const otro: JugadorId = j === 0 ? 1 : 0;
  const nuevos = desde > 0 && desde >= (s.eventos[0]?.version ?? 0) - 1 ? s.eventos.filter((x) => x.version > desde) : [];
  return {
    codigo: s.codigo,
    version: s.version,
    estado: s.estado ? vistaDe(s.estado, j) : null,
    eventos: eventosDe(
      nuevos.map((x) => x.ev),
      j,
    ),
    rivalUnido: Boolean(s.tokens[otro]),
    rivalConectado: Boolean(s.tokens[otro]) && ahora - s.visto[otro] < DESCONECTADO_MS,
  };
}

export function leerSala(codigo: string, token: string, desde = 0, ahora = Date.now()): VistaDeSala {
  const s = sala(codigo);
  const j = jugadorDe(s, token);
  s.visto[j] = ahora;
  s.tocada = ahora;
  return vista(s, j, desde, ahora);
}

/**
 * Aplica una acción del jugador dueño del token. La acción llega «desde su lado» (él es el 0 en su
 * vista): se reescribe con su número real. `reclamar` = rendir al rival desconectado.
 */
export function actuarEnSala(
  codigo: string,
  token: string,
  accion: Accion | { tipo: "reclamar" },
  desde = 0,
  ahora = Date.now(),
): VistaDeSala & { error?: string } {
  const s = sala(codigo);
  const j = jugadorDe(s, token);
  s.visto[j] = ahora;
  if (!s.estado) {
    throw new ErrorDeSala("sin_rival", 409, "Todavía no entra tu rival.");
  }
  const otro: JugadorId = j === 0 ? 1 : 0;
  let real: Accion;
  if (accion.tipo === "reclamar") {
    if (ahora - s.visto[otro] < DESCONECTADO_MS) {
      throw new ErrorDeSala("rival_conectado", 409, "Tu rival sigue conectado.");
    }
    real = { tipo: "rendirse", jugador: otro };
  } else {
    real = { ...accion, jugador: j } as Accion;
  }
  const r = aplicarAccion(s.estado, real);
  if (r.error) {
    return { ...vista(s, j, desde, ahora), error: r.error };
  }
  s.estado = r.estado;
  anotar(s, r.eventos, ahora);
  return vista(s, j, desde, ahora);
}

const TIPOS = new Set(["mulligan", "aceptar_mano", "jugar", "habilidad", "atacar", "pasar", "terminar_turno", "rendirse", "reclamar", "elegir"]);
const uid = (x: unknown) => typeof x === "string" && x.length <= 40;

/** Reconstruye la acción con SOLO los campos que su tipo admite (nada extra llega al motor). */
export function accionValida(cruda: unknown): Accion | { tipo: "reclamar" } | null {
  if (!cruda || typeof cruda !== "object") {
    return null;
  }
  const a = cruda as Record<string, unknown>;
  if (typeof a.tipo !== "string" || !TIPOS.has(a.tipo)) {
    return null;
  }
  switch (a.tipo) {
    case "jugar":
      if (!uid(a.uid) || (a.objetivo !== undefined && !uid(a.objetivo))) {
        return null;
      }
      return { tipo: "jugar", jugador: 0, uid: a.uid as string, objetivo: a.objetivo as string | undefined };
    case "habilidad":
      if (!uid(a.uid) || !Number.isInteger(a.indice) || (a.indice as number) < 0 || (a.indice as number) > 10) {
        return null;
      }
      return { tipo: "habilidad", jugador: 0, uid: a.uid as string, indice: a.indice as number };
    case "atacar":
      if (!uid(a.uid) || (a.objetivo !== undefined && !uid(a.objetivo))) {
        return null;
      }
      return a.objetivo === undefined
        ? { tipo: "atacar", jugador: 0, uid: a.uid as string }
        : { tipo: "atacar", jugador: 0, uid: a.uid as string, objetivo: a.objetivo as string };
    case "elegir": {
      const lista = (x: unknown) => Array.isArray(x) && x.length <= 40 && x.every(uid);
      if (!Number.isInteger(a.id) || !lista(a.uids) || (a.fondo !== undefined && !lista(a.fondo))) {
        return null;
      }
      return {
        tipo: "elegir",
        jugador: 0,
        id: a.id as number,
        uids: [...(a.uids as string[])],
        ...(a.fondo === undefined ? {} : { fondo: [...(a.fondo as string[])] }),
      };
    }
    case "reclamar":
      return { tipo: "reclamar" };
    default:
      return { tipo: a.tipo as "mulligan" | "aceptar_mano" | "pasar" | "terminar_turno" | "rendirse", jugador: 0 };
  }
}

/** Solo para pruebas. */
export function __vaciarSalas() {
  almacen.salas.clear();
}
