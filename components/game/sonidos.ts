// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/**
 * Sonidos del TCG, SINTETIZADOS con Web Audio: no hay archivos de audio que bajar ni licencias que
 * revisar, y cada efecto pesa unas líneas. El contexto se crea al primer sonido (los navegadores lo
 * dejan suspendido hasta un gesto de la persona: el primer arrastre o clic lo despierta).
 *
 * Silencio guardado en `localStorage` (`vtd-tcg-silencio`). Cada evento del motor elige UN sonido;
 * una ráfaga de eventos (p. ej. tres robos) se agrupa para no saturar.
 */
import type { Evento, JugadorId } from "@/lib/tcg/tipos";

const CLAVE_SILENCIO = "vtd-tcg-silencio";

let contexto: AudioContext | null = null;
let maestro: GainNode | null = null;

function audio(): { ctx: AudioContext; salida: GainNode } | null {
  if (typeof window === "undefined" || !("AudioContext" in window)) {
    return null;
  }
  if (!contexto) {
    contexto = new AudioContext();
    maestro = contexto.createGain();
    maestro.gain.value = 0.35;
    maestro.connect(contexto.destination);
  }
  if (contexto.state === "suspended") {
    void contexto.resume();
  }
  return { ctx: contexto, salida: maestro as GainNode };
}

export function silenciado(): boolean {
  try {
    return localStorage.getItem(CLAVE_SILENCIO) === "1";
  } catch {
    return false;
  }
}

export function fijarSilencio(valor: boolean) {
  try {
    localStorage.setItem(CLAVE_SILENCIO, valor ? "1" : "0");
  } catch {
    // modo privado sin almacenamiento: el silencio dura la sesión
  }
}

type Nota = { f: number; f2?: number; t: number; dur: number; tipo?: OscillatorType; vol?: number };

function tocar(notas: Nota[]) {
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

export const SONIDOS = {
  carta: () => ruido(0.12, 2400, 0.35),
  jugar: () => {
    ruido(0.1, 1800, 0.3);
    tocar([
      { f: 520, t: 0, dur: 0.12, tipo: "triangle", vol: 0.25 },
      { f: 780, t: 0.06, dur: 0.18, tipo: "triangle", vol: 0.2 },
    ]);
  },
  ataque: () => tocar([{ f: 300, f2: 120, t: 0, dur: 0.22, tipo: "sawtooth", vol: 0.18 }]),
  golpe: () => {
    ruido(0.18, 600, 0.6);
    tocar([{ f: 140, f2: 60, t: 0, dur: 0.25, tipo: "sine", vol: 0.5 }]);
  },
  escudo: () => tocar([{ f: 1200, f2: 900, t: 0, dur: 0.15, tipo: "square", vol: 0.08 }]),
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
  /** Victoria: fanfarria (arpegio, acorde mayor sostenido y destellos). */
  victoria: () => {
    tocar([523, 659, 784, 1047].map((f, i) => ({ f, t: i * 0.1, dur: 0.22, tipo: "triangle" as const, vol: 0.25 })));
    tocar([523, 659, 784, 1047].map((f) => ({ f, t: 0.45, dur: 1.1, tipo: "triangle" as const, vol: 0.14 })));
    tocar([2093, 2637, 3136, 2637, 3520].map((f, i) => ({ f, t: 0.5 + i * 0.09, dur: 0.12, tipo: "sine" as const, vol: 0.06 })));
  },
  derrota: () =>
    tocar([392, 330, 262, 196].map((f, i) => ({ f, f2: f * 0.97, t: i * 0.2, dur: 0.45, tipo: "sine" as const, vol: 0.22 }))),
};

/** Elige los sonidos de una tanda de eventos (como mucho uno de cada clase). */
export function sonarEventos(eventos: Evento[], yo: JugadorId = 0) {
  if (!eventos.length || silenciado()) {
    return;
  }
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
      case "bloqueo":
        if (ev.bloqueador) {
          clases.add("bloqueo");
        }
        break;
      case "dano_vtuber":
        clases.add(ev.aSalud >= 3 ? "golpeFuerte" : ev.aSalud > 0 ? "golpe" : "escudo");
        break;
      case "dano_jugador":
        clases.add("golpeFuerte");
        break;
      case "hiatus":
        clases.add("hiatus");
        break;
      case "mejora":
      case "curar_jugador":
        clases.add("mejora");
        break;
      case "habilidad":
        clases.add("habilidad");
        break;
      case "turno":
        if (ev.jugador === yo) {
          clases.add("turno");
        }
        break;
      case "fin":
        clases.add(ev.ganador === yo ? "victoria" : "derrota");
        break;
      default:
        break;
    }
  }
  // Las ráfagas no se pisan: cada clase sale un poco después de la anterior.
  [...clases].forEach((c, i) => setTimeout(() => SONIDOS[c](), i * 70));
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
    } else if (ev.tipo === "bloqueo" && ev.bloqueador) {
      patron ??= [35];
    }
  }
  return patron;
}
