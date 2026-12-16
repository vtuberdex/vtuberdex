// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/**
 * Tipos del TCG: definiciones de carta (lo impreso), estado de partida (lo que cambia) y acciones.
 *
 * El estado es un objeto JSON plano (sin clases ni Map) para que el motor sea una función pura
 * `aplicarAccion(estado, accion) → estado` que se pueda clonar, guardar o comparar en un test.
 */

import type { Reglas } from "./reglas";

export type TipoCarta = "vtuber" | "arma" | "escenario" | "hechizo";
export type Rareza = "normal" | "rara" | "epica" | "legendaria";
export type Activador =
  | "al_entrar"
  | "una_vez_por_turno"
  | "continua"
  | "al_hiatus"
  | "inicio_turno";
/** Palabras clave (ver `palabras-clave.ts`, donde está qué hace cada una). */
export type PalabraClave =
  | "debut"
  | "shadowban"
  | "mod_shield"
  | "callout"
  | "hype_train"
  | "raid"
  | "vod"
  | "clipped"
  | "donacion"
  | "resub";
export type JugadorId = 0 | 1;

/** A quién toca un efecto sin objetivo elegido. */
export type Alcance =
  | "propio" // la carta que tiene la habilidad
  | "otro_propio_aleatorio"
  | "propio_aleatorio"
  | "todos_propios"
  | "otros_propios_faccion" // los demás VTubers propios que comparten facción con la fuente
  | "rival_aleatorio"
  | "todos_rivales"
  | "objetivo"; // lo eligió quien jugó la carta

/** Efectos que el motor sabe ejecutar. El texto impreso se genera a partir de esto. */
export type Efecto =
  | { tipo: "robar"; n: number }
  | { tipo: "danar_jugador"; n: number }
  | { tipo: "curar_jugador"; n: number }
  | { tipo: "danar"; n: number; alcance: Alcance }
  | { tipo: "ataque_temporal"; n: number; alcance: Alcance }
  | { tipo: "ataque"; n: number; alcance: Alcance }
  | { tipo: "defensa"; n: number; alcance: Alcance }
  | { tipo: "salud"; n: number; alcance: Alcance }
  | { tipo: "viewers"; n: number }
  | { tipo: "destruir"; maxAtaque: number; alcance: Alcance }
  | { tipo: "recuperar_del_hiatus"; faccion?: string }
  /** Aura continua: +n Ataque mientras la fuente está en juego (y cumple su requisito). */
  | { tipo: "aura_ataque"; n: number; alcance: Alcance };

/**
 * Indie: siempre activa. Facción: se activa si OTRO VTuber propio en mesa comparte alguna de las
 * facciones de quien tiene la habilidad (no hay facción fija ni conteo).
 */
export type Requisito = { tipo: "indie" } | { tipo: "faccion" };

export type Habilidad = {
  nombre: string;
  activador: Activador;
  requisito: Requisito;
  efectos: Efecto[];
  /** Texto para la carta. */
  texto: string;
  /** Descripción del efecto escrita a mano en el mantenedor (reemplaza la generada en `texto`). */
  textoPropio?: string;
};

/** Qué objetivo pide la carta al jugarla. */
export type Objetivo = "ninguno" | "vtuber_propio" | "vtuber_rival" | "vtuber_cualquiera";

export type DefCarta = {
  /** Código único (`VTD-016` para fichas, `SUP-…` para cartas de apoyo). */
  codigo: string;
  tipo: TipoCarta;
  nombre: string;
  coste: number;
  rareza: Rareza;
  /** Solo VTuber: Salud, Ataque y Defensa impresos. Arma: bonus. */
  salud: number;
  ataque: number;
  defensa: number;
  facciones: string[];
  habilidades: Habilidad[];
  palabrasClave: PalabraClave[];
  /** El número de las palabras clave que lo llevan: Donación 3, Resub 2, Raid 2. */
  valoresClave?: Partial<Record<PalabraClave, number>>;
  objetivo: Objetivo;
  /** Solo hechizos/armas/escenarios: efectos al resolverse (los VTubers usan habilidades). */
  efectos: Efecto[];
  texto: string;
  /** Vista: slug de la ficha, imagen del personaje, color de tema, emblemas. */
  slug?: string;
  imagen?: string;
  color?: string;
  /** Fondo de la ficha: color secundario e imagen de fondo (si la tiene), como su carta del catálogo. */
  colorSecundario?: string;
  fondo?: string;
  emblemas?: { faccion: string; icono: string }[];
  dex?: number;
  /** De dónde salieron los stats (manual, rpg, atributos, arquetipo): se muestra en la carta. */
  origenStats?: string;
};

export type CartaEnJuego = {
  uid: string;
  def: string; // código de DefCarta
  dueno: JugadorId;
};

export type VtuberEnMesa = {
  uid: string;
  def: string;
  salud: number;
  ataque: number;
  defensa: number;
  /** Ataque extra hasta el final del turno. */
  ataqueTemporal: number;
  agotado: boolean;
  enPreparacion: boolean;
  arma: string | null; // uid del arma unida
  armaDef: string | null;
  habilidadesUsadas: number[]; // índices de «1 vez por turno» ya usadas este turno
};

export type Jugador = {
  pv: number;
  contadorViewers: number;
  viewers: number;
  mazo: CartaEnJuego[];
  mano: CartaEnJuego[];
  mesa: VtuberEnMesa[];
  escenario: CartaEnJuego | null;
  hiatus: CartaEnJuego[];
  mulligans: number;
  manoAceptada: boolean;
  turnosJugados: number;
  /** Cartas jugadas en el turno en curso (Hype Train). */
  jugadasTurno: number;
  /** Cartas que ya volvieron del Hiatus con VOD (una vez por partida cada una). */
  vodUsados: string[];
};

export type Pendiente =
  | { tipo: "mulligan" }
  /** Ataque declarado; el defensor puede responder con Clipped o dejarlo pasar. `objetivo` null = PV. */
  | { tipo: "respuesta"; atacante: string; objetivo: string | null; defensor: JugadorId }
  | null;

export type Fase = "mulligan" | "juego" | "fin";

export type Evento =
  | { tipo: "robar"; jugador: JugadorId; uid: string }
  | { tipo: "descartar"; jugador: JugadorId; uid: string }
  | { tipo: "jugar"; jugador: JugadorId; uid: string; objetivo?: string }
  | { tipo: "habilidad"; jugador: JugadorId; uid: string; nombre: string }
  | { tipo: "ataque"; jugador: JugadorId; atacante: string; objetivo: string | null }
  | { tipo: "golpe_directo"; jugador: JugadorId; atacante: string }
  | { tipo: "choque"; jugador: JugadorId; atacante: string; objetivo: string }
  | { tipo: "dano_vtuber"; uid: string; aDefensa: number; aSalud: number }
  | { tipo: "dano_jugador"; jugador: JugadorId; n: number }
  | { tipo: "curar_jugador"; jugador: JugadorId; n: number }
  | { tipo: "mejora"; uid: string; stat: "ataque" | "defensa" | "salud"; n: number }
  | { tipo: "hiatus"; jugador: JugadorId; uid: string }
  | { tipo: "turno"; jugador: JugadorId; turno: number }
  | { tipo: "mulligan"; jugador: JugadorId; cartas: number }
  | { tipo: "fin"; ganador: JugadorId | null; motivo: string }
  /** Aviso corto que la mesa muestra flotando en el lado de `jugador` (p. ej. «Resub: 2 cartas al mazo»). */
  | { tipo: "aviso"; texto: string; jugador?: JugadorId };

export type Estado = {
  reglas: Reglas;
  semilla: number;
  turno: number;
  activo: JugadorId;
  primero: JugadorId;
  fase: Fase;
  pendiente: Pendiente;
  jugadores: [Jugador, Jugador];
  defs: Record<string, DefCarta>;
  ganador: JugadorId | null;
  motivoFin: string | null;
  siguienteUid: number;
  registro: string[];
};

export type Accion =
  | { tipo: "mulligan"; jugador: JugadorId }
  | { tipo: "aceptar_mano"; jugador: JugadorId }
  | { tipo: "jugar"; jugador: JugadorId; uid: string; objetivo?: string }
  | { tipo: "habilidad"; jugador: JugadorId; uid: string; indice: number }
  /** Sin `objetivo` va a los PV del rival; con él, choque contra ese VTuber rival (ver `blancosDeAtaque`). */
  | { tipo: "atacar"; jugador: JugadorId; uid: string; objetivo?: string }
  /** El defensor deja que el ataque se resuelva (no juega Clipped). */
  | { tipo: "pasar"; jugador: JugadorId }
  | { tipo: "terminar_turno"; jugador: JugadorId }
  | { tipo: "rendirse"; jugador: JugadorId };

export type Resultado = { estado: Estado; eventos: Evento[]; error?: string };
