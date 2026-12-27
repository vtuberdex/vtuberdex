// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/**
 * Motor de reglas del TCG Vtuberdex: PURO y sin DOM, three.js ni React.
 *
 * `aplicarAccion(estado, accion)` devuelve un estado NUEVO (clona el de entrada) y la lista de
 * eventos que la vista anima. Una acción ilegal no lanza: devuelve el mismo estado y `error`, así
 * la vista (o la IA) puede preguntar sin romper la partida. El azar sale de `estado.semilla`
 * (mulberry32), así que la misma semilla y las mismas acciones dan la misma partida: es lo que
 * permite probar el motor de forma determinista y, más adelante, repetir partidas o jugar en red.
 *
 * Reglas aplicadas (Reglamento TCG Vtuberdex v0.1; los puntos sin confirmar salen de `reglas.ts`):
 *  - Viewers: contador que empieza en 1 y sube +1 al inicio de cada turno propio, sin límite; se
 *    recarga hasta el contador y se gasta en el Coste. Las habilidades no cuestan Viewers.
 *  - Defensa = escudo: el daño la baja primero y el sobrante pasa a la Salud (propuesta).
 *  - El ATACANTE elige el blanco (mad, 2026-12-15). Si el rival tiene bloqueantes (VTubers sin
 *    agotar: los del marco de metal), solo puede atacar a uno de ellos; si no tiene, elige cualquier
 *    VTuber rival o los PV. Shadowban y Callout cambian esto (ver `blancosDeAtaque`). El defensor
 *    no elige nada; solo puede responder con una carta Clipped antes de que se resuelva.
 *  - Un VTuber recién jugado está «En preparación» (no ataca) salvo con Debut.
 *  - Palabras clave (Debut, Shadowban, Mod Shield, Callout, Hype Train, Raid, VOD, Clipped, Donación,
 *    Resub): qué hace cada una está en `palabras-clave.ts`; aquí, dónde se aplica.
 *  - Gana quien deja al rival en 0 PV o le hace robar de un mazo vacío. Empate si ambos llegan a 0.
 *  - Diferencia digital (para fluidez, como en otros TCG digitales): la fase principal y el combate
 *    no van separados; se puede atacar y jugar cartas en cualquier orden dentro del turno.
 */
import { ATAQUES_OTORGADOS, PALABRAS_CLAVE, tiene, tieneEnMesa, valorClave } from "./palabras-clave";
import { copiasPermitidas, pvMaximo, reglasCon, type Reglas } from "./reglas";
import type {
  Accion,
  Activador,
  Alcance,
  Comparador,
  CartaEnJuego,
  ContextoEfecto,
  DefCarta,
  Duracion,
  Efecto,
  Eleccion,
  Estado,
  Evento,
  Habilidad,
  Jugador,
  JugadorId,
  Marcas,
  Requisito,
  Resultado,
  StatsBono,
  StatVtuber,
  TipoToken,
  TipoCarta,
  VtuberEnMesa,
} from "./tipos";

// --- azar determinista --------------------------------------------------------------------

export function azar(e: Estado): number {
  e.semilla = (e.semilla + 0x6d2b79f5) | 0;
  let t = e.semilla;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

function barajar<T>(e: Estado, lista: T[]): void {
  for (let i = lista.length - 1; i > 0; i--) {
    const j = Math.floor(azar(e) * (i + 1));
    [lista[i], lista[j]] = [lista[j], lista[i]];
  }
}

/**
 * Baraja un mazo y le da a cada carta un número (`uid`) NUEVO, en el orden en que quedó.
 *
 * Antes las cartas se numeraban al leer la lista del mazo, ANTES de barajar: `c7` era siempre la séptima de
 * la lista, y como el online manda los números de las cartas tapadas, bastaba conocer la lista para leer el
 * orden del mazo propio y la mano del rival (auditoría 2026-12-24). Renumerar en cada barajado cubre además
 * las cartas que ya se vieron y vuelven al mazo (mulligan, Resub…). Son objetos nuevos: los eventos que
 * nombran a la carta por su número anterior siguen valiendo para la animación.
 */
function barajarMazo(e: Estado, mazo: CartaEnJuego[]): void {
  barajar(e, mazo);
  for (let i = 0; i < mazo.length; i++) {
    const antes = mazo[i].uid;
    mazo[i] = { ...mazo[i], uid: `c${e.siguienteUid++}` };
    if (e.mejoradas?.includes(antes)) {
      e.mejoradas = e.mejoradas.map((uid) => (uid === antes ? mazo[i].uid : uid));
    }
  }
}

function elegir<T>(e: Estado, lista: T[]): T | undefined {
  return lista.length ? lista[Math.floor(azar(e) * lista.length)] : undefined;
}

export const rival = (j: JugadorId): JugadorId => (j === 0 ? 1 : 0);

// --- creación -----------------------------------------------------------------------------

export type OpcionesPartida = {
  defs: DefCarta[];
  /** Códigos de carta de cada mazo, con repeticiones. */
  mazos: [string[], string[]];
  semilla?: number;
  reglas?: Partial<Reglas>;
  /** Quién empieza; sin él se lanza una moneda con la semilla. */
  primero?: JugadorId;
  /** Código de la carta insignia del mazo de Facción de cada jugador (si tiene). */
  insignias?: [string | undefined, string | undefined];
  /** Códigos de las cartas que mejoró cada jugador: solo cambia cómo se dibujan. */
  mejoradas?: [string[] | undefined, string[] | undefined];
};

function jugadorVacio(pv: number): Jugador {
  return {
    pv,
    contadorViewers: 0,
    viewers: 0,
    mazo: [],
    mano: [],
    mesa: [],
    escenario: null,
    hiatus: [],
    mulligans: 0,
    manoAceptada: false,
    turnosJugados: 0,
    jugadasTurno: 0,
    vodUsados: [],
    desterradas: [],
    marcas: marcasVacias(),
  };
}

const marcasVacias = (): Marcas => ({
  impuesto: 0,
  drenaje: 0,
  descuento: 0,
  anular: 0,
  cegado: 0,
  sinAtacar: 0,
  sinHabilidades: 0,
  sinInvocar: 0,
  sinRobar: 0,
});

/** Las marcas de un jugador (una partida guardada antes de que existieran no las trae). */
export function marcasDe(jug: Jugador): Marcas {
  if (!jug.marcas) {
    jug.marcas = marcasVacias();
  }
  return jug.marcas;
}

/** ¿El Coste cumple el filtro? (catálogo v19, «Control por Coste»: ≤ N, ≥ N o = N). */
export function cumpleCoste(coste: number, f: { comparador: Comparador; n: number }): boolean {
  if (f.comparador === "menor_igual") {
    return coste <= f.n;
  }
  return f.comparador === "mayor_igual" ? coste >= f.n : coste === f.n;
}

const TEXTO_COMPARADOR: Record<Comparador, string> = { menor_igual: "≤", mayor_igual: "≥", igual: "=" };
export const textoCoste = (f: { comparador: Comparador; n: number }) => `Coste ${TEXTO_COMPARADOR[f.comparador]} ${f.n}`;

/** Marcas activas de un jugador en palabras cortas, para el HUD («Impuesto +1», «Ceguera»…). */
export function marcasVisibles(jug: Jugador): string[] {
  const m = marcasDe(jug);
  return [
    m.impuesto ? `Impuesto +${m.impuesto}` : "",
    m.descuento ? `Descuento −${m.descuento}` : "",
    m.drenaje ? `Drenado −${m.drenaje}` : "",
    m.extraViewers ? `Viewers +${m.extraViewers}` : "",
    m.anular ? "Anulará su próximo efecto" : "",
    m.cegado ? "Ceguera" : "",
    m.bloqueoCoste ? `Bloqueado: ${textoCoste(m.bloqueoCoste)}` : "",
    m.negarCoste ? `Anulará: ${textoCoste(m.negarCoste)}` : "",
    m.maxJugadas !== undefined ? `Modo lento: ${m.maxJugadas}` : "",
    m.hiatusSellado ? "Hiatus sellado" : "",
    m.desvio ? "Desvío preparado" : "",
    m.sinAtacar ? "No puede atacar" : "",
    m.sinHabilidades ? "Sin habilidades" : "",
    m.sinInvocar ? "No puede invocar" : "",
    m.sinRobar ? "No puede robar" : "",
  ].filter(Boolean);
}

/** Token que crean los efectos «Token»: un VTuber 1/1/1 que no está en ningún mazo. */
export const TOKEN_MOD: DefCarta = {
  codigo: "TOK-MOD",
  tipo: "vtuber",
  nombre: "Mod del chat",
  coste: 0,
  rareza: "normal",
  salud: 1,
  ataque: 1,
  defensa: 1,
  facciones: [],
  habilidades: [],
  palabrasClave: [],
  objetivo: "ninguno",
  efectos: [],
  texto: "Token: al salir de la mesa desaparece.",
  token: true,
};

/**
 * Carta boca abajo (Ritcher Code, 2026-12-17): la primera del mazo rival puesta en la mesa propia.
 * Juega como un VTuber 1/1/1; la carta real va en `VtuberEnMesa.oculta` y, al salir de la mesa, se
 * va al Hiatus de su dueño.
 */
export const TOKEN_BOCA_ABAJO: DefCarta = {
  codigo: "TOK-BOCA",
  tipo: "vtuber",
  nombre: "Carta boca abajo",
  coste: 0,
  rareza: "normal",
  salud: 1,
  ataque: 1,
  defensa: 1,
  facciones: [],
  habilidades: [],
  palabrasClave: [],
  objetivo: "ninguno",
  efectos: [],
  texto: "Una carta del mazo rival boca abajo. Al salir de la mesa va al Hiatus de su dueño.",
  token: true,
};

/** Comprueba un mazo contra el reglamento. Devuelve los problemas (vacío = válido). */
export function validarMazo(
  codigos: string[],
  defs: Record<string, DefCarta>,
  reglas: Reglas,
): string[] {
  const problemas: string[] = [];
  if (codigos.length < reglas.mazoMinimo) {
    problemas.push(`El mazo tiene ${codigos.length} cartas (mínimo ${reglas.mazoMinimo}).`);
  }
  if (codigos.length > reglas.mazoMaximo) {
    problemas.push(`El mazo tiene ${codigos.length} cartas (máximo ${reglas.mazoMaximo}).`);
  }
  const copias = new Map<string, number>();
  for (const c of codigos) {
    if (!defs[c]) {
      problemas.push(`Carta desconocida: ${c}.`);
    }
    copias.set(c, (copias.get(c) ?? 0) + 1);
  }
  for (const [c, n] of copias) {
    const def = defs[c];
    const tope = copiasPermitidas(def?.rareza, reglas);
    if (n > tope) {
      problemas.push(
        tope < reglas.copiasMaximas
          ? `${def?.nombre ?? c} es Legendaria: solo ${tope === 1 ? "cabe 1 copia" : `caben ${tope} copias`} (tiene ${n}).`
          : `${c} tiene ${n} copias (máximo ${reglas.copiasMaximas}).`,
      );
    }
  }
  return problemas;
}

export function crearPartida(op: OpcionesPartida): Resultado {
  const reglas = reglasCon(op.reglas);
  const defs: Record<string, DefCarta> = {};
  for (const d of op.defs) {
    defs[d.codigo] = d;
  }
  defs[TOKEN_MOD.codigo] = TOKEN_MOD;
  defs[TOKEN_BOCA_ABAJO.codigo] = TOKEN_BOCA_ABAJO;
  const e: Estado = {
    reglas,
    semilla: (op.semilla ?? 1) | 0,
    turno: 0,
    activo: 0,
    primero: 0,
    fase: "mulligan",
    pendiente: { tipo: "mulligan" },
    jugadores: [jugadorVacio(pvMaximo(reglas, 0)), jugadorVacio(pvMaximo(reglas, 1))],
    defs,
    ganador: null,
    motivoFin: null,
    siguienteUid: 1,
    registro: [],
  };
  const eventos: Evento[] = [];
  ([0, 1] as const).forEach((j) => {
    const problemas = validarMazo(op.mazos[j], defs, reglas);
    if (problemas.length) {
      throw new Error(`Mazo ${j + 1} no válido: ${problemas.join(" ")}`);
    }
    e.jugadores[j].mazo = op.mazos[j].map((def) => ({
      uid: `c${e.siguienteUid++}`,
      def,
      dueno: j,
    }));
    barajarMazo(e, e.jugadores[j].mazo);
    const insignia = op.insignias?.[j];
    if (insignia && defs[insignia]?.tipo === "vtuber" && op.mazos[j].includes(insignia)) {
      e.jugadores[j].insignia = insignia;
    }
    const mejoradas = e.jugadores[j].mazo.filter((c) => op.mejoradas?.[j]?.includes(c.def)).map((c) => c.uid);
    if (mejoradas.length) {
      e.mejoradas = [...(e.mejoradas ?? []), ...mejoradas];
    }
  });
  e.primero = op.primero ?? (azar(e) < 0.5 ? 0 : 1);
  e.activo = e.primero;
  ([0, 1] as const).forEach((j) => robar(e, j, reglas.manoInicial, eventos));
  anotar(e, `Primer turno: ${nombreJugador(e.primero)}.`);
  return { estado: e, eventos };
}

// --- consultas ----------------------------------------------------------------------------

/**
 * Marca de jugador en los textos del registro: `{J0}`/`{J1}` (y `{PV0}`/`{PV1}` para el final por PV).
 * La vista la traduce a «Tú»/«Rival» según quién mira (`textoPara` en `vista.ts`), así el mismo
 * registro sirve a los dos jugadores de una partida online.
 */
export const nombreJugador = (j: JugadorId) => `{J${j}}`;

export function defDe(e: Estado, codigo: string): DefCarta {
  const d = e.defs[codigo];
  if (!d) {
    throw new Error(`Carta desconocida: ${codigo}`);
  }
  return d;
}

export function buscarEnMesa(
  e: Estado,
  uid: string,
): { jugador: JugadorId; v: VtuberEnMesa } | null {
  for (const j of [0, 1] as const) {
    const v = e.jugadores[j].mesa.find((x) => x.uid === uid);
    if (v) {
      return { jugador: j, v };
    }
  }
  return null;
}

/**
 * Requisito de una habilidad. Indie: siempre. Facción (mad, 2026-12-16): hace falta OTRO VTuber
 * propio en mesa que comparta alguna de las facciones (hasta 2) del que tiene la habilidad.
 * `facciones` de cada carta ya trae sus madres (`linajeDeFicha`): una subfacción comparte con su madre.
 * `fuente` es el uid del VTuber dueño de la habilidad (null para Escenarios y Hechizos, que no
 * tienen facción: su requisito de facción nunca se cumple).
 */
export function requisitoCumplido(e: Estado, j: JugadorId, r: Requisito, fuente: string | null): boolean {
  if (r.tipo === "indie") {
    return true;
  }
  if (r.tipo === "insignia") {
    const insignia = e.jugadores[j].insignia;
    return Boolean(insignia) && e.jugadores[j].mesa.some((v) => v.def === insignia);
  }
  return aliadosDeFaccion(e, j, fuente).length > 0;
}

/** Los demás VTubers propios que comparten al menos una facción con `fuente`. */
export function aliadosDeFaccion(e: Estado, j: JugadorId, fuente: string | null): VtuberEnMesa[] {
  const yo = fuente ? e.jugadores[j].mesa.find((v) => v.uid === fuente) : undefined;
  if (!yo) {
    return [];
  }
  const mias = defDe(e, yo.def).facciones;
  if (!mias.length) {
    return [];
  }
  return e.jugadores[j].mesa.filter((v) => v.uid !== yo.uid && defDe(e, v.def).facciones.some((f) => mias.includes(f)));
}

/**
 * Habilidades que usa un VTuber en mesa: las suyas (o, si copió a otro, las copiadas) y, detrás, las de
 * su Arma (las Armas creadas en el mantenedor pueden traer habilidades: las usa quien la porta). Los
 * índices de la acción «habilidad» cuentan sobre esta lista. Sellado: ninguna.
 */
export function habilidadesDe(e: Estado, v: VtuberEnMesa): Habilidad[] {
  if (sellado(v)) {
    return [];
  }
  const propias = defDe(e, v.copia ?? v.def).habilidades;
  const deArma = v.armaDef ? (e.defs[v.armaDef]?.habilidades ?? []) : [];
  return deArma.length ? [...propias, ...deArma] : propias;
}

export const sellado = (v: VtuberEnMesa) => (v.sellado ?? 0) > 0;
export const paralizado = (v: VtuberEnMesa) => (v.paralizado ?? 0) > 0;
/** Fichas de estado que la mesa pinta sobre el VTuber. */
export function estadosVisibles(e: Estado, v: VtuberEnMesa): string[] {
  const lista: string[] = [];
  if (sellado(v)) {
    lista.push("Sellada");
  }
  if (paralizado(v)) {
    lista.push("Parálisis");
  }
  if (v.escudo) {
    lista.push("Escudo");
  }
  if (v.hype) {
    lista.push(`Hype ${v.hype}`);
  }
  if (v.prestado) {
    lista.push("Prestado");
  } else if (v.dueno !== undefined) {
    lista.push("Robado");
  }
  if (v.copia) {
    lista.push("Copia");
  }
  return lista;
}

/** Ni Sellada ni Parálisis: puede atacar y bloquear. */
const libreDeEstados = (v: VtuberEnMesa) => !sellado(v) && !paralizado(v);

/**
 * Habilidades continuas de un jugador. Las de un Escenario de facción traen `soloFaccion`: solo tocan
 * a sus VTubers de esa facción (`alcanzaAura`).
 */
function aurasDe(e: Estado, j: JugadorId): { fuente: string | null; h: Habilidad; soloFaccion?: string }[] {
  const lista: { fuente: string | null; h: Habilidad; soloFaccion?: string }[] = [];
  const jug = e.jugadores[j];
  if (jug.escenario) {
    const def = defDe(e, jug.escenario.def);
    for (const h of def.habilidades) {
      if (h.activador === "continua") {
        lista.push({ fuente: null, h, ...(def.faccionEscenario ? { soloFaccion: def.faccionEscenario } : {}) });
      }
    }
  }
  for (const v of jug.mesa) {
    for (const h of habilidadesDe(e, v)) {
      if (h.activador === "continua") {
        lista.push({ fuente: v.uid, h });
      }
    }
  }
  return lista;
}

/**
 * Inmunidad: ¿está `v` protegido contra un efecto que viene de una carta de tipo `origen` (con esas
 * facciones)? La dan las habilidades continuas «Inmunidad» de la mesa de quien lo controla.
 * Solo frena EFECTOS de cartas: el daño de combate sí le llega.
 */
export function esInmune(e: Estado, v: VtuberEnMesa, origen: TipoCarta | undefined, facciones: string[] = []): boolean {
  if (!origen) {
    return false;
  }
  const en = buscarEnMesa(e, v.uid);
  if (!en) {
    return false;
  }
  for (const { fuente, h, soloFaccion } of aurasDe(e, en.jugador)) {
    if (!requisitoCumplido(e, en.jugador, h.requisito, fuente) || !deFaccion(e, v, soloFaccion)) {
      continue;
    }
    for (const ef of h.efectos) {
      if (ef.tipo !== "inmunidad" || !aplicaAura(e, en.jugador, ef.alcance, fuente, v)) {
        continue;
      }
      if (ef.contra === "faccion" ? Boolean(ef.faccion && facciones.includes(ef.faccion)) : ef.contra === origen) {
        return true;
      }
    }
  }
  return false;
}

/** Ataque con Arma, mejoras temporales y auras continuas (Escenario y habilidades «Continua»). */
export function ataqueEfectivo(e: Estado, uid: string): number {
  const en = buscarEnMesa(e, uid);
  if (!en) {
    return 0;
  }
  const { jugador, v } = en;
  let total = v.ataque + v.ataqueTemporal;
  for (const { fuente, h, soloFaccion } of aurasDe(e, jugador)) {
    if (!requisitoCumplido(e, jugador, h.requisito, fuente) || !deFaccion(e, v, soloFaccion)) {
      continue;
    }
    for (const ef of h.efectos) {
      total += auraPara(e, jugador, ef, "ataque", fuente, v);
    }
  }
  return Math.max(0, total - restaDeAuras(e, jugador, "ataque"));
}

/** Stats que sube un bono de Escenario por Facción. */
const STATS_DE_BONO: Record<StatsBono, StatVtuber[]> = {
  todos: ["ataque", "defensa", "salud"],
  ataque: ["ataque"],
  defensa: ["defensa"],
  salud: ["salud"],
  ataque_defensa: ["ataque", "defensa"],
  ataque_salud: ["ataque", "salud"],
  defensa_salud: ["defensa", "salud"],
};

/** Cuánto da un aura (o un bono de facción) a `stat` de `v`. */
function auraPara(e: Estado, j: JugadorId, ef: Efecto, stat: StatVtuber, fuente: string | null, v: VtuberEnMesa): number {
  if (ef.tipo === "bono_faccion") {
    return STATS_DE_BONO[ef.stats].includes(stat) && deFaccion(e, v, ef.faccion) ? ef.n : 0;
  }
  const tipo = stat === "ataque" ? "aura_ataque" : stat === "defensa" ? "aura_defensa" : "aura_salud";
  return ef.tipo === tipo && aplicaAura(e, j, ef.alcance, fuente, v) && deFaccion(e, v, ef.faccion) ? ef.n : 0;
}

/** El contexto de un Escenario de facción: sus efectos solo tocan a tus VTubers de esa facción. */
const soloFaccionDe = (def: DefCarta): { soloFaccion?: string } =>
  def.tipo === "escenario" && def.faccionEscenario ? { soloFaccion: def.faccionEscenario } : {};

/** Sin facción pedida, cualquiera; con ella, solo quien la tiene en su linaje (subfacción = su madre). */
const deFaccion = (e: Estado, v: VtuberEnMesa, faccion: string | undefined) =>
  !faccion || defDe(e, v.def).facciones.includes(faccion);

/**
 * Auras de Defensa y Salud (Escenario de facción, 2026-12-20): a diferencia del Ataque, estos stats se
 * GASTAN (la Defensa es un escudo, la Salud baja con el daño), así que no se calculan al vuelo. Después
 * de cada acción se suma a cada VTuber lo que le falta de su aura y se le quita lo que ya no le toca
 * (la Defensa que quede, la Salud sin bajar de 1). Así el escudo del aura se gasta como cualquier otro.
 */
function sincronizarAuras(e: Estado) {
  for (const j of [0, 1] as const) {
    const auras = aurasDe(e, j).filter(({ fuente, h }) => requisitoCumplido(e, j, h.requisito, fuente));
    for (const v of e.jugadores[j].mesa) {
      const quiere = { defensa: 0, salud: 0 };
      for (const { fuente, h, soloFaccion } of auras) {
        if (!deFaccion(e, v, soloFaccion)) {
          continue;
        }
        for (const ef of h.efectos) {
          quiere.defensa += auraPara(e, j, ef, "defensa", fuente, v);
          quiere.salud += auraPara(e, j, ef, "salud", fuente, v);
        }
      }
      // Lo que restan las auras del rival («Aura rival»).
      quiere.defensa -= restaDeAuras(e, j, "defensa");
      quiere.salud -= restaDeAuras(e, j, "salud");
      const tiene = v.auraAplicada ?? { defensa: 0, salud: 0 };
      if (quiere.defensa === tiene.defensa && quiere.salud === tiene.salud) {
        continue;
      }
      const dDef = quiere.defensa - tiene.defensa;
      v.defensa = dDef >= 0 ? v.defensa + dDef : Math.max(0, v.defensa + dDef);
      const dSal = quiere.salud - tiene.salud;
      v.salud = dSal >= 0 ? v.salud + dSal : Math.max(Math.min(1, v.salud), v.salud + dSal);
      if (quiere.defensa || quiere.salud) {
        v.auraAplicada = quiere;
      } else {
        delete v.auraAplicada;
      }
    }
  }
}

function aplicaAura(e: Estado, j: JugadorId, alcance: Alcance, fuente: string | null, v: VtuberEnMesa): boolean {
  switch (alcance) {
    case "todos_propios":
      return true;
    case "propio":
      return fuente === v.uid;
    case "otros_propios_faccion":
      return aliadosDeFaccion(e, j, fuente).some((x) => x.uid === v.uid);
    default:
      return false;
  }
}

export function puedeAtacar(e: Estado, uid: string): boolean {
  const en = buscarEnMesa(e, uid);
  return Boolean(
    en &&
      e.fase === "juego" &&
      !e.pendiente &&
      !hayElecciones(e) &&
      en.jugador === e.activo &&
      !en.v.agotado &&
      !en.v.enPreparacion &&
      libreDeEstados(en.v) &&
      !marcasDe(e.jugadores[en.jugador]).sinAtacar &&
      ataqueEfectivo(e, uid) > 0,
  );
}

/**
 * Cuántas veces por turno ataca un VTuber (Ataque múltiple N; 1 sin ella). Con `v`, cuenta también
 * el ataque doble que le dio un efecto (`otorgar_clave`), sin sumarlo al impreso.
 */
export function ataquesPorTurno(def: DefCarta, v?: Pick<VtuberEnMesa, "clavesOtorgadas"> | null): number {
  const impresos = tiene(def, "ataque_multiple") ? Math.max(2, valorClave(def, "ataque_multiple", 2)) : 1;
  const otorgados = v?.clavesOtorgadas?.some((c) => c.clave === "ataque_multiple") ? ATAQUES_OTORGADOS : 1;
  return Math.max(impresos, otorgados);
}

/**
 * Bloqueantes del jugador `j`: sus VTubers sin agotar (no atacaron en su último turno). Protegen
 * al dueño: mientras haya alguno, hay que atacarlos a ellos primero. Ante un atacante con
 * Shadowban solo cuentan los que tienen Mod Shield.
 */
export function bloqueantes(e: Estado, j: JugadorId, atacante?: string): VtuberEnMesa[] {
  // Sellada o con Parálisis no bloquea. Guardia se interpone aunque ya haya atacado.
  const libres = e.jugadores[j].mesa.filter(
    (v) => libreDeEstados(v) && (!v.agotado || tieneEnMesa(defDe(e, v.def), v, "guardia")),
  );
  const at = atacante ? buscarEnMesa(e, atacante) : null;
  if (at && tieneEnMesa(defDe(e, at.v.def), at.v, "shadowban")) {
    return libres.filter((v) => tieneEnMesa(defDe(e, v.def), v, "mod_shield"));
  }
  return libres;
}

/**
 * Blancos que puede elegir un atacante: uids de VTubers rivales y `null` = los PV del rival.
 *  - Con bloqueantes rivales: solo ellos (Callout: cualquier VTuber rival, pero no los PV).
 *  - Sin bloqueantes: cualquier VTuber rival o los PV.
 */
export function blancosDeAtaque(e: Estado, uid: string): (string | null)[] {
  const en = buscarEnMesa(e, uid);
  if (!en) {
    return [];
  }
  const r = rival(en.jugador);
  const todos = e.jugadores[r].mesa.map((v) => v.uid);
  const muro = bloqueantes(e, r, uid);
  if (!muro.length) {
    return [...todos, null];
  }
  if (tieneEnMesa(defDe(e, en.v.def), en.v, "callout")) {
    return todos;
  }
  // Guardia (Provocación): si alguno de los bloqueantes la tiene, hay que ir contra ellos primero.
  const guardias = muro.filter((v) => tieneEnMesa(defDe(e, v.def), v, "guardia"));
  return (guardias.length ? guardias : muro).map((v) => v.uid);
}

/** Coste a pagar ahora (Hype Train lo baja en 1 desde la segunda carta del turno o con 3+ VTubers). */
export function costeEfectivo(e: Estado, j: JugadorId, def: DefCarta): number {
  const jug = e.jugadores[j];
  const m = marcasDe(jug);
  let coste = def.coste + m.impuesto - m.descuento;
  if (tiene(def, "hype_train") && (jug.jugadasTurno >= 1 || jug.mesa.length >= 3)) {
    coste -= 1;
  }
  return Math.max(0, coste);
}

/** Cartas del Hiatus que se pueden volver a jugar con VOD (una vez por partida cada una). */
export function cartasConVod(e: Estado, j: JugadorId): CartaEnJuego[] {
  const jug = e.jugadores[j];
  return jug.hiatus.filter((c) => tiene(defDe(e, c.def), "vod") && !jug.vodUsados.includes(c.uid));
}

/** Clipped: el defensor puede jugarla cuando le atacan, antes de que se resuelva el golpe. */
export function enVentanaDeRespuesta(e: Estado, j: JugadorId): boolean {
  return e.fase === "juego" && e.pendiente?.tipo === "respuesta" && e.pendiente.defensor === j;
}

/** Objetivos válidos de una carta de la mano (vacío si no pide objetivo). */
export function objetivosDe(e: Estado, j: JugadorId, def: DefCarta): string[] {
  const libre = (v: VtuberEnMesa) => !esInmune(e, v, def.tipo, def.facciones);
  const propios = e.jugadores[j].mesa.filter(libre);
  const rivales = e.jugadores[rival(j)].mesa.filter(libre);
  switch (def.objetivo) {
    case "vtuber_propio":
      return (def.tipo === "arma" ? propios.filter((v) => !v.arma && puedePortar(e, def, v)) : propios).map((v) => v.uid);
    case "vtuber_rival":
      return rivales.map((v) => v.uid);
    case "vtuber_cualquiera":
      return [...propios, ...rivales].map((v) => v.uid);
    default:
      return [];
  }
}

/** Por qué no se puede jugar una carta de la mano ahora (null = se puede). */
export function motivoParaNoJugar(e: Estado, j: JugadorId, uid: string): string | null {
  if (e.fase !== "juego") {
    return "La partida no está en juego.";
  }
  if (hayElecciones(e)) {
    return "Primero hay que terminar de elegir.";
  }
  const jug = e.jugadores[j];
  const carta = jug.mano.find((c) => c.uid === uid) ?? cartasConVod(e, j).find((c) => c.uid === uid);
  if (!carta) {
    return "Esa carta no está en tu mano.";
  }
  const def = defDe(e, carta.def);
  const respuesta = enVentanaDeRespuesta(e, j) && tiene(def, "clipped") && jug.mano.includes(carta);
  if (e.pendiente && !respuesta) {
    return enVentanaDeRespuesta(e, j) ? "Ahora solo puedes jugar cartas con Clipped." : "Hay que resolver el ataque primero.";
  }
  if (e.activo !== j && !respuesta) {
    return "No es tu turno.";
  }
  const coste = costeEfectivo(e, j, def);
  if (coste > jug.viewers) {
    return `Necesitas ${coste} Viewers (tienes ${jug.viewers}).`;
  }
  if (def.tipo === "vtuber" && jug.mesa.length >= e.reglas.mesaMaxima) {
    return `Tu mesa ya tiene ${e.reglas.mesaMaxima} VTubers.`;
  }
  if (def.tipo === "vtuber" && marcasDe(jug).sinInvocar) {
    return "Este turno no puedes invocar VTubers.";
  }
  const bloqueo = marcasDe(jug).bloqueoCoste;
  if (bloqueo && cumpleCoste(def.coste, bloqueo)) {
    return `Bloqueado: no puedes jugar cartas de ${textoCoste(bloqueo)}.`;
  }
  const maximo = marcasDe(jug).maxJugadas;
  if (maximo !== undefined && jug.jugadasTurno >= maximo) {
    return `Modo lento: este turno solo puedes jugar ${maximo} carta${maximo === 1 ? "" : "s"}.`;
  }
  if (def.objetivo !== "ninguno" && objetivosDe(e, j, def).length === 0) {
    if (def.tipo === "arma" && def.portador) {
      return `Solo la puede portar ${def.portadorNombre ?? "su VTuber"} (y sin otra Arma).`;
    }
    return def.tipo === "arma" ? "Necesitas un VTuber propio sin Arma." : "No hay objetivos válidos.";
  }
  return null;
}

/** Arma legendaria: solo su portador (por slug). Las demás, cualquier VTuber. */
export function puedePortar(e: Estado, arma: DefCarta, v: VtuberEnMesa): boolean {
  return !arma.portador || defDe(e, v.def).slug === arma.portador;
}

// --- mutaciones internas ------------------------------------------------------------------

/** Función y no comparación directa: dentro de un bucle TS estrecha `e.fase` y no ve que cambie. */
const terminada = (e: Estado) => e.fase === "fin";

function anotar(e: Estado, texto: string) {
  e.registro.push(texto);
  if (e.registro.length > 60) {
    e.registro.splice(0, e.registro.length - 60);
  }
}

function robar(e: Estado, j: JugadorId, n: number, ev: Evento[]) {
  const jug = e.jugadores[j];
  if (e.fase === "juego" && marcasDe(jug).sinRobar && n > 0) {
    ev.push({ tipo: "aviso", jugador: j, texto: "Restringido: no roba" });
    return;
  }
  for (let i = 0; i < n; i++) {
    const carta = jug.mazo.shift();
    if (!carta) {
      terminar(e, rival(j), `Mazo vacío (${nombreJugador(j)}): se corta el directo.`, ev);
      return;
    }
    jug.mano.push(carta);
    ev.push({ tipo: "robar", jugador: j, uid: carta.uid });
  }
  if (n > 0) {
    marcarReaccion(e, j, "al_robar");
  }
}

function terminar(e: Estado, ganador: JugadorId | null, motivo: string, ev: Evento[]) {
  if (e.fase === "fin") {
    return;
  }
  e.fase = "fin";
  e.pendiente = null;
  e.elecciones = [];
  e.ganador = ganador;
  e.motivoFin = motivo;
  anotar(e, motivo);
  ev.push({ tipo: "fin", ganador, motivo });
}

function comprobarFin(e: Estado, ev: Evento[]) {
  const [a, b] = e.jugadores;
  if (a.pv <= 0 && b.pv <= 0) {
    terminar(e, null, "Ambos llegan a 0 PV: empate.", ev);
  } else if (a.pv <= 0) {
    terminar(e, 1, "{PV0}", ev);
  } else if (b.pv <= 0) {
    terminar(e, 0, "{PV1}", ev);
  }
}

export type Dano = { aDefensa: number; aSalud: number; sobrante: number };

/** La Defensa es un escudo: absorbe primero; el sobrante pasa a la Salud si la regla lo dice. */
export function calcularDano(
  defensa: number,
  salud: number,
  n: number,
  sobrantePasa: boolean,
): Dano {
  const aDefensa = Math.min(defensa, n);
  const resto = n - aDefensa;
  const aSalud = sobrantePasa ? Math.min(salud, resto) : 0;
  return { aDefensa, aSalud, sobrante: sobrantePasa ? resto - aSalud : 0 };
}

/**
 * `deEfecto`: daño de una carta (no de combate). Con Mod Shield ese daño no gasta la Defensa.
 * `rivalDeCombate`: en un choque, el VTuber que le pega (alcance `atacante` de su «Al recibir daño»).
 */
function danarVtuber(e: Estado, v: VtuberEnMesa, n: number, ev: Evento[], deEfecto = false, rivalDeCombate?: string): Dano {
  if (v.escudo && n > 0) {
    // Escudo de Burbuja: el golpe entero no le hace nada y el escudo se gasta.
    delete v.escudo;
    ev.push({ tipo: "aviso", uid: v.uid, texto: "¡Escudo!" });
    return { aDefensa: 0, aSalud: 0, sobrante: 0 };
  }
  const d = calcularDano(v.defensa, v.salud, n, e.reglas.sobrantePasaASalud);
  if (!(deEfecto && tieneEnMesa(defDe(e, v.def), v, "mod_shield"))) {
    gastarDefensa(v, d.aDefensa);
  }
  v.salud -= d.aSalud;
  ev.push({ tipo: "dano_vtuber", uid: v.uid, aDefensa: d.aDefensa, aSalud: d.aSalud });
  if (d.aDefensa + d.aSalud > 0 && v.salud > 0) {
    // «Al recibir daño»: con tope de anidamiento, para que dos VTubers que se responden no entren en bucle.
    const en = buscarEnMesa(e, v.uid);
    if (en && profundidadDano < 2) {
      profundidadDano += 1;
      try {
        dispararHabilidades(e, en.jugador, v.uid, defDe(e, v.def), "al_recibir_dano", ev, undefined, {
          atacante: rivalDeCombate,
        });
      } finally {
        profundidadDano -= 1;
      }
    }
  }
  return d;
}

let profundidadDano = 0;

/** Baja la Defensa; lo que se gasta sale primero de la Defensa temporal (así al vencer no se quita dos veces). */
function gastarDefensa(v: VtuberEnMesa, n: number) {
  v.defensa -= n;
  let resto = n;
  for (const t of v.defensaTemporal ?? []) {
    const quita = Math.min(t.n, resto);
    t.n -= quita;
    resto -= quita;
  }
  if (v.defensaTemporal) {
    v.defensaTemporal = v.defensaTemporal.filter((t) => t.n > 0);
  }
}

/** Turno al empezar el cual vence lo que da un efecto (ver `Duracion`); `undefined` = no vence. */
function venceDe(e: Estado, j: JugadorId, duracion: Duracion): number | undefined {
  if (duracion === "permanente") {
    return undefined;
  }
  if (duracion === "turno") {
    return e.turno + 1;
  }
  // «Hasta tu próximo turno»: dura el turno rival y se va al empezar el siguiente de `j`.
  return e.activo === j ? e.turno + 2 : e.turno + 1;
}

/** Al empezar el turno `e.turno`: se van las palabras clave otorgadas y la Defensa temporal que vencen. */
function vencerTemporales(e: Estado, ev: Evento[]) {
  for (const p of e.jugadores) {
    for (const v of p.mesa) {
      if (v.clavesOtorgadas) {
        v.clavesOtorgadas = v.clavesOtorgadas.filter((c) => c.vence === undefined || c.vence > e.turno);
        if (!v.clavesOtorgadas.length) {
          delete v.clavesOtorgadas;
        }
      }
      if (v.defensaTemporal) {
        const vencen = v.defensaTemporal.filter((t) => t.vence <= e.turno);
        const quita = Math.min(v.defensa, vencen.reduce((t, x) => t + x.n, 0));
        if (quita) {
          v.defensa -= quita;
          ev.push({ tipo: "mejora", uid: v.uid, stat: "defensa", n: -quita });
        }
        v.defensaTemporal = v.defensaTemporal.filter((t) => t.vence > e.turno);
        if (!v.defensaTemporal.length) {
          delete v.defensaTemporal;
        }
      }
    }
  }
}

function danarJugador(e: Estado, j: JugadorId, n: number, ev: Evento[]) {
  if (n <= 0) {
    return;
  }
  e.jugadores[j].pv -= n;
  e.jugadores[j].ultimoDano = { n, turno: e.turno };
  ev.push({ tipo: "dano_jugador", jugador: j, n });
  marcarReaccion(e, j, "al_recibir_dano_directo");
}

type Contexto = ContextoEfecto;

function objetivosDeAlcance(e: Estado, alcance: Alcance, ctx: Contexto): VtuberEnMesa[] {
  // Los inmunes al tipo (o facción) de la carta que causa el efecto ni siquiera se eligen.
  const libre = (v: VtuberEnMesa) => !esInmune(e, v, ctx.origen, ctx.facciones);
  // Escenario de una facción: de tus VTubers, solo los de esa facción.
  const propios = e.jugadores[ctx.jugador].mesa.filter((v) => libre(v) && deFaccion(e, v, ctx.soloFaccion));
  const rivales = e.jugadores[rival(ctx.jugador)].mesa.filter(libre);
  switch (alcance) {
    case "propio":
      return propios.filter((v) => v.uid === ctx.fuente);
    case "otro_propio_aleatorio": {
      const v = elegir(e, propios.filter((x) => x.uid !== ctx.fuente));
      return v ? [v] : [];
    }
    case "propio_aleatorio": {
      const v = elegir(e, propios);
      return v ? [v] : [];
    }
    case "todos_propios":
      return [...propios];
    case "otros_propios_faccion":
      return aliadosDeFaccion(e, ctx.jugador, ctx.fuente);
    case "rival_aleatorio": {
      const v = elegir(e, rivales);
      return v ? [v] : [];
    }
    case "todos_rivales":
      return [...rivales];
    case "rival_mas_fuerte": {
      const v = [...rivales].sort((a, b) => ataqueEfectivo(e, b.uid) - ataqueEfectivo(e, a.uid))[0];
      return v ? [v] : [];
    }
    case "objetivo": {
      const en = ctx.objetivo ? buscarEnMesa(e, ctx.objetivo) : null;
      return en && libre(en.v) ? [en.v] : [];
    }
    case "propio_elegido":
    case "rival_elegido":
      // Los elige el jugador con una elección (ver `pedirEleccion`); aquí solo llegan los continuos,
      // que no pueden preguntar nada: no tocan a nadie.
      return [];
    case "atacante":
      // Solo en combate («Al ser atacado», «Al recibir daño» de un choque): el VTuber rival que pega.
      return rivales.filter((v) => v.uid === ctx.atacante);
  }
}

/** El efecto deja que el jugador elija a qué VTuber toca (y no es continuo, que no puede preguntar). */
function alcanceElegido(ef: Efecto): boolean {
  if (!("alcance" in ef) || ef.tipo === "aura_ataque" || ef.tipo === "aura_defensa" || ef.tipo === "aura_salud" || ef.tipo === "inmunidad") {
    return false;
  }
  return ef.alcance === "propio_elegido" || ef.alcance === "rival_elegido";
}

/** Viewers que pide la habilidad como coste (`pagar_viewers` al principio), o 0. */
function costeEnViewers(h: Habilidad): number {
  const primero = h.efectos[0];
  return primero?.tipo === "pagar_viewers" ? primero.n : 0;
}

/** Efectos que sacan cartas del Hiatus propio (los frena el Sello de Zona). */
function desdeHiatus(ef: Efecto): boolean {
  switch (ef.tipo) {
    case "recuperar_del_hiatus":
    case "reciclar":
    case "recuperar_arma":
    case "repetir_canje":
      return true;
    case "invocar":
    case "transformar":
    case "copiar":
      return ef.origen === "hiatus";
    default:
      return false;
  }
}

const ALCANCES_DE_UNO = new Set<Alcance>(["objetivo", "rival_aleatorio", "rival_mas_fuerte"]);

/**
 * Redirección de efecto (catálogo v19): si el rival dejó un desvío, el próximo efecto de quien
 * resuelve que toque a UN VTuber de ese rival va al VTuber del desvío. Devuelve el efecto ya desviado
 * (alcance «objetivo») o null si no aplica.
 */
function desviar(e: Estado, ef: Efecto, ctx: Contexto, ev: Evento[]): { ef: Efecto; ctx: Contexto } | null {
  const m = marcasDe(e.jugadores[ctx.jugador]);
  const d = m.desvio;
  if (!d || !("alcance" in ef) || !ALCANCES_DE_UNO.has(ef.alcance) || EFECTOS_CONTINUOS_MOTOR.has(ef.tipo)) {
    return null;
  }
  if (d.origen !== "todos" && (d.origen === "hechizo") !== (ctx.origen === "hechizo")) {
    return null;
  }
  const hacia = buscarEnMesa(e, d.hacia);
  const blancos = objetivosDeAlcance(e, ef.alcance, ctx);
  if (!hacia || blancos.length !== 1 || blancos[0].uid === d.hacia || buscarEnMesa(e, blancos[0].uid)?.jugador !== rival(ctx.jugador)) {
    return null;
  }
  delete m.desvio;
  ev.push({ tipo: "aviso", jugador: hacia.jugador, uid: d.hacia, texto: "¡Efecto desviado!" });
  anotar(e, `El efecto se desvía a ${defDe(e, hacia.v.def).nombre}.`);
  return { ef: { ...ef, alcance: "objetivo" } as Efecto, ctx: { ...ctx, objetivo: d.hacia } };
}

const EFECTOS_CONTINUOS_MOTOR = new Set<Efecto["tipo"]>(["aura_ataque", "aura_defensa", "aura_salud", "inmunidad", "aura_rival", "ampliar_mano", "bono_faccion"]);

function resolverEfectos(e: Estado, efectos: Efecto[], ctx: Contexto, ev: Evento[]) {
  const jug = e.jugadores[ctx.jugador];
  for (let i = 0; i < efectos.length; i++) {
    const ef = efectos[i];
    if (e.fase === "fin") {
      return;
    }
    if (desdeHiatus(ef) && marcasDe(jug).hiatusSellado) {
      // Sello de Zona: este turno no saca nada de su Hiatus.
      ev.push({ tipo: "aviso", jugador: ctx.jugador, uid: ctx.fuente ?? undefined, texto: "Hiatus sellado" });
      continue;
    }
    const desviado = desviar(e, ef, ctx, ev);
    if (desviado) {
      resolverEfectos(e, [desviado.ef], desviado.ctx, ev);
      continue;
    }
    if (ef.tipo === "filtrar") {
      robar(e, ctx.jugador, ef.n, ev);
      if (terminada(e)) {
        return;
      }
    }
    if (PIDEN_ELECCION.has(ef.tipo) || alcanceElegido(ef)) {
      // El jugador elige: si no hay nada que decidir se resuelve ya; si no, el resto de la habilidad
      // espera a su respuesta (y un Sacrificio sin víctima corta lo que queda).
      const r = pedirEleccion(e, ef, ctx, efectos.slice(i + 1), ev);
      if (r === "sigue") {
        continue;
      }
      comprobarMuertes(e, ev);
      return;
    }
    if (ef.tipo === "pagar_viewers") {
      // Coste: sin Viewers suficientes, el resto de la habilidad no se paga (como un Sacrificio
      // sin víctima). No es una elección: se cobra solo.
      if (jug.viewers < ef.n) {
        ev.push({ tipo: "aviso", jugador: ctx.jugador, uid: ctx.fuente ?? undefined, texto: `Faltan Viewers (pide ${ef.n})` });
        comprobarMuertes(e, ev);
        return;
      }
      jug.viewers -= ef.n;
      ev.push({ tipo: "aviso", jugador: ctx.jugador, uid: ctx.fuente ?? undefined, texto: `Paga ${ef.n} Viewer${ef.n === 1 ? "" : "s"}` });
      continue;
    }
    switch (ef.tipo) {
      case "robar":
        robar(e, ctx.jugador, ef.n, ev);
        break;
      case "danar_jugador":
        danarJugador(e, rival(ctx.jugador), ef.n, ev);
        break;
      case "curar_jugador": {
        const antes = jug.pv;
        jug.pv = Math.min(pvMaximo(e.reglas, ctx.jugador), jug.pv + ef.n);
        if (jug.pv > antes) {
          ev.push({ tipo: "curar_jugador", jugador: ctx.jugador, n: jug.pv - antes });
          marcarReaccion(e, ctx.jugador, "al_curar_pv");
        }
        break;
      }
      case "viewers":
        jug.viewers += ef.n;
        marcarReaccion(e, ctx.jugador, "al_ganar_viewers");
        break;
      case "danar":
        for (const v of objetivosDeAlcance(e, ef.alcance, ctx)) {
          danarVtuber(e, v, ef.n, ev, true);
        }
        break;
      case "ataque_temporal":
        for (const v of objetivosDeAlcance(e, ef.alcance, ctx)) {
          v.ataqueTemporal += ef.n;
          ev.push({ tipo: "mejora", uid: v.uid, stat: "ataque", n: ef.n });
        }
        break;
      case "ataque":
      case "defensa":
      case "salud":
        for (const v of objetivosDeAlcance(e, ef.alcance, ctx)) {
          v[ef.tipo] += ef.n;
          ev.push({ tipo: "mejora", uid: v.uid, stat: ef.tipo, n: ef.n });
        }
        break;
      case "destruir":
        for (const v of objetivosDeAlcance(e, ef.alcance, ctx)) {
          if (ataqueEfectivo(e, v.uid) <= ef.maxAtaque) {
            v.salud = 0;
          }
        }
        break;
      case "aura_ataque":
      case "aura_defensa":
      case "aura_salud":
      case "inmunidad":
      case "bono_faccion":
        break; // continuos: los leen `ataqueEfectivo`, `sincronizarAuras` y `esInmune`
      default:
        resolverEfectoNuevo(e, ef, ctx, ev);
    }
  }
  comprobarMuertes(e, ev);
}

function dispararHabilidades(
  e: Estado,
  j: JugadorId,
  fuente: string | null,
  def: DefCarta,
  activador: Habilidad["activador"],
  ev: Evento[],
  /** Solo estas (las de un Arma al equiparla); sin ellas, las de la fuente o de `def`. */
  soloEstas?: Habilidad[],
  /** Contexto extra del disparo (el atacante en combate). */
  extra: Partial<Contexto> = {},
) {
  const v = fuente ? e.jugadores[j].mesa.find((x) => x.uid === fuente) : undefined;
  const lista = soloEstas ?? (v ? habilidadesDe(e, v) : def.habilidades);
  lista.forEach((h) => {
    if (h.activador !== activador || e.fase === "fin") {
      return;
    }
    if (!requisitoCumplido(e, j, h.requisito, fuente)) {
      return;
    }
    ev.push({ tipo: "habilidad", jugador: j, uid: fuente ?? def.codigo, nombre: h.nombre });
    if (anulado(e, j, fuente ?? undefined, ev, def.coste)) {
      return;
    }
    anotar(e, `${nombreJugador(j)}: ${def.nombre} activa «${h.nombre}».`);
    const ctx: Contexto = { ...extra, jugador: j, fuente, requisito: h.requisito, origen: def.tipo, facciones: def.facciones, ...soloFaccionDe(def) };
    if (!abrirContraEfecto(e, ctx, h.efectos)) {
      resolverEfectos(e, h.efectos, ctx, ev);
    }
  });
}

/**
 * Contra-efecto (glosario de mad, H-48, y pedido de Ritcher, 2026-12-20: «descartar una carta de la
 * mano para anular un efecto»). Si el rival de quien activa tiene en la mano una carta con
 * Contra-efecto y no usó ninguna este turno, se le pregunta (una `Eleccion` suya, que puede dejar
 * pasar sin marcar nada) ANTES de resolver: los efectos esperan como `resto`. Devuelve true si abrió
 * la ventana (quien llama no resuelve nada más).
 */
function abrirContraEfecto(e: Estado, ctx: Contexto, efectos: Efecto[]): boolean {
  if (marcasDe(e.jugadores[ctx.jugador]).blindado === e.turno) {
    return false;
  }
  const r = rival(ctx.jugador);
  if (!efectos.length || !cartasDeContra(e, r).length) {
    return false;
  }
  const el: Eleccion = { id: e.siguienteUid++, jugador: r, efecto: { tipo: "contra_efecto" }, ctx: { ...ctx }, resto: efectos };
  if (e.elecciones?.length) {
    e.elecciones.push(el);
    e.cadenaAbierta = true;
    return true;
  }
  prepararEleccion(e, el);
  if (sinDecision(el)) {
    return false;
  }
  e.elecciones = [el];
  e.cadenaAbierta = true;
  return true;
}

/** Cartas con Contra-efecto que `j` puede usar ahora (una por turno). */
function cartasDeContra(e: Estado, j: JugadorId): CartaEnJuego[] {
  const jug = e.jugadores[j];
  if (jug.contraTurno === e.turno) {
    return [];
  }
  return jug.mano.filter((c) => tiene(defDe(e, c.def), "contra_efecto"));
}

/** Anular: si el rival dejó una anulación pendiente sobre `j`, se gasta y el efecto no ocurre. */
function anulado(e: Estado, j: JugadorId, uid: string | undefined, ev: Evento[], coste?: number): boolean {
  const m = marcasDe(e.jugadores[j]);
  if (m.blindado === e.turno) {
    // «Bloqueo de Negación»: este turno sus efectos no se anulan.
    return false;
  }
  if (!m.anular) {
    if (m.negarCoste && coste !== undefined && cumpleCoste(coste, m.negarCoste)) {
      // «Negar efecto según Coste» (catálogo v19).
      delete m.negarCoste;
      ev.push({ tipo: "aviso", jugador: j, uid, texto: "¡Anulado por su Coste!" });
      anotar(e, `${nombreJugador(j)}: el efecto queda anulado por su Coste.`);
      marcarReaccion(e, rival(j), "al_anular");
      return true;
    }
    return false;
  }
  m.anular -= 1;
  ev.push({ tipo: "aviso", jugador: j, uid, texto: "¡Anulado!" });
  marcarReaccion(e, rival(j), "al_anular");
  anotar(e, `${nombreJugador(j)}: el efecto queda anulado.`);
  return true;
}

/**
 * Habilidades de una carta que ya salió de la mesa («Al ir al Hiatus», «Al ser desterrado»). Pasan
 * por lo mismo que cualquier habilidad disparada: un Anular del rival las anula y el rival puede
 * responder con Contra-efecto (validación del catálogo v19, 2026-12-21: antes se resolvían sin
 * dar esa ventana).
 */
function dispararAlSalir(
  e: Estado,
  j: JugadorId,
  uid: string,
  def: DefCarta,
  habilidades: Habilidad[],
  ev: Evento[],
  extra: Partial<Contexto> = {},
) {
  for (const h of habilidades) {
    if (terminada(e)) {
      break;
    }
    ev.push({ tipo: "habilidad", jugador: j, uid, nombre: h.nombre });
    if (anulado(e, j, uid, ev, def.coste)) {
      continue;
    }
    anotar(e, `${def.nombre} activa «${h.nombre}» al irse.`);
    const ctx: Contexto = { ...extra, jugador: j, fuente: uid, requisito: h.requisito, origen: def.tipo, facciones: def.facciones };
    if (!abrirContraEfecto(e, ctx, h.efectos)) {
      resolverEfectos(e, h.efectos, ctx, ev);
    }
  }
}

/** Cómo sale de la mesa un VTuber (para Transferencia de Stats). */
const salidaDe = (v: VtuberEnMesa) => ({ salida: { def: v.def, ataque: v.ataque, defensa: v.defensa } });

/** El jugador está bloqueado para usar cartas de ese Coste (Bloquear por Coste). */
function bloqueadoPorCoste(e: Estado, j: JugadorId, def: DefCarta): boolean {
  const b = marcasDe(e.jugadores[j]).bloqueoCoste;
  return Boolean(b && cumpleCoste(def.coste, b));
}

/** Tope de mano con lo que suman las habilidades continuas «Límite de mano extendido». */
function manoMaxima(e: Estado, j: JugadorId): number {
  let extra = 0;
  for (const { fuente, h } of aurasDe(e, j)) {
    if (requisitoCumplido(e, j, h.requisito, fuente)) {
      for (const ef of h.efectos) {
        extra += ef.tipo === "ampliar_mano" ? ef.n : 0;
      }
    }
  }
  return e.reglas.manoMaxima + extra;
}

/** −n de un stat que las auras del rival («Aura rival», continua) restan a los VTubers de `j`. */
function restaDeAuras(e: Estado, j: JugadorId, stat: "ataque" | "defensa" | "salud"): number {
  const r = rival(j);
  let total = 0;
  for (const { fuente, h } of aurasDe(e, r)) {
    if (requisitoCumplido(e, r, h.requisito, fuente)) {
      for (const ef of h.efectos) {
        total += ef.tipo === "aura_rival" && ef.stat === stat ? ef.n : 0;
      }
    }
  }
  return total;
}

/** Los tokens del catálogo v19 (hoja «Tokens_Invocables»). */
export const TOKENS: Record<TipoToken, DefCarta> = {
  suscriptor: { ...TOKEN_MOD, codigo: "TOKEN-SUSCRIPTOR", nombre: "Suscriptor", salud: 1, ataque: 1, defensa: 1, texto: "Token 1/1/1: al salir de la mesa desaparece." },
  donador: { ...TOKEN_MOD, codigo: "TOKEN-DONADOR", nombre: "Máximo Donador", salud: 2, ataque: 2, defensa: 2, texto: "Token 2/2/2: al salir de la mesa desaparece." },
  moderador: { ...TOKEN_MOD, codigo: "TOKEN-MODERADOR", nombre: "Moderador", salud: 3, ataque: 3, defensa: 3, texto: "Token 3/3/3: al salir de la mesa desaparece." },
};

/** Saca a `v` de la mesa y lo destierra (Desterrar y Desterrar por Coste); dispara «Al ser desterrado». */
function desterrarDeMesa(e: Estado, v: VtuberEnMesa, ev: Evento[]) {
  const quien = buscarEnMesa(e, v.uid)?.jugador ?? 0;
  const def = defDe(e, v.def);
  // «Al ser desterrado» (Zona de Graduados): el requisito se mira con la carta aún en mesa.
  const alGraduar = habilidadesDe(e, v).filter((h) => h.activador === "al_graduar" && requisitoCumplido(e, quien, h.requisito, v.uid));
  const carta = sacarDeMesa(e, v);
  ev.push({ tipo: "retirar", jugador: quien, uid: v.uid, destino: "fuera" });
  if (carta) {
    const dest = e.jugadores[carta.dueno];
    (dest.desterradas ??= []).push(carta);
    anotar(e, `${nombreDe(e, carta)} queda desterrado (fuera del juego).`);
  }
  dispararAlSalir(e, quien, v.uid, def, alGraduar, ev, salidaDe(v));
}

/**
 * Cadena (catálogo v19): una ventana de respuestas abierta (Contra-efecto, o Clipped ante un ataque).
 * Cuando ya no queda nada por responder, se cierra y los dos lados reaccionan «Al finalizar cadena».
 */
function cerrarCadena(e: Estado) {
  if (!e.cadenaAbierta || hayElecciones(e) || e.pendiente?.tipo === "respuesta") {
    return;
  }
  delete e.cadenaAbierta;
  marcarReaccion(e, 0, "al_finalizar_cadena");
  marcarReaccion(e, 1, "al_finalizar_cadena");
}

/** Anota una reacción (catálogo v19) para dispararla al cerrar la acción; ver `resolverReacciones`. */
function marcarReaccion(e: Estado, j: JugadorId, activador: Activador) {
  if (e.fase !== "juego") {
    return;
  }
  (e.reacciones ??= []).push({ jugador: j, activador });
}

/**
 * Reacciones del catálogo v19 («Al robar carta», «Al descartar», «Al recibir daño directo»…): se
 * disparan DESPUÉS de resolverse lo que las causó, al cerrar la acción, en los VTubers del jugador al
 * que le pasó. Cada habilidad reacciona una vez por turno (se anota en `habilidadesUsadas`, que se
 * limpia al empezar el turno de su controlador): así una que roba al robar no entra en bucle. Pasan
 * por `dispararHabilidades`, así que el rival puede anularlas o responder con Contra-efecto.
 */
function resolverReacciones(e: Estado, ev: Evento[]) {
  for (let vuelta = 0; e.reacciones?.length && vuelta < 20; vuelta++) {
    const lista = e.reacciones;
    e.reacciones = [];
    const hechas = new Set<string>();
    for (const { jugador, activador } of lista) {
      const clave = `${jugador}:${activador}`;
      if (hechas.has(clave) || e.fase !== "juego") {
        continue;
      }
      hechas.add(clave);
      for (const v of [...e.jugadores[jugador].mesa]) {
        if (!buscarEnMesa(e, v.uid) || sellado(v)) {
          continue;
        }
        const hs = habilidadesDe(e, v);
        const indices = hs.flatMap((h, i) => (h.activador === activador && !v.habilidadesUsadas.includes(i) ? [i] : []));
        if (!indices.length) {
          continue;
        }
        v.habilidadesUsadas.push(...indices);
        dispararHabilidades(e, jugador, v.uid, defDe(e, v.def), activador, ev, indices.map((i) => hs[i]));
      }
    }
    comprobarMuertes(e, ev);
  }
  delete e.reacciones;
}

function comprobarMuertes(e: Estado, ev: Evento[]) {
  let hubo = true;
  while (hubo && e.fase !== "fin") {
    hubo = false;
    for (const j of [0, 1] as const) {
      const jug = e.jugadores[j];
      const muertos = jug.mesa.filter((v) => v.salud <= 0);
      for (const v of muertos) {
        hubo = true;
        const def = defDe(e, v.def);
        // «Al Hiatus» mira el requisito con la carta aún en mesa (sus aliados siguen ahí), pero se
        // resuelve DESPUÉS de sacarla: si su efecto causa más daño, la comprobación anidada ya no
        // la vuelve a ver muerta (sin esto, un efecto de daño al morir entraba en bucle).
        const alMorir = habilidadesDe(e, v).filter(
          (h) => h.activador === "al_hiatus" && requisitoCumplido(e, j, h.requisito, v.uid),
        );
        const idx = jug.mesa.findIndex((x) => x.uid === v.uid);
        if (idx >= 0) {
          jug.mesa.splice(idx, 1);
        }
        // Va al Hiatus de su DUEÑO (si otro lo controlaba). Un token desaparece.
        const dueno = v.dueno ?? j;
        if (!def.token) {
          e.jugadores[dueno].hiatus.push({ uid: v.uid, def: v.def, dueno });
        }
        soltarOculta(e, v);
        ev.push({ tipo: "hiatus", jugador: j, uid: v.uid });
        anotar(e, `${def.nombre} se va al Hiatus.`);
        if (v.arma && v.armaDef) {
          e.jugadores[dueno].hiatus.push({ uid: v.arma, def: v.armaDef, dueno });
          ev.push({ tipo: "hiatus", jugador: j, uid: v.arma });
        }
        dispararAlSalir(e, j, v.uid, def, alMorir, ev, salidaDe(v));
      }
    }
  }
  comprobarFin(e, ev);
}

function iniciarTurno(e: Estado, j: JugadorId, ev: Evento[]) {
  const jug = e.jugadores[j];
  e.turno += 1;
  e.activo = j;
  vencerTemporales(e, ev);
  jug.turnosJugados += 1;
  jug.contadorViewers =
    jug.turnosJugados === 1 ? e.reglas.viewersIniciales : jug.contadorViewers + 1;
  jug.viewers = jug.contadorViewers;
  const m = marcasDe(jug);
  if (m.extraViewers) {
    // «Subir Viewers este turno» que le llegó fuera de su turno: lo recibe ahora.
    jug.viewers += m.extraViewers;
    ev.push({ tipo: "aviso", jugador: j, texto: `+${m.extraViewers} Viewers` });
    delete m.extraViewers;
  }
  if (m.drenaje) {
    // Drenar: el rival le quitó Viewers para este turno.
    const quita = Math.min(jug.viewers, m.drenaje);
    jug.viewers -= quita;
    m.drenaje = 0;
    if (quita) {
      ev.push({ tipo: "aviso", jugador: j, texto: `Drenado: −${quita} Viewers` });
    }
  }
  jug.jugadasTurno = 0;
  for (const v of jug.mesa) {
    v.agotado = false;
    v.enPreparacion = false;
    v.habilidadesUsadas = [];
    v.ataquesTurno = 0;
  }
  ev.push({ tipo: "turno", jugador: j, turno: e.turno });
  anotar(e, `Turno ${e.turno}: ${nombreJugador(j)} (${jug.viewers} Viewers).`);
  if (jug.escenario) {
    dispararHabilidades(e, j, null, defDe(e, jug.escenario.def), "inicio_turno", ev);
  }
  for (const v of [...jug.mesa]) {
    dispararHabilidades(e, j, v.uid, defDe(e, v.def), "inicio_turno", ev);
  }
  const salta = e.reglas.primeroNoRoba && j === e.primero && jug.turnosJugados === 1;
  if (!salta && e.fase !== "fin") {
    robar(e, j, 1, ev);
  }
}

/**
 * Cierre del turno de `j`: vuelven los VTubers prestados, bajan los estados de los VTubers que
 * controla y se borran sus marcas de un turno (Impuesto, Restringir, Anular…).
 */
function cerrarTurno(e: Estado, j: JugadorId, ev: Evento[]) {
  const jug = e.jugadores[j];
  for (const v of [...jug.mesa]) {
    if (v.prestado && v.dueno !== undefined && v.dueno !== j) {
      jug.mesa.splice(jug.mesa.indexOf(v), 1);
      const dueno = e.jugadores[v.dueno];
      v.prestado = false;
      const vuelveA = v.dueno;
      v.dueno = undefined;
      if (dueno.mesa.length < e.reglas.mesaMaxima) {
        dueno.mesa.push(v);
        ev.push({ tipo: "control", uid: v.uid, jugador: vuelveA });
      } else {
        if (!defDe(e, v.def).token) {
          dueno.hiatus.push({ uid: v.uid, def: v.def, dueno: vuelveA });
        }
        soltarOculta(e, v);
        ev.push({ tipo: "hiatus", jugador: j, uid: v.uid });
      }
      anotar(e, `${defDe(e, v.def).nombre} vuelve con su dueño.`);
    }
  }
  for (const v of jug.mesa) {
    if (v.sellado) {
      v.sellado -= 1;
    }
    if (v.paralizado) {
      v.paralizado -= 1;
    }
  }
  const m = marcasDe(jug);
  m.cegado = Math.max(0, m.cegado - 1);
  m.impuesto = 0;
  m.descuento = 0;
  m.anular = 0;
  m.sinAtacar = 0;
  m.sinHabilidades = 0;
  m.sinInvocar = 0;
  m.sinRobar = 0;
  delete m.bloqueoCoste;
  delete m.negarCoste;
  delete m.maxJugadas;
  delete m.desvio;
  if (m.hiatusSellado) {
    m.hiatusSellado -= 1;
  }
}

function finDeTurno(e: Estado, ev: Evento[]) {
  const j = e.activo;
  const jug = e.jugadores[j];
  e.cerrandoTurno = undefined;
  if (!e.finalDisparado) {
    // «Al final del turno» (catálogo v19, End Phase): Escenario y VTubers de quien cierra, una vez.
    e.finalDisparado = true;
    if (jug.escenario) {
      dispararHabilidades(e, j, null, defDe(e, jug.escenario.def), "al_final_turno", ev);
    }
    for (const v of [...jug.mesa]) {
      if (buscarEnMesa(e, v.uid)) {
        dispararHabilidades(e, j, v.uid, defDe(e, v.def), "al_final_turno", ev);
      }
    }
    comprobarMuertes(e, ev);
    if (terminada(e)) {
      return;
    }
    if (hayElecciones(e)) {
      // Lo que pidió elegir se responde antes de cerrar (`continuarTrasElecciones` vuelve aquí).
      e.cerrandoTurno = true;
      return;
    }
  }
  const tope = manoMaxima(e, j);
  const sobran = jug.mano.length - tope;
  if (sobran > 0) {
    // Tope de mano (Ritcher Code, 2026-12-19): quien se pasa elige qué sobrantes van al Hiatus. El
    // turno queda abierto hasta que elige (`continuarTrasElecciones` lo cierra).
    const el: Eleccion = {
      id: e.siguienteUid++,
      jugador: j,
      efecto: { tipo: "descartar", n: sobran },
      ctx: { jugador: j, fuente: null },
      resto: [],
    };
    prepararEleccion(e, el);
    el.texto = `Tienes más de ${tope} cartas: elige ${plural(sobran, "carta", "cartas")} para mandar al Hiatus`;
    if (!sinDecision(el)) {
      e.elecciones = [el];
      e.cerrandoTurno = true;
      return;
    }
    aplicarEleccion(e, el, (el.cartas ?? []).map((c) => c.uid), [], ev);
  }
  for (const p of e.jugadores) {
    for (const v of p.mesa) {
      v.ataqueTemporal = 0;
    }
  }
  delete e.finalDisparado;
  cerrarTurno(e, j, ev);
  iniciarTurno(e, rival(j), ev);
}

function nuevoVtuber(uid: string, def: DefCarta): VtuberEnMesa {
  return {
    uid,
    def: def.codigo,
    salud: def.salud,
    ataque: def.ataque,
    defensa: def.defensa,
    ataqueTemporal: 0,
    agotado: false,
    enPreparacion: !tiene(def, "debut"),
    arma: null,
    armaDef: null,
    habilidadesUsadas: [],
    ataquesTurno: 0,
  };
}

/** Resuelve un ataque ya declarado: a los PV (`objetivo` null) o choque contra un VTuber rival. */
function resolverAtaque(e: Estado, atacanteUid: string, objetivo: string | null, ev: Evento[]) {
  e.pendiente = null;
  const en = buscarEnMesa(e, atacanteUid);
  if (!en) {
    return;
  }
  const j = en.jugador;
  const atk = ataqueEfectivo(e, atacanteUid);
  const defA = defDe(e, en.v.def);
  if (!objetivo) {
    ev.push({ tipo: "golpe_directo", jugador: j, atacante: atacanteUid });
    danarJugador(e, rival(j), atk, ev);
    anotar(e, `${defA.nombre} ataca directo: −${atk} PV.`);
    roboDeVida(e, j, en.v, atk, ev);
    comprobarMuertes(e, ev);
    return;
  }
  const ob = buscarEnMesa(e, objetivo);
  if (!ob) {
    anotar(e, "El ataque se corta: el blanco ya no está.");
    return;
  }
  // Los dos se golpean a la vez.
  const atkO = ataqueEfectivo(e, objetivo);
  ev.push({ tipo: "choque", jugador: j, atacante: atacanteUid, objetivo });
  // Golpe preventivo: quien lo tiene este turno pega primero y, si tumba al otro, no recibe nada.
  const primeroAtk = en.v.primerGolpe === e.turno && ob.v.primerGolpe !== e.turno;
  const primeroDef = ob.v.primerGolpe === e.turno && en.v.primerGolpe !== e.turno;
  const nada: Dano = { aDefensa: 0, aSalud: 0, sobrante: 0 };
  let golpe: Dano;
  let devuelto: Dano;
  if (primeroDef) {
    devuelto = danarVtuber(e, en.v, atkO, ev, false, objetivo);
    golpe = en.v.salud > 0 ? danarVtuber(e, ob.v, atk, ev, false, atacanteUid) : nada;
  } else {
    golpe = danarVtuber(e, ob.v, atk, ev, false, atacanteUid);
    devuelto = primeroAtk && ob.v.salud <= 0 ? nada : danarVtuber(e, en.v, atkO, ev, false, objetivo);
  }
  roboDeVida(e, j, en.v, golpe.aDefensa + golpe.aSalud, ev);
  roboDeVida(e, ob.jugador, ob.v, devuelto.aDefensa + devuelto.aSalud, ev);
  anotar(e, `${defA.nombre} ataca a ${defDe(e, ob.v.def).nombre}.`);
  // Arrollar: si lo tumba, el daño que sobra va a los PV del rival.
  if (tieneEnMesa(defA, en.v, "arrollar") && ob.v.salud <= 0 && golpe.sobrante > 0) {
    ev.push({ tipo: "aviso", jugador: j, uid: atacanteUid, texto: `Arrollar: −${golpe.sobrante} PV` });
    danarJugador(e, rival(j), golpe.sobrante, ev);
  }
  comprobarMuertes(e, ev);
}

/**
 * Robo de vida (glosario de mad, 2026-12-19: «al atacar o infligir daño, recupera Vida»): el
 * controlador de `v` recupera en PV el daño de combate que hizo, sin pasar del valor inicial.
 */
function roboDeVida(e: Estado, j: JugadorId, v: VtuberEnMesa, hecho: number, ev: Evento[]) {
  if (hecho <= 0 || !tieneEnMesa(defDe(e, v.def), v, "robo_de_vida")) {
    return;
  }
  const jug = e.jugadores[j];
  const antes = jug.pv;
  jug.pv = Math.min(pvMaximo(e.reglas, j), jug.pv + hecho);
  if (jug.pv > antes) {
    ev.push({ tipo: "curar_jugador", jugador: j, n: jug.pv - antes });
    marcarReaccion(e, j, "al_curar_pv");
    ev.push({ tipo: "aviso", jugador: j, uid: v.uid, texto: `Robo de vida: +${jug.pv - antes} PV` });
    anotar(e, `${nombreJugador(j)}: ${defDe(e, v.def).nombre} roba ${jug.pv - antes} PV.`);
  }
}

/** ¿Puede el defensor responder con alguna Clipped a este ataque? */
function tieneRespuesta(e: Estado, j: JugadorId): boolean {
  return e.jugadores[j].mano.some((c) => tiene(defDe(e, c.def), "clipped") && !motivoParaNoJugar(e, j, c.uid));
}

function jugadasDe(e: Estado, j: JugadorId, c: CartaEnJuego): Accion[] {
  const def = defDe(e, c.def);
  if (def.objetivo === "ninguno") {
    return [{ tipo: "jugar", jugador: j, uid: c.uid }];
  }
  return objetivosDe(e, j, def).map((o) => ({ tipo: "jugar" as const, jugador: j, uid: c.uid, objetivo: o }));
}

/**
 * Donación N: cura a un VTuber propio elegido (hasta su Salud impresa + arma). Sin objetivo (un
 * VTuber con Donación al entrar, o un hechizo sin objetivo) cura los PV y, si ya están llenos, al
 * VTuber propio más herido. Antes, sin objetivo y con los PV llenos no pasaba NADA y sin aviso:
 * Ritcher Code lo reportó como «Donación no aplica el efecto» (2026-12-16).
 */
function donar(e: Estado, j: JugadorId, n: number, objetivo: string | undefined, ev: Evento[]) {
  const curarVtuber = (v: VtuberEnMesa) => {
    const cura = Math.max(0, Math.min(n, faltaDeSalud(e, v)));
    if (cura > 0) {
      v.salud += cura;
      ev.push({ tipo: "mejora", uid: v.uid, stat: "salud", n: cura });
      anotar(e, `${nombreJugador(j)}: Donación cura ${cura} de Salud a ${defDe(e, v.def).nombre}.`);
    }
    return cura;
  };
  const en = objetivo ? buscarEnMesa(e, objetivo) : null;
  if (en && en.jugador === j) {
    if (!curarVtuber(en.v)) {
      ev.push({ tipo: "aviso", jugador: j, texto: "Donación: Salud llena" });
    }
    return;
  }
  const jug = e.jugadores[j];
  const antes = jug.pv;
  jug.pv = Math.min(pvMaximo(e.reglas, j), jug.pv + n);
  if (jug.pv > antes) {
    ev.push({ tipo: "curar_jugador", jugador: j, n: jug.pv - antes });
    marcarReaccion(e, j, "al_curar_pv");
    anotar(e, `${nombreJugador(j)}: Donación recupera ${jug.pv - antes} PV.`);
    return;
  }
  const herido = [...jug.mesa].sort((a, b) => faltaDeSalud(e, b) - faltaDeSalud(e, a))[0];
  if (!herido || !curarVtuber(herido)) {
    ev.push({ tipo: "aviso", jugador: j, texto: "Donación: nada que curar" });
  }
}

/** Cuánta Salud le falta a un VTuber para volver a la impresa (más la de su arma). */
function faltaDeSalud(e: Estado, v: VtuberEnMesa): number {
  const tope = defDe(e, v.def).salud + (v.armaDef ? defDe(e, v.armaDef).salud : 0);
  return Math.max(0, tope - v.salud);
}

/**
 * Resub N: N cartas al azar del Hiatus vuelven al mazo, que se baraja. El aviso sale SIEMPRE (con
 * el Hiatus vacío también): sin él, la mesa no mostraba nada y parecía que Resub no hacía efecto.
 */
function resub(e: Estado, j: JugadorId, n: number, ev: Evento[]) {
  const jug = e.jugadores[j];
  let movidas = 0;
  for (let i = 0; i < n && jug.hiatus.length; i++) {
    const idx = Math.floor(azar(e) * jug.hiatus.length);
    const [carta] = jug.hiatus.splice(idx, 1);
    jug.vodUsados = jug.vodUsados.filter((u) => u !== carta.uid);
    jug.mazo.push(carta);
    movidas += 1;
  }
  if (movidas) {
    barajarMazo(e, jug.mazo);
    anotar(e, `${nombreJugador(j)}: Resub, ${movidas} carta${movidas === 1 ? "" : "s"} del Hiatus al mazo.`);
    ev.push({ tipo: "aviso", jugador: j, texto: `Resub: +${movidas} al mazo` });
  } else {
    ev.push({ tipo: "aviso", jugador: j, texto: "Resub: Hiatus vacío" });
  }
}

/** Raid N: trae un VTuber de Coste ≤ N (y ≤ Viewers que queden) de la mano o, si no, del mazo. */
function raid(e: Estado, j: JugadorId, n: number, ev: Evento[]) {
  const jug = e.jugadores[j];
  if (jug.mesa.length >= e.reglas.mesaMaxima || marcasDe(jug).sinInvocar) {
    return;
  }
  const tope = Math.min(n, jug.viewers);
  const apto = (c: CartaEnJuego) => {
    const d = defDe(e, c.def);
    return d.tipo === "vtuber" && d.coste <= tope;
  };
  const mejor = (lista: CartaEnJuego[]) =>
    lista.filter(apto).sort((a, b) => defDe(e, b.def).coste - defDe(e, a.def).coste)[0];
  const deMano = mejor(jug.mano);
  const carta = deMano ?? mejor(jug.mazo);
  if (!carta) {
    return;
  }
  const origen = deMano ? jug.mano : jug.mazo;
  origen.splice(origen.indexOf(carta), 1);
  const def = defDe(e, carta.def);
  jug.viewers -= def.coste;
  jug.mesa.push(nuevoVtuber(carta.uid, def));
  ev.push({ tipo: "jugar", jugador: j, uid: carta.uid });
  anotar(e, `${nombreJugador(j)}: Raid trae a ${def.nombre} (${def.coste}).`);
  // El VTuber que llega por Raid dispara su «al entrar», pero no encadena otro Raid.
  dispararHabilidades(e, j, carta.uid, def, "al_entrar", ev);
}

/** Palabras clave que se resuelven al jugar la carta (tras pagarla y ponerla en juego). */
function clavesAlJugar(e: Estado, j: JugadorId, def: DefCarta, objetivo: string | undefined, ev: Evento[]) {
  if (tiene(def, "donacion")) {
    donar(e, j, valorClave(def, "donacion", 2), objetivo, ev);
  }
  if (tiene(def, "resub")) {
    resub(e, j, valorClave(def, "resub", 2), ev);
  }
  if (tiene(def, "raid") && def.tipo === "vtuber") {
    raid(e, j, valorClave(def, "raid", 2), ev);
  }
}

/** Jugar una carta de la mano (o del Hiatus con VOD). Devuelve el error o null. */
function jugarCarta(e: Estado, j: JugadorId, accion: Extract<Accion, { tipo: "jugar" }>, ev: Evento[]): string | null {
  const jug = e.jugadores[j];
  const motivo = motivoParaNoJugar(e, j, accion.uid);
  if (motivo) {
    return motivo;
  }
  const enMano = jug.mano.findIndex((c) => c.uid === accion.uid);
  const origen = enMano >= 0 ? jug.mano : jug.hiatus;
  const idx = enMano >= 0 ? enMano : jug.hiatus.findIndex((c) => c.uid === accion.uid);
  const carta = origen[idx];
  const def = defDe(e, carta.def);
  if (def.objetivo !== "ninguno") {
    if (!accion.objetivo || !objetivosDe(e, j, def).includes(accion.objetivo)) {
      return "Elige un objetivo válido.";
    }
  }
  const coste = costeEfectivo(e, j, def);
  origen.splice(idx, 1);
  if (origen === jug.hiatus) {
    jug.vodUsados.push(carta.uid);
  }
  jug.viewers -= coste;
  jug.jugadasTurno += 1;
  marcasDe(jug).descuento = 0;
  ev.push({ tipo: "jugar", jugador: j, uid: carta.uid, objetivo: accion.objetivo });
  const como = origen === jug.hiatus ? " desde el Hiatus (VOD)" : e.activo !== j ? " en respuesta (Clipped)" : "";
  anotar(e, `${nombreJugador(j)}: juega ${def.nombre} (${coste})${como}.`);
  if (def.tipo === "vtuber") {
    jug.mesa.push(nuevoVtuber(carta.uid, def));
    dispararHabilidades(e, j, carta.uid, def, "al_entrar", ev);
    clavesAlJugar(e, j, def, accion.objetivo, ev);
    comprobarMuertes(e, ev);
  } else if (def.tipo === "arma") {
    const v = jug.mesa.find((x) => x.uid === accion.objetivo) as VtuberEnMesa;
    v.arma = carta.uid;
    v.armaDef = def.codigo;
    v.salud += def.salud;
    v.ataque += def.ataque;
    v.defensa += def.defensa;
    for (const stat of ["salud", "ataque", "defensa"] as const) {
      if (def[stat]) {
        ev.push({ tipo: "mejora", uid: v.uid, stat, n: def[stat] });
      }
    }
    resolverEfectos(e, def.efectos, { jugador: j, fuente: v.uid, objetivo: v.uid, origen: "arma" }, ev);
    // Habilidades «Al entrar» del Arma: se disparan al equiparla, a nombre de quien la porta.
    if (def.habilidades.length && !sellado(v)) {
      dispararHabilidades(e, j, v.uid, defDe(e, v.def), "al_entrar", ev, def.habilidades);
    }
    marcarReaccion(e, j, "al_equipar_arma");
    clavesAlJugar(e, j, def, accion.objetivo, ev);
  } else if (def.tipo === "escenario") {
    if (jug.escenario) {
      jug.hiatus.push(jug.escenario);
      ev.push({ tipo: "hiatus", jugador: j, uid: jug.escenario.uid });
    }
    jug.escenario = carta;
    resolverEfectos(e, def.efectos, { jugador: j, fuente: null, origen: "escenario", ...soloFaccionDe(def) }, ev);
    dispararHabilidades(e, j, null, def, "al_entrar", ev);
    // «Al activar Escenario» reacciona en los dos lados de la mesa.
    marcarReaccion(e, j, "al_activar_escenario");
    marcarReaccion(e, rival(j), "al_activar_escenario");
    clavesAlJugar(e, j, def, accion.objetivo, ev);
  } else {
    // Canje: si el rival dejó un Anular, se paga y va al Hiatus sin hacer nada.
    if (!anulado(e, j, undefined, ev, def.coste)) {
      const ctx: Contexto = { jugador: j, fuente: null, objetivo: accion.objetivo, origen: "hechizo" };
      // Un Contra-efecto del rival puede anular sus efectos (sus palabras clave, como Donación, sí ocurren).
      if (!abrirContraEfecto(e, ctx, def.efectos)) {
        resolverEfectos(e, def.efectos, ctx, ev);
      }
      clavesAlJugar(e, j, def, accion.objetivo, ev);
    }
    jug.hiatus.push(carta);
    ev.push({ tipo: "hiatus", jugador: j, uid: carta.uid });
    comprobarMuertes(e, ev);
  }
  return null;
}

// --- efectos del catálogo ampliado (mad, 2026-12-16) -------------------------------------------
//
// Las elecciones que el reglamento deja al jugador (qué carta descartar, cuál buscar, en qué orden
// dejar el tope del mazo…) las hace el jugador (Ritcher Code, 2026-12-17: «hay que quitar esos
// efectos de coste mayor; la acción debe ser a elección del jugador»). El efecto deja una `Eleccion`
// en `estado.elecciones` y la partida espera la acción `elegir`; ver «elecciones del jugador» más
// abajo. Lo que es al azar por diseño (el descarte del rival, Raid) sigue siendo al azar.

const nombreDe = (e: Estado, c: { def: string }) => defDe(e, c.def).nombre;
const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;

/** Cartas de una lista ordenadas de mayor a menor Coste (a igualdad, la que está más al final). */
function porCosteDesc(e: Estado, lista: CartaEnJuego[]): CartaEnJuego[] {
  return lista
    .map((c, i) => ({ c, i }))
    .sort((a, b) => defDe(e, b.c.def).coste - defDe(e, a.c.def).coste || b.i - a.i)
    .map((x) => x.c);
}

/** Descarta `n` cartas al azar de la mano de `j` (el descarte que obliga al rival). Devuelve cuántas. */
function descartarAlAzar(e: Estado, j: JugadorId, n: number, ev: Evento[]): number {
  const jug = e.jugadores[j];
  let hechas = 0;
  for (let i = 0; i < n && jug.mano.length; i++) {
    const carta = elegir(e, jug.mano) as CartaEnJuego;
    jug.mano.splice(jug.mano.indexOf(carta), 1);
    jug.hiatus.push(carta);
    ev.push({ tipo: "descartar", jugador: j, uid: carta.uid });
    anotar(e, `${nombreJugador(j)}: descarta ${nombreDe(e, carta)}.`);
    hechas += 1;
  }
  if (hechas) {
    marcarReaccion(e, j, "al_descartar");
  }
  return hechas;
}

/**
 * Saca a un VTuber de la mesa sin pasar por el Hiatus (Devolver, Desterrar, Transformar). Su Arma
 * va al Hiatus de su dueño. Devuelve la carta (con su dueño real) o null si es un token.
 */
function sacarDeMesa(e: Estado, v: VtuberEnMesa): CartaEnJuego | null {
  const en = buscarEnMesa(e, v.uid);
  if (!en) {
    return null;
  }
  const jug = e.jugadores[en.jugador];
  jug.mesa.splice(jug.mesa.indexOf(en.v), 1);
  const dueno = v.dueno ?? en.jugador;
  if (v.arma && v.armaDef) {
    e.jugadores[dueno].hiatus.push({ uid: v.arma, def: v.armaDef, dueno });
  }
  soltarOculta(e, v);
  return defDe(e, v.def).token ? null : { uid: v.uid, def: v.def, dueno };
}

/** Una carta boca abajo que sale de la mesa: la carta real va al Hiatus de su dueño. */
function soltarOculta(e: Estado, v: VtuberEnMesa) {
  if (v.oculta) {
    e.jugadores[v.oculta.dueno].hiatus.push(v.oculta);
    v.oculta = undefined;
  }
}

/** Pone una carta en un mazo: arriba, al fondo o barajada. */
function alMazo(e: Estado, j: JugadorId, carta: CartaEnJuego, destino: "arriba" | "fondo" | "barajar") {
  const mazo = e.jugadores[j].mazo;
  if (destino === "arriba") {
    mazo.unshift(carta);
  } else {
    mazo.push(carta);
    if (destino === "barajar") {
      barajarMazo(e, mazo);
    }
  }
}

/** Pone en juego un VTuber gratis (Invocar, Token, Transformar). Dispara su «al entrar». */
function ponerEnMesa(e: Estado, j: JugadorId, carta: CartaEnJuego, ev: Evento[], listo = false) {
  const def = defDe(e, carta.def);
  const v = nuevoVtuber(carta.uid, def);
  if (listo) {
    v.enPreparacion = false;
  }
  e.jugadores[j].mesa.push(v);
  ev.push({ tipo: "jugar", jugador: j, uid: carta.uid });
  dispararHabilidades(e, j, carta.uid, def, "al_entrar", ev);
  return v;
}

const hayHueco = (e: Estado, j: JugadorId) => e.jugadores[j].mesa.length < e.reglas.mesaMaxima;

/** Toma el VTuber rival `v` (Robar control / Tomar prestado); quién lo elige lo decide `elecciones`. */
function tomarControl(e: Estado, j: JugadorId, v: VtuberEnMesa, temporal: boolean, ev: Evento[]) {
  const r = rival(j);
  const mesaR = e.jugadores[r].mesa;
  mesaR.splice(mesaR.indexOf(v), 1);
  const dueno = v.dueno ?? r;
  v.dueno = dueno === j ? undefined : dueno;
  v.prestado = temporal && dueno !== j;
  // Prestado llega listo para atacar este turno; robado para siempre, «en preparación».
  v.agotado = false;
  v.enPreparacion = !temporal;
  v.ataquesTurno = 0;
  v.habilidadesUsadas = [];
  e.jugadores[j].mesa.push(v);
  ev.push({ tipo: "control", uid: v.uid, jugador: j });
  ev.push({ tipo: "aviso", jugador: j, uid: v.uid, texto: temporal ? "Prestado este turno" : "¡Ahora es tuyo!" });
  anotar(e, `${nombreJugador(j)}: ${temporal ? "toma prestado" : "roba el control de"} ${defDe(e, v.def).nombre}.`);
}

/**
 * El ataque que se está declarando (mientras corren sus «Al atacar» y «Al ser atacado») o el que
 * espera respuesta o elecciones: lo que `redirigir_ataque` puede desviar. Se cambia en sitio.
 */
function golpeEnCurso(e: Estado): { atacante: string; objetivo: string | null } | null {
  if (e.golpe) {
    return e.golpe;
  }
  return e.pendiente?.tipo === "respuesta" ? e.pendiente : null;
}

/**
 * A qué VTubers puede ir un ataque desviado: los de `alcance` que no son el blanco actual ni el
 * atacante. Propios (glosario H-55) o del lado del atacante (catálogo v19, RDR-0181/0182: que se
 * golpee con un aliado suyo). Los «al azar» sortean entre los que sirven.
 */
function blancosDeRedireccion(
  e: Estado,
  alcance: Alcance,
  ctx: Contexto,
  golpe: { atacante: string; objetivo: string | null },
): VtuberEnMesa[] {
  const sirve = (v: VtuberEnMesa) => v.uid !== golpe.objetivo && v.uid !== golpe.atacante;
  const sortear = (lista: VtuberEnMesa[]) => {
    const v = elegir(e, lista.filter(sirve));
    return v ? [v] : [];
  };
  if (alcance === "propio_aleatorio" || alcance === "otro_propio_aleatorio") {
    return sortear(e.jugadores[ctx.jugador].mesa.filter((x) => alcance === "propio_aleatorio" || x.uid !== ctx.fuente));
  }
  if (alcance === "rival_aleatorio") {
    return sortear(e.jugadores[rival(ctx.jugador)].mesa);
  }
  return objetivosDeAlcance(e, alcance, ctx).filter(sirve);
}

function resolverEfectoNuevo(e: Estado, ef: Efecto, ctx: Contexto, ev: Evento[]) {
  const j = ctx.jugador;
  const r = rival(j);
  const jug = e.jugadores[j];
  const aviso = (texto: string, uid?: string, quien: JugadorId = j) => ev.push({ tipo: "aviso", jugador: quien, uid, texto });
  switch (ef.tipo) {
    // --- mano y mazo ---
    case "descartar_rival": {
      const n = descartarAlAzar(e, r, ef.n, ev);
      aviso(n ? `El rival descarta ${n}` : "La mano rival está vacía", undefined, r);
      break;
    }
    case "moler": {
      const quien = ef.lado === "rival" ? r : j;
      const mazo = e.jugadores[quien].mazo;
      const molidas = mazo.splice(0, ef.n);
      e.jugadores[quien].hiatus.push(...molidas);
      for (const c of molidas) {
        ev.push({ tipo: "descartar", jugador: quien, uid: c.uid });
      }
      aviso(`Moler: ${molidas.length} al Hiatus`, undefined, quien);
      break;
    }
    // --- mesa y zonas ---
    case "token": {
      for (let i = 0; i < ef.n && hayHueco(e, j); i++) {
        e.defs[TOKEN_MOD.codigo] = TOKEN_MOD;
        ponerEnMesa(e, j, { uid: `t${e.siguienteUid++}`, def: TOKEN_MOD.codigo, dueno: j }, ev);
        marcarReaccion(e, j, "al_invocar_token");
      }
      break;
    }
    case "enviar_al_hiatus":
      for (const v of objetivosDeAlcance(e, ef.alcance, ctx)) {
        v.salud = 0;
      }
      break;
    case "devolver":
      for (const v of objetivosDeAlcance(e, ef.alcance, ctx)) {
        const quien = buscarEnMesa(e, v.uid)?.jugador ?? j;
        const carta = sacarDeMesa(e, v);
        ev.push({ tipo: "retirar", jugador: quien, uid: v.uid, destino: ef.destino === "mano" ? "mano" : "mazo" });
        if (carta) {
          if (ef.destino === "mano") {
            e.jugadores[carta.dueno].mano.push(carta);
          } else {
            alMazo(e, carta.dueno, carta, ef.destino);
          }
          anotar(e, `${nombreDe(e, carta)} vuelve ${ef.destino === "mano" ? "a la mano" : "al mazo"}.`);
        }
      }
      break;
    case "girar":
      for (const v of objetivosDeAlcance(e, ef.alcance, ctx)) {
        v.agotado = true;
        aviso("Girado", v.uid);
      }
      break;
    case "preparar":
      for (const v of objetivosDeAlcance(e, ef.alcance, ctx)) {
        v.agotado = false;
        v.enPreparacion = false;
        v.ataquesTurno = 0;
        aviso("¡Listo para atacar!", v.uid);
      }
      break;
    case "desterrar":
      for (const v of objetivosDeAlcance(e, ef.alcance, ctx)) {
        desterrarDeMesa(e, v, ev);
      }
      break;
    // --- stats y daño ---
    case "bajar_ataque":
    case "bajar_ataque_faccion": {
      let n = ef.tipo === "bajar_ataque" ? ef.n : 0;
      if (ef.tipo === "bajar_ataque_faccion") {
        const yo = ctx.fuente ? jug.mesa.find((x) => x.uid === ctx.fuente) : undefined;
        n = yo && defDe(e, yo.def).facciones.length ? 1 + aliadosDeFaccion(e, j, yo.uid).length : 0;
      }
      if (n <= 0) {
        break;
      }
      for (const v of objetivosDeAlcance(e, ef.alcance, ctx)) {
        v.ataque -= n;
        ev.push({ tipo: "mejora", uid: v.uid, stat: "ataque", n: -n });
        if (ataqueEfectivo(e, v.uid) <= 0) {
          v.salud = 0; // con el Ataque en 0, al Hiatus
          aviso("Ataque en 0: al Hiatus", v.uid);
        }
      }
      break;
    }
    case "bajar_defensa":
      for (const v of objetivosDeAlcance(e, ef.alcance, ctx)) {
        if (tieneEnMesa(defDe(e, v.def), v, "mod_shield")) {
          aviso("Mod Shield", v.uid);
          continue;
        }
        const baja = Math.min(v.defensa, ef.n);
        gastarDefensa(v, baja);
        if (baja) {
          ev.push({ tipo: "mejora", uid: v.uid, stat: "defensa", n: -baja });
        }
      }
      break;
    case "curar":
      for (const v of objetivosDeAlcance(e, ef.alcance, ctx)) {
        const cura = Math.min(ef.n, faltaDeSalud(e, v));
        if (cura > 0) {
          v.salud += cura;
          ev.push({ tipo: "mejora", uid: v.uid, stat: "salud", n: cura });
        } else {
          aviso("Salud llena", v.uid);
        }
      }
      break;
    // --- recursos ---
    case "viewers_permanentes":
      jug.contadorViewers += ef.n;
      jug.viewers += ef.n;
      marcarReaccion(e, j, "al_ganar_viewers");
      aviso(`+${ef.n} Viewers para siempre`);
      break;
    case "descuento":
      marcasDe(jug).descuento += ef.n;
      aviso(`Próxima carta −${ef.n} de Coste`);
      break;
    case "impuesto":
      marcasDe(e.jugadores[r]).impuesto += ef.n;
      aviso(`Impuesto: +${ef.n} de Coste`, undefined, r);
      break;
    case "drenar":
      marcasDe(e.jugadores[r]).drenaje += ef.n;
      jug.viewers += ef.n;
      marcarReaccion(e, j, "al_ganar_viewers");
      aviso(`Drena ${ef.n} Viewers`);
      // Que el rival vea lo que pierde: se le descuenta al empezar su turno.
      aviso(`−${ef.n} Viewers en su próximo turno`, undefined, r);
      break;
    // --- control y turno ---
    case "anular":
      marcasDe(e.jugadores[r]).anular += 1;
      aviso("Anulará su próximo efecto", undefined, r);
      break;
    case "restringir": {
      const m = marcasDe(e.jugadores[r]);
      const campo = ({ atacar: "sinAtacar", habilidades: "sinHabilidades", invocar: "sinInvocar", robar: "sinRobar" } as const)[ef.que];
      m[campo] = 1;
      const texto = { atacar: "no puede atacar", habilidades: "sin habilidades", invocar: "no puede invocar", robar: "no puede robar" }[ef.que];
      aviso(`Restringido: ${texto}`, undefined, r);
      break;
    }
    case "sellar":
    case "paralizar":
      for (const v of objetivosDeAlcance(e, ef.alcance, ctx)) {
        if (ef.tipo === "sellar") {
          v.sellado = Math.max(v.sellado ?? 0, ef.n);
        } else {
          v.paralizado = Math.max(v.paralizado ?? 0, ef.n);
        }
        aviso(ef.tipo === "sellar" ? "¡Sellada!" : "¡Parálisis!", v.uid);
        anotar(e, `${defDe(e, v.def).nombre}: ${ef.tipo === "sellar" ? "carta sellada" : "parálisis"}.`);
      }
      break;
    case "cegar": {
      const m = marcasDe(e.jugadores[r]);
      m.cegado = Math.max(m.cegado, ef.n);
      aviso("¡Ceguera! Mano a oscuras", undefined, r);
      break;
    }
    case "tope_rival_boca_abajo": {
      const mazoR = e.jugadores[r].mazo;
      if (!hayHueco(e, j) || !mazoR.length) {
        aviso(mazoR.length ? "Mesa llena" : "El mazo rival está vacío");
        break;
      }
      const carta = mazoR.shift() as CartaEnJuego;
      e.defs[TOKEN_BOCA_ABAJO.codigo] = TOKEN_BOCA_ABAJO;
      const v = ponerEnMesa(e, j, { uid: `t${e.siguienteUid++}`, def: TOKEN_BOCA_ABAJO.codigo, dueno: j }, ev);
      v.oculta = carta;
      aviso("Carta del rival boca abajo", v.uid);
      anotar(e, `${nombreJugador(j)}: pone boca abajo en su mesa la primera carta del mazo rival.`);
      break;
    }
    // --- palabras clave y Defensa con duración (matriz de Ritcher, fase 1) ---
    case "otorgar_clave": {
      const vence = venceDe(e, j, ef.duracion);
      for (const v of objetivosDeAlcance(e, ef.alcance, ctx)) {
        const lista = (v.clavesOtorgadas ??= []);
        const ya = lista.find((c) => c.clave === ef.clave);
        if (!ya) {
          lista.push(vence === undefined ? { clave: ef.clave } : { clave: ef.clave, vence });
        } else if (ya.vence !== undefined && (vence === undefined || vence > ya.vence)) {
          // Dos veces la misma: queda la que dura más.
          ya.vence = vence;
          if (vence === undefined) {
            delete ya.vence;
          }
        }
        if (ef.clave === "debut") {
          // Debut otorgado: ya no espera al próximo turno para atacar.
          v.enPreparacion = false;
        }
        if (ef.clave === "ataque_multiple" && v.ataquesTurno) {
          // Ataque doble dado «al atacar»: el primer ataque ya lo había agotado.
          v.agotado = v.ataquesTurno >= ataquesPorTurno(defDe(e, v.def), v);
        }
        aviso(`Gana ${PALABRAS_CLAVE[ef.clave].nombre}`, v.uid);
      }
      break;
    }
    // --- catálogo v19 de mad (2026-12-21) ---
    case "bloquear_por_coste": {
      const quien = ef.lado === "rival" ? r : j;
      marcasDe(e.jugadores[quien]).bloqueoCoste = { comparador: ef.comparador, n: ef.n };
      aviso(`Bloqueado: ${textoCoste(ef)}`, undefined, quien);
      break;
    }
    case "destruir_por_coste":
      for (const v of objetivosDeAlcance(e, ef.alcance, ctx).filter((x) => cumpleCoste(defDe(e, x.def).coste, ef))) {
        v.salud = 0;
      }
      break;
    case "desterrar_por_coste":
      for (const v of objetivosDeAlcance(e, ef.alcance, ctx).filter((x) => cumpleCoste(defDe(e, x.def).coste, ef))) {
        desterrarDeMesa(e, v, ev);
      }
      break;
    case "negar_por_coste":
      marcasDe(e.jugadores[r]).negarCoste = { comparador: ef.comparador, n: ef.n };
      aviso(`Anulará su próximo efecto de ${textoCoste(ef)}`, undefined, r);
      break;
    case "danar_dividido":
      for (let i = 0; i < ef.n; i++) {
        const v = elegir(e, e.jugadores[r].mesa.filter((x) => x.salud > 0 && !esInmune(e, x, ctx.origen, ctx.facciones)));
        if (!v) {
          break;
        }
        danarVtuber(e, v, 1, ev, true);
      }
      break;
    case "reflejar_dano": {
      const ultimo = jug.ultimoDano;
      const n = ultimo && ultimo.turno === e.turno ? ultimo.n : 0;
      if (n) {
        aviso(`Refleja ${n} de daño`);
        danarJugador(e, r, n, ev);
      } else {
        aviso("No hay daño que reflejar");
      }
      break;
    }
    case "escudo":
      for (const v of objetivosDeAlcance(e, ef.alcance, ctx)) {
        v.escudo = true;
        aviso("Escudo", v.uid);
      }
      break;
    case "primer_golpe":
      for (const v of objetivosDeAlcance(e, ef.alcance, ctx)) {
        v.primerGolpe = e.turno;
        aviso("Golpea primero", v.uid);
      }
      break;
    case "transferir_stats": {
      const s0 = ctx.salida;
      if (!s0) {
        aviso("No hay stats que pasar");
        break;
      }
      const impreso = defDe(e, s0.def);
      const atk = Math.max(0, s0.ataque - impreso.ataque);
      const def = Math.max(0, s0.defensa - impreso.defensa);
      for (const v of objetivosDeAlcance(e, ef.alcance, ctx)) {
        v.ataque += atk;
        v.defensa += def;
        aviso(`Recibe +${atk} Ataque y +${def} Defensa`, v.uid);
      }
      break;
    }
    case "contador_hype": {
      const v = ctx.fuente ? jug.mesa.find((x) => x.uid === ctx.fuente) : undefined;
      if (!v) {
        break;
      }
      v.hype = (v.hype ?? 0) + ef.n;
      v.ataque += ef.n;
      ev.push({ tipo: "mejora", uid: v.uid, stat: "ataque", n: ef.n });
      aviso(`Hype +${ef.n}`, v.uid);
      break;
    }
    case "ajustar_viewers": {
      const quienes: JugadorId[] = ef.quien === "ambos" ? [j, r] : [ef.quien === "rival" ? r : j];
      const signo = ef.sentido === "sube" ? 1 : -1;
      for (const q of quienes) {
        const p = e.jugadores[q];
        if (ef.modoViewers === "permanente") {
          p.contadorViewers = Math.max(1, p.contadorViewers + signo * ef.n);
        }
        if (ef.modoViewers === "turno" && q !== e.activo) {
          // Fuera de su turno sus Viewers se rellenan al empezar el suyo: se lo guardamos para entonces
          // (antes se perdía y el efecto no hacía nada; Ritcher, 2026-12-22).
          const m = marcasDe(p);
          if (signo > 0) {
            m.extraViewers = (m.extraViewers ?? 0) + ef.n;
          } else {
            m.drenaje += ef.n;
          }
          aviso(`${signo > 0 ? "+" : "−"}${ef.n} Viewers en su próximo turno`, undefined, q);
          continue;
        }
        p.viewers = Math.max(0, p.viewers + signo * ef.n);
        if (signo > 0) {
          marcarReaccion(e, q, "al_ganar_viewers");
        }
        aviso(`${signo > 0 ? "+" : "−"}${ef.n} Viewers${ef.modoViewers === "permanente" ? " de tope" : ""}`, undefined, q);
      }
      break;
    }
    case "reembolso": {
      const n = Math.min(ef.n, Math.max(0, jug.contadorViewers - jug.viewers));
      if (n) {
        jug.viewers += n;
        marcarReaccion(e, j, "al_ganar_viewers");
      }
      aviso(n ? `Reembolso: +${n} Viewers` : "Nada que reembolsar");
      break;
    }
    case "pv_a_viewers":
      if (jug.pv <= ef.n) {
        aviso("No le alcanzan los PV");
        break;
      }
      jug.pv -= ef.n;
      jug.viewers += ef.n;
      ev.push({ tipo: "dano_jugador", jugador: j, n: ef.n });
      marcarReaccion(e, j, "al_ganar_viewers");
      aviso(`Paga ${ef.n} PV: +${ef.n} Viewers`);
      break;
    case "quitar_arma":
      for (const v of objetivosDeAlcance(e, ef.alcance, ctx)) {
        if (!v.arma || !v.armaDef) {
          continue;
        }
        const arma = defDe(e, v.armaDef);
        const quien = buscarEnMesa(e, v.uid)?.jugador ?? j;
        const carta: CartaEnJuego = { uid: v.arma, def: v.armaDef, dueno: v.dueno ?? quien };
        v.ataque = Math.max(0, v.ataque - arma.ataque);
        v.defensa = Math.max(0, v.defensa - arma.defensa);
        v.salud = Math.max(1, v.salud - arma.salud);
        v.arma = null;
        v.armaDef = null;
        if (ef.destino === "mano") {
          e.jugadores[carta.dueno].mano.push(carta);
          ev.push({ tipo: "retirar", jugador: quien, uid: carta.uid, destino: "mano" });
        } else {
          e.jugadores[carta.dueno].hiatus.push(carta);
          ev.push({ tipo: "hiatus", jugador: quien, uid: carta.uid });
        }
        aviso(`Pierde ${arma.nombre}`, v.uid, quien);
      }
      break;
    case "devolver_escenario":
    case "destruir_escenario": {
      const quien = ef.lado === "rival" ? r : j;
      const p = e.jugadores[quien];
      const carta = p.escenario;
      if (!carta) {
        aviso("No hay Escenario", undefined, quien);
        break;
      }
      p.escenario = null;
      const dueno = e.jugadores[carta.dueno];
      if (ef.tipo === "devolver_escenario") {
        dueno.mano.push(carta);
        ev.push({ tipo: "retirar", jugador: quien, uid: carta.uid, destino: "mano" });
      } else {
        dueno.hiatus.push(carta);
        ev.push({ tipo: "hiatus", jugador: quien, uid: carta.uid });
      }
      aviso(ef.tipo === "devolver_escenario" ? "El Escenario vuelve a la mano" : "El Escenario se va al Hiatus", undefined, quien);
      break;
    }
    case "invocar_token": {
      const def = TOKENS[ef.token];
      for (let i = 0; i < ef.n && hayHueco(e, j); i++) {
        e.defs[def.codigo] = def;
        ponerEnMesa(e, j, { uid: `t${e.siguienteUid++}`, def: def.codigo, dueno: j }, ev);
        marcarReaccion(e, j, "al_invocar_token");
      }
      break;
    }
    case "revivir_portador": {
      // En un Arma «Al ir al Hiatus»: la fuente es el VTuber que la portaba, que se fue con ella.
      const dueno = ctx.fuente ? [j, r].find((q) => e.jugadores[q].hiatus.some((c) => c.uid === ctx.fuente)) : undefined;
      if (dueno === undefined || !hayHueco(e, j)) {
        aviso("El portador no vuelve");
        break;
      }
      const hiatus = e.jugadores[dueno].hiatus;
      const carta = hiatus.splice(hiatus.findIndex((c) => c.uid === ctx.fuente), 1)[0];
      const v = ponerEnMesa(e, j, carta, ev);
      if (carta.dueno !== j) {
        v.dueno = carta.dueno;
      }
      aviso(`${nombreDe(e, carta)} vuelve a la mesa`, carta.uid);
      break;
    }
    case "recuperar_arma": {
      const i = jug.hiatus.map((c) => defDe(e, c.def).tipo).lastIndexOf("arma");
      if (i < 0) {
        aviso("No hay Armas en tu Hiatus");
        break;
      }
      const carta = jug.hiatus.splice(i, 1)[0];
      jug.mano.push(carta);
      ev.push({ tipo: "robar", jugador: j, uid: carta.uid });
      aviso(`Recupera ${nombreDe(e, carta)}`);
      break;
    }
    case "sellar_hiatus": {
      const m = marcasDe(e.jugadores[r]);
      m.hiatusSellado = Math.max(m.hiatusSellado ?? 0, ef.n);
      aviso(`Hiatus sellado ${plural(ef.n, "turno", "turnos")}`, undefined, r);
      break;
    }
    case "barajar_mano": {
      const quien = ef.lado === "rival" ? r : j;
      const mano = e.jugadores[quien].mano;
      let n = 0;
      for (; n < ef.n && mano.length; n++) {
        const carta = elegir(e, mano) as CartaEnJuego;
        mano.splice(mano.indexOf(carta), 1);
        alMazo(e, carta.dueno, carta, "barajar");
      }
      aviso(n ? `${plural(n, "carta", "cartas")} de la mano al mazo` : "La mano está vacía", undefined, quien);
      break;
    }
    case "adivinar_tope": {
      const quien = ef.lado === "rival" ? r : j;
      const mazo = e.jugadores[quien].mazo;
      const tope = mazo[0];
      if (!tope) {
        aviso("El mazo está vacío", undefined, quien);
        break;
      }
      const def = defDe(e, tope.def);
      aviso(`Tope: ${def.nombre}`, undefined, quien);
      anotar(e, `${nombreJugador(j)} adivina el tope: ${def.nombre}.`);
      if (def.tipo !== ef.tipoCarta) {
        break;
      }
      if (def.tipo === "vtuber" && hayHueco(e, j)) {
        mazo.shift();
        const v = ponerEnMesa(e, j, tope, ev);
        if (tope.dueno !== j) {
          v.dueno = tope.dueno;
        }
      } else if (quien === j) {
        robar(e, j, 1, ev);
      } else {
        mazo.shift();
        e.jugadores[quien].hiatus.push(tope);
        ev.push({ tipo: "hiatus", jugador: quien, uid: tope.uid });
      }
      break;
    }
    case "modo_lento":
      marcasDe(e.jugadores[r]).maxJugadas = ef.n;
      aviso(`Modo lento: ${plural(ef.n, "carta", "cartas")}`, undefined, r);
      break;
    case "extender_estados":
      for (const v of e.jugadores[r].mesa) {
        if (v.sellado) {
          v.sellado += ef.n;
        }
        if (v.paralizado) {
          v.paralizado += ef.n;
        }
      }
      aviso(`Sus estados duran ${plural(ef.n, "turno", "turnos")} más`, undefined, r);
      break;
    case "reiniciar_opt":
      for (const v of objetivosDeAlcance(e, ef.alcance, ctx)) {
        v.habilidadesUsadas = [];
        aviso("Puede usar sus habilidades otra vez", v.uid);
      }
      break;
    case "redirigir_efecto": {
      const hacia = objetivosDeAlcance(e, ef.alcance, ctx)[0];
      if (!hacia) {
        aviso("No hay a quién desviar");
        break;
      }
      marcasDe(e.jugadores[r]).desvio = { hacia: hacia.uid, origen: ef.origen };
      aviso("Desvío preparado", hacia.uid);
      break;
    }
    case "sin_negacion":
      marcasDe(jug).blindado = e.turno;
      aviso("Este turno no le pueden anular nada");
      break;
    case "repetir_canje": {
      // El último Canje del Hiatus propio que no sea otro «repetir» (si no, se llamarían en bucle).
      const repetible = (c: CartaEnJuego) => {
        const d = defDe(e, c.def);
        return d.tipo === "hechizo" && d.efectos.length > 0 && !d.efectos.some((x) => x.tipo === "repetir_canje");
      };
      const i = jug.hiatus.map(repetible).lastIndexOf(true);
      if (i < 0) {
        aviso("No hay Canje que repetir");
        break;
      }
      const carta = jug.hiatus[i];
      const def = defDe(e, carta.def);
      aviso(`Repite ${def.nombre}`);
      anotar(e, `${nombreJugador(j)} repite ${def.nombre}.`);
      if (ef.luego === "desterrar") {
        jug.hiatus.splice(i, 1);
        (jug.desterradas ??= []).push(carta);
      }
      resolverEfectos(e, def.efectos, { jugador: j, fuente: null, origen: "hechizo" }, ev);
      break;
    }
    case "redirigir_ataque": {
      const golpe = golpeEnCurso(e);
      if (!golpe || buscarEnMesa(e, golpe.atacante)?.jugador !== r) {
        aviso("No hay un ataque rival que desviar");
        break;
      }
      const nuevo = blancosDeRedireccion(e, ef.alcance, ctx, golpe)[0];
      if (!nuevo) {
        aviso("No hay otro VTuber al que desviar el ataque");
        break;
      }
      golpe.objetivo = nuevo.uid;
      aviso(`Desvía el ataque a ${defDe(e, nuevo.def).nombre}`, nuevo.uid);
      anotar(e, `El ataque se desvía a ${defDe(e, nuevo.def).nombre}.`);
      break;
    }
    case "defensa_temporal": {
      const vence = venceDe(e, j, ef.hasta) as number;
      for (const v of objetivosDeAlcance(e, ef.alcance, ctx)) {
        v.defensa += ef.n;
        (v.defensaTemporal ??= []).push({ n: ef.n, vence });
        ev.push({ tipo: "mejora", uid: v.uid, stat: "defensa", n: ef.n });
      }
      break;
    }
    default:
      break;
  }
}

// --- elecciones del jugador (Ritcher Code, 2026-12-17) -------------------------------------
//
// Un efecto que pide elegir (qué descartar, qué buscar, en qué orden dejar el tope…) deja una
// `Eleccion` en `estado.elecciones` y corta ahí su habilidad: el resto (`resto`) se resuelve cuando
// llega la acción `elegir`. Si no hay nada que decidir (una sola opción, ninguna, o tantas como hay
// que tomar) se resuelve sola en el acto, como antes. Mientras haya cola no se puede hacer otra cosa
// que elegir (ni atacar, ni jugar, ni responder): `aplicarAccion` lo revisa primero.

/** Efectos que dejan la decisión al jugador. */
const PIDEN_ELECCION = new Set<Efecto["tipo"]>([
  "descartar",
  "filtrar",
  "buscar",
  "mirar_tope",
  "reordenar_tope",
  "invocar",
  "transformar",
  "copiar",
  "tomar_prestado",
  "robar_control",
  "sacrificar",
  "recuperar_del_hiatus",
  "reciclar",
  "desterrar_hiatus",
  "invocar_de_mano_rival",
  "rescatar_desterrada",
  "buscar_y_enviar",
  "mirar_mano",
  "robar_mano_rival",
]);

/** Hay elecciones sin responder (la partida espera la acción `elegir`). */
export function hayElecciones(e: Estado): boolean {
  return e.fase === "juego" && Boolean(e.elecciones?.length);
}

/** La elección que toca responder ahora (lista para mostrarse), o null. */
export function eleccionActual(e: Estado): Eleccion | null {
  const el = hayElecciones(e) ? (e.elecciones as Eleccion[])[0] : null;
  return el?.preparada ? el : null;
}

const zonaDe = (e: Estado, j: JugadorId, origen: "mano" | "mazo" | "hiatus") => e.jugadores[j][origen];

/** Llena las opciones de una elección con la partida de AHORA (lo que hay en mano, mazo, mesa…). */
function prepararEleccion(e: Estado, el: Eleccion) {
  const ef = el.efecto;
  const j = el.jugador;
  const r = rival(j);
  const jug = e.jugadores[j];
  const uno = (cartas: CartaEnJuego[], texto: string) => {
    el.cartas = cartas;
    el.min = el.max = cartas.length ? 1 : 0;
    el.texto = texto;
  };
  el.preparada = true;
  el.modo = "elegir";
  el.cartas = [];
  el.min = el.max = 0;
  llenarOpciones(e, el, ef, j, r, jug, uno);
  // Copias: las opciones NO pueden ser los mismos objetos que las cartas del mazo o la mano. Si lo
  // fueran, al ocultar el mazo para mandar la partida por la red (`vistaDe`) también se ocultarían
  // las opciones, y quien busca vería sus cartas boca abajo.
  el.cartas = (el.cartas ?? []).map((c) => ({ ...c }));
}

function llenarOpciones(
  e: Estado,
  el: Eleccion,
  ef: Efecto,
  j: JugadorId,
  r: JugadorId,
  jug: Estado["jugadores"][number],
  uno: (cartas: CartaEnJuego[], texto: string) => void,
) {
  if (alcanceElegido(ef)) {
    const lado = (ef as { alcance: Alcance }).alcance === "rival_elegido" ? r : j;
    // Redirección: el blanco actual del ataque no es opción (desviarlo a él no cambia nada).
    const golpe = ef.tipo === "redirigir_ataque" ? golpeEnCurso(e) : null;
    // Destruir / Desterrar por Coste: solo los que pasan el filtro.
    const porCoste = ef.tipo === "destruir_por_coste" || ef.tipo === "desterrar_por_coste" ? ef : null;
    const aptas = e.jugadores[lado].mesa
      .filter((v) => !esInmune(e, v, el.ctx.origen, el.ctx.facciones) && v.uid !== golpe?.objetivo && v.uid !== golpe?.atacante)
      .filter((v) => lado !== j || deFaccion(e, v, el.ctx.soloFaccion))
      .filter((v) => !porCoste || cumpleCoste(defDe(e, v.def).coste, porCoste))
      .map((v) => ({ uid: v.uid, def: v.def, dueno: v.dueno ?? lado }));
    uno(aptas, lado === j ? "Elige a cuál de tus VTubers le toca el efecto" : "Elige a qué VTuber rival le toca el efecto");
    return;
  }
  switch (ef.tipo) {
    case "descartar":
    case "filtrar": {
      const k = Math.min(ef.n, jug.mano.length);
      el.cartas = [...jug.mano];
      el.min = el.max = k;
      el.texto = `Elige ${plural(k, "carta", "cartas")} de tu mano para descartar`;
      break;
    }
    case "buscar_y_enviar": {
      const dueno = ef.lado === "rival" ? r : j;
      const mazo = e.jugadores[dueno].mazo;
      const k = Math.min(ef.n, mazo.length);
      el.cartas = [...mazo];
      el.mazoDe = dueno;
      el.min = el.max = k;
      el.texto = `Elige ${plural(k, "carta", "cartas")} ${dueno === j ? "de tu mazo" : "del mazo rival"} para ${ef.zona === "hiatus" ? "mandar al Hiatus" : "desterrar"}`;
      break;
    }
    case "buscar": {
      const aptas = jug.mazo.filter((c) => {
        const d = defDe(e, c.def);
        return d.tipo === ef.tipoCarta && (!ef.faccion || d.facciones.includes(ef.faccion));
      });
      uno(aptas, "Elige qué carta buscar en tu mazo");
      break;
    }
    case "mirar_tope":
    case "reordenar_tope": {
      // Las cartas salen del mazo mientras se eligen (así nada las roba en medio) y vuelven al responder.
      const dueno = ef.lado === "rival" ? r : j;
      const cartas = e.jugadores[dueno].mazo.splice(0, ef.n);
      el.modo = "ordenar";
      el.mazoDe = dueno;
      el.alFondo = ef.tipo === "mirar_tope";
      el.cartas = cartas;
      el.min = el.max = cartas.length;
      const deQuien = dueno === j ? "de tu mazo" : "del mazo rival";
      el.texto = el.alFondo
        ? `Ordena las cartas del tope ${deQuien}: las que bajes van al fondo`
        : `Ordena las cartas del tope ${deQuien}`;
      break;
    }
    case "invocar": {
      if (!hayHueco(e, j) || marcasDe(jug).sinInvocar) {
        break;
      }
      const aptas = zonaDe(e, j, ef.origen).filter((c) => {
        const d = defDe(e, c.def);
        return d.tipo === "vtuber" && d.coste <= ef.n;
      });
      uno(aptas, "Elige a qué VTuber invocar");
      break;
    }
    case "transformar": {
      const v = el.ctx.fuente ? jug.mesa.find((x) => x.uid === el.ctx.fuente) : undefined;
      if (!v) {
        break;
      }
      const actual = defDe(e, v.def);
      const aptas = zonaDe(e, j, ef.origen).filter((c) => {
        const d = defDe(e, c.def);
        return d.tipo === "vtuber" && d.codigo !== actual.codigo && d.coste <= actual.coste + ef.n;
      });
      uno(aptas, `Elige en quién se transforma ${actual.nombre}`);
      break;
    }
    case "copiar": {
      const v = el.ctx.fuente ? jug.mesa.find((x) => x.uid === el.ctx.fuente) : undefined;
      if (!v) {
        break;
      }
      const candidatas: CartaEnJuego[] =
        ef.origen === "mesa"
          ? ([0, 1] as const).flatMap((q) =>
              e.jugadores[q].mesa.filter((x) => x.uid !== v.uid).map((x) => ({ uid: x.uid, def: x.def, dueno: q })),
            )
          : [...jug.hiatus];
      const aptas = candidatas.filter((c) => {
        const d = defDe(e, c.def);
        return d.tipo === "vtuber" && !d.token && d.codigo !== v.def;
      });
      uno(aptas, "Elige a qué VTuber copiar");
      break;
    }
    case "tomar_prestado":
    case "robar_control": {
      if (!hayHueco(e, j)) {
        break;
      }
      const aptas = e.jugadores[r].mesa
        .filter((x) => defDe(e, x.def).coste <= ef.n && !esInmune(e, x, el.ctx.origen, el.ctx.facciones))
        .map((x) => ({ uid: x.uid, def: x.def, dueno: r }));
      uno(aptas, ef.tipo === "tomar_prestado" ? "Elige qué VTuber rival tomar prestado" : "Elige qué VTuber rival robar");
      break;
    }
    case "sacrificar": {
      const aptas = jug.mesa.filter((v) => v.uid !== el.ctx.fuente).map((v) => ({ uid: v.uid, def: v.def, dueno: j }));
      uno(aptas, "Elige qué VTuber tuyo sacrificar");
      break;
    }
    case "recuperar_del_hiatus": {
      const aptas = jug.hiatus.filter((c) => {
        const d = defDe(e, c.def);
        return d.tipo === "vtuber" && (!ef.faccion || d.facciones.includes(ef.faccion));
      });
      uno(aptas, "Elige qué VTuber de tu Hiatus vuelve a tu mano");
      break;
    }
    case "reciclar": {
      const k = Math.min(ef.n, jug.hiatus.length);
      el.cartas = [...jug.hiatus];
      el.min = el.max = k;
      el.texto = `Elige ${plural(k, "carta", "cartas")} de tu Hiatus para devolver ${ef.destino === "mano" ? "a tu mano" : "a tu mazo"}`;
      break;
    }
    case "desterrar_hiatus": {
      const hiatus = e.jugadores[r].hiatus;
      const k = Math.min(ef.n, hiatus.length);
      el.cartas = [...hiatus];
      el.min = el.max = k;
      el.texto = `Elige ${plural(k, "carta", "cartas")} del Hiatus rival para desterrar`;
      break;
    }
    case "invocar_de_mano_rival": {
      // Mira la mano rival (lo dice el registro) y elige uno que quepa en tu mesa.
      const mano = e.jugadores[r].mano;
      anotar(e, `${nombreJugador(j)} mira la mano rival: ${mano.map((c) => nombreDe(e, c)).join(", ") || "vacía"}.`);
      if (!hayHueco(e, j) || marcasDe(jug).sinInvocar) {
        break;
      }
      const aptas = mano.filter((c) => {
        const d = defDe(e, c.def);
        return d.tipo === "vtuber" && d.coste <= ef.n;
      });
      uno(aptas, "Elige qué VTuber de la mano rival pasa a tu mesa");
      break;
    }
    case "robar_mano_rival": {
      // Ve la mano rival boca arriba y elige cuáles se lleva (Ritcher, 2026-12-22: «robar cartas al
      // oponente»).
      const mano = e.jugadores[r].mano;
      const k = Math.min(ef.n, mano.length);
      el.cartas = [...mano];
      el.min = el.max = k;
      el.texto = `Elige ${plural(k, "carta", "cartas")} de la mano rival para llevártelas`;
      break;
    }
    case "mirar_mano": {
      // Antes solo flotaba un texto con 5 nombres un segundo y parecía que no pasaba nada (Ritcher,
      // 2026-12-22): ahora se ven las cartas de la mano rival hasta que el jugador cierra.
      el.modo = "ver";
      el.cartas = [...e.jugadores[r].mano];
      el.min = el.max = 0;
      el.texto = el.cartas.length ? "La mano del rival" : "La mano del rival está vacía";
      break;
    }
    case "contra_efecto": {
      // Quien elige es el rival de quien activa: `jug` es él.
      el.cartas = cartasDeContra(e, j);
      el.min = 0;
      el.max = el.cartas.length ? 1 : 0;
      el.texto = "El rival activa un efecto: descarta una carta con Contra-efecto para anularlo, o déjalo pasar";
      break;
    }
    case "rescatar_desterrada": {
      const fuera = jug.desterradas ?? [];
      const k = Math.min(ef.n, fuera.length);
      el.cartas = [...fuera];
      el.min = el.max = k;
      el.texto = `Elige ${plural(k, "carta desterrada", "cartas desterradas")} para rescatar ${ef.destino === "mano" ? "a tu mano" : "a tu mazo"}`;
      break;
    }
    default:
      break;
  }
}

/** No hay nada que decidir: ninguna opción, o hay que tomarlas todas (o una sola que ordenar). */
function sinDecision(el: Eleccion): boolean {
  const n = el.cartas?.length ?? 0;
  if (el.modo === "ver") {
    // Mirar: se muestra aunque no haya nada que marcar; solo una mano vacía no espera.
    return n === 0;
  }
  if (el.modo === "ordenar") {
    return el.alFondo ? n === 0 : n <= 1;
  }
  return n <= (el.min ?? 0);
}

/**
 * Aplica lo elegido (ya validado). Devuelve false si la habilidad se corta (Sacrificio sin víctima:
 * el resto no se paga).
 */
function aplicarEleccion(e: Estado, el: Eleccion, uids: string[], fondo: string[], ev: Evento[]): boolean {
  const ef = el.efecto;
  const j = el.jugador;
  const r = rival(j);
  const jug = e.jugadores[j];
  const aviso = (texto: string, uid?: string, quien: JugadorId = j) => ev.push({ tipo: "aviso", jugador: quien, uid, texto });
  const opciones = el.cartas ?? [];
  const elegidas = uids.map((u) => opciones.find((c) => c.uid === u)).filter((c): c is CartaEnJuego => Boolean(c));
  /** Saca una carta elegida de su zona (si sigue ahí). */
  const sacar = (zona: CartaEnJuego[], c: CartaEnJuego | undefined) => {
    const i = c ? zona.findIndex((x) => x.uid === c.uid) : -1;
    return i < 0 ? null : zona.splice(i, 1)[0];
  };
  if (alcanceElegido(ef)) {
    const uid = elegidas[0]?.uid;
    if (!uid || !buscarEnMesa(e, uid)) {
      aviso("Nadie a quien aplicarlo");
      return true;
    }
    // Se resuelve como si la carta lo hubiera elegido al jugarse (alcance «objetivo»).
    resolverEfectos(e, [{ ...ef, alcance: "objetivo" } as Efecto], { ...el.ctx, objetivo: uid }, ev);
    return true;
  }
  switch (ef.tipo) {
    case "descartar":
    case "filtrar": {
      let n = 0;
      for (const c of elegidas) {
        const carta = sacar(jug.mano, c);
        if (!carta) {
          continue;
        }
        jug.hiatus.push(carta);
        ev.push({ tipo: "descartar", jugador: j, uid: carta.uid });
        anotar(e, `${nombreJugador(j)}: descarta ${nombreDe(e, carta)}.`);
        n += 1;
      }
      if (n) {
        marcarReaccion(e, j, "al_descartar");
      }
      if (ef.tipo === "filtrar") {
        aviso(`Filtra ${plural(ef.n, "carta", "cartas")}`);
      } else {
        aviso(n ? `Descarta ${plural(n, "carta", "cartas")}` : "Nada que descartar");
      }
      return true;
    }
    case "buscar_y_enviar": {
      const dueno = el.mazoDe ?? j;
      const p = e.jugadores[dueno];
      let n = 0;
      for (const c of elegidas) {
        const carta = sacar(p.mazo, c);
        if (!carta) {
          continue;
        }
        if (ef.zona === "hiatus") {
          p.hiatus.push(carta);
          ev.push({ tipo: "hiatus", jugador: dueno, uid: carta.uid });
        } else {
          (p.desterradas ??= []).push(carta);
        }
        n += 1;
      }
      barajarMazo(e, p.mazo);
      aviso(n ? `${plural(n, "carta", "cartas")} del mazo ${ef.zona === "hiatus" ? "al Hiatus" : "desterradas"}` : "Nada que mandar", undefined, dueno);
      return true;
    }
    case "buscar": {
      const carta = sacar(jug.mazo, elegidas[0]);
      if (!carta) {
        aviso("Búsqueda: no hay ninguna");
        return true;
      }
      jug.mano.push(carta);
      barajarMazo(e, jug.mazo);
      ev.push({ tipo: "robar", jugador: j, uid: carta.uid });
      aviso(`Busca: ${nombreDe(e, carta)}`);
      anotar(e, `${nombreJugador(j)}: busca ${nombreDe(e, carta)} en su mazo.`);
      return true;
    }
    case "mirar_tope":
    case "reordenar_tope": {
      const dueno = el.mazoDe ?? j;
      const porUid = (u: string) => opciones.find((c) => c.uid === u) as CartaEnJuego;
      const abajo = fondo.map(porUid);
      e.jugadores[dueno].mazo.unshift(...uids.map(porUid));
      e.jugadores[dueno].mazo.push(...abajo);
      if (ef.tipo === "mirar_tope") {
        aviso(`Mira ${opciones.length}: ${abajo.length} al fondo`, undefined, dueno);
      } else {
        aviso(`Ordena ${plural(opciones.length, "carta", "cartas")} del tope`, undefined, dueno);
      }
      return true;
    }
    case "invocar": {
      if (!hayHueco(e, j) || marcasDe(jug).sinInvocar) {
        aviso(marcasDe(jug).sinInvocar ? "Restringido: no invoca" : "Mesa llena");
        return true;
      }
      const carta = sacar(zonaDe(e, j, ef.origen), elegidas[0]);
      if (!carta) {
        aviso("Invocar: no hay ninguno");
        return true;
      }
      if (ef.origen === "mazo") {
        barajarMazo(e, jug.mazo);
      }
      aviso(`Invoca: ${nombreDe(e, carta)}`, carta.uid);
      anotar(e, `${nombreJugador(j)}: invoca a ${nombreDe(e, carta)}.`);
      ponerEnMesa(e, j, carta, ev);
      return true;
    }
    case "transformar": {
      const v = el.ctx.fuente ? jug.mesa.find((x) => x.uid === el.ctx.fuente) : undefined;
      if (!v) {
        return true;
      }
      const actual = defDe(e, v.def);
      const carta = sacar(zonaDe(e, j, ef.origen), elegidas[0]);
      if (!carta) {
        aviso("Transformar: no hay en quién", v.uid);
        return true;
      }
      if (ef.origen === "mazo") {
        barajarMazo(e, jug.mazo);
      }
      // El de antes va al Hiatus (sin disparar «al ir al Hiatus»); el nuevo hereda su sitio y su Arma.
      jug.mesa.splice(jug.mesa.indexOf(v), 1);
      if (!actual.token) {
        e.jugadores[v.dueno ?? j].hiatus.push({ uid: v.uid, def: v.def, dueno: v.dueno ?? j });
      }
      soltarOculta(e, v);
      ev.push({ tipo: "hiatus", jugador: j, uid: v.uid });
      const nuevo = ponerEnMesa(e, j, carta, ev, !v.enPreparacion);
      if (v.arma && v.armaDef) {
        const arma = defDe(e, v.armaDef);
        nuevo.arma = v.arma;
        nuevo.armaDef = v.armaDef;
        nuevo.salud += arma.salud;
        nuevo.ataque += arma.ataque;
        nuevo.defensa += arma.defensa;
      }
      nuevo.agotado = v.agotado;
      aviso(`Se transforma en ${nombreDe(e, carta)}`, nuevo.uid);
      anotar(e, `${actual.nombre} se transforma en ${nombreDe(e, carta)}.`);
      return true;
    }
    case "copiar": {
      const v = el.ctx.fuente ? jug.mesa.find((x) => x.uid === el.ctx.fuente) : undefined;
      if (!v) {
        return true;
      }
      const c = elegidas[0];
      const sigue = c && (ef.origen === "mesa" ? buscarEnMesa(e, c.uid) : jug.hiatus.some((x) => x.uid === c.uid));
      if (!c || !sigue) {
        aviso("Nada que copiar", v.uid);
        return true;
      }
      const elegido = defDe(e, c.def);
      // Copia los stats impresos (más su Arma) y las habilidades; conserva sus palabras clave.
      const arma = v.armaDef ? defDe(e, v.armaDef) : null;
      v.salud = elegido.salud + (arma?.salud ?? 0);
      v.ataque = elegido.ataque + (arma?.ataque ?? 0);
      v.defensa = elegido.defensa + (arma?.defensa ?? 0);
      v.copia = elegido.codigo;
      v.habilidadesUsadas = [];
      aviso(`Copia a ${elegido.nombre}`, v.uid);
      anotar(e, `${defDe(e, v.def).nombre} copia a ${elegido.nombre}.`);
      return true;
    }
    case "tomar_prestado":
    case "robar_control": {
      if (!hayHueco(e, j)) {
        aviso("Mesa llena");
        return true;
      }
      const v = elegidas[0] ? e.jugadores[r].mesa.find((x) => x.uid === elegidas[0].uid) : undefined;
      if (!v) {
        aviso("Nada que tomar");
        return true;
      }
      tomarControl(e, j, v, ef.tipo === "tomar_prestado", ev);
      return true;
    }
    case "sacrificar": {
      const victima = elegidas[0] ? jug.mesa.find((x) => x.uid === elegidas[0].uid) : undefined;
      if (!victima) {
        aviso("Sin VTuber que sacrificar");
        return false; // sin nada que sacrificar, el resto de la habilidad no se paga
      }
      victima.salud = 0;
      aviso("Sacrificio", victima.uid);
      anotar(e, `${nombreJugador(j)}: sacrifica a ${defDe(e, victima.def).nombre}.`);
      comprobarMuertes(e, ev);
      return true;
    }
    case "recuperar_del_hiatus": {
      const carta = sacar(jug.hiatus, elegidas[0]);
      if (!carta) {
        aviso("Hiatus sin VTubers");
        return true;
      }
      jug.mano.push(carta);
      ev.push({ tipo: "robar", jugador: j, uid: carta.uid });
      aviso(`Recupera: ${nombreDe(e, carta)}`);
      anotar(e, `${nombreJugador(j)}: recupera a ${nombreDe(e, carta)} de su Hiatus.`);
      return true;
    }
    case "reciclar": {
      let n = 0;
      for (const c of elegidas) {
        const carta = sacar(jug.hiatus, c);
        if (!carta) {
          continue;
        }
        jug.vodUsados = jug.vodUsados.filter((u) => u !== carta.uid);
        if (ef.destino === "mano") {
          jug.mano.push(carta);
          ev.push({ tipo: "robar", jugador: j, uid: carta.uid });
        } else {
          alMazo(e, j, carta, ef.destino);
        }
        n += 1;
      }
      const donde = ef.destino === "mano" ? "a la mano" : "al mazo";
      aviso(n ? `Recupera ${n} ${donde}` : "Hiatus vacío");
      return true;
    }
    case "desterrar_hiatus": {
      const dest = e.jugadores[r];
      let n = 0;
      for (const c of elegidas) {
        const carta = sacar(dest.hiatus, c);
        if (carta) {
          (dest.desterradas ??= []).push(carta);
          anotar(e, `${nombreDe(e, carta)} queda desterrado del Hiatus (fuera del juego).`);
          n += 1;
        }
      }
      aviso(n ? `Destierra ${n} del Hiatus` : "Hiatus rival vacío", undefined, r);
      return true;
    }
    case "invocar_de_mano_rival": {
      if (!hayHueco(e, j) || marcasDe(jug).sinInvocar) {
        aviso(marcasDe(jug).sinInvocar ? "Restringido: no invoca" : "Mesa llena");
        return true;
      }
      const carta = sacar(e.jugadores[r].mano, elegidas[0]);
      if (!carta) {
        aviso("Ningún VTuber que tomar de la mano rival");
        return true;
      }
      aviso(`Toma de la mano rival: ${nombreDe(e, carta)}`, carta.uid);
      anotar(e, `${nombreJugador(j)}: pone en su mesa a ${nombreDe(e, carta)}, de la mano rival.`);
      const v = ponerEnMesa(e, j, carta, ev);
      // Sigue siendo del rival: al salir de la mesa va a su Hiatus.
      if (carta.dueno !== j) {
        v.dueno = carta.dueno;
      }
      return true;
    }
    case "robar_mano_rival": {
      const tomadas: string[] = [];
      for (const c of elegidas) {
        const carta = sacar(e.jugadores[r].mano, c);
        if (carta) {
          // Pasa a ser suya: al jugarla o descartarla va a su Hiatus.
          jug.mano.push({ ...carta, dueno: j });
          tomadas.push(nombreDe(e, carta));
        }
      }
      aviso(tomadas.length ? `Roba de la mano rival: ${tomadas.join(", ")}` : "La mano rival está vacía");
      if (tomadas.length) {
        aviso(`−${tomadas.length} ${tomadas.length === 1 ? "carta" : "cartas"} de la mano`, undefined, r);
      }
      anotar(e, `${nombreJugador(j)} roba de la mano rival: ${tomadas.join(", ") || "nada"}.`);
      return true;
    }
    case "mirar_mano": {
      const nombres = opciones.map((c) => nombreDe(e, c));
      anotar(e, `${nombreJugador(j)} mira la mano rival: ${nombres.join(", ") || "vacía"}.`);
      return true;
    }
    case "contra_efecto": {
      const carta = sacar(jug.mano, elegidas[0]);
      if (!carta) {
        return true; // lo deja pasar: el efecto sigue
      }
      jug.hiatus.push(carta);
      jug.contraTurno = e.turno;
      ev.push({ tipo: "descartar", jugador: j, uid: carta.uid });
      marcarReaccion(e, j, "al_descartar");
      marcarReaccion(e, j, "al_anular");
      aviso(`Contra-efecto: ${nombreDe(e, carta)} lo anula`);
      anotar(e, `${nombreJugador(j)}: descarta ${nombreDe(e, carta)} y anula el efecto rival.`);
      return false; // el resto (el efecto anulado) no se resuelve
    }
    case "rescatar_desterrada": {
      const fuera = (jug.desterradas ??= []);
      let n = 0;
      for (const c of elegidas) {
        const carta = sacar(fuera, c);
        if (!carta) {
          continue;
        }
        if (ef.destino === "mano") {
          jug.mano.push(carta);
          ev.push({ tipo: "robar", jugador: j, uid: carta.uid });
        } else {
          alMazo(e, j, carta, ef.destino);
        }
        anotar(e, `${nombreJugador(j)}: rescata ${nombreDe(e, carta)} del destierro.`);
        n += 1;
      }
      aviso(n ? `Rescata ${n} del destierro` : "Nada desterrado");
      return true;
    }
    default:
      return true;
  }
}

/**
 * Un efecto que pide elegir. «sigue»: se resolvió en el acto (no había nada que decidir) y la
 * habilidad continúa; «corta»: el resto no se paga; «espera»: quedó en cola para el jugador.
 */
function pedirEleccion(e: Estado, ef: Efecto, ctx: Contexto, resto: Efecto[], ev: Evento[]): "sigue" | "corta" | "espera" {
  const el: Eleccion = { id: e.siguienteUid++, jugador: ctx.jugador, efecto: ef, ctx: { ...ctx }, resto };
  if (e.elecciones?.length) {
    // Hay otra antes: esta se prepara cuando le toque (con la partida de ese momento).
    e.elecciones.push(el);
    return "espera";
  }
  prepararEleccion(e, el);
  if (sinDecision(el)) {
    return aplicarEleccion(e, el, (el.cartas ?? []).map((c) => c.uid), [], ev) ? "sigue" : "corta";
  }
  e.elecciones = [el];
  return "espera";
}

/** Resuelve la primera elección de la cola con lo elegido y sigue con el resto de su habilidad. */
function resolverCabeza(e: Estado, uids: string[], fondo: string[], ev: Evento[]) {
  const [el, ...previas] = e.elecciones as Eleccion[];
  e.elecciones = [];
  const sigue = aplicarEleccion(e, el, uids, fondo, ev);
  if (sigue && !terminada(e)) {
    resolverEfectos(e, el.resto, el.ctx, ev);
  }
  comprobarMuertes(e, ev);
  // Lo que abrió esta habilidad va antes que lo que ya esperaba (se resuelve de dentro hacia fuera).
  e.elecciones = [...(e.elecciones ?? []), ...previas];
}

/** Prepara la siguiente elección; las que no piden decidir nada se resuelven solas. */
function avanzarElecciones(e: Estado, ev: Evento[]) {
  for (;;) {
    if (terminada(e)) {
      e.elecciones = [];
      return;
    }
    const el = e.elecciones?.[0];
    if (!el) {
      continuarTrasElecciones(e, ev);
      return;
    }
    if (!el.preparada) {
      prepararEleccion(e, el);
    }
    if (!sinDecision(el)) {
      return;
    }
    resolverCabeza(e, (el.cartas ?? []).map((c) => c.uid), [], ev);
  }
}

/**
 * Sin elecciones pendientes: si el turno se estaba cerrando (descarte por tope de mano), se cierra; si
 * un ataque esperaba (abrió elecciones «al atacar»), sigue.
 */
function continuarTrasElecciones(e: Estado, ev: Evento[]) {
  if (e.cerrandoTurno) {
    finDeTurno(e, ev);
    return;
  }
  const p = e.pendiente;
  if (p?.tipo !== "respuesta") {
    return;
  }
  if (!buscarEnMesa(e, p.atacante) || (p.objetivo && !buscarEnMesa(e, p.objetivo))) {
    e.pendiente = null;
    anotar(e, "El ataque se corta: el atacante o el blanco ya no está.");
    return;
  }
  if (p.trasElegir) {
    e.pendiente = { tipo: "respuesta", atacante: p.atacante, objetivo: p.objetivo, defensor: p.defensor };
    if (!tieneRespuesta(e, p.defensor)) {
      resolverAtaque(e, p.atacante, p.objetivo, ev);
    }
  }
}

/** Por qué una respuesta a la elección no vale (null = vale). */
function errorDeEleccion(el: Eleccion, uids: string[], fondo: string[]): string | null {
  const ids = new Set((el.cartas ?? []).map((c) => c.uid));
  const todos = [...uids, ...fondo];
  if (new Set(todos).size !== todos.length || todos.some((u) => !ids.has(u))) {
    return "Esa carta no está entre las opciones.";
  }
  if (el.modo === "ordenar") {
    if (todos.length !== ids.size) {
      return "Hay que dejar todas las cartas en algún lugar.";
    }
    return !el.alFondo && fondo.length ? "Esta habilidad no manda cartas al fondo." : null;
  }
  if (fondo.length) {
    return "Aquí no se manda nada al fondo.";
  }
  const min = el.min ?? 0;
  const max = el.max ?? 0;
  if (uids.length < min || uids.length > max) {
    return min === max ? `Elige ${plural(min, "carta", "cartas")}.` : `Elige entre ${min} y ${max} cartas.`;
  }
  return null;
}

/**
 * Lo que elegiría la regla fija de antes (la de mayor Coste que podrás pagar, ordenar de menor a
 * mayor…): la usa la IA y sirve de sugerencia. null si no hay nada que elegir.
 */
export function respuestaPorDefecto(e: Estado): Extract<Accion, { tipo: "elegir" }> | null {
  const el = eleccionActual(e);
  if (!el) {
    return null;
  }
  const cartas = el.cartas ?? [];
  const coste = (c: CartaEnJuego) => defDe(e, c.def).coste;
  const ids = (lista: CartaEnJuego[]) => lista.map((c) => c.uid);
  const base = { tipo: "elegir" as const, jugador: el.jugador, id: el.id };
  const k = el.min ?? 0;
  if (el.efecto.tipo === "redirigir_ataque") {
    // Desviar el golpe al que mejor lo aguanta (más Salud + Defensa).
    const aguante = (c: CartaEnJuego) => {
      const v = buscarEnMesa(e, c.uid)?.v;
      return v ? v.salud + v.defensa : 0;
    };
    return { ...base, uids: ids([...cartas].sort((a, b) => aguante(b) - aguante(a)).slice(0, k)) };
  }
  if (alcanceElegido(el.efecto)) {
    // Rival: el que más pega. Propio: el que más pega también (buenos efectos al más útil).
    const orden = [...cartas].sort((a, b) => ataqueEfectivo(e, b.uid) - ataqueEfectivo(e, a.uid));
    return { ...base, uids: ids(orden.slice(0, k)) };
  }
  switch (el.efecto.tipo) {
    case "mirar_tope": {
      // En el mazo propio quedan arriba las que podrá pagar; en el rival, al revés.
      const mio = el.mazoDe === el.jugador;
      const pagable = (c: CartaEnJuego) => coste(c) <= e.jugadores[el.mazoDe ?? el.jugador].contadorViewers + 1;
      return { ...base, uids: ids(cartas.filter((c) => pagable(c) === mio)), fondo: ids(cartas.filter((c) => pagable(c) !== mio)) };
    }
    case "reordenar_tope": {
      const orden = [...cartas].sort((a, b) => coste(a) - coste(b));
      return { ...base, uids: ids(el.mazoDe === el.jugador ? orden : orden.reverse()) };
    }
    case "buscar": {
      const tope = e.jugadores[el.jugador].contadorViewers + 1;
      const desc = porCosteDesc(e, cartas);
      const c = desc.find((x) => coste(x) <= tope) ?? desc.at(-1);
      return { ...base, uids: c ? [c.uid] : [] };
    }
    case "copiar": {
      const orden = [...cartas].sort((a, b) => coste(b) - coste(a) || defDe(e, b.def).ataque - defDe(e, a.def).ataque);
      return { ...base, uids: ids(orden.slice(0, k)) };
    }
    case "tomar_prestado":
    case "robar_control": {
      const orden = [...cartas].sort((a, b) => ataqueEfectivo(e, b.uid) - ataqueEfectivo(e, a.uid));
      return { ...base, uids: ids(orden.slice(0, k)) };
    }
    case "sacrificar": {
      const orden = [...cartas].sort((a, b) => coste(a) - coste(b));
      return { ...base, uids: ids(orden.slice(0, k)) };
    }
    case "contra_efecto":
      // La regla fija (IA y `accionesLegales`): la guarda para eso, así que anula lo primero que venga.
      return { ...base, uids: ids(cartas.slice(0, 1)) };
    default:
      return { ...base, uids: ids(porCosteDesc(e, cartas).slice(0, k)) };
  }
}

// --- acciones -----------------------------------------------------------------------------

function fallo(estado: Estado, error: string): Resultado {
  return { estado, eventos: [], error };
}

export function aplicarAccion(original: Estado, accion: Accion): Resultado {
  const r = aplicarAccionBase(original, accion);
  if (!r.error && r.estado !== original) {
    // «Al finalizar cadena»: se cerró la ventana de respuestas que estaba abierta.
    cerrarCadena(r.estado);
    // Reacciones del catálogo v19: tras resolverse lo que pasó en la acción.
    resolverReacciones(r.estado, r.eventos);
    // Auras de Defensa y Salud: lo que cambió la acción (alguien entró o salió de su alcance).
    sincronizarAuras(r.estado);
  }
  return r;
}

function aplicarAccionBase(original: Estado, accion: Accion): Resultado {
  if (original.fase === "fin") {
    return fallo(original, "La partida terminó.");
  }
  const e: Estado = structuredClone(original);
  const ev: Evento[] = [];
  const j = accion.jugador;
  const jug = e.jugadores[j];

  if (accion.tipo === "rendirse") {
    terminar(e, rival(j), `Rendición: ${nombreJugador(j)}.`, ev);
    return { estado: e, eventos: ev };
  }

  if (e.fase === "mulligan") {
    if (jug.manoAceptada) {
      return fallo(original, "Ya aceptaste tu mano.");
    }
    if (accion.tipo === "mulligan") {
      const cantidad = jug.mano.length - 1;
      if (cantidad < 1 || jug.mulligans >= e.reglas.mulligansMaximos) {
        return fallo(original, "No puedes cambiar más la mano.");
      }
      jug.mazo.push(...jug.mano);
      jug.mano = [];
      barajarMazo(e, jug.mazo);
      jug.mulligans += 1;
      robar(e, j, cantidad, ev);
      ev.push({ tipo: "mulligan", jugador: j, cartas: cantidad });
      anotar(e, `${nombreJugador(j)}: cambia la mano (${cantidad} cartas).`);
      return { estado: e, eventos: ev };
    }
    if (accion.tipo === "aceptar_mano") {
      jug.manoAceptada = true;
      if (e.jugadores.every((p) => p.manoAceptada)) {
        e.fase = "juego";
        e.pendiente = null;
        iniciarTurno(e, e.primero, ev);
      }
      return { estado: e, eventos: ev };
    }
    return fallo(original, "Primero hay que decidir la mano inicial.");
  }

  if (hayElecciones(e)) {
    const el = (e.elecciones as Eleccion[])[0];
    if (accion.tipo !== "elegir") {
      return fallo(original, j === el.jugador ? "Primero elige." : "Espera: tu rival está eligiendo.");
    }
    if (j !== el.jugador) {
      return fallo(original, "No te toca elegir.");
    }
    if (accion.id !== el.id) {
      return fallo(original, "Esa elección ya no está.");
    }
    const error = errorDeEleccion(el, accion.uids, accion.fondo ?? []);
    if (error) {
      return fallo(original, error);
    }
    resolverCabeza(e, accion.uids, accion.fondo ?? [], ev);
    avanzarElecciones(e, ev);
    return { estado: e, eventos: ev };
  }
  if (accion.tipo === "elegir") {
    return fallo(original, "No hay nada que elegir.");
  }

  if (e.pendiente?.tipo === "respuesta") {
    const { atacante, objetivo, defensor } = e.pendiente;
    if (accion.tipo === "jugar" && j === defensor) {
      // Clipped: respuesta antes del golpe. Si el atacante cae, el ataque se pierde.
      const error = jugarCarta(e, j, accion, ev);
      if (error) {
        return fallo(original, error);
      }
      if (!buscarEnMesa(e, atacante) && e.fase === "juego") {
        e.pendiente = null;
        anotar(e, "El ataque se corta: el atacante ya no está.");
      }
      return { estado: e, eventos: ev };
    }
    if (accion.tipo !== "pasar" || j !== defensor) {
      return fallo(original, "Falta que el rival responda al ataque.");
    }
    resolverAtaque(e, atacante, objetivo, ev);
    return { estado: e, eventos: ev };
  }

  if (e.activo !== j) {
    return fallo(original, "No es tu turno.");
  }

  switch (accion.tipo) {
    case "jugar": {
      const error = jugarCarta(e, j, accion, ev);
      return error ? fallo(original, error) : { estado: e, eventos: ev };
    }
    case "habilidad": {
      const v = jug.mesa.find((x) => x.uid === accion.uid);
      if (!v) {
        return fallo(original, "Ese VTuber no está en tu mesa.");
      }
      const def = defDe(e, v.def);
      const h = habilidadesDe(e, v)[accion.indice];
      if (sellado(v)) {
        return fallo(original, "Está sellado: no puede usar habilidades.");
      }
      if (marcasDe(jug).sinHabilidades) {
        return fallo(original, "Este turno no puedes activar habilidades.");
      }
      if (bloqueadoPorCoste(e, j, def)) {
        return fallo(original, "Bloqueado: no puedes activar habilidades de cartas con ese Coste.");
      }
      if (!h || h.activador !== "una_vez_por_turno") {
        return fallo(original, "Esa habilidad no se activa a mano.");
      }
      if (v.habilidadesUsadas.includes(accion.indice)) {
        return fallo(original, "Ya la usaste este turno.");
      }
      if (!requisitoCumplido(e, j, h.requisito, v.uid)) {
        return fallo(original, "Necesitas otro VTuber en tu mesa que comparta facción con este.");
      }
      if (jug.viewers < costeEnViewers(h)) {
        return fallo(original, `Necesitas ${costeEnViewers(h)} Viewers para usarla.`);
      }
      v.habilidadesUsadas.push(accion.indice);
      ev.push({ tipo: "habilidad", jugador: j, uid: v.uid, nombre: h.nombre });
      if (!anulado(e, j, v.uid, ev, def.coste)) {
        anotar(e, `${nombreJugador(j)}: ${def.nombre} usa «${h.nombre}».`);
        const ctx: Contexto = { jugador: j, fuente: v.uid, requisito: h.requisito, origen: "vtuber", facciones: def.facciones };
        if (!abrirContraEfecto(e, ctx, h.efectos)) {
          resolverEfectos(e, h.efectos, ctx, ev);
        }
      }
      return { estado: e, eventos: ev };
    }
    case "atacar": {
      if (!puedeAtacar(e, accion.uid)) {
        return fallo(original, "Ese VTuber no puede atacar ahora.");
      }
      const objetivo = accion.objetivo ?? null;
      if (!blancosDeAtaque(e, accion.uid).includes(objetivo)) {
        return fallo(
          original,
          objetivo ? "No puedes atacar a ese VTuber: primero van los bloqueantes." : "No puedes atacar a los PV: el rival tiene bloqueantes.",
        );
      }
      const v = jug.mesa.find((x) => x.uid === accion.uid) as VtuberEnMesa;
      const defV = defDe(e, v.def);
      v.ataquesTurno = (v.ataquesTurno ?? 0) + 1;
      // Ataque múltiple: queda agotado al gastar su último ataque del turno.
      v.agotado = v.ataquesTurno >= ataquesPorTurno(defV, v);
      ev.push({ tipo: "ataque", jugador: j, atacante: v.uid, objetivo });
      // Mientras corren «Al atacar» y «Al ser atacado», una Redirección puede cambiar el blanco.
      const golpe = { atacante: v.uid, objetivo };
      e.golpe = golpe;
      dispararHabilidades(e, j, v.uid, defV, "al_atacar", ev);
      comprobarMuertes(e, ev);
      // «Al ser atacado» (Reacción de combate): el blanco responde antes del golpe, con el atacante a mano.
      const blanco = objetivo && !terminada(e) && buscarEnMesa(e, v.uid) ? buscarEnMesa(e, objetivo) : null;
      if (blanco) {
        dispararHabilidades(e, blanco.jugador, blanco.v.uid, defDe(e, blanco.v.def), "al_ser_atacado", ev, undefined, {
          atacante: v.uid,
        });
        comprobarMuertes(e, ev);
      }
      delete e.golpe;
      const destino = golpe.objetivo;
      if (hayElecciones(e)) {
        // «Al atacar» pidió elegir: el ataque espera (ver `continuarTrasElecciones`).
        e.pendiente = { tipo: "respuesta", atacante: v.uid, objetivo: destino, defensor: rival(j), trasElegir: true };
        return { estado: e, eventos: ev };
      }
      if (terminada(e) || !buscarEnMesa(e, v.uid)) {
        return { estado: e, eventos: ev };
      }
      if (destino && !buscarEnMesa(e, destino)) {
        anotar(e, "El ataque se corta: el blanco ya no está.");
        return { estado: e, eventos: ev };
      }
      // Se abre la ventana de respuesta solo si el defensor tiene una Clipped que pueda jugar.
      e.pendiente = { tipo: "respuesta", atacante: v.uid, objetivo: destino, defensor: rival(j) };
      if (tieneRespuesta(e, rival(j))) {
        e.cadenaAbierta = true;
      } else {
        resolverAtaque(e, v.uid, destino, ev);
      }
      return { estado: e, eventos: ev };
    }
    case "terminar_turno":
      finDeTurno(e, ev);
      return { estado: e, eventos: ev };
    default:
      return fallo(original, "Acción no válida ahora.");
  }
}

/** Todas las acciones legales de un jugador (la IA elige entre estas; los tests las recorren). */
export function accionesLegales(e: Estado, j: JugadorId): Accion[] {
  if (e.fase === "fin") {
    return [];
  }
  const jug = e.jugadores[j];
  if (e.fase === "mulligan") {
    if (jug.manoAceptada) {
      return [];
    }
    const lista: Accion[] = [{ tipo: "aceptar_mano", jugador: j }];
    if (jug.mano.length > 1 && jug.mulligans < e.reglas.mulligansMaximos) {
      lista.push({ tipo: "mulligan", jugador: j });
    }
    return lista;
  }
  if (hayElecciones(e)) {
    // Solo elige quien encabeza la cola; se ofrece la elección de la regla fija (ver la IA).
    const porDefecto = respuestaPorDefecto(e);
    return porDefecto && porDefecto.jugador === j ? [porDefecto] : [];
  }
  if (e.pendiente?.tipo === "respuesta") {
    if (e.pendiente.defensor !== j) {
      return [];
    }
    const respuestas: Accion[] = [];
    for (const c of jug.mano) {
      if (!tiene(defDe(e, c.def), "clipped") || motivoParaNoJugar(e, j, c.uid)) {
        continue;
      }
      respuestas.push(...jugadasDe(e, j, c));
    }
    return [{ tipo: "pasar", jugador: j }, ...respuestas];
  }
  if (e.activo !== j) {
    return [];
  }
  const lista: Accion[] = [];
  for (const c of [...jug.mano, ...cartasConVod(e, j)]) {
    if (motivoParaNoJugar(e, j, c.uid)) {
      continue;
    }
    lista.push(...jugadasDe(e, j, c));
  }
  for (const v of jug.mesa) {
    (marcasDe(jug).sinHabilidades || bloqueadoPorCoste(e, j, defDe(e, v.def)) ? [] : habilidadesDe(e, v)).forEach((h, i) => {
      if (
        h.activador === "una_vez_por_turno" &&
        !v.habilidadesUsadas.includes(i) &&
        requisitoCumplido(e, j, h.requisito, v.uid) &&
        jug.viewers >= costeEnViewers(h)
      ) {
        lista.push({ tipo: "habilidad", jugador: j, uid: v.uid, indice: i });
      }
    });
    if (puedeAtacar(e, v.uid)) {
      for (const o of blancosDeAtaque(e, v.uid)) {
        lista.push(o ? { tipo: "atacar", jugador: j, uid: v.uid, objetivo: o } : { tipo: "atacar", jugador: j, uid: v.uid });
      }
    }
  }
  lista.push({ tipo: "terminar_turno", jugador: j });
  return lista;
}
