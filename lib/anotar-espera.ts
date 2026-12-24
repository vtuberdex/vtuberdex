// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/**
 * Marca en el navegador cuánto esperó esta carga para ver algo (ver `lib/esperas.mjs`). LCP no sirve aquí: el navegador
 * no cuenta lo que se dibuja en un canvas, que es justo donde están las cartas. Solo deja una medida de
 * `performance`; quien la manda, si el visitante no pidió «No rastrear», es `lib/telemetria-cliente.ts`.
 */
import { ESPERAS } from "@/lib/esperas.mjs";

export type Espera = "cartas" | "mesa";

const marca = (nombre: string) => `vtd:${nombre}`;

/** Con la pestaña oculta el navegador para la escena: esa espera no es de velocidad. */
const estuvoOculta = () =>
  document.visibilityState === "hidden" || performance.getEntriesByType("visibility-state").some((e) => e.name === "hidden");

/** Anota, una sola vez por carga, lo que pasó desde `inicio` (ms de `performance.now()`; 0 = desde que se abrió la página). */
export function anotarEspera(nombre: Espera, inicio: number): void {
  try {
    if (performance.getEntriesByName(marca(nombre)).length || estuvoOculta()) {
      return;
    }
    performance.measure(marca(nombre), { start: inicio, end: performance.now() });
  } catch {
    // un navegador viejo sin estas opciones: simplemente no se mide
  }
}

/** ¿Se abrió el sitio directamente en el catálogo? Llegando desde otra página, el reloj ya llevaba rato andando. */
export function seAbrioEnElCatalogo(): boolean {
  const [nav] = performance.getEntriesByType("navigation");
  return !!nav && new URL(nav.name, location.href).pathname === "/";
}

export function esperasMedidas(): Partial<Record<Espera, number>> {
  const r: Partial<Record<Espera, number>> = {};
  for (const nombre of ESPERAS as Espera[]) {
    const [medida] = performance.getEntriesByName(marca(nombre));
    if (medida) {
      r[nombre] = Math.round(medida.duration);
    }
  }
  return r;
}
