// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/** Qué fichas son carta del juego. Aparte de `cartas.ts` para que la ficha pública lo pregunte sin cargar el juego entero. */
import { GRADO_DE_BAJA, GRADO_MAXIMO } from "@/shared/premium.mjs";

/** Grados que no son cartas del juego: el 1 (bajas) y la Black Label (mad, 2026-12-15 y 2026-12-24). Los demás degradados sí juegan. */
export const GRADOS_FUERA_DEL_JUEGO: readonly string[] = [GRADO_DE_BAJA, GRADO_MAXIMO as string];

/**
 * Si una ficha del catálogo puede ser carta del juego. Quedan fuera:
 *  - las que no tienen arte de personaje;
 *  - las de baja (grado 1 o slug `deteriorada-*`);
 *  - las Black Label: es el grado de los VTubers fallecidos y mad pidió sacarlas del juego (2026-12-15).
 * Se aplica en el servidor al cargar fichas, así que no llegan a la IA, al constructor ni a las salas.
 */
export function fichaJugable(f: { slug: string; grado: string | null; conImagen: boolean }): boolean {
  return f.conImagen && !f.slug.startsWith("deteriorada-") && !(f.grado && GRADOS_FUERA_DEL_JUEGO.includes(f.grado));
}
