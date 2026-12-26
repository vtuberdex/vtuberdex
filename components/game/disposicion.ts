// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/**
 * Dónde va cada carta en la mesa (puro, sin three.js): la escena solo interpola hacia estas
 * posiciones, así que mover una carta de zona es cambiar el estado y dejar que la anime.
 *
 * Unidades del mundo: una carta mide 1 × 1,4. El jugador está del lado +z (hacia la cámara) y
 * el rival en −z. Las cartas de la mesa van tumbadas (cara arriba); las de la mano, inclinadas
 * hacia la cámara. Un VTuber «agotado» (ya atacó) se gira un poco de lado, como en la mesa real.
 */
import {
  blancosDeAtaque,
  defDe,
  habilidadesDe,
  marcasDe,
  motivoParaNoJugar,
  objetivosDe,
  puedeAtacar,
  requisitoCumplido,
} from "@/lib/tcg/motor";
import type { Estado, JugadorId } from "@/lib/tcg/tipos";

/** La carta válida tiene prioridad sobre los PV. Un destino indefinido cancela el arrastre. */
export function destinoDeAtaque(blancos: readonly (string | null)[], carta: string | null, z: number) {
  if (carta !== null && blancos.includes(carta)) {
    return carta;
  }
  return z < 0.2 && blancos.includes(null) ? null : undefined;
}

export type Puesto = {
  uid: string;
  def: string;
  x: number;
  y: number;
  z: number;
  /** Inclinación sobre el eje X (0 = tumbada cara arriba). */
  inclinacion: number;
  giro: number;
  escala: number;
  dorso: boolean;
  zona: "mano" | "mesa" | "arma" | "escenario" | "hiatus";
  dueno: JugadorId;
  /** De quién es, si ahora la controla el otro. */
  de?: JugadorId;
  halo: string | null;
  interactivo: boolean;
};

export type EstadoUi = {
  /** Carta de la mano (o VTuber atacante) que se está arrastrando, para marcar objetivos. */
  arrastrando: string | null;
  /** Carta bajo el puntero. */
  encima: string | null;
};

/**
 * Dos disposiciones de la mesa. La ANCHA (escritorio y móvil apaisado) pone Escenario, Hiatus y
 * mazo a los costados. En VERTICAL (móvil de pie) los costados no caben a un tamaño legible, así que
 * van en una fila entre tu mesa y tu mano (y la del rival, en espejo), la mesa se estrecha y la mano
 * se ajusta al ancho útil sin tapar los costes ni los nombres.
 */
export type Zonas = {
  vertical: boolean;
  mano: readonly [number, number];
  mesa: readonly [number, number];
  /** Distancia entre VTubers en la mesa. */
  pasoMesa: number;
  escenario: { x: number; z: readonly [number, number] };
  mazo: { x: number; z: readonly [number, number] };
  hiatus: { x: number; z: readonly [number, number] };
  /** Media anchura y media altura de cada consola (el marco iluminado de la mesa). */
  consola: { ancho: number; alto: number };
  escalaMano: number;
  escalaManoRival: number;
  /** Anchura máxima de la mano propia y separación máxima entre sus cartas. */
  anchoMano: number;
  pasoManoMax: number;
};

export const ZONAS_ANCHAS: Zonas = {
  vertical: false,
  mano: [4.05, -4.55],
  mesa: [1.45, -1.45],
  pasoMesa: 1.32,
  escenario: { x: -4.18, z: [1.45, -1.45] },
  mazo: { x: 5.66, z: [2.34, -1.48] },
  hiatus: { x: 4.18, z: [1.45, -1.45] },
  consola: { ancho: 3.75, alto: 1.25 },
  escalaMano: 1,
  escalaManoRival: 0.8,
  anchoMano: 7.6,
  pasoManoMax: 1.14,
};

export const ZONAS_VERTICALES: Zonas = {
  vertical: true,
  mano: [4.55, -4.35],
  mesa: [1.0, -1.0],
  pasoMesa: 1.1,
  escenario: { x: -2.2, z: [2.85, -2.85] },
  mazo: { x: 2.3, z: [2.85, -2.85] },
  hiatus: { x: 1.0, z: [2.85, -2.85] },
  consola: { ancho: 2.85, alto: 0.88 },
  escalaMano: 1.2,
  escalaManoRival: 0.55,
  anchoMano: 5.3,
  pasoManoMax: 1.0,
};

/** Reserva aire a ambos lados de cada carta, incluso cuando un robo supera el límite de turno. */
export function distribuirMano(zonas: Zonas, cantidad: number, propia: boolean) {
  const limite = propia ? zonas.escalaMano : zonas.escalaManoRival;
  const ancho = propia ? zonas.anchoMano : zonas.vertical ? 5.1 : 6.1;
  const paso = Math.min(zonas.pasoManoMax, limite * 1.14, ancho / Math.max(cantidad, 1));
  return { paso, escala: Math.min(limite, paso / 1.18) };
}

/** Compatibilidad: la disposición ancha. */
export const ZONAS = ZONAS_ANCHAS;

export const COLORES = {
  jugable: "#4ff0c8",
  objetivo: "#ffd27a",
  bloqueo: "#ffd27a",
  atacante: "#ff5c8a",
  habilidad: "#b9a5ff",
};

const lado = (j: JugadorId) => (j === 0 ? 0 : 1);

export function disponer(e: Estado, ui: EstadoUi, Z: Zonas = ZONAS_ANCHAS): Puesto[] {
  const puestos: Puesto[] = [];
  const miTurno = e.fase === "juego" && e.activo === 0 && !e.pendiente && !e.elecciones?.length;
  // Te atacan y puedes responder con Clipped.
  const bloqueando = e.pendiente?.tipo === "respuesta" && e.pendiente.defensor === 0;
  let objetivos = new Set<string>();
  if (ui.arrastrando) {
    const carta = e.jugadores[0].mano.find((c) => c.uid === ui.arrastrando);
    if (carta) {
      objetivos = new Set(objetivosDe(e, 0, defDe(e, carta.def)));
    } else if (puedeAtacar(e, ui.arrastrando)) {
      // Arrastrando un ataque: los VTubers rivales se marcan como blancos posibles.
      objetivos = new Set(blancosDeAtaque(e, ui.arrastrando).filter((b): b is string => b !== null));
    }
  }

  // Ceguera: tu mano se ve de dorso (se puede jugar igual, pero sin saber qué es cada carta).
  const cegado = e.fase === "juego" && marcasDe(e.jugadores[0]).cegado > 0;

  for (const j of [0, 1] as const) {
    const jug = e.jugadores[j];
    const s = lado(j);

    // Mano
    const n = jug.mano.length;
    const { paso, escala } = distribuirMano(Z, n, j === 0);
    jug.mano.forEach((c, i) => {
      const x = (i - (n - 1) / 2) * paso;
      if (j === 0) {
        const encima = ui.encima === c.uid && ui.arrastrando !== c.uid;
        // En tu turno, o al defender si la carta tiene Clipped (motivoParaNoJugar ya lo decide).
        const jugable = (miTurno || e.fase === "mulligan" || bloqueando) && !motivoParaNoJugar(e, 0, c.uid);
        puestos.push({
          uid: c.uid,
          def: c.def,
          x,
          y: 1.1 + (encima ? 0.12 : 0),
          z: Z.mano[0] + Math.abs(x) * 0.025 - (encima ? 0.12 : 0),
          // La lectura ampliada vive en el HUD. El puntero solo levanta la carta sin ensancharla.
          inclinacion: encima ? 0.62 : 0.55,
          giro: -x * 0.012,
          escala,
          dorso: cegado,
          zona: "mano",
          dueno: 0,
          halo: e.fase === "juego" && jugable ? COLORES.jugable : null,
          interactivo: true,
        });
      } else {
        puestos.push({
          uid: c.uid,
          def: c.def,
          x,
          y: 0.35,
          z: Z.mano[1] - Math.abs(x) * 0.03,
          inclinacion: 0.35,
          giro: x * 0.012,
          escala,
          dorso: true,
          zona: "mano",
          dueno: 1,
          halo: null,
          interactivo: false,
        });
      }
    });

    // Mesa
    const m = jug.mesa.length;
    jug.mesa.forEach((v, i) => {
      const x = (i - (m - 1) / 2) * Z.pasoMesa;
      const z = Z.mesa[s];
      let halo: string | null = null;
      if (j === 0 && miTurno) {
        const habilidad = habilidadesDe(e, v).some(
          (h, idx) =>
            h.activador === "una_vez_por_turno" &&
            !v.habilidadesUsadas.includes(idx) &&
            requisitoCumplido(e, 0, h.requisito, v.uid),
        );
        halo = puedeAtacar(e, v.uid) ? COLORES.jugable : habilidad ? COLORES.habilidad : null;
      }
      if (e.pendiente?.tipo === "respuesta" && e.pendiente.atacante === v.uid) {
        halo = COLORES.atacante;
      }
      if (e.pendiente?.tipo === "respuesta" && e.pendiente.objetivo === v.uid) {
        halo = COLORES.objetivo;
      }
      if (objetivos.has(v.uid)) {
        halo = COLORES.objetivo;
      }
      const encima = ui.encima === v.uid;
      puestos.push({
        uid: v.uid,
        def: v.def,
        x,
        y: 0.03 + (encima ? 0.12 : 0),
        z,
        inclinacion: 0,
        giro: v.agotado ? (j === 0 ? -0.32 : 0.32) : 0,
        escala: encima ? 1.06 : 1,
        dorso: false,
        zona: "mesa",
        dueno: j,
        de: v.dueno,
        halo,
        interactivo: true,
      });
      if (v.arma && v.armaDef) {
        puestos.push({
          uid: v.arma,
          def: v.armaDef,
          x: x + 0.34,
          y: 0.015,
          z: z + (j === 0 ? 0.55 : -0.55),
          inclinacion: 0,
          giro: 0.2,
          escala: 0.5,
          dorso: false,
          zona: "arma",
          dueno: j,
          de: v.dueno,
          halo: null,
          interactivo: true,
        });
      }
    });

    if (jug.escenario) {
      puestos.push({
        uid: jug.escenario.uid,
        def: jug.escenario.def,
        x: Z.escenario.x,
        y: 0.02,
        z: Z.escenario.z[s],
        inclinacion: 0,
        giro: 0,
        escala: 0.9,
        dorso: false,
        zona: "escenario",
        dueno: j,
        halo: null,
        interactivo: true,
      });
    }

    const tope = jug.hiatus[jug.hiatus.length - 1];
    if (tope) {
      puestos.push({
        uid: tope.uid,
        def: tope.def,
        x: Z.hiatus.x,
        y: 0.01 + jug.hiatus.length * 0.004,
        z: Z.hiatus.z[s],
        inclinacion: 0,
        giro: j === 0 ? 0.08 : -0.08,
        escala: 0.72,
        dorso: false,
        zona: "hiatus",
        dueno: j,
        halo: null,
        interactivo: true,
      });
    }
  }
  return puestos;
}
