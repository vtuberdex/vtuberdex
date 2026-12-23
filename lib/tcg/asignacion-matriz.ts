// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/**
 * Junta lo que asignó el mantenedor con las habilidades de la matriz de Ritcher Code.
 *
 * Orden de precedencia de las habilidades de un VTuber: lo asignado en el admin > la matriz > la
 * habilidad generada. Va en su propio archivo (y lo usa solo el servidor, en `cargarFichasTcg`) para
 * que la tabla de la matriz, que es grande, no viaje en el JavaScript del juego: la ficha ya llega
 * al cliente con sus habilidades puestas en `tcg`.
 */
import type { AsignacionTcg } from "./cartas";
import { HABILIDADES_DE_MATRIZ } from "./habilidades-matriz";

/**
 * La asignación con la que se arma la carta: si el mantenedor no le puso habilidades, las de la
 * matriz (sus palabras clave, stats y rareza a mano se respetan). Sin nada en ninguna, `null`, y la carta
 * sale generada como siempre.
 */
export function asignacionConMatriz(slug: string, asignada: AsignacionTcg | null): AsignacionTcg | null {
  if (asignada?.habilidades) {
    return asignada;
  }
  const matriz = HABILIDADES_DE_MATRIZ[slug];
  if (!matriz?.length) {
    return asignada;
  }
  return {
    // Copia: la tabla es compartida por todas las peticiones y nadie debe poder tocarla.
    habilidades: matriz.map((h) => ({ ...h, requisito: { ...h.requisito }, efectos: h.efectos.map((ef) => ({ ...ef })) })),
    claves: asignada?.claves ?? null,
    stats: asignada?.stats ?? null,
    rareza: asignada?.rareza ?? null,
  };
}
