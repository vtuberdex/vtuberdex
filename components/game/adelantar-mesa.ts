// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/**
 * Baja la mesa 3D (three.js, ~180 KB) mientras se mira el menú, para que «Jugar» no espere a la red.
 * Medido el 2026-12-24 en `docs/rendimiento-movil.md`.
 */
import { conexionQueAhorra } from "@/lib/conexion";

/** Tras el arranque del menú: antes le quitaría red y procesador a lo que se está mirando. */
const ESPERA_MS = 1200;

export const importarMesa = () => import("./mesa-3d");

/** Devuelve cómo cancelarlo. Si falla no se avisa: la partida la vuelve a pedir y ahí sí se muestra el error. */
export function adelantarMesa(bajar: () => Promise<unknown> = importarMesa): () => void {
  if (conexionQueAhorra()) {
    return () => undefined;
  }
  const t = setTimeout(() => void bajar().catch(() => undefined), ESPERA_MS);
  return () => clearTimeout(t);
}
