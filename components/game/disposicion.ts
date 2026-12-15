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
  bloqueadoresPosibles,
  defDe,
  motivoParaNoJugar,
  objetivosDe,
  puedeAtacar,
  requisitoCumplido,
} from "@/lib/tcg/motor";
import type { Estado, JugadorId } from "@/lib/tcg/tipos";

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
  halo: string | null;
  interactivo: boolean;
};

export type EstadoUi = {
  /** Carta de la mano que se está arrastrando (para marcar objetivos). */
  arrastrando: string | null;
  /** Carta bajo el puntero. */
  encima: string | null;
};

export const ZONAS = {
  mano: [4.05, -4.55],
  mesa: [1.45, -1.45],
  escenario: { x: -5.7, z: [1.5, -1.5] },
  mazo: { x: 5.9, z: [2.6, -2.6] },
  hiatus: { x: 4.55, z: [1.45, -1.45] },
} as const;

export const COLORES = {
  jugable: "#4ff0c8",
  objetivo: "#ffd27a",
  bloqueo: "#ffd27a",
  atacante: "#ff5c8a",
  habilidad: "#b9a5ff",
};

const lado = (j: JugadorId) => (j === 0 ? 0 : 1);

export function disponer(e: Estado, ui: EstadoUi): Puesto[] {
  const puestos: Puesto[] = [];
  const miTurno = e.fase === "juego" && e.activo === 0 && !e.pendiente;
  const bloqueando = e.pendiente?.tipo === "bloqueo" && e.pendiente.defensor === 0;
  const bloqueadores =
    bloqueando && e.pendiente?.tipo === "bloqueo"
      ? new Set(bloqueadoresPosibles(e, 0, e.pendiente.atacante).map((v) => v.uid))
      : new Set<string>();
  let objetivos = new Set<string>();
  if (ui.arrastrando) {
    const carta = e.jugadores[0].mano.find((c) => c.uid === ui.arrastrando);
    if (carta) {
      objetivos = new Set(objetivosDe(e, 0, defDe(e, carta.def)));
    }
  }

  for (const j of [0, 1] as const) {
    const jug = e.jugadores[j];
    const s = lado(j);

    // Mano
    const n = jug.mano.length;
    const paso = Math.min(1.05, 7.6 / Math.max(1, n));
    jug.mano.forEach((c, i) => {
      const x = (i - (n - 1) / 2) * paso;
      if (j === 0) {
        const encima = ui.encima === c.uid && ui.arrastrando !== c.uid;
        // En tu turno, o al defender si la carta tiene Clipped (motivoParaNoJugar ya lo decide).
        const jugable = (miTurno || e.fase === "mulligan" || bloqueando) && !motivoParaNoJugar(e, 0, c.uid);
        puestos.push({
          uid: c.uid,
          def: c.def,
          x: x * (encima ? 1 : 1),
          y: 1.1 + i * 0.012 + (encima ? 0.55 : 0),
          z: ZONAS.mano[0] + Math.abs(x) * 0.04 - (encima ? 0.55 : 0),
          inclinacion: 1.0,
          giro: encima ? 0 : -x * 0.045,
          escala: encima ? 1.3 : 1,
          dorso: false,
          zona: "mano",
          dueno: 0,
          halo: e.fase === "juego" && jugable ? COLORES.jugable : null,
          interactivo: true,
        });
      } else {
        puestos.push({
          uid: c.uid,
          def: c.def,
          x: x * 0.8,
          y: 0.35 + i * 0.01,
          z: ZONAS.mano[1] - Math.abs(x) * 0.03,
          inclinacion: 0.35,
          giro: x * 0.04,
          escala: 0.8,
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
      const x = (i - (m - 1) / 2) * 1.32;
      const z = ZONAS.mesa[s];
      let halo: string | null = null;
      if (j === 0 && miTurno) {
        const def = defDe(e, v.def);
        const habilidad = def.habilidades.some(
          (h, idx) =>
            h.activador === "una_vez_por_turno" &&
            !v.habilidadesUsadas.includes(idx) &&
            requisitoCumplido(e, 0, h.requisito),
        );
        halo = puedeAtacar(e, v.uid) ? COLORES.jugable : habilidad ? COLORES.habilidad : null;
      }
      if (bloqueadores.has(v.uid)) {
        halo = COLORES.bloqueo;
      }
      if (e.pendiente?.tipo === "bloqueo" && e.pendiente.atacante === v.uid) {
        halo = COLORES.atacante;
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
          halo: null,
          interactivo: true,
        });
      }
    });

    if (jug.escenario) {
      puestos.push({
        uid: jug.escenario.uid,
        def: jug.escenario.def,
        x: ZONAS.escenario.x,
        y: 0.02,
        z: ZONAS.escenario.z[s],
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
        x: ZONAS.hiatus.x,
        y: 0.01 + jug.hiatus.length * 0.004,
        z: ZONAS.hiatus.z[s],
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
