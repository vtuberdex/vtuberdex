// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/**
 * Tipos del TCG: definiciones de carta (lo impreso), estado de partida (lo que cambia) y acciones.
 *
 * El estado es un objeto JSON plano (sin clases ni Map) para que el motor sea una función pura
 * `aplicarAccion(estado, accion) → estado` que se pueda clonar, guardar o comparar en un test.
 */

import type { Encuadre } from "@/lib/types";
import type { Reglas } from "./reglas";

/**
 * Tipos de carta (mad, 2026-12-16): VTubers, Accesorios (Armas), Canjes y Escenarios, cada uno en
 * las 4 rarezas. «hechizo» es el id interno de los Canjes (los mazos guardados ya lo usan): en
 * pantalla se lee «Canje» (`NOMBRE_TIPO`).
 */
export type TipoCarta = "vtuber" | "arma" | "escenario" | "hechizo";
export type Rareza = "normal" | "rara" | "epica" | "legendaria";
export type Activador =
  | "al_entrar"
  | "una_vez_por_turno"
  | "continua"
  | "al_hiatus"
  | "inicio_turno"
  /** Al declarar un ataque con este VTuber (antes de que se resuelva). */
  | "al_atacar"
  /** Cuando este VTuber recibe daño y sigue en mesa. */
  | "al_recibir_dano"
  /**
   * Cuando un VTuber rival lo elige como blanco de un ataque, antes del golpe (glosario de mad,
   * 2026-12-19, «Reacción de combate»): el atacante es el alcance `atacante`.
   */
  | "al_ser_atacado"
  // --- excepciones del catálogo v19 de mad (2026-12-21) ---
  /** Al terminar el turno de su controlador (End Phase). También en Escenarios. */
  | "al_final_turno"
  /**
   * Reacciones: se disparan DESPUÉS de resolverse el evento (al cerrar la acción), una vez por turno
   * por habilidad, en los VTubers del jugador al que le pasó (ver `REACCIONES` en el motor).
   */
  | "al_robar"
  | "al_descartar"
  /** Al perder PV (daño directo al jugador). */
  | "al_recibir_dano_directo"
  | "al_curar_pv"
  | "al_ganar_viewers"
  /** Cuando su controlador anula un efecto rival (Anular o Contra-efecto). */
  | "al_anular"
  | "al_equipar_arma"
  /** Cuando cualquiera de los dos activa (juega) un Escenario. */
  | "al_activar_escenario"
  | "al_invocar_token"
  /** Al ser desterrado de la mesa («Zona de Graduados»): como «Al ir al Hiatus», tras salir. */
  | "al_graduar"
  /** Cuando se cierra una cadena de respuestas (una ventana de Contra-efecto o de Clipped). */
  | "al_finalizar_cadena";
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
  | "resub"
  /** Provocación: los ataques rivales tienen que ir primero contra él. */
  | "guardia"
  /** Si tumba a un VTuber en combate, el daño que sobra va a los PV del rival. */
  | "arrollar"
  /** Puede atacar N veces por turno. */
  | "ataque_multiple"
  /** Drenaje de Vida: el daño de combate que hace lo recupera su controlador en PV. */
  | "robo_de_vida"
  /**
   * Contra-efecto (hand trap): desde la mano, cuando el rival activa una habilidad o juega un Canje,
   * su dueño puede descartarla para anularlo (una vez por turno).
   */
  | "contra_efecto";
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
  | "rival_mas_fuerte" // el VTuber rival de más Ataque
  | "propio_elegido" // uno de tus VTubers, a elección del jugador al resolverse
  | "rival_elegido" // un VTuber rival, a elección del jugador al resolverse
  | "atacante" // el VTuber rival que lo ataca o con el que choca («Al ser atacado», «Al recibir daño» en combate)
  | "objetivo"; // lo eligió quien jugó la carta

/** De dónde sale o adónde va una carta en los efectos de zonas. */
export type Origen = "mano" | "mazo" | "hiatus";
export type Destino = "mano" | "arriba" | "fondo" | "barajar";
export type Lado = "propio" | "rival";
/** Filtro por Coste (catálogo v19, «Control por Coste»): ≤ N, ≥ N o = N. */
export type Comparador = "menor_igual" | "mayor_igual" | "igual";
export type Quien = "propio" | "rival" | "ambos";
export type StatVtuber = "ataque" | "defensa" | "salud";
export type TipoToken = "suscriptor" | "donador" | "moderador";
/** Stats del bono de Escenario por Facción (hoja «Decks_y_Escenarios» del catálogo v19). */
export type StatsBono = "todos" | "ataque" | "defensa" | "salud" | "ataque_defensa" | "ataque_salud" | "defensa_salud";
/** Contra qué protege una Inmunidad: un tipo de carta o una facción (`faccion` en el efecto). */
export type Contra = TipoCarta | "faccion";
/** Qué impide «Restringir» al rival durante su próximo turno. */
export type Restriccion = "atacar" | "habilidades" | "invocar" | "robar";
/**
 * Cuánto dura lo que da un efecto temporal (palabra clave otorgada, Defensa temporal):
 * `turno` = hasta el final de este turno; `hasta_tu_turno` = hasta que empiece el próximo turno de
 * quien usó el efecto (protege durante el turno rival); `permanente` = mientras siga en mesa.
 */
export type Duracion = "turno" | "hasta_tu_turno" | "permanente";
/** Palabras clave que un efecto puede dar a un VTuber en mesa (`otorgar_clave`). */
export type ClaveOtorgable =
  | "guardia"
  | "arrollar"
  | "ataque_multiple"
  | "shadowban"
  | "mod_shield"
  | "callout"
  /** Dado al entrar, le deja atacar ese mismo turno. */
  | "debut"
  | "robo_de_vida";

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
  /**
   * Auras continuas: +n Ataque, Defensa o Salud mientras la fuente está en juego (y cumple su
   * requisito). Con `faccion`, solo a los VTubers de esa facción (Escenario de facción, 2026-12-20).
   */
  | { tipo: "aura_ataque"; n: number; alcance: Alcance; faccion?: string }
  | { tipo: "aura_defensa"; n: number; alcance: Alcance; faccion?: string }
  | { tipo: "aura_salud"; n: number; alcance: Alcance; faccion?: string }
  // --- mano y mazo ---
  | { tipo: "descartar"; n: number }
  | { tipo: "descartar_rival"; n: number }
  | { tipo: "buscar"; tipoCarta: TipoCarta; faccion?: string }
  /** Mira las n del tope de un mazo (el propio si falta `lado`) y las ordena; puede bajar las que quiera al fondo. */
  | { tipo: "mirar_tope"; n: number; lado?: Lado }
  /** Ordena a gusto las n del tope de un mazo (el propio si falta `lado`). */
  | { tipo: "reordenar_tope"; n: number; lado?: Lado }
  | { tipo: "filtrar"; n: number }
  | { tipo: "moler"; n: number; lado: Lado }
  | { tipo: "reciclar"; n: number; destino: Destino }
  | { tipo: "mirar_mano" }
  // --- mesa y zonas ---
  /** Pone en juego gratis un VTuber de Coste ≤ n desde `origen`. */
  | { tipo: "invocar"; n: number; origen: Origen }
  | { tipo: "token"; n: number }
  | { tipo: "enviar_al_hiatus"; alcance: Alcance }
  | { tipo: "devolver"; alcance: Alcance; destino: Destino }
  | { tipo: "girar"; alcance: Alcance }
  | { tipo: "preparar"; alcance: Alcance }
  /** Toma un VTuber rival de Coste ≤ n hasta el final del turno (puede atacar con él). */
  | { tipo: "tomar_prestado"; n: number }
  /** Toma un VTuber rival de Coste ≤ n para siempre. */
  | { tipo: "robar_control"; n: number }
  | { tipo: "desterrar"; alcance: Alcance }
  | { tipo: "desterrar_hiatus"; n: number }
  /** Reemplaza a la fuente por un VTuber de `origen` de Coste hasta n más. */
  | { tipo: "transformar"; n: number; origen: Origen }
  // --- stats y daño ---
  /** −n Ataque permanente; si llega a 0, al Hiatus. */
  | { tipo: "bajar_ataque"; n: number; alcance: Alcance }
  /** −1 Ataque por cada VTuber propio que comparte facción con la fuente (ella incluida); a 0, al Hiatus. */
  | { tipo: "bajar_ataque_faccion"; alcance: Alcance }
  | { tipo: "bajar_defensa"; n: number; alcance: Alcance }
  | { tipo: "curar"; n: number; alcance: Alcance }
  /** Continua: los VTubers de `alcance` no reciben efectos de cartas de ese tipo (o facción). */
  | { tipo: "inmunidad"; contra: Contra; faccion?: string; alcance: Alcance }
  // --- recursos ---
  | { tipo: "viewers_permanentes"; n: number }
  | { tipo: "descuento"; n: number }
  | { tipo: "impuesto"; n: number }
  | { tipo: "drenar"; n: number }
  // --- control y turno ---
  | { tipo: "anular" }
  | { tipo: "restringir"; que: Restriccion }
  | { tipo: "sellar"; n: number; alcance: Alcance }
  | { tipo: "paralizar"; n: number; alcance: Alcance }
  | { tipo: "cegar"; n: number }
  /** Coste: manda al Hiatus a otro VTuber propio; si no hay, el resto de la habilidad no se resuelve. */
  | { tipo: "sacrificar" }
  /**
   * Coste: paga N Viewers de los que tienes este turno; si no te alcanzan, el resto de la habilidad
   * no se resuelve. Es el «Transformar» de la matriz de Ritcher (pagar Viewers para subir stats).
   */
  | { tipo: "pagar_viewers"; n: number }
  /** La fuente copia stats impresos y habilidades del VTuber más caro de `origen` (mesa o Hiatus). */
  | { tipo: "copiar"; origen: "mesa" | "hiatus" }
  /** Pone boca abajo en la mesa propia la primera carta del mazo rival (cuenta como un VTuber 1/1/1). */
  | { tipo: "tope_rival_boca_abajo" }
  /**
   * Da una palabra clave a los VTubers de `alcance` por un tiempo (Provocación = `guardia`, ataque
   * doble = `ataque_multiple`, que otorgada vale 2 ataques por turno). Matriz de Ritcher, fase 1.
   */
  | { tipo: "otorgar_clave"; clave: ClaveOtorgable; duracion: Duracion; alcance: Alcance }
  /** +n Defensa que se va al vencer (lo que quede de ella: el daño gasta primero esta Defensa). */
  | { tipo: "defensa_temporal"; n: number; hasta: Exclude<Duracion, "permanente">; alcance: Alcance }
  // --- glosario de mad (2026-12-19) ---
  /** Mira la mano rival y pone en TU mesa un VTuber de ella de Coste ≤ n (sigue siendo de su dueño). */
  | { tipo: "invocar_de_mano_rival"; n: number }
  /** Mira la mano rival y se lleva N cartas a la suya (pasan a ser suyas). Ritcher, 2026-12-22. */
  | { tipo: "robar_mano_rival"; n: number }
  /** Rescata n cartas tuyas desterradas hacia `destino` (mano o mazo). */
  | { tipo: "rescatar_desterrada"; n: number; destino: Destino }
  /**
   * Redirección (glosario H-55): el ataque rival en curso cambia de blanco a un VTuber tuyo de
   * `alcance` (otro que el que iba a recibirlo). Solo hace algo con un ataque declarado contra ti:
   * en «Al ser atacado» o en una Clipped jugada en la ventana de respuesta.
   */
  | { tipo: "redirigir_ataque"; alcance: Alcance }
  // --- catálogo v19 de mad (2026-12-21): lo que faltaba, sumado a la lista de efectos ---
  /** El jugador de `lado` no juega cartas ni activa habilidades de cartas con ese Coste (hasta cerrar su turno). */
  | { tipo: "bloquear_por_coste"; n: number; comparador: Comparador; lado: Lado }
  | { tipo: "destruir_por_coste"; n: number; comparador: Comparador; alcance: Alcance }
  | { tipo: "desterrar_por_coste"; n: number; comparador: Comparador; alcance: Alcance }
  /** Se anula la próxima activación del rival que venga de una carta con ese Coste. */
  | { tipo: "negar_por_coste"; n: number; comparador: Comparador }
  /** Continua: −n del stat a todos los VTubers rivales (Chat Tóxico, auras que restan). */
  | { tipo: "aura_rival"; stat: StatVtuber; n: number }
  /** n de daño repartido de a 1, al azar, entre los VTubers rivales. */
  | { tipo: "danar_dividido"; n: number }
  /** El rival pierde los PV que acabas de perder este turno (Reflejo de daño). */
  | { tipo: "reflejar_dano" }
  /** El próximo daño que reciba no le hace nada (Escudo de Burbuja). */
  | { tipo: "escudo"; alcance: Alcance }
  /** Este turno golpea primero en los choques: si tumba al otro, no recibe el golpe de vuelta. */
  | { tipo: "primer_golpe"; alcance: Alcance }
  /** Al salir de la mesa: lo que tenía de más en Ataque y Defensa pasa a otro VTuber (Baton Pass). */
  | { tipo: "transferir_stats"; alcance: Alcance }
  /** n contadores de Hype en la carta: +1 de Ataque cada uno. */
  | { tipo: "contador_hype"; n: number }
  /** Sube o baja Viewers (este turno) o el tope (permanente) de quien diga `quien`. */
  | { tipo: "ajustar_viewers"; n: number; quien: Quien; sentido: "sube" | "baja"; modoViewers: "turno" | "permanente" }
  /** Recuperas hasta n de los Viewers que gastaste este turno. */
  | { tipo: "reembolso"; n: number }
  /** Pagas n PV y ganas n Viewers. */
  | { tipo: "pv_a_viewers"; n: number }
  /** El Arma del VTuber vuelve a la mano de su dueño o va al Hiatus (Desarmar). */
  | { tipo: "quitar_arma"; alcance: Alcance; destino: "mano" | "hiatus" }
  | { tipo: "devolver_escenario"; lado: Lado }
  | { tipo: "destruir_escenario"; lado: Lado }
  /** Tokens Suscriptor 1/1/1, Máximo Donador 2/2/2 o Moderador 3/3/3. */
  | { tipo: "invocar_token"; n: number; token: TipoToken }
  /** En un Arma «Al ir al Hiatus»: su portador vuelve del Hiatus a la mesa. */
  | { tipo: "revivir_portador" }
  | { tipo: "recuperar_arma" }
  /** El rival no saca cartas de su Hiatus durante n turnos suyos. */
  | { tipo: "sellar_hiatus"; n: number }
  /** n cartas al azar de la mano de `lado` se barajan en su mazo. */
  | { tipo: "barajar_mano"; n: number; lado: Lado }
  /** Eliges n cartas del mazo de `lado` y van a su Hiatus o fuera del juego. */
  | { tipo: "buscar_y_enviar"; n: number; lado: Lado; zona: "hiatus" | "desterrar" }
  /** Muestra el tope del mazo de `lado`: si es de ese tipo, la tomas (un VTuber, a tu mesa). */
  | { tipo: "adivinar_tope"; lado: Lado; tipoCarta: TipoCarta }
  /** Continua: tu tope de mano sube n. */
  | { tipo: "ampliar_mano"; n: number }
  /** El rival juega como mucho n cartas en su próximo turno (Modo Lento). */
  | { tipo: "modo_lento"; n: number }
  /** Selladas y Parálisis de los VTubers rivales duran n turnos más (Subathon). */
  | { tipo: "extender_estados"; n: number }
  /** Sus habilidades «Una vez por turno» se pueden volver a usar. */
  | { tipo: "reiniciar_opt"; alcance: Alcance }
  /** El próximo efecto rival de `origen` que toque a un VTuber va al de `alcance`. */
  | { tipo: "redirigir_efecto"; alcance: Alcance; origen: "todos" | "hechizo" | "campo" }
  /** Este turno el rival no puede anular ni responder con Contra-efecto a tus efectos. */
  | { tipo: "sin_negacion" }
  /** Resuelve otra vez el último Canje de tu Hiatus; después queda o se destierra (Echo / Clonar). */
  | { tipo: "repetir_canje"; luego: "queda" | "desterrar" }
  /** Continuo: +N a los stats elegidos de tus VTubers de esa facción (Escenario por Facción). */
  | { tipo: "bono_faccion"; n: number; stats: StatsBono; faccion: string }
  /**
   * Interno (no se elige en el mantenedor): la ventana en que el rival puede descartar una carta con
   * Contra-efecto para anular lo que se está activando.
   */
  | { tipo: "contra_efecto" };

/**
 * Indie: siempre activa. Facción: se activa si OTRO VTuber propio en mesa comparte alguna de las
 * facciones de quien tiene la habilidad (no hay facción fija ni conteo).
 */
/**
 * Indie: siempre. Facción: con otro VTuber propio en mesa que comparta facción. Insignia (catálogo v19,
 * «Sinergia Insignia»): con la VTuber insignia del mazo de Facción de su dueño en su mesa.
 */
export type Requisito = { tipo: "indie" } | { tipo: "faccion" } | { tipo: "insignia" };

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

/** Primer y último día (`AAAA-MM-DD`, en Chile) en que se consigue una carta de evento. `yaSalio`: estaba en el juego antes de estas fechas. */
export type FechasDeEvento = { desde: string; hasta: string; yaSalio?: boolean };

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
  /** Posición y zoom del dibujo fijados en el mantenedor (sin él, el encuadre de siempre). */
  encuadre?: Encuadre;
  color?: string;
  /** Fondo de la ficha: color secundario e imagen de fondo (si la tiene), como su carta del catálogo. */
  colorSecundario?: string;
  fondo?: string;
  emblemas?: { faccion: string; icono: string }[];
  /** Nombres de sus facciones para el pie de la carta; una subfacción como «Madre › Hija». */
  /**
   * Solo Escenario (Ritcher, 2026-12-21: «el Escenario puede ser para todas las cartas o a una facción en
   * específico»): slug de la facción a la que se asocia. Con ella, sus efectos solo tocan a TUS VTubers
   * de esa facción (auras y efectos con alcance propio). Sin ella, a todos, como siempre.
   */
  faccionEscenario?: string;
  nombresFaccion?: string[];
  dex?: number;
  /** De dónde salieron los stats (manual, rpg, atributos, arquetipo): se muestra en la carta. */
  origenStats?: string;
  /**
   * Arma legendaria: solo la puede portar el VTuber de esta ficha (slug). Las armas Épicas, Raras y
   * Comunes no lo llevan: las porta cualquiera (mad, 2026-12-16).
   */
  portador?: string;
  /** Nombre del portador, para la carta («Solo para Fulana»). */
  portadorNombre?: string;
  /** Token creado por un efecto: no viene de ningún mazo y al salir de la mesa desaparece. */
  token?: boolean;
  /** Carta de evento: solo se consigue entre esos días. Quien la consiguió la juega siempre. */
  evento?: FechasDeEvento;
  /** Solo para dibujarla: quien la tiene la mejoró. No cambia lo que hace. */
  mejorada?: true;
};

export const NOMBRE_TIPO: Record<TipoCarta, string> = {
  vtuber: "VTuber",
  arma: "Accesorio · Arma",
  escenario: "Escenario",
  hechizo: "Canje",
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
  /** Catálogo v19: el próximo daño no le hace nada (Escudo de Burbuja). */
  escudo?: boolean;
  /** Turno en que golpea primero en los choques (Golpe preventivo). */
  primerGolpe?: number;
  /** Contadores de Hype (cada uno ya sumó +1 de Ataque). */
  hype?: number;
  /** Ataques hechos este turno (Ataque múltiple). */
  ataquesTurno?: number;
  /**
   * Estados: turnos de su controlador que le quedan (se descuenta al acabar cada turno de quien lo
   * controla). Sellada = no ataca, no bloquea ni usa habilidades; Parálisis = no ataca ni bloquea.
   */
  sellado?: number;
  paralizado?: number;
  /** Dueño real si otro jugador lo controla (Robar control / Tomar prestado). */
  dueno?: JugadorId;
  /** Tomado prestado: vuelve a su dueño al final del turno. */
  prestado?: boolean;
  /** Copiar: código de la carta cuyas habilidades usa en lugar de las propias. */
  copia?: string;
  /** Boca abajo: la carta real que esconde (de otro mazo); al salir de la mesa va al Hiatus de su dueño. */
  oculta?: CartaEnJuego;
  /**
   * Palabras clave que le dio un efecto (`otorgar_clave`). `vence` = número de turno al EMPEZAR el
   * cual se quita; sin `vence`, dura mientras siga en mesa.
   */
  clavesOtorgadas?: { clave: ClaveOtorgable; vence?: number }[];
  /**
   * Lo que le dan ahora las auras de Defensa y Salud (`sincronizarAuras`): se suma al entrar en su
   * alcance y se quita al salir (la Salud nunca baja de 1 por eso).
   */
  auraAplicada?: { defensa: number; salud: number };
  /** Defensa temporal que le queda (`defensa_temporal`): se descuenta de `defensa` al vencer. */
  defensaTemporal?: { n: number; vence: number }[];
};

/**
 * Marcas de un jugador que duran hasta el final de SU próximo turno (o hasta gastarse): las pone
 * casi siempre el rival. Todas en 0 = nada pendiente.
 */
export type Marcas = {
  /** Sus cartas cuestan N más. */
  impuesto: number;
  /** Empieza su turno con N Viewers menos. */
  drenaje: number;
  /** Su próxima carta de este turno cuesta N menos (la pone él mismo). */
  descuento: number;
  /** Se anula su próximo Canje o habilidad. */
  anular: number;
  /** Turnos que le quedan con la mano a ciegas. */
  cegado: number;
  sinAtacar: number;
  sinHabilidades: number;
  sinInvocar: number;
  sinRobar: number;
  // --- catálogo v19 (opcionales: las partidas guardadas antes no las traen) ---
  /** No juega cartas ni activa habilidades de cartas con ese Coste. */
  bloqueoCoste?: { comparador: Comparador; n: number };
  /** Se anula su próxima activación de una carta con ese Coste. */
  negarCoste?: { comparador: Comparador; n: number };
  /** Cartas que puede jugar este turno (Modo Lento). */
  maxJugadas?: number;
  /** Turnos suyos que le quedan sin sacar cartas del Hiatus. */
  hiatusSellado?: number;
  /** Su próximo efecto que toque a un VTuber rival va a este (Redirección de efecto). */
  desvio?: { hacia: string; origen: "todos" | "hechizo" | "campo" };
  /** Turno en que sus efectos no se pueden anular. */
  blindado?: number;
  /** Empieza su próximo turno con N Viewers más (subir Viewers «este turno» fuera de su turno). */
  extraViewers?: number;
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
  /** Turno en que ya usó un Contra-efecto (uno por turno). */
  contraTurno?: number;
  /** Fuera del juego (Desterrar): solo vuelven con «Rescate desde el Destierro» (`rescatar_desterrada`). */
  desterradas?: CartaEnJuego[];
  marcas?: Marcas;
  /** Último daño directo a sus PV (Reflejo de daño). */
  ultimoDano?: { n: number; turno: number };
  /** Código de la carta insignia de su mazo de Facción (para el requisito «Insignia»). */
  insignia?: string;
};

export type Pendiente =
  | { tipo: "mulligan" }
  /** Ataque declarado; el defensor puede responder con Clipped o dejarlo pasar. `objetivo` null = PV. */
  | {
      tipo: "respuesta";
      atacante: string;
      objetivo: string | null;
      defensor: JugadorId;
      /** El ataque espera a que se resuelvan las elecciones que abrió «al atacar». */
      trasElegir?: boolean;
    }
  | null;

/** Con qué se resolvió un efecto: quién lo juega, desde qué carta y contra qué. */
export type ContextoEfecto = {
  jugador: JugadorId;
  fuente: string | null;
  objetivo?: string;
  requisito?: Requisito;
  /** Tipo de la carta que causa el efecto (para Inmunidad). */
  origen?: TipoCarta;
  facciones?: string[];
  /** El VTuber rival del combate («Al ser atacado», o «Al recibir daño» de un choque): alcance `atacante`. */
  atacante?: string;
  /** Cómo quedó la carta que acaba de salir de la mesa (Transferencia de Stats). */
  salida?: { def: string; ataque: number; defensa: number };
  /** Escenario de una facción (`DefCarta.faccionEscenario`): sus efectos solo tocan a tus VTubers de ella. */
  soloFaccion?: string;
};

/**
 * Una elección que el efecto deja al jugador (qué descartar, qué buscar, en qué orden dejar el
 * tope…). Mientras haya alguna en cola, la única acción posible es `elegir` de quien encabeza la
 * cola. Las que esperan detrás se preparan al llegar adelante (con la partida de ese momento).
 */
export type Eleccion = {
  id: number;
  jugador: JugadorId;
  /** El efecto que la pide (su `tipo` dice qué se elige). */
  efecto: Efecto;
  ctx: ContextoEfecto;
  /** Lo que queda de la habilidad: se resuelve después de elegir. */
  resto: Efecto[];
  preparada?: boolean;
  /**
   * elegir: marcar entre `min` y `max` cartas. ordenar: dejar todas en el orden que quiera. ver: solo
   * mirarlas (Mirar la mano rival) y cerrar.
   */
  modo?: "elegir" | "ordenar" | "ver";
  texto?: string;
  cartas?: CartaEnJuego[];
  min?: number;
  max?: number;
  /** ordenar: de qué jugador es el mazo y si se pueden bajar cartas al fondo. */
  mazoDe?: JugadorId;
  alFondo?: boolean;
};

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
  | { tipo: "aviso"; texto: string; jugador?: JugadorId; uid?: string }
  /** Un VTuber cambia de lado (Robar control / Tomar prestado / vuelve a su dueño). */
  | { tipo: "control"; uid: string; jugador: JugadorId }
  /** Sale de la mesa sin pasar por el Hiatus (Devolver, Desterrar, Transformar). */
  | { tipo: "retirar"; jugador: JugadorId; uid: string; destino: "mano" | "mazo" | "fuera" };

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
  /** Elecciones pendientes (ver `Eleccion`); la primera es la que toca. */
  elecciones?: Eleccion[];
  /** El jugador activo terminó su turno y está eligiendo qué descartar por el tope de mano. */
  cerrandoTurno?: boolean;
  /**
   * Ataque declarado mientras se disparan sus «Al atacar» y «Al ser atacado» (antes de abrir la
   * ventana de respuesta): lo lee y lo cambia `redirigir_ataque`. Vacío fuera de ese momento.
   */
  golpe?: { atacante: string; objetivo: string | null };
  /**
   * Reacciones pendientes de la acción en curso (catálogo v19): quién y qué pasó. `aplicarAccion` las
   * dispara al cerrar la acción y las borra; nunca queda en un estado guardado.
   */
  reacciones?: { jugador: JugadorId; activador: Activador }[];
  /** «Al final del turno» ya se disparó en este cierre (el cierre puede esperar elecciones). */
  finalDisparado?: boolean;
  /** Hay una ventana de respuestas abierta (Contra-efecto o Clipped): al cerrarse, «Al finalizar cadena». */
  cadenaAbierta?: boolean;
  /** Los `uid` de las cartas que su dueño mejoró: se dibujan con otro acabado, estén donde estén. Ninguna regla lo mira. */
  mejoradas?: string[];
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
  | { tipo: "rendirse"; jugador: JugadorId }
  /**
   * Responde la primera elección de la cola. elegir: `uids` son las cartas marcadas. ordenar: `uids`
   * quedan arriba (la primera, en el tope) y `fondo` baja al fondo del mazo en ese orden.
   */
  | { tipo: "elegir"; jugador: JugadorId; id: number; uids: string[]; fondo?: string[] };

export type Resultado = { estado: Estado; eventos: Evento[]; error?: string };
