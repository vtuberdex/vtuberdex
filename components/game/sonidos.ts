// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/**
 * La mesa sintetiza los efectos con Web Audio desde el primer gesto del jugador.
 * Agrupa sonidos repetidos y separa los impactos de defensa y salud.
 * La preferencia de silencio persiste en localStorage cuando está disponible.
 */
import type { Evento, JugadorId, Rareza } from "@/lib/tcg/tipos";

const CLAVE_SILENCIO = "vtd-tcg-silencio";

let contexto: AudioContext | null = null;
let maestro: GainNode | null = null;
let entrada: GainNode | null = null;
let silencioLocal: boolean | undefined;
const pendientes = new Set<ReturnType<typeof setTimeout>>();

/** Safari exige que la creación y la reanudación ocurran dentro del gesto, antes del render de React. */
function activarAudio() {
  if (silenciado() || typeof window === "undefined" || typeof window.AudioContext !== "function") {
    return;
  }
  try {
    if (!contexto || contexto.state === "closed") {
      const ctx = new window.AudioContext();
      const mezcla = ctx.createGain();
      const salida = ctx.createGain();
      const limitador = ctx.createDynamicsCompressor();
      salida.gain.value = 0.55;
      mezcla.connect(limitador).connect(salida).connect(ctx.destination);
      // Un reflejo corto da espacio a los campanilleos sin repetir el golpe entero.
      const eco = ctx.createDelay(0.5);
      const retorno = ctx.createGain();
      eco.delayTime.value = 0.135;
      retorno.gain.value = 0.14;
      mezcla.connect(eco).connect(retorno).connect(limitador);
      contexto = ctx;
      entrada = mezcla;
      maestro = salida;
    }
    if (contexto.state !== "running") {
      void contexto.resume().catch(() => undefined);
    }
  } catch {
    // La mesa sigue siendo jugable si el navegador deniega el dispositivo de salida.
    return;
  }
}

function cancelarPendientes() {
  pendientes.forEach((id) => clearTimeout(id));
  pendientes.clear();
}

/** El contexto y los sonidos en cola pertenecen a la partida actual. */
export function conectarSonido() {
  const gestos = ["pointerdown", "pointerup", "keydown", "touchend", "click"];
  for (const gesto of gestos) {
    window.addEventListener(gesto, activarAudio, true);
  }
  return () => {
    for (const gesto of gestos) {
      window.removeEventListener(gesto, activarAudio, true);
    }
    cancelarPendientes();
    detenerCierre();
    void contexto?.close().catch(() => undefined);
    contexto = null;
    maestro = null;
    entrada = null;
  };
}

function audio() {
  return contexto && entrada && !silenciado() ? { ctx: contexto, salida: entrada } : null;
}

export function silenciado(): boolean {
  if (silencioLocal !== undefined) {
    return silencioLocal;
  }
  try {
    return localStorage.getItem(CLAVE_SILENCIO) === "1";
  } catch {
    return false;
  }
}

export function fijarSilencio(valor: boolean) {
  silencioLocal = valor;
  try {
    localStorage.setItem(CLAVE_SILENCIO, valor ? "1" : "0");
  } catch {
    // La preferencia en memoria también funciona sin almacenamiento.
  }
  if (valor) {
    cancelarPendientes();
    detenerCierre();
  } else {
    activarAudio();
  }
  if (maestro && contexto) {
    maestro.gain.setTargetAtTime(valor ? 0 : 0.55, contexto.currentTime, 0.008);
  }
  if (!valor) {
    sonarInteraccion("confirmar");
  }
}

type Nota = { f: number; f2?: number; t: number; dur: number; tipo?: OscillatorType; vol?: number };

const cierre = new Set<OscillatorNode>();

/** También cancela las notas programadas si se inicia la revancha antes del último acorde. */
export function detenerCierre() {
  for (const nota of cierre) {
    nota.stop();
  }
  cierre.clear();
}

function tocar(notas: Nota[], final = false) {
  const a = audio();
  if (!a) {
    return;
  }
  const ahora = a.ctx.currentTime;
  for (const n of notas) {
    const osc = a.ctx.createOscillator();
    const g = a.ctx.createGain();
    osc.type = n.tipo ?? "sine";
    osc.frequency.setValueAtTime(n.f, ahora + n.t);
    if (n.f2) {
      osc.frequency.exponentialRampToValueAtTime(n.f2, ahora + n.t + n.dur);
    }
    const vol = n.vol ?? 0.5;
    g.gain.setValueAtTime(0.0001, ahora + n.t);
    g.gain.exponentialRampToValueAtTime(vol, ahora + n.t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, ahora + n.t + n.dur);
    osc.connect(g).connect(a.salida);
    if (final) {
      cierre.add(osc);
      osc.onended = () => cierre.delete(osc);
    }
    osc.start(ahora + n.t);
    osc.stop(ahora + n.t + n.dur + 0.05);
  }
}

/** Ruido filtrado corto (golpe, roce de carta). */
function ruido(dur: number, frecuencia: number, vol = 0.4) {
  const a = audio();
  if (!a) {
    return;
  }
  const n = Math.floor(a.ctx.sampleRate * dur);
  const buf = a.ctx.createBuffer(1, n, a.ctx.sampleRate);
  const datos = buf.getChannelData(0);
  for (let i = 0; i < n; i++) {
    datos[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 2;
  }
  const fuente = a.ctx.createBufferSource();
  fuente.buffer = buf;
  const filtro = a.ctx.createBiquadFilter();
  filtro.type = "bandpass";
  filtro.frequency.value = frecuencia;
  const g = a.ctx.createGain();
  g.gain.value = vol;
  fuente.connect(filtro).connect(g).connect(a.salida);
  fuente.start();
}

/** Una segunda parcial más aguda da a las notas el timbre de un cristal. */
function cristales(frecuencias: number[], paso = 0.075) {
  tocar(frecuencias.flatMap((f, i) => [
    { f, t: i * paso, dur: 0.54, vol: 0.21 },
    { f: f * 2.01, t: i * paso, dur: 0.23, vol: 0.065 },
  ]));
}

/** Un escalón de la carga del sobre: zumbido que sube y campana, más altos en cada nivel. */
function subirCarga(nivel: number) {
  const base = 98 * 2 ** ((nivel * 4) / 12);
  ruido(0.36, 500 + nivel * 700, 0.25 + nivel * 0.08);
  tocar([
    { f: base, f2: base * 2, t: 0, dur: 0.42, tipo: "sawtooth", vol: 0.1 + nivel * 0.03 },
    { f: base * 1.5, f2: base * 3, t: 0, dur: 0.42, tipo: "triangle", vol: 0.14 },
    { f: base * 8, t: 0.02, dur: 0.5, vol: 0.12 },
  ]);
}

export const SONIDOS = {
  tomar: () => {
    ruido(0.075, 3100, 0.22);
    tocar([{ f: 475, f2: 790, dur: 0.12, t: 0, vol: 0.14 }]);
  },
  confirmar: () => cristales([659, 988], 0.045),
  error: () => tocar([{ f: 280, f2: 147, t: 0, dur: 0.21, tipo: "triangle", vol: 0.3 }]),
  curar: () => cristales([523, 659, 784, 1046]),
  control: () => cristales([988, 659, 880, 1318]),
  retirar: () => cristales([880, 659, 440]),
  aviso: () => cristales([1046, 1318], 0.04),
  rival: () => cristales([587, 440]),
  empate: () => cristales([523, 659, 523]),
  carta: () => ruido(0.12, 2400, 0.35),
  jugar: () => {
    ruido(0.1, 1800, 0.3);
    cristales([392, 587, 784, 1175], 0.055);
  },
  ataque: () => {
    ruido(0.27, 2400, 0.33);
    tocar([
      { f: 245, f2: 1240, t: 0, dur: 0.26, tipo: "triangle", vol: 0.29 },
      { f: 494, f2: 1760, t: 0.04, dur: 0.24, vol: 0.12 },
    ]);
  },
  golpe: () => {
    ruido(0.18, 600, 0.6);
    tocar([{ f: 140, f2: 60, t: 0, dur: 0.25, tipo: "sine", vol: 0.5 }]);
  },
  escudo: () => cristales([1479, 1109, 1479], 0.042),
  hiatus: () =>
    tocar([
      { f: 440, f2: 220, t: 0, dur: 0.35, tipo: "triangle", vol: 0.25 },
      { f: 330, f2: 110, t: 0.08, dur: 0.4, tipo: "sine", vol: 0.2 },
    ]),
  mejora: () =>
    tocar([
      { f: 660, t: 0, dur: 0.1, tipo: "sine", vol: 0.2 },
      { f: 990, t: 0.07, dur: 0.16, tipo: "sine", vol: 0.18 },
    ]),
  habilidad: () =>
    tocar([
      { f: 700, f2: 1400, t: 0, dur: 0.25, tipo: "sine", vol: 0.18 },
      { f: 1050, f2: 2100, t: 0.05, dur: 0.25, tipo: "sine", vol: 0.1 },
    ]),
  turno: () =>
    tocar([
      { f: 587, t: 0, dur: 0.14, tipo: "triangle", vol: 0.22 },
      { f: 880, t: 0.12, dur: 0.22, tipo: "triangle", vol: 0.22 },
    ]),
  /** Tu VTuber o tus PV reciben un golpe fuerte: bombo grave + chasquido. */
  golpeFuerte: () => {
    ruido(0.25, 380, 0.75);
    ruido(0.06, 3200, 0.25);
    tocar([
      { f: 110, f2: 38, t: 0, dur: 0.42, tipo: "sine", vol: 0.7 },
      { f: 220, f2: 90, t: 0, dur: 0.18, tipo: "triangle", vol: 0.25 },
    ]);
  },
  /** Bloqueo: choque metálico (dos cuadradas desafinadas + brillo de ruido agudo). */
  bloqueo: () => {
    ruido(0.09, 5200, 0.35);
    tocar([
      { f: 1320, f2: 1180, t: 0, dur: 0.28, tipo: "square", vol: 0.07 },
      { f: 1395, f2: 1250, t: 0, dur: 0.32, tipo: "square", vol: 0.06 },
      { f: 180, f2: 90, t: 0, dur: 0.2, tipo: "sine", vol: 0.35 },
    ]);
  },
  /** Te atacan: sirena corta de dos tonos. */
  alarma: () =>
    tocar([
      { f: 880, t: 0, dur: 0.13, tipo: "square", vol: 0.07 },
      { f: 660, t: 0.14, dur: 0.13, tipo: "square", vol: 0.07 },
      { f: 880, t: 0.28, dur: 0.16, tipo: "square", vol: 0.07 },
    ]),
  /** El acorde de llegada coincide con la apertura de las alas y el golpe del título. */
  victoria: () => {
    tocar([
      ...[392, 523, 659, 784, 988].map((f, i) => ({ f, t: 0.08 + i * 0.095, dur: 0.39, tipo: "triangle" as const, vol: 0.17 })),
      { f: 152, f2: 65, t: 0.54, dur: 0.54, vol: 0.52 },
      ...[130.81, 261.63, 329.63, 392, 523.25, 1046.5].map((f) => ({ f, t: 0.55, dur: 2.35, tipo: "triangle" as const, vol: 0.135 })),
      ...[1047, 1319, 1568, 2093, 1568, 2637].map((f, i) => ({ f, t: 0.94 + i * 0.115, dur: 0.83, vol: 0.065 })),
    ], true);
  },
  /** Un tirón del papel metalizado; se repite mientras se rasga el sobre. */
  rasgar: () => ruido(0.07, 4200 + Math.random() * 1800, 0.3),
  /** El sobre cae sobre el escenario. */
  caeSobre: () => {
    ruido(0.3, 260, 0.9);
    ruido(0.08, 3000, 0.25);
    tocar([{ f: 120, f2: 34, t: 0, dur: 0.5, vol: 0.75 }]);
  },
  /** La energía sube un escalón por cada rareza que se descarta: el tono delata hasta dónde llega. */
  carga_normal: () => subirCarga(0),
  carga_rara: () => subirCarga(1),
  carga_epica: () => subirCarga(2),
  carga_legendaria: () => subirCarga(3),
  /** El sobre revienta. */
  sobreAbierto: () => {
    ruido(0.9, 420, 1);
    ruido(0.5, 2600, 0.4);
    tocar([
      { f: 95, f2: 28, t: 0, dur: 0.95, vol: 0.85 },
      { f: 196, f2: 1568, t: 0, dur: 0.5, tipo: "triangle", vol: 0.2 },
      ...[523, 784, 1046, 1568].map((f, k) => ({ f, t: 0.08 + k * 0.05, dur: 0.9, vol: 0.09 })),
    ]);
  },
  /** Una carta aterriza en su sitio. */
  aterriza: () => {
    ruido(0.09, 900, 0.5);
    tocar([{ f: 190, f2: 80, t: 0, dur: 0.14, vol: 0.4 }]);
  },
  /** La carta gira en el aire. */
  giro: () => {
    ruido(0.32, 1200, 0.3);
    tocar([{ f: 220, f2: 990, t: 0, dur: 0.32, tipo: "triangle", vol: 0.12 }]);
  },
  /** Al descubrir una carta, cuanto más rara más larga y más aguda la respuesta. */
  revelar_normal: () => {
    ruido(0.1, 2400, 0.28);
    cristales([587]);
  },
  revelar_rara: () => {
    ruido(0.1, 2400, 0.28);
    cristales([659, 880, 1318], 0.06);
  },
  revelar_epica: () => {
    ruido(0.35, 700, 0.8);
    tocar([
      { f: 110, f2: 40, t: 0, dur: 0.7, vol: 0.65 },
      ...[261.63, 392, 523.25].map((f) => ({ f, t: 0.02, dur: 1.1, tipo: "triangle" as const, vol: 0.12 })),
    ]);
    cristales([523, 659, 784, 1046, 1568], 0.07);
  },
  /** Golpe, acorde mayor y campanas: el momento más grande de la pantalla. */
  revelar_legendaria: () => {
    ruido(1.1, 380, 1);
    ruido(0.4, 3800, 0.4);
    tocar([
      { f: 82, f2: 27, t: 0, dur: 1.4, vol: 0.9 },
      ...[196, 293.66, 392, 493.88, 587.33, 783.99, 987.77].map((f) => ({ f, t: 0.03, dur: 3, tipo: "triangle" as const, vol: 0.12 })),
      ...[1175, 1568, 1976, 2349, 3136, 2349, 3136, 3951].map((f, i) => ({ f, t: 0.16 + i * 0.09, dur: 1, vol: 0.07 })),
    ], true);
  },
  /** Caída de señal, golpe grave al partirse la gema y resonancia en re menor. */
  derrota: () => {
    tocar([
      { f: 588, f2: 147, t: 0.04, dur: 0.51, vol: 0.19, tipo: "triangle" },
      { f: 125, f2: 39, t: 0.55, dur: 1.35, vol: 0.5 },
      ...[2637, 1976, 1245, 930].map((f, i) => ({ f, f2: f * 0.83, t: 0.55 + i * 0.038, dur: 0.29, vol: 0.07 })),
      ...[440, 349.23, 293.66, 146.83].map((f, i) => ({ f, t: 0.76 + i * 0.265, dur: 1.68, vol: 0.19 })),
    ], true);
  },
};

export function sonarInteraccion(tipo: "tomar" | "confirmar" | "error") {
  if (!silenciado() && contexto) {
    SONIDOS[tipo]();
  }
}

/** Un sonido suelto, fuera de la partida (abrir sobres). */
export function sonar(tipo: "rasgar" | "caeSobre" | "sobreAbierto" | "aterriza" | "giro" | `${"carga" | "revelar"}_${Rareza}`) {
  if (!silenciado() && contexto) {
    SONIDOS[tipo]();
  }
}

/** Agrupa por timbre, respetando la llegada del cometa y el rebote de la carta. */
export function partitura(eventos: Evento[], yo: JugadorId) {
  const clases = new Set<keyof typeof SONIDOS>();
  for (const ev of eventos) {
    switch (ev.tipo) {
      case "robar":
      case "descartar":
      case "mulligan":
        clases.add("carta");
        break;
      case "jugar":
        clases.add("jugar");
        break;
      case "ataque":
        clases.add(ev.jugador === yo ? "ataque" : "alarma");
        break;
      case "golpe_directo":
        clases.add("ataque");
        break;
      case "control":
      case "retirar":
      case "aviso":
        clases.add(ev.tipo);
        break;
      case "choque":
        clases.add("bloqueo");
        break;
      case "dano_vtuber":
        if (ev.aDefensa > 0) {
          clases.add("escudo");
        }
        if (ev.aSalud > 0) {
          clases.add(ev.aSalud >= 3 ? "golpeFuerte" : "golpe");
        }
        break;
      case "dano_jugador":
        clases.add("golpeFuerte");
        break;
      case "hiatus":
        clases.add("hiatus");
        break;
      case "mejora":
        clases.add(ev.n < 0 ? "retirar" : ev.stat === "defensa" ? "escudo" : ev.stat === "salud" ? "curar" : "mejora");
        break;
      case "curar_jugador":
        clases.add("curar");
        break;
      case "habilidad":
        clases.add("habilidad");
        break;
      case "turno":
        clases.add(ev.jugador === yo ? "turno" : "rival");
        break;
      case "fin":
        clases.add(ev.ganador === null ? "empate" : ev.ganador === yo ? "victoria" : "derrota");
        break;
      default:
        break;
    }
  }
  const demoras: Partial<Record<keyof typeof SONIDOS, number>> = {
    bloqueo: 210, escudo: 150, golpe: 245, golpeFuerte: 245, hiatus: 330,
  };
  return [...clases].map((tipo, i) => ({
    tipo,
    demora: tipo === "victoria" || tipo === "derrota" ? 0 : Math.max(demoras[tipo] ?? 0, i * 45),
  }));
}

export function sonarEventos(eventos: Evento[], yo: JugadorId = 0) {
  if (!eventos.length || silenciado()) {
    return;
  }
  if (contexto) {
    for (const { tipo, demora } of partitura(eventos, yo)) {
      const id = setTimeout(() => {
        pendientes.delete(id);
        if (!silenciado() && contexto) {
          SONIDOS[tipo]();
        }
      }, demora);
      pendientes.add(id);
    }
  }
  vibrar(eventos, yo);
}

/**
 * Vibración en el teléfono (sugerencia aceptada por mad): solo en lo que te afecta, corta y con
 * patrón distinto por tipo. Va con el mismo interruptor que el sonido.
 */
function vibrar(eventos: Evento[], yo: JugadorId) {
  if (typeof navigator === "undefined" || !("vibrate" in navigator)) {
    return;
  }
  const patron = patronDeVibracion(eventos, yo);
  if (patron) {
    navigator.vibrate(patron);
  }
}

/** Patrón de vibración (ms) para una tanda de eventos, o null si nada te afecta. */
export function patronDeVibracion(eventos: Evento[], yo: JugadorId): number[] | null {
  let patron: number[] | null = null;
  for (const ev of eventos) {
    if (ev.tipo === "fin") {
      patron = ev.ganador === yo ? [40, 60, 40, 60, 140] : [220];
    } else if (ev.tipo === "dano_jugador" && ev.jugador === yo) {
      patron ??= [70, 40, 110];
    } else if (ev.tipo === "ataque" && ev.jugador !== yo) {
      patron ??= [25, 40, 25];
    } else if (ev.tipo === "choque") {
      patron ??= [35];
    }
  }
  return patron;
}
