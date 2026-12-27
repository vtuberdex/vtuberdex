// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/**
 * Taller del álbum: reciclar copias repetidas da brillos, y con brillos se fabrica la carta que falta. La copia EXTRA, la
 * que ya no cabe en un mazo (la cuarta, o la segunda de una Legendaria), sirve además para mejorar la carta o se cambia
 * por fragmentos lunares (idea de Ritcher Code, 2026-12-26). Mejorarla solo cambia su aspecto. Puro.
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

/** Copias que ya no caben en un mazo. */
export const extras = (copias: number, rareza: Rareza) => Math.max(0, copias - copiasPermitidas(rareza));

/** Si se puede conseguir otra: hasta las que caben en un mazo y una extra. */
export const cabeOtra = (copias: number, rareza: Rareza) => copias <= copiasPermitidas(rareza);

/** Si se puede fabricar otra. La extra, solo mientras sirva para mejorarla: para cambiarla por lunares se perdería casi todo. */
export const sePuedeFabricar = (copias: number, rareza: Rareza, mejorada: boolean) => copias < copiasPermitidas(rareza) + (mejorada ? 0 : 1);

/** Las copias de cada carta que más pide un mazo, por slug o código. */
export function usoEnMazos(mazos: Pick<MazoGuardado, "vtubers" | "apoyo">[]): Record<string, number> {
  const uso: Record<string, number> = {};
  for (const [clave, n] of mazos.flatMap((m) => [...Object.entries(m.vtubers), ...Object.entries(m.apoyo)])) {
    uso[clave] = Math.max(uso[clave] ?? 0, n);
  }
  return uso;
}
