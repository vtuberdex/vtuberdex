// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/** Animaciones que se encadenan con `await` (sobres y códigos). */
export const espera = (ms: number) => new Promise<void>((ok) => setTimeout(ok, ms));
export const sinMovimiento = () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;

/** Anima y avisa al terminar; donde no hay animaciones web, espera lo mismo para no perder el orden. */
export const animar = (nodo: Element | null | undefined, cuadros: Keyframe[], opciones: KeyframeAnimationOptions & { duration: number }) =>
  nodo?.animate?.(cuadros, opciones).finished.then(
    () => undefined,
    () => undefined,
  ) ?? espera(opciones.duration + (opciones.delay ?? 0));
