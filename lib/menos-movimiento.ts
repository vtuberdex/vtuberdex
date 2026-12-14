// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/**
 * `prefers-reduced-motion: reduce` del sistema, como hook. Lo leen el 3D (sin vaivén, giro de
 * página instantáneo, reposo a 0 fps en cuanto se asienta) y quien quiera respetarlo en JS.
 * En el servidor y en entornos sin `matchMedia` vale `false`.
 */
import { useSyncExternalStore } from "react";

const CONSULTA = "(prefers-reduced-motion: reduce)";

function consulta(): MediaQueryList | null {
  return typeof window === "undefined" ||
    typeof window.matchMedia !== "function"
    ? null
    : window.matchMedia(CONSULTA);
}

export function prefiereMenosMovimiento(): boolean {
  return consulta()?.matches ?? false;
}

function suscribir(avisar: () => void): () => void {
  const mq = consulta();
  if (!mq) {
    return () => undefined;
  }
  mq.addEventListener("change", avisar);
  return () => mq.removeEventListener("change", avisar);
}

export function useMenosMovimiento(): boolean {
  return useSyncExternalStore(suscribir, prefiereMenosMovimiento, () => false);
}
