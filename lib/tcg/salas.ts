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

import { actuacionVacia, contar, type Actuacion } from "./conteo";
import { PV_DEL_JEFE, type Jefe } from "./jefe";
import { decidirConNivel, PIENSA_EN_SERVIDOR_MS, type NivelIa } from "./niveles-ia";
import type { Logro } from "./misiones";
import { aplicarAccion, crearPartida, eleccionActual, hayElecciones, respuestaPorDefecto } from "./motor";
import { REGLAS_RAPIDAS } from "./reglas";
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
/** Duelo Aleatorio: lo que se busca a una persona antes de sentar a la IA. */
export const ESPERA_RIVAL_MS = 20_000;
/** Quien busca y no pregunta en este tiempo ya cerró la página: no se empareja a nadie con una sala vacía. */
const BUSCANDO_VIVO_MS = 5_000;
/** Pausa entre jugadas de la IA, para que se vea qué hace. */
export const PAUSA_IA_MS = 700;
/** Veces seguidas que se puede dejar pasar el tiempo; en la última se pierde la partida. */
export const FALTAS_MAXIMAS = 3;
/**
 * Una partida que acaba porque el rival abandona solo da sobre desde este turno: si no, bastaría con un
 * cómplice que se rindiera al empezar.
 */
export const TURNOS_PARA_PREMIO = 8;
/** Versión de lo que se guarda en la base: si cambia la forma de `Sala`, súbela y las salas viejas se descartan. */
const FORMATO = 1;

/** `insignia`: código de la carta insignia del mazo de Facción (requisito «Insignia»). `mejoradas`: códigos de las que mejoró quien lo juega. `reverso`: el cosmético con que lo ve su rival. */
export type MazoDeSala = { defs: DefCarta[]; codigos: string[]; insignia?: string; mejoradas?: string[]; reverso?: string };

type Reloj = { clave: string; vence: number };

type Sala = {
  codigo: string;
  /** sha256 de cada token (como `token_correo`): la sala se guarda en la base y en sus respaldos. */
  tokens: [string, string | null];
  /** Mazo de quien creó la sala; se suelta al empezar (la partida ya lleva sus cartas). */
  mazo: MazoDeSala | null;
  /** El reverso de las cartas de cada uno (`null` = el de siempre). */
  reversos: [string | null, string | null];
  estado: Estado | null;
  version: number;
  eventos: { version: number; ev: Evento }[];
  /** Por jugador: carta que ya vio → versión en la que apareció. Así cada definición viaja una sola vez. */
  conocidas: [Record<string, number>, Record<string, number>];
  /** Veces seguidas que a cada uno se le acabó el tiempo. */
  faltas: [number, number];
  reloj: Reloj | null;
  /** Sala del Duelo Aleatorio: no se comparte su código, la empareja `buscarDuelo`. */
  azar: boolean;
  /** El jugador 1 es la IA. Juega en el servidor: en el navegador, ganarle se podría falsificar. */
  ia: boolean;
  /** Partida elegida contra la IA, y a qué nivel (`null` = la IA llegó porque no había nadie). No tiene reloj: nadie espera. */
  practica: NivelIa | null;
  /** Contra el jefe de la semana. */
  jefe: Jefe | null;
  /** Duelo de una serie de draft: el día de ese draft. */
  draft: string | null;
  /** Duelo de la Copa: cómo se llama cada uno, para que el otro sepa contra quién juega. */
  nombres: [string, string] | null;
  /** Cuenta del juego de cada uno (`null` = invitado): nadie se empareja consigo mismo. */
  cuentas: [string | null, string | null];
  /** Hash de la red de cada uno en el Duelo Aleatorio (`null` = no se sabe). */
  redes: [string | null, string | null];
  /** Terminó por rendición, tiempo o abandono, no jugando. */
  abandono: boolean;
  /** Qué pasó con el sobre de quien ganó (`null` = aún no se le da, o no le toca). */
  premio: "dado" | "tope" | null;
  /** Con las reglas de partida rápida. */
  rapida: boolean;
  /** Nombre y slug de quien reta por enlace (`null` = invitado). */
  retador: Retador | null;
  /** Lo que lleva hecho cada uno, para sus misiones y su perfil. */
  actuaciones: [Actuacion, Actuacion];
  /** Lo que cada uno consiguió con esta partida; `null` = la partida aún no se anotó. */
  logros: [Logro[], Logro[]] | null;
  creada: number;
  /** Cuándo cambió la partida por última vez (el ritmo de la IA). */
  movida: number;
  /** Lo que quedaba del turno cuando el rival tuvo que responder. */
  turnoEnPausa: { clave: string; ms: number } | null;
  visto: [number, number];
  tocada: number;
  /** Última versión copiada a la base (0 = nunca). */
  guardada: number;
};

export type Retador = { nombre: string; slug: string };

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

type Entrada = { codigo: string; token: string };

export function crearSala(
  mazo: MazoDeSala,
  ahora = Date.now(),
  {
    azar = false,
    cuenta = null,
    red = null,
    rapida = false,
    retador = null,
  }: { azar?: boolean; cuenta?: string | null; red?: string | null; rapida?: boolean; retador?: Retador | null } = {},
): Entrada {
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
    reversos: [mazo.reverso ?? null, null],
    estado: null,
    version: 1,
    eventos: [],
    conocidas: [{}, {}],
    faltas: [0, 0],
    azar,
    ia: false,
    practica: null,
    jefe: null,
    draft: null,
    nombres: null,
    cuentas: [cuenta, null],
    redes: [red, null],
    abandono: false,
    premio: null,
    rapida,
    retador,
    actuaciones: [actuacionVacia(), actuacionVacia()],
    logros: null,
    creada: ahora,
    movida: ahora,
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

const NO_EXISTE = "No existe una sala con ese código (o ya cerró).";

function sala(codigo: string): Sala {
  const s = almacen.salas.get(normalizarCodigo(codigo));
  if (!s) {
    throw new ErrorDeSala("sala_no_encontrada", 404, NO_EXISTE);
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
  s.movida = ahora;
  if (s.estado) {
    contar(s.actuaciones, s.estado, eventos);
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
  // La IA no tiene reloj: juega cuando el rival pregunta, y si él se fue un rato no es culpa de ella.
  if (!e || quien === undefined || s.practica || (s.ia && quien === 1)) {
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
  s.abandono = true;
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
): Entrada {
  const s = sala(codigo);
  // Con el código de la suya, quien busca podría sentar a un amigo que se deje ganar y cobrar el sobre.
  if (s.azar) {
    throw new ErrorDeSala("sala_no_encontrada", 404, NO_EXISTE);
  }
  return sentar(s, mazo, ahora, semilla);
}

function sentar(s: Sala, mazo: MazoDeSala, ahora: number, semilla: number): Entrada {
  if (s.tokens[1] || !s.mazo) {
    throw new ErrorDeSala("sala_llena", 409, "Esa sala ya tiene dos jugadores.");
  }
  return { codigo: s.codigo, token: empezar(s, s.mazo, mazo, semilla, ahora) };
}

/** Sienta al segundo jugador y reparte. Devuelve su token (el de la IA no lo usa nadie). */
function empezar(s: Sala, suyo: MazoDeSala, mazo: MazoDeSala, semilla: number, ahora: number): string {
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
      mejoradas: [suyo.mejoradas, mazo.mejoradas],
      semilla,
      primero: (semilla & 1) as JugadorId,
      ...(s.rapida ? { reglas: REGLAS_RAPIDAS } : s.jefe ? { reglas: { pvJefe: PV_DEL_JEFE } } : {}),
    });
  } catch (error) {
    throw new ErrorDeSala("mazo_invalido", 400, (error as Error).message);
  }
  s.tokens[1] = huella(token);
  s.mazo = null;
  s.reversos[1] = mazo.reverso ?? null;
  s.estado = r.estado;
  s.visto[1] = ahora;
  anotar(s, r.eventos, ahora);
  return token;
}

// --- reto por enlace -------------------------------------------------------------------------

/** `presente`: tiene la partida abierta. Con el reto aceptado y él fuera, perdería por tiempo sin enterarse. */
export type Reto = { codigo: string; retador: Retador | null; reverso: string | null; rapida: boolean; presente: boolean };

/** Lo que ve quien abre el enlace de un reto, o `null` si ya se jugó, se canceló o nunca existió. */
export function retoDe(codigo: string, ahora = Date.now()): Reto | null {
  const s = almacen.salas.get(normalizarCodigo(codigo));
  return s && !s.azar && !s.tokens[1] ? { codigo: s.codigo, retador: s.retador, reverso: s.reversos[0], rapida: s.rapida, presente: conectado(s, 0, ahora) } : null;
}

// --- Duelo Aleatorio ------------------------------------------------------------------------

/** Con qué se reconoce a alguien para no emparejarlo de más: su cuenta y su red, las que haya. */
export const identidadesDe = (cuenta: string | null, red: string | null) => [...(cuenta ? [`cuenta:${cuenta}`] : []), ...(red ? [`red:${red}`] : [])];

/**
 * Empareja con quien lleve más tiempo buscando o abre una sala para esperar. Es síncrono a propósito: con el
 * mazo ya listo, dos personas que buscan a la vez no se pueden cruzar sin verse.
 *
 * Ganar da sobres, así que no se encuentran dos de la misma red (una persona con dos pantallas) ni quienes ya se
 * cruzaron bastante hoy (`vetados`, de `tcg-cruces.mjs`). No se acusa a nadie ni se quitan premios: les toca otro
 * rival o la IA. Para jugar entre amigos están las salas, que no dan sobres.
 */
export function buscarDuelo(
  mazo: MazoDeSala,
  cuenta: string | null = null,
  ahora = Date.now(),
  { red = null, vetados = [] }: { red?: string | null; vetados?: string[] } = {},
): Entrada {
  const evitar = new Set([...identidadesDe(cuenta, red), ...vetados]);
  for (const s of almacen.salas.values()) {
    const libre = s.azar && !s.estado && ahora - s.visto[0] < BUSCANDO_VIVO_MS;
    if (libre && !identidadesDe(s.cuentas[0], s.redes[0]).some((i) => evitar.has(i))) {
      const entrada = sentar(s, mazo, ahora, Math.floor(Math.random() * 2 ** 31));
      s.cuentas[1] = cuenta;
      s.redes[1] = red;
      return entrada;
    }
  }
  return crearSala(mazo, ahora, { azar: true, cuenta, red });
}

/** Los dos que se encontraron en esa sala, para anotar el cruce; `null` si todavía no hay rival. */
export function identidadesDelCruce(codigo: string): { duelo: string; identidades: [string[], string[]] } | null {
  const s = almacen.salas.get(normalizarCodigo(codigo));
  if (!s?.azar || !s.tokens[1] || s.ia) {
    return null;
  }
  return { duelo: s.tokens[0], identidades: [identidadesDe(s.cuentas[0], s.redes[0]), identidadesDe(s.cuentas[1], s.redes[1])] };
}

/** ¿Lleva ya demasiado buscando? Entonces la ruta prepara un mazo y llama a `sentarIa`. */
export function esperaIa(codigo: string, ahora = Date.now()): boolean {
  const s = sala(codigo);
  return s.azar && !s.estado && ahora - s.creada >= ESPERA_RIVAL_MS;
}

/** Sienta a la IA. Si mientras se preparaba su mazo llegó una persona, no hace nada. */
export function sentarIa(codigo: string, mazo: MazoDeSala, ahora = Date.now(), semilla = Math.floor(Math.random() * 2 ** 31)) {
  const s = sala(codigo);
  if (s.estado || !s.mazo) {
    return;
  }
  s.ia = true;
  try {
    empezar(s, s.mazo, mazo, semilla, ahora);
  } catch (error) {
    s.ia = false;
    throw error;
  }
  // Decide su mano ya: así el reloj de la mano inicial es solo del jugador.
  for (let i = 0; i < 10 && iaConMano(s); i++) {
    jugarIa(s, ahora);
  }
}

/** Una partida elegida contra la IA. Cuenta y premia como un Duelo Aleatorio, así que tampoco se entra con su código. */
export function crearDueloIa(
  mazo: MazoDeSala,
  mazoIa: MazoDeSala,
  { cuenta, nivel, rapida = false, jefe = null, draft = null }: { cuenta: string; nivel: NivelIa; rapida?: boolean; jefe?: Jefe | null; draft?: string | null },
  ahora = Date.now(),
  semilla?: number,
): Entrada {
  const entrada = crearSala(mazo, ahora, { azar: true, cuenta, rapida });
  Object.assign(sala(entrada.codigo), { practica: nivel, jefe, draft });
  sentarIa(entrada.codigo, mazoIa, ahora, semilla);
  return entrada;
}

// --- duelos de la Copa --------------------------------------------------------------------------

/** Lo que tiene cada uno para abrir su duelo antes de que el rival pueda reclamarlo. */
const PRESENTARSE_MS = 120_000;

/**
 * Los dos ya están decididos y sus mazos, en el servidor: nadie tiene que crear la sala ni pasar un código. Cada uno pide su
 * sitio con `tokenDeCuenta`. `cuentas[1]` nula = la IA.
 */
export function crearDueloDeCopa(mazos: [MazoDeSala, MazoDeSala], cuentas: [string, string | null], nombres: [string, string], ahora = Date.now()): string {
  const { codigo } = crearSala(mazos[0], ahora, { azar: true, cuenta: cuentas[0], rapida: true });
  const s = sala(codigo);
  s.nombres = nombres;
  if (cuentas[1] === null) {
    sentarIa(codigo, mazos[1], ahora);
  } else {
    sentar(s, mazos[1], ahora, Math.floor(Math.random() * 2 ** 31));
    s.cuentas[1] = cuentas[1];
  }
  const margen = ahora + PRESENTARSE_MS - DESCONECTADO_MS;
  s.visto = [margen, margen];
  return codigo;
}

/** Un token nuevo para quien ya tiene sitio en ese duelo; el que tuviera deja de valer. `null` si no es suyo o ya terminó. */
export function tokenDeCuenta(codigo: string, cuenta: string): string | null {
  const s = almacen.salas.get(normalizarCodigo(codigo));
  const j = s?.cuentas.indexOf(cuenta) ?? -1;
  if (!s?.estado || s.estado.fase === "fin" || (j !== 0 && j !== 1)) {
    return null;
  }
  const token = tokenNuevo();
  s.tokens[j] = huella(token);
  s.guardada = Math.min(s.guardada, s.version - 1);
  return token;
}

export type Marcha = { terminada: boolean; ganador: JugadorId | null; pv: [number, number] };

/** Hace correr el reloj de un duelo aunque ninguno de los dos esté mirando, y dice cómo va. `null` = ya no existe. */
export function atenderSala(codigo: string, ahora = Date.now()): Marcha | null {
  const s = almacen.salas.get(normalizarCodigo(codigo));
  if (!s?.estado) {
    return null;
  }
  vencerReloj(s, ahora);
  if (ahora - s.movida >= PAUSA_IA_MS) {
    jugarIa(s, ahora);
  }
  const { fase, ganador, jugadores } = s.estado;
  return { terminada: fase === "fin", ganador, pv: [jugadores[0].pv, jugadores[1].pv] };
}

/** Se acabó el tiempo de la ronda: gana quien tenga más PV y, a igualdad, más VTubers en la mesa. */
export function zanjarSala(codigo: string, ahora = Date.now()) {
  const s = sala(codigo);
  if (s.estado && s.estado.fase !== "fin") {
    const vale = ([0, 1] as const).map((j) => (s.estado as Estado).jugadores[j]).map((x) => x.pv * 100 + x.mesa.length);
    perder(s, vale[0] >= vale[1] ? 1 : 0, "Se acabó el tiempo de la ronda.", ahora);
  }
}

/** ¿Le falta a la IA decidir si se queda su mano inicial? */
const iaConMano = (s: Sala) => s.estado?.fase === "mulligan" && deciden(s.estado).includes(1);

/** Una jugada de la IA, si le toca. */
function jugarIa(s: Sala, ahora: number) {
  if (!s.ia || !s.estado || !deciden(s.estado).includes(1)) {
    return;
  }
  const pensada = decidirConNivel(s.estado, 1, s.practica ?? "normal", undefined, PIENSA_EN_SERVIDOR_MS);
  let r = pensada && aplicarAccion(s.estado, pensada);
  if (!r || r.error) {
    // No debería pasar; si pasa, juega lo mínimo en vez de dejar la partida parada.
    const minima = jugadaPorTiempo(s.estado, 1);
    r = minima && aplicarAccion(s.estado, minima);
  }
  if (r && !r.error) {
    s.estado = r.estado;
    anotar(s, r.eventos, ahora);
  }
}

// --- premio del Duelo Aleatorio -----------------------------------------------------------------

/**
 * Qué le toca a quien ganó: `dado` su sobre, `pendiente` de darse, `tope` diario alcanzado, `corta` si el rival
 * abandonó demasiado pronto, `facil` si fue contra la IA fácil, `invitado` si no tiene cuenta donde guardarlo.
 */
export type Premio = "dado" | "pendiente" | "tope" | "corta" | "facil" | "invitado";

function premioDe(s: Sala): Premio | null {
  const e = s.estado;
  if (!s.azar || e?.fase !== "fin" || e.ganador === null || (s.ia && e.ganador === 1)) {
    return null;
  }
  if (s.abandono && e.turno < TURNOS_PARA_PREMIO) {
    return "corta";
  }
  if (s.practica === "facil") {
    return "facil";
  }
  return s.cuentas[e.ganador] ? (s.premio ?? "pendiente") : "invitado";
}

/** El sobre que falta darle a quien ganó. `origen` identifica el duelo: el código de la sala se puede repetir. */
export function premioPorDar(codigo: string): { cuenta: string; origen: string } | null {
  const s = almacen.salas.get(normalizarCodigo(codigo));
  if (!s || premioDe(s) !== "pendiente") {
    return null;
  }
  return { cuenta: s.cuentas[s.estado?.ganador as JugadorId] as string, origen: `duelo:${s.tokens[0]}` };
}

export function premioDeSala(codigo: string): Premio | undefined {
  const s = almacen.salas.get(normalizarCodigo(codigo));
  return (s && premioDe(s)) ?? undefined;
}

export function fijarPremio(codigo: string, premio: "dado" | "tope") {
  const s = almacen.salas.get(normalizarCodigo(codigo));
  if (s) {
    s.premio = premio;
    // La partida no cambió de versión, pero esto también hay que copiarlo a la base.
    s.guardada = Math.min(s.guardada, s.version - 1);
  }
}

// --- registro de la partida ---------------------------------------------------------------------

/** Contra quién fue, como se guarda: 0 una persona; la IA normal, la fácil o la difícil. */
export type Rival = 0 | 1 | 2 | 3;
const RIVAL_IA: Record<NivelIa, Rival> = { normal: 1, facil: 2, dificil: 3 };

export type PartidaDeSala = {
  jugador: JugadorId;
  cuenta: string;
  duelo: string;
  resultado: "victoria" | "derrota" | "empate";
  ia: Rival;
  turnos: number;
  /** El jefe de la semana, si era contra él. */
  jefe?: Jefe;
  /** El día del draft, si era de una serie. */
  draft?: string;
} & Actuacion;

/**
 * Un duelo que acabó por abandono en los primeros turnos no cuenta para nadie, igual que no da sobre: si no,
 * rendirse sería la forma rápida de cumplir misiones.
 */
const cuentaLaPartida = (s: Sala) => s.azar && s.estado?.fase === "fin" && !(s.abandono && s.estado.turno < TURNOS_PARA_PREMIO);

/** Con qué se identifica el duelo de una sala en lo que se anota: su código se puede repetir. */
export const dueloDeSala = (codigo: string) => sala(codigo).tokens[0];

/** Lo que falta anotar de un Duelo Aleatorio terminado, por cada jugador con cuenta. */
export function partidasPorAnotar(codigo: string): PartidaDeSala[] {
  const s = almacen.salas.get(normalizarCodigo(codigo));
  const e = s?.estado;
  if (!s || !e || s.logros || !cuentaLaPartida(s)) {
    return [];
  }
  return ([0, 1] as const).flatMap((jugador) => {
    const cuenta = s.cuentas[jugador];
    const resultado = e.ganador === null ? "empate" : e.ganador === jugador ? "victoria" : "derrota";
    return cuenta ? [{ jugador, cuenta, duelo: s.tokens[0], resultado, ia: s.ia ? RIVAL_IA[s.practica ?? "normal"] : 0, turnos: e.turno, ...(s.jefe ? { jefe: s.jefe } : {}), ...(s.draft ? { draft: s.draft } : {}), ...s.actuaciones[jugador] }] : [];
  });
}

export function fijarLogros(codigo: string, logros: [Logro[], Logro[]]) {
  const s = almacen.salas.get(normalizarCodigo(codigo));
  if (s) {
    s.logros = logros;
    s.guardada = Math.min(s.guardada, s.version - 1);
  }
}

/** `null` = la partida cuenta y aún no se anotó (el cliente vuelve a preguntar); sin valor = no cuenta para él. */
const logrosDe = (s: Sala, j: JugadorId) => (s.cuentas[j] && cuentaLaPartida(s) ? (s.logros?.[j] ?? null) : undefined);

export const logrosDeSala = (codigo: string, token: string) => {
  const s = sala(codigo);
  return logrosDe(s, jugadorDe(s, token));
};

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
  rivalIa: boolean;
  /** Su nombre, si es el jefe de la semana o un rival de la Copa. En los demás duelos no se dice. */
  rival?: string;
  /** El cosmético del reverso de sus cartas, si lleva uno. */
  reversoRival?: string;
  premio?: Premio;
  /** Lo que consiguió con esta partida. `null` = aún no se anota. */
  logros?: Logro[] | null;
  /** Tiempo para decidir: `mio` = le toca a quien pregunta. null sin partida en curso. */
  reloj: { mio: boolean; restanteMs: number } | null;
};

const conectado = (s: Sala, j: JugadorId, ahora: number) =>
  Boolean(s.tokens[j]) && ((s.ia && j === 1) || ahora - s.visto[j] < DESCONECTADO_MS);

function vista(s: Sala, j: JugadorId, desde: number, ahora: number): VistaDeSala {
  const otro: JugadorId = j === 0 ? 1 : 0;
  const premio = premioDe(s);
  const logros = logrosDe(s, j);
  const comun = {
    codigo: s.codigo,
    version: s.version,
    rivalUnido: Boolean(s.tokens[otro]),
    rivalConectado: conectado(s, otro, ahora),
    rivalIa: s.ia && otro === 1,
    ...(s.jefe || s.nombres ? { rival: s.jefe?.nombre ?? s.nombres?.[otro] } : {}),
    ...(s.reversos[otro] ? { reversoRival: s.reversos[otro] } : {}),
    ...(s.estado?.ganador === j && premio ? { premio } : {}),
    ...(logros === undefined ? {} : { logros }),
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
  if (ahora - s.movida >= PAUSA_IA_MS) {
    jugarIa(s, ahora);
  }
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
  const { mazo, reversos, tokens, estado, version, eventos, conocidas, faltas, azar, ia, practica, jefe, draft, nombres, cuentas, redes, abandono, premio, rapida, retador, actuaciones, logros } = s;
  return {
    codigo: s.codigo,
    version,
    datos: JSON.stringify({
      formato: FORMATO,
      codigo: s.codigo,
      mazo,
      reversos,
      tokens,
      estado,
      version,
      eventos,
      conocidas,
      faltas,
      azar,
      ia,
      practica,
      jefe,
      draft,
      nombres,
      cuentas,
      redes,
      abandono,
      premio,
      rapida,
      retador,
      actuaciones,
      logros,
    }),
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
  let g: (Omit<Sala, "reloj" | "turnoEnPausa" | "visto" | "tocada" | "guardada" | "creada" | "movida"> & { formato?: number }) | null;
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
  // Las salas guardadas antes del Duelo Aleatorio y de sus premios no traen estos.
  const { azar = false, ia = false, practica = null, jefe = null, draft = null, nombres = null, cuentas = [null, null], abandono = false, premio = null } = g;
  const { logros = null, rapida = false, retador = null, redes = [null, null], reversos = [null, null] } = g;
  // A una que ya venía a medias le puede faltar lo que se cuenta desde hace poco: eso, desde aquí.
  const actuaciones = [0, 1].map((j) => ({ ...actuacionVacia(), ...g.actuaciones?.[j] })) as [Actuacion, Actuacion];
  const s: Sala = {
    codigo,
    tokens,
    mazo,
    reversos,
    estado,
    version,
    eventos,
    conocidas,
    faltas,
    azar,
    ia,
    practica,
    jefe,
    draft,
    nombres,
    cuentas,
    redes,
    abandono,
    premio,
    rapida,
    retador,
    actuaciones,
    logros,
    creada: ahora,
    movida: ahora,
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
    if (conectado(s, otro, ahora)) {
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
  s.abandono = real.tipo === "rendirse";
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
