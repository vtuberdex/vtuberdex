// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/** Álbum de la colección: huecos, filtros, páginas y cuánto falta de cada rareza. Puro. */
import type { DefCarta, Rareza } from "./tipos";

/** `numero`: el de la VTuberDex (`null` en las de apoyo). Sin `carta`, le falta. */
export type Hueco = { numero: number | null; rareza: Rareza; carta?: DefCarta; copias?: number; maestria?: number };
export type Muestra = "todas" | "tengo" | "faltan";

export const HUECOS_POR_PAGINA = 9;

export function filtrar(huecos: Hueco[], muestra: Muestra, rareza: Rareza | null): Hueco[] {
  return huecos.filter((h) => (!rareza || h.rareza === rareza) && (muestra === "todas" || (muestra === "tengo") === Boolean(h.carta)));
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
