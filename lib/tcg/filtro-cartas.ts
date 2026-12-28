// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/**
 * Filtros y orden de las cartas propias en el constructor de mazos (mad, 2026-12-28): por facción, por lo que hacen, y por
 * Coste, Ataque, Defensa o Salud. Puro. Solo se ofrece lo que alguna de sus cartas tiene: hay más de 80 tipos de efecto.
 */
import { CLAVES_ASIGNABLES, TIPOS_DE_EFECTO } from "@/shared/tcg-habilidades.mjs";

import type { FichaTcg } from "./cartas";
import { nombreDeFaccion } from "./facciones";
import type { DefCarta } from "./tipos";

export const ORDENES = [
  { id: "coste", nombre: "Coste de Viewers" },
  { id: "ataque", nombre: "Ataque" },
  { id: "defensa", nombre: "Defensa" },
  { id: "salud", nombre: "Salud" },
] as const;
export type OrdenDeCartas = (typeof ORDENES)[number]["id"];

/** Vacío = sin filtrar. `efecto` lleva su clase delante (`efecto:robar`, `clave:guardia`): «Callout» es una palabra clave y no un efecto. */
export type FiltroDeCartas = { faccion: string; efecto: string; orden: OrdenDeCartas | ""; mayorPrimero: boolean };
export const SIN_FILTRO: FiltroDeCartas = { faccion: "", efecto: "", orden: "", mayorPrimero: false };

const loQueHace = (def: DefCarta): string[] => [
  ...[...def.efectos, ...def.habilidades.flatMap((h) => h.efectos)].map((e) => `efecto:${e.tipo}`),
  ...def.palabrasClave.map((c) => `clave:${c}`),
];

export function filtrarCartas<C extends { def: DefCarta }>(cartas: readonly C[], { faccion, efecto, orden, mayorPrimero }: FiltroDeCartas): C[] {
  // `def.facciones` es el linaje: al elegir una facción madre salen también las de sus subfacciones.
  const quedan = cartas.filter(({ def }) => (!faccion || def.facciones.includes(faccion)) && (!efecto || loQueHace(def).includes(efecto)));
  if (!orden) {
    return quedan;
  }
  const signo = mayorPrimero ? -1 : 1;
  // A igualdad, siempre las más baratas primero y por nombre: así cambiar de página no las baraja.
  return quedan.sort((a, b) => signo * (a.def[orden] - b.def[orden]) || a.def.coste - b.def.coste || a.def.nombre.localeCompare(b.def.nombre, "es"));
}

export type Opcion = { id: string; nombre: string };

/** Las facciones de esas cartas y sus madres, por nombre. */
export function opcionesDeFaccion(facciones: Iterable<FichaTcg["facciones"][number]>): Opcion[] {
  const nombres = new Map<string, string>();
  const madres = new Map<string, string>();
  for (const f of facciones) {
    nombres.set(f.slug, nombreDeFaccion(f));
    if (f.madres?.[0] && f.madreLabel) {
      madres.set(f.madres[0], f.madreLabel);
    }
  }
  return [...new Map([...madres, ...nombres])].map(([id, nombre]) => ({ id, nombre })).sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
}

/** Lo que hacen esas cartas, con los nombres y grupos del mantenedor. */
export function opcionesDeEfecto(cartas: Iterable<DefCarta>): { grupo: string; opciones: Opcion[] }[] {
  const hay = new Set([...cartas].flatMap(loQueHace));
  const grupos = new Map<string, Opcion[]>();
  const poner = (grupo: string, id: string, nombre: string) => {
    if (hay.has(id)) {
      grupos.set(grupo, [...(grupos.get(grupo) ?? []), { id, nombre }]);
    }
  };
  for (const t of TIPOS_DE_EFECTO as { id: string; etiqueta: string; grupo?: string }[]) {
    poner(t.grupo ?? "Básicos", `efecto:${t.id}`, t.etiqueta);
  }
  for (const c of CLAVES_ASIGNABLES) {
    poner("Palabras clave", `clave:${c.id}`, c.etiqueta);
  }
  return [...grupos].map(([grupo, opciones]) => ({ grupo, opciones }));
}
