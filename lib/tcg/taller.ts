// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/**
 * Taller del álbum: reciclar copias repetidas da brillos, y con brillos se fabrica la carta que falta. Puro.
 *
 * Fabricar cuesta entre cinco y seis veces lo que da reciclar una igual: sirve para rematar la colección, no para
 * saltarse los sobres. Medio millar de brillos sale de unos cinco sobres enteros de repetidas.
 */
import type { MazoGuardado } from "./mazo-guardado";
import { copiasPermitidas } from "./reglas";
import type { Rareza } from "./tipos";

export const RECICLAR: Readonly<Record<Rareza, number>> = { normal: 5, rara: 20, epica: 75, legendaria: 300 };
export const FABRICAR: Readonly<Record<Rareza, number>> = { normal: 30, rara: 120, epica: 400, legendaria: 1600 };

/** Copias que se pueden reciclar: siempre queda una, y las que usa algún mazo guardado. */
export const sobrantes = (copias: number, enMazos: number) => Math.max(0, copias - Math.max(1, enMazos));

export const cabeOtra = (copias: number, rareza: Rareza) => copias < copiasPermitidas(rareza);

/** Las copias de cada carta que más pide un mazo, por slug o código. */
export function usoEnMazos(mazos: Pick<MazoGuardado, "vtubers" | "apoyo">[]): Record<string, number> {
  const uso: Record<string, number> = {};
  for (const [clave, n] of mazos.flatMap((m) => [...Object.entries(m.vtubers), ...Object.entries(m.apoyo)])) {
    uso[clave] = Math.max(uso[clave] ?? 0, n);
  }
  return uso;
}
