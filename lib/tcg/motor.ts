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
import { tiene, valorClave } from "./palabras-clave";
import { reglasCon, type Reglas } from "./reglas";
import type {
  Accion,
  Alcance,
  CartaEnJuego,
  DefCarta,
  Efecto,
  Estado,
  Evento,
  Habilidad,
  Jugador,
  JugadorId,
  Requisito,
  Resultado,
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
  };
}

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
    if (n > reglas.copiasMaximas) {
      problemas.push(`${c} tiene ${n} copias (máximo ${reglas.copiasMaximas}).`);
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
  const e: Estado = {
    reglas,
    semilla: (op.semilla ?? 1) | 0,
    turno: 0,
    activo: 0,
    primero: 0,
    fase: "mulligan",
    pendiente: { tipo: "mulligan" },
    jugadores: [jugadorVacio(reglas.pvInicial), jugadorVacio(reglas.pvInicial)],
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
    barajar(e, e.jugadores[j].mazo);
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
 * `fuente` es el uid del VTuber dueño de la habilidad (null para Escenarios y Hechizos, que no
 * tienen facción: su requisito de facción nunca se cumple).
 */
export function requisitoCumplido(e: Estado, j: JugadorId, r: Requisito, fuente: string | null): boolean {
  if (r.tipo === "indie") {
    return true;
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

function aurasDe(e: Estado, j: JugadorId): { fuente: string | null; h: Habilidad }[] {
  const lista: { fuente: string | null; h: Habilidad }[] = [];
  const jug = e.jugadores[j];
  if (jug.escenario) {
    for (const h of defDe(e, jug.escenario.def).habilidades) {
      if (h.activador === "continua") {
        lista.push({ fuente: null, h });
      }
    }
  }
  for (const v of jug.mesa) {
    for (const h of defDe(e, v.def).habilidades) {
      if (h.activador === "continua") {
        lista.push({ fuente: v.uid, h });
      }
    }
  }
  return lista;
}

/** Ataque con Arma, mejoras temporales y auras continuas (Escenario y habilidades «Continua»). */
export function ataqueEfectivo(e: Estado, uid: string): number {
  const en = buscarEnMesa(e, uid);
  if (!en) {
    return 0;
  }
  const { jugador, v } = en;
  let total = v.ataque + v.ataqueTemporal;
  for (const { fuente, h } of aurasDe(e, jugador)) {
    if (!requisitoCumplido(e, jugador, h.requisito, fuente)) {
      continue;
    }
    for (const ef of h.efectos) {
      if (ef.tipo !== "aura_ataque") {
        continue;
      }
      if (aplicaAura(e, jugador, ef.alcance, fuente, v)) {
        total += ef.n;
      }
    }
  }
  return Math.max(0, total);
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
      en.jugador === e.activo &&
      !en.v.agotado &&
      !en.v.enPreparacion &&
      ataqueEfectivo(e, uid) > 0,
  );
}

/**
 * Bloqueantes del jugador `j`: sus VTubers sin agotar (no atacaron en su último turno). Protegen
 * al dueño: mientras haya alguno, hay que atacarlos a ellos primero. Ante un atacante con
 * Shadowban solo cuentan los que tienen Mod Shield.
 */
export function bloqueantes(e: Estado, j: JugadorId, atacante?: string): VtuberEnMesa[] {
  const libres = e.jugadores[j].mesa.filter((v) => !v.agotado);
  const at = atacante ? buscarEnMesa(e, atacante) : null;
  if (at && tiene(defDe(e, at.v.def), "shadowban")) {
    return libres.filter((v) => tiene(defDe(e, v.def), "mod_shield"));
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
  return tiene(defDe(e, en.v.def), "callout") ? todos : muro.map((v) => v.uid);
}

/** Coste a pagar ahora (Hype Train lo baja en 1 desde la segunda carta del turno o con 3+ VTubers). */
export function costeEfectivo(e: Estado, j: JugadorId, def: DefCarta): number {
  const jug = e.jugadores[j];
  if (tiene(def, "hype_train") && (jug.jugadasTurno >= 1 || jug.mesa.length >= 3)) {
    return Math.max(0, def.coste - 1);
  }
  return def.coste;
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
  const propios = e.jugadores[j].mesa;
  const rivales = e.jugadores[rival(j)].mesa;
  switch (def.objetivo) {
    case "vtuber_propio":
      return (def.tipo === "arma" ? propios.filter((v) => !v.arma) : propios).map((v) => v.uid);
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
  if (def.objetivo !== "ninguno" && objetivosDe(e, j, def).length === 0) {
    return def.tipo === "arma" ? "Necesitas un VTuber propio sin Arma." : "No hay objetivos válidos.";
  }
  return null;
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
  for (let i = 0; i < n; i++) {
    const carta = jug.mazo.shift();
    if (!carta) {
      terminar(e, rival(j), `Mazo vacío (${nombreJugador(j)}): se corta el directo.`, ev);
      return;
    }
    jug.mano.push(carta);
    ev.push({ tipo: "robar", jugador: j, uid: carta.uid });
  }
}

function terminar(e: Estado, ganador: JugadorId | null, motivo: string, ev: Evento[]) {
  if (e.fase === "fin") {
    return;
  }
  e.fase = "fin";
  e.pendiente = null;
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

/** `deEfecto`: daño de una carta (no de combate). Con Mod Shield ese daño no gasta la Defensa. */
function danarVtuber(e: Estado, v: VtuberEnMesa, n: number, ev: Evento[], deEfecto = false): Dano {
  const d = calcularDano(v.defensa, v.salud, n, e.reglas.sobrantePasaASalud);
  if (!(deEfecto && tiene(defDe(e, v.def), "mod_shield"))) {
    v.defensa -= d.aDefensa;
  }
  v.salud -= d.aSalud;
  ev.push({ tipo: "dano_vtuber", uid: v.uid, aDefensa: d.aDefensa, aSalud: d.aSalud });
  return d;
}

function danarJugador(e: Estado, j: JugadorId, n: number, ev: Evento[]) {
  if (n <= 0) {
    return;
  }
  e.jugadores[j].pv -= n;
  ev.push({ tipo: "dano_jugador", jugador: j, n });
}

type Contexto = {
  jugador: JugadorId;
  fuente: string | null;
  objetivo?: string;
  requisito?: Requisito;
};

function objetivosDeAlcance(e: Estado, alcance: Alcance, ctx: Contexto): VtuberEnMesa[] {
  const propios = e.jugadores[ctx.jugador].mesa;
  const rivales = e.jugadores[rival(ctx.jugador)].mesa;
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
    case "objetivo": {
      const en = ctx.objetivo ? buscarEnMesa(e, ctx.objetivo) : null;
      return en ? [en.v] : [];
    }
  }
}

function resolverEfectos(e: Estado, efectos: Efecto[], ctx: Contexto, ev: Evento[]) {
  const jug = e.jugadores[ctx.jugador];
  for (const ef of efectos) {
    if (e.fase === "fin") {
      return;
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
        jug.pv = Math.min(e.reglas.pvInicial, jug.pv + ef.n);
        if (jug.pv > antes) {
          ev.push({ tipo: "curar_jugador", jugador: ctx.jugador, n: jug.pv - antes });
        }
        break;
      }
      case "viewers":
        jug.viewers += ef.n;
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
      case "recuperar_del_hiatus": {
        for (let i = jug.hiatus.length - 1; i >= 0; i--) {
          const def = defDe(e, jug.hiatus[i].def);
          if (def.tipo === "vtuber" && (!ef.faccion || def.facciones.includes(ef.faccion))) {
            const [carta] = jug.hiatus.splice(i, 1);
            jug.mano.push(carta);
            ev.push({ tipo: "robar", jugador: ctx.jugador, uid: carta.uid });
            break;
          }
        }
        break;
      }
      case "aura_ataque":
        break; // continuo: lo lee `ataqueEfectivo`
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
) {
  def.habilidades.forEach((h) => {
    if (h.activador !== activador || e.fase === "fin") {
      return;
    }
    if (!requisitoCumplido(e, j, h.requisito, fuente)) {
      return;
    }
    ev.push({ tipo: "habilidad", jugador: j, uid: fuente ?? def.codigo, nombre: h.nombre });
    anotar(e, `${nombreJugador(j)}: ${def.nombre} activa «${h.nombre}».`);
    resolverEfectos(e, h.efectos, { jugador: j, fuente, requisito: h.requisito }, ev);
  });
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
        const alMorir = def.habilidades.filter(
          (h) => h.activador === "al_hiatus" && requisitoCumplido(e, j, h.requisito, v.uid),
        );
        const idx = jug.mesa.findIndex((x) => x.uid === v.uid);
        if (idx >= 0) {
          jug.mesa.splice(idx, 1);
        }
        jug.hiatus.push({ uid: v.uid, def: v.def, dueno: j });
        ev.push({ tipo: "hiatus", jugador: j, uid: v.uid });
        anotar(e, `${def.nombre} se va al Hiatus.`);
        if (v.arma && v.armaDef) {
          jug.hiatus.push({ uid: v.arma, def: v.armaDef, dueno: j });
          ev.push({ tipo: "hiatus", jugador: j, uid: v.arma });
        }
        for (const h of alMorir) {
          if (terminada(e)) {
            break;
          }
          ev.push({ tipo: "habilidad", jugador: j, uid: v.uid, nombre: h.nombre });
          anotar(e, `${def.nombre} activa «${h.nombre}» al irse.`);
          resolverEfectos(e, h.efectos, { jugador: j, fuente: v.uid, requisito: h.requisito }, ev);
        }
      }
    }
  }
  comprobarFin(e, ev);
}

function iniciarTurno(e: Estado, j: JugadorId, ev: Evento[]) {
  const jug = e.jugadores[j];
  e.turno += 1;
  e.activo = j;
  jug.turnosJugados += 1;
  jug.contadorViewers =
    jug.turnosJugados === 1 ? e.reglas.viewersIniciales : jug.contadorViewers + 1;
  jug.viewers = jug.contadorViewers;
  jug.jugadasTurno = 0;
  for (const v of jug.mesa) {
    v.agotado = false;
    v.enPreparacion = false;
    v.habilidadesUsadas = [];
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

function finDeTurno(e: Estado, ev: Evento[]) {
  const j = e.activo;
  const jug = e.jugadores[j];
  while (jug.mano.length > e.reglas.manoMaxima) {
    // Se descarta la última robada: la digital no pide elegir (el reglamento deja elegir).
    const carta = jug.mano.pop() as CartaEnJuego;
    jug.hiatus.push(carta);
    ev.push({ tipo: "descartar", jugador: j, uid: carta.uid });
  }
  for (const p of e.jugadores) {
    for (const v of p.mesa) {
      v.ataqueTemporal = 0;
    }
  }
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
  danarVtuber(e, ob.v, atk, ev);
  danarVtuber(e, en.v, atkO, ev);
  anotar(e, `${defA.nombre} ataca a ${defDe(e, ob.v.def).nombre}.`);
  comprobarMuertes(e, ev);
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
  jug.pv = Math.min(e.reglas.pvInicial, jug.pv + n);
  if (jug.pv > antes) {
    ev.push({ tipo: "curar_jugador", jugador: j, n: jug.pv - antes });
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
    barajar(e, jug.mazo);
    anotar(e, `${nombreJugador(j)}: Resub, ${movidas} carta${movidas === 1 ? "" : "s"} del Hiatus al mazo.`);
    ev.push({ tipo: "aviso", jugador: j, texto: `Resub: +${movidas} al mazo` });
  } else {
    ev.push({ tipo: "aviso", jugador: j, texto: "Resub: Hiatus vacío" });
  }
}

/** Raid N: trae un VTuber de Coste ≤ N (y ≤ Viewers que queden) de la mano o, si no, del mazo. */
function raid(e: Estado, j: JugadorId, n: number, ev: Evento[]) {
  const jug = e.jugadores[j];
  if (jug.mesa.length >= e.reglas.mesaMaxima) {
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
    resolverEfectos(e, def.efectos, { jugador: j, fuente: v.uid, objetivo: v.uid }, ev);
    clavesAlJugar(e, j, def, accion.objetivo, ev);
  } else if (def.tipo === "escenario") {
    if (jug.escenario) {
      jug.hiatus.push(jug.escenario);
      ev.push({ tipo: "hiatus", jugador: j, uid: jug.escenario.uid });
    }
    jug.escenario = carta;
    resolverEfectos(e, def.efectos, { jugador: j, fuente: null }, ev);
    dispararHabilidades(e, j, null, def, "al_entrar", ev);
    clavesAlJugar(e, j, def, accion.objetivo, ev);
  } else {
    resolverEfectos(e, def.efectos, { jugador: j, fuente: null, objetivo: accion.objetivo }, ev);
    clavesAlJugar(e, j, def, accion.objetivo, ev);
    jug.hiatus.push(carta);
    ev.push({ tipo: "hiatus", jugador: j, uid: carta.uid });
    comprobarMuertes(e, ev);
  }
  return null;
}

// --- acciones -----------------------------------------------------------------------------

function fallo(estado: Estado, error: string): Resultado {
  return { estado, eventos: [], error };
}

export function aplicarAccion(original: Estado, accion: Accion): Resultado {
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
      barajar(e, jug.mazo);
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
      const h = def.habilidades[accion.indice];
      if (!h || h.activador !== "una_vez_por_turno") {
        return fallo(original, "Esa habilidad no se activa a mano.");
      }
      if (v.habilidadesUsadas.includes(accion.indice)) {
        return fallo(original, "Ya la usaste este turno.");
      }
      if (!requisitoCumplido(e, j, h.requisito, v.uid)) {
        return fallo(original, "Necesitas otro VTuber en tu mesa que comparta facción con este.");
      }
      v.habilidadesUsadas.push(accion.indice);
      ev.push({ tipo: "habilidad", jugador: j, uid: v.uid, nombre: h.nombre });
      anotar(e, `${nombreJugador(j)}: ${def.nombre} usa «${h.nombre}».`);
      resolverEfectos(e, h.efectos, { jugador: j, fuente: v.uid, requisito: h.requisito }, ev);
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
      v.agotado = true;
      ev.push({ tipo: "ataque", jugador: j, atacante: v.uid, objetivo });
      // Se abre la ventana de respuesta solo si el defensor tiene una Clipped que pueda jugar.
      e.pendiente = { tipo: "respuesta", atacante: v.uid, objetivo, defensor: rival(j) };
      if (!tieneRespuesta(e, rival(j))) {
        resolverAtaque(e, v.uid, objetivo, ev);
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
    defDe(e, v.def).habilidades.forEach((h, i) => {
      if (
        h.activador === "una_vez_por_turno" &&
        !v.habilidadesUsadas.includes(i) &&
        requisitoCumplido(e, j, h.requisito, v.uid)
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
