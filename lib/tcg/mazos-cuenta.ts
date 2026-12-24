// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/**
 * Qué mazo queda abierto cuando se junta el del navegador con los de la cuenta. Puro: las peticiones y
 * `localStorage` están en `components/game/cuenta-tcg.ts`.
 *
 * El navegador guarda siempre una copia de trabajo (`CLAVE_MAZO`), también con cuenta: así el juego funciona
 * igual para un invitado y un cambio hecho sin conexión no se pierde.
 */
import { cartasQueFaltan, type Coleccion } from "./coleccion";
import { totalDe, type MazoGuardado } from "./mazo-guardado";

export type MazoRemoto = { id: string; mazo: MazoGuardado };

/** `id`: a qué mazo de la cuenta corresponde la copia (`null` = aún no está). `pendiente`: tiene cambios sin subir. */
export type Vinculo = { id: string | null; pendiente: boolean };

export const CLAVE_VINCULO = "vtd-tcg-mazo-cuenta";
export const MAZOS_POR_CUENTA = 10;

export function leerVinculo(texto: string | null): Vinculo {
  try {
    const v = JSON.parse(texto ?? "null") as Partial<Vinculo> | null;
    return { id: typeof v?.id === "string" ? v.id : null, pendiente: v?.pendiente === true };
  } catch {
    return { id: null, pendiente: false };
  }
}

const ordenado = (o: Record<string, number>) => Object.entries(o).sort(([a], [b]) => a.localeCompare(b));

/** ¿Es el mismo mazo? Sin contar el orden en que se añadieron las cartas. */
export function mismoMazo(a: MazoGuardado, b: MazoGuardado): boolean {
  const forma = (m: MazoGuardado) => JSON.stringify([m.nombre, m.modo ?? "indie", m.insignia ?? null, ordenado(m.vtubers), ordenado(m.apoyo)]);
  return forma(a) === forma(b);
}

/**
 * - La copia es de un mazo de la cuenta: manda la cuenta (pudo cambiar en otro dispositivo), salvo que la copia
 *   tenga cambios sin subir.
 * - La copia es de invitado (sin id) y tiene cartas: se sube a la cuenta, si cabe y no está ya. Si lleva cartas
 *   que no están en la colección (`tengo`) no serviría para jugar: se deja y se abre uno de la cuenta.
 * - Era de un mazo que se borró en otro sitio, o no hay copia: se abre el último mazo de la cuenta.
 *
 * `subir` = `mazo` tiene que guardarse en la cuenta.
 */
export function reconciliar(
  local: MazoGuardado | null,
  vinculo: Vinculo,
  remotos: MazoRemoto[],
  tengo: Coleccion | null = null,
): { mazo: MazoGuardado | null; id: string | null; subir: boolean } {
  const suyo = vinculo.id ? remotos.find((r) => r.id === vinculo.id) : undefined;
  if (suyo) {
    return local && vinculo.pendiente ? { mazo: local, id: suyo.id, subir: true } : { mazo: suyo.mazo, id: suyo.id, subir: false };
  }
  const jugable = local && totalDe(local) > 0 && !(tengo && cartasQueFaltan(local, tengo).length);
  if (local && jugable && (!vinculo.id || vinculo.pendiente)) {
    const igual = remotos.find((r) => mismoMazo(r.mazo, local));
    return igual
      ? { mazo: igual.mazo, id: igual.id, subir: false }
      : { mazo: local, id: null, subir: remotos.length < MAZOS_POR_CUENTA };
  }
  return remotos[0] ? { mazo: remotos[0].mazo, id: remotos[0].id, subir: false } : { mazo: local, id: null, subir: false };
}
