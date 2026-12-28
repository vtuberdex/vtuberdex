// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/** Álbum de la colección: huecos, filtros, páginas y cuánto falta de cada rareza. Puro. */
import type { DefCarta, Rareza } from "./tipos";

/**
 * `numero`: el de la VTuberDex (`null` en las de apoyo). Sin `carta`, le falta. `sobran`: copias que se pueden reciclar.
 * `falta`: por qué no se puede fabricar todavía, además de los brillos. `extra`: tiene una copia que no cabe en un mazo.
 * `mejorada` va en la carta. `hasta`: último día para conseguir una carta de evento.
 */
export type Hueco = {
  clave: string;
  numero: number | null;
  rareza: Rareza;
  carta?: DefCarta;
  copias?: number;
  maestria?: number;
  sobran?: number;
  falta?: string;
  extra?: true;
  hasta?: string;
};
export type Muestra = "todas" | "tengo" | "faltan" | "extra" | "evento";

export const HUECOS_POR_PAGINA = 9;

/** Tiene la copia que hace falta para mejorarla. */
export const mejorable = (h: Hueco) => Boolean(h.extra && !h.carta?.mejorada);
/** Copias que recicla «Reciclar repetidas»: las de una carta que se puede mejorar se dejan, para no gastar la extra sin querer. */
export const reciclables = (h: Hueco) => (mejorable(h) ? 0 : (h.sobran ?? 0));

export function filtrar(huecos: Hueco[], muestra: Muestra, rareza: Rareza | null): Hueco[] {
  const pasa: Record<Muestra, (h: Hueco) => boolean> = {
    todas: () => true,
    tengo: (h) => Boolean(h.carta),
    faltan: (h) => !h.carta,
    extra: (h) => Boolean(h.extra),
    evento: (h) => Boolean(h.hasta ?? h.carta?.evento),
  };
  return huecos.filter((h) => (!rareza || h.rareza === rareza) && pasa[muestra](h));
}

export function enPaginas(huecos: Hueco[]): Hueco[][] {
  return Array.from({ length: Math.ceil(huecos.length / HUECOS_POR_PAGINA) }, (_, i) => huecos.slice(i * HUECOS_POR_PAGINA, (i + 1) * HUECOS_POR_PAGINA));
}

export type Cuenta = { tengo: number; total: number };

export function avancePorRareza(huecos: Hueco[]): Record<Rareza, Cuenta> {
  const r: Record<Rareza, Cuenta> = {
    normal: { tengo: 0, total: 0 },
    rara: { tengo: 0, total: 0 },
    epica: { tengo: 0, total: 0 },
    legendaria: { tengo: 0, total: 0 },
  };
  for (const h of huecos) {
    r[h.rareza].total += 1;
    r[h.rareza].tengo += h.carta ? 1 : 0;
  }
  return r;
}
