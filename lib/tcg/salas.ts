// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/**
 * Salas de partidas online (PvP) — solo servidor.
 *
 * El servidor es la autoridad: guarda la partida REAL, aplica cada acción con el motor puro y a
 * cada jugador le manda solo su vista (`vistaDe`: rotada si es el 1, sin la mano del rival ni el
 * orden de los mazos). Los navegadores preguntan cada segundo (`leerSala` con `desde`): nada de
 * WebSockets, que la VPS (nginx + `node server.js`) y cualquier proxy sirven sin configurar nada.
 *
 * Las salas vivas están en memoria (`globalThis`: producción es UN proceso Node en la VPS) y cada cambio se
 * copia a la tabla `tcg_sala` (`app/game/_servidor/salas-guardadas.ts`): cada fusión a `main` despliega y
 * reinicia el proceso, y eso cortaba todas las partidas (auditoría 2026-12-24). Este módulo sigue siendo
 * síncrono y sin base de datos: solo sabe volcarse (`exportarSala`) y rehacerse (`importarSala`).
 * Una sala se borra a las 2 h sin movimiento y hay un tope de salas vivas para que nadie llene la memoria.
 *
 * Reloj: sin él, un rival conectado pero quieto bloqueaba la partida sin límite. No hay temporizadores: el
 * tiempo se comprueba cada vez que alguno de los dos pregunta (`vencerReloj`), que es cada segundo.
 */
import { createHash, randomBytes, randomInt, timingSafeEqual } from "node:crypto";

import { aplicarAccion, crearPartida, eleccionActual, hayElecciones, respuestaPorDefecto } from "./motor";
import type { Accion, DefCarta, Estado, Evento, JugadorId } from "./tipos";
import { eventosDe, vistaDe } from "./vista";

export const SALAS_MAXIMAS = 300;
export const SALA_INACTIVA_MS = 2 * 60 * 60 * 1000;
/** Sin preguntar en este tiempo, el rival se da por desconectado y se puede reclamar la victoria. */
export const DESCONECTADO_MS = 45_000;
const EVENTOS_GUARDADOS = 300;
/**
 * Tiempos de cada decisión. `gracia` cubre el viaje por la red: quien juega en el último segundo no pierde la
 * jugada. `minimoTurno` es lo que queda al volver a tu turno tras una respuesta larga del rival.
 */
export const TIEMPOS = { turno: 90_000, respuesta: 30_000, mulligan: 60_000, minimoTurno: 15_000, gracia: 1_500 };
/** Veces seguidas que se puede dejar pasar el tiempo; en la última se pierde la partida. */
export const FALTAS_MAXIMAS = 3;
/** Versión de lo que se guarda en la base: si cambia la forma de `Sala`, súbela y las salas viejas se descartan. */
const FORMATO = 1;

/** `insignia`: código de la carta insignia del mazo de Facción (requisito «Insignia»). */
export type MazoDeSala = { defs: DefCarta[]; codigos: string[]; insignia?: string };

type Reloj = { clave: string; vence: number };

type Sala = {
  codigo: string;
  /** sha256 de cada token (como `token_correo`): la sala se guarda en la base y en sus respaldos. */
  tokens: [string, string | null];
  /** Mazo de quien creó la sala; se suelta al empezar (la partida ya lleva sus cartas). */
  mazo: MazoDeSala | null;
  estado: Estado | null;
  version: number;
  eventos: { version: number; ev: Evento }[];
  /** Por jugador: carta que ya vio → versión en la que apareció. Así cada definición viaja una sola vez. */
  conocidas: [Record<string, number>, Record<string, number>];
  /** Veces seguidas que a cada uno se le acabó el tiempo. */
  faltas: [number, number];
  reloj: Reloj | null;
  /** Lo que quedaba del turno cuando el rival tuvo que responder. */
  turnoEnPausa: { clave: string; ms: number } | null;
  visto: [number, number];
  tocada: number;
  /** Última versión copiada a la base (0 = nunca). */
  guardada: number;
};

type Almacen = { salas: Map<string, Sala> };

const almacen: Almacen = ((globalThis as unknown as { __vtdSalas?: Almacen }).__vtdSalas ??= { salas: new Map() });

const LETRAS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

/** `randomInt` reparte sin sesgo (un byte % 31 favorecería las primeras letras). */
function codigoNuevo(): string {
  return Array.from({ length: 6 }, () => LETRAS[randomInt(LETRAS.length)]).join("");
}

const tokenNuevo = () => randomBytes(24).toString("base64url");

const huella = (token: string) => createHash("sha256").update(token).digest("base64url");

function mismoToken(guardado: string | null, token: string): boolean {
  return guardado !== null && timingSafeEqual(Buffer.from(guardado), Buffer.from(huella(token)));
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
    tokens: [huella(token), null],
    mazo,
    estado: null,
    version: 1,
    eventos: [],
    conocidas: [{}, {}],
    faltas: [0, 0],
    reloj: null,
    turnoEnPausa: null,
    visto: [ahora, 0],
    tocada: ahora,
    guardada: 0,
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
  if (s.estado) {
    for (const j of [0, 1] as const) {
      for (const codigo of Object.keys(vistaDe(s.estado, j).defs)) {
        s.conocidas[j][codigo] ??= s.version;
      }
    }
  }
  ajustarReloj(s, ahora);
}

// --- reloj --------------------------------------------------------------------------------

/** Quién tiene que decidir algo ahora (en el mulligan pueden ser los dos). */
function deciden(e: Estado | null): JugadorId[] {
  if (!e || e.fase === "fin") {
    return [];
  }
  if (e.fase === "mulligan") {
    return ([0, 1] as const).filter((j) => !e.jugadores[j].manoAceptada);
  }
  if (hayElecciones(e)) {
    return [(e.elecciones as NonNullable<Estado["elecciones"]>)[0].jugador];
  }
  return [e.pendiente?.tipo === "respuesta" ? e.pendiente.defensor : e.activo];
}

/** Pone en marcha el reloj de lo que toca decidir; si toca lo mismo que antes, lo deja correr. */
function ajustarReloj(s: Sala, ahora: number) {
  const e = s.estado;
  const [quien] = deciden(e);
  if (!e || quien === undefined) {
    s.reloj = null;
    return;
  }
  // Lo que elige el jugador activo en su turno gasta de su propio turno; responder al rival tiene el suyo.
  const deTurno = e.fase === "juego" && quien === e.activo;
  const respuesta = hayElecciones(e) ? e.elecciones?.[0].id : e.pendiente?.tipo === "respuesta" ? e.pendiente.atacante : "";
  const clave = e.fase === "mulligan" ? "mulligan" : deTurno ? `turno-${e.turno}` : `respuesta-${e.turno}-${respuesta}`;
  if (s.reloj?.clave === clave) {
    return;
  }
  if (s.reloj?.clave.startsWith("turno-")) {
    s.turnoEnPausa = { clave: s.reloj.clave, ms: s.reloj.vence - ahora };
  }
  const ms = !deTurno
    ? e.fase === "mulligan"
      ? TIEMPOS.mulligan
      : TIEMPOS.respuesta
    : s.turnoEnPausa?.clave === clave
      ? Math.max(s.turnoEnPausa.ms, TIEMPOS.minimoTurno)
      : TIEMPOS.turno;
  s.reloj = { clave, vence: ahora + ms };
}

/** Termina la partida en contra de `j` con un motivo propio (la acción del motor es la de rendirse). */
function perder(s: Sala, j: JugadorId, motivo: string, ahora: number) {
  if (!s.estado) {
    return;
  }
  const r = aplicarAccion(s.estado, { tipo: "rendirse", jugador: j });
  s.estado = { ...r.estado, motivoFin: motivo };
  anotar(
    s,
    r.eventos.map((ev) => (ev.tipo === "fin" ? { ...ev, motivo } : ev)),
    ahora,
  );
}

/** Lo que se juega por quien dejó pasar su tiempo: lo mínimo para que la partida siga. */
function jugadaPorTiempo(e: Estado, j: JugadorId): Accion | null {
  if (e.fase === "mulligan") {
    return { tipo: "aceptar_mano", jugador: j };
  }
  if (hayElecciones(e)) {
    return eleccionActual(e) ? respuestaPorDefecto(e) : null;
  }
  return { tipo: e.pendiente?.tipo === "respuesta" ? "pasar" : "terminar_turno", jugador: j };
}

function vencerReloj(s: Sala, ahora: number) {
  if (!s.estado || !s.reloj || ahora <= s.reloj.vence + TIEMPOS.gracia) {
    return;
  }
  s.reloj = null;
  for (const j of deciden(s.estado)) {
    s.faltas[j] += 1;
    if (s.faltas[j] >= FALTAS_MAXIMAS) {
      perder(s, j, `Tiempo agotado: {J${j}}.`, ahora);
      return;
    }
    const eventos: Evento[] = [{ tipo: "aviso", jugador: j, texto: "Se acabó el tiempo" }];
    // Terminar el turno puede dejar elecciones suyas (descartar por el tope de mano): también se resuelven.
    let estado: Estado = s.estado;
    for (let i = 0; i < 60 && deciden(estado).includes(j); i++) {
      const accion = jugadaPorTiempo(estado, j);
      const r = accion ? aplicarAccion(estado, accion) : null;
      if (!r || r.error) {
        break;
      }
      estado = r.estado;
      eventos.push(...r.eventos);
    }
    s.estado = estado;
    anotar(s, eventos, ahora);
  }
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
  const suyo = s.mazo;
  if (s.tokens[1] || !suyo) {
    throw new ErrorDeSala("sala_llena", 409, "Esa sala ya tiene dos jugadores.");
  }
  const token = tokenNuevo();
  const defs = new Map<string, DefCarta>();
  for (const d of [...suyo.defs, ...mazo.defs]) {
    defs.set(d.codigo, d);
  }
  let r;
  try {
    r = crearPartida({
      defs: [...defs.values()],
      mazos: [suyo.codigos, mazo.codigos],
      insignias: [suyo.insignia, mazo.insignia],
      semilla,
      primero: (semilla & 1) as JugadorId,
    });
  } catch (error) {
    throw new ErrorDeSala("mazo_invalido", 400, (error as Error).message);
  }
  s.tokens[1] = huella(token);
  s.mazo = null;
  s.estado = r.estado;
  s.visto[1] = ahora;
  anotar(s, r.eventos, ahora);
  return { codigo: s.codigo, token };
}

export type VistaDeSala = {
  codigo: string;
  version: number;
  /** Quien pregunta ya tiene esta versión: `estado` no viaja (antes se mandaban 42 KB por segundo). */
  sinCambios?: true;
  /**
   * null mientras se espera al segundo jugador. `defs` trae solo las cartas aparecidas después de `desde`:
   * el cliente las suma a las que ya tenía.
   */
  estado?: Estado | null;
  eventos: Evento[];
  rivalConectado: boolean;
  rivalUnido: boolean;
  /** Tiempo para decidir: `mio` = le toca a quien pregunta. null sin partida en curso. */
  reloj: { mio: boolean; restanteMs: number } | null;
};

function vista(s: Sala, j: JugadorId, desde: number, ahora: number): VistaDeSala {
  const otro: JugadorId = j === 0 ? 1 : 0;
  const comun = {
    codigo: s.codigo,
    version: s.version,
    rivalUnido: Boolean(s.tokens[otro]),
    rivalConectado: Boolean(s.tokens[otro]) && ahora - s.visto[otro] < DESCONECTADO_MS,
    reloj: s.reloj ? { mio: deciden(s.estado).includes(j), restanteMs: Math.max(0, s.reloj.vence - ahora) } : null,
  };
  if (!s.estado) {
    return { ...comun, estado: null, eventos: [] };
  }
  if (desde === s.version) {
    return { ...comun, sinCambios: true, eventos: [] };
  }
  const nuevos = desde > 0 && desde >= (s.eventos[0]?.version ?? 0) - 1 ? s.eventos.filter((x) => x.version > desde) : [];
  const estado = vistaDe(s.estado, j);
  // Con la definición tapada incluida: sale de `vistaDe`, no de la partida.
  const defs = { ...s.estado.defs, ...estado.defs };
  estado.defs = Object.fromEntries(
    Object.entries(s.conocidas[j])
      .filter(([codigo, version]) => version > desde && defs[codigo])
      .map(([codigo]) => [codigo, defs[codigo]]),
  );
  return {
    ...comun,
    estado,
    eventos: eventosDe(
      nuevos.map((x) => x.ev),
      j,
    ),
  };
}

export function leerSala(codigo: string, token: string, desde = 0, ahora = Date.now()): VistaDeSala {
  const s = sala(codigo);
  const j = jugadorDe(s, token);
  s.visto[j] = ahora;
  s.tocada = ahora;
  vencerReloj(s, ahora);
  return vista(s, j, desde, ahora);
}

/**
 * Salir de la sala: en partida es rendirse (el rival gana en el acto, sin esperar a que se le dé por
 * desconectado); si aún no entró nadie, la sala se cierra; terminada, no hace nada.
 */
export function salirDeSala(codigo: string, token: string, ahora = Date.now()): "cerrada" | "rendido" | "terminada" {
  const s = sala(codigo);
  const j = jugadorDe(s, token);
  if (!s.estado) {
    almacen.salas.delete(s.codigo);
    return "cerrada";
  }
  if (s.estado.fase === "fin") {
    return "terminada";
  }
  perder(s, j, `Abandono: {J${j}}.`, ahora);
  return "rendido";
}

// --- volcado a la base ----------------------------------------------------------------------

export const haySala = (codigo: string) => almacen.salas.has(normalizarCodigo(codigo));

/** La sala como texto para guardarla, o `null` si no existe o lo guardado ya está al día. */
export function exportarSala(codigo: string): { codigo: string; version: number; datos: string } | null {
  const s = almacen.salas.get(normalizarCodigo(codigo));
  if (!s || s.guardada === s.version) {
    return null;
  }
  const { mazo, tokens, estado, version, eventos, conocidas, faltas } = s;
  return {
    codigo: s.codigo,
    version,
    datos: JSON.stringify({ formato: FORMATO, codigo: s.codigo, mazo, tokens, estado, version, eventos, conocidas, faltas }),
  };
}

export function marcarGuardada(codigo: string, version: number) {
  const s = almacen.salas.get(normalizarCodigo(codigo));
  if (s) {
    s.guardada = Math.max(s.guardada, version);
  }
}

/**
 * Vuelve a poner en memoria una sala guardada. Los dos cuentan como recién vistos y el reloj empieza de cero:
 * el rato que el servidor estuvo caído no se le cobra a nadie. `false` si no se pudo leer.
 */
export function importarSala(datos: string, ahora = Date.now()): boolean {
  let g: (Omit<Sala, "reloj" | "turnoEnPausa" | "visto" | "tocada" | "guardada"> & { formato?: number }) | null;
  try {
    g = JSON.parse(datos);
  } catch {
    return false;
  }
  if (g?.formato !== FORMATO) {
    return false;
  }
  // Dos peticiones a la vez tras un reinicio: la primera ya la rehízo (y quizá ya jugó).
  if (almacen.salas.has(g.codigo)) {
    return true;
  }
  const { codigo, tokens, mazo, estado, version, eventos, conocidas, faltas } = g;
  const s: Sala = {
    codigo,
    tokens,
    mazo,
    estado,
    version,
    eventos,
    conocidas,
    faltas,
    reloj: null,
    turnoEnPausa: null,
    visto: [ahora, tokens[1] ? ahora : 0],
    tocada: ahora,
    guardada: version,
  };
  ajustarReloj(s, ahora);
  almacen.salas.set(codigo, s);
  return true;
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
  vencerReloj(s, ahora);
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
  s.faltas[j] = 0;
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
