// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/**
 * Facciones del TCG con SUBFACCIONES: la misma regla que el catálogo (`tieneFaccion` en
 * `shared/habilidades.mjs`): una subfacción CUENTA COMO SU MADRE (y como la madre de su madre).
 *
 * La relación vive en la base (`faction.parent_id`) y el servidor la manda en cada ficha como
 * `madres` (de la más cercana a la más lejana). Aquí cada facción se expande a su LINAJE (ella y
 * sus madres) y dos cartas «comparten facción» si sus linajes se cruzan. Así:
 *  - «Glovecaller (Elfs)» comparte con «Glovecaller» (la madre) y viceversa;
 *  - dos hermanas («Glovecaller (Elfs)» y «Glovecaller (Orcs)») comparten por la madre común.
 */
import type { FichaTcg } from "./cartas";

/** Tope de saltos al subir por las madres: un ciclo en los datos no cuelga nada. */
const MAX_SALTOS = 32;

/** Mapa `{hija: madre}` → la cadena de madres de `slug`, de la más cercana a la más lejana. */
export function madresDe(slug: string, madreDe: Record<string, string>): string[] {
  const cadena: string[] = [];
  const vistas = new Set([slug]);
  let actual = madreDe[slug];
  while (actual && !vistas.has(actual) && cadena.length < MAX_SALTOS) {
    cadena.push(actual);
    vistas.add(actual);
    actual = madreDe[actual];
  }
  return cadena;
}

/** Las facciones de la ficha y todas sus madres, sin repetir (las propias primero). */
export function linajeDeFicha(ficha: Pick<FichaTcg, "facciones">): string[] {
  const linaje = new Set<string>();
  for (const f of ficha.facciones) {
    linaje.add(f.slug);
  }
  for (const f of ficha.facciones) {
    for (const madre of f.madres ?? []) {
      linaje.add(madre);
    }
  }
  return [...linaje];
}

/** Facción RAÍZ (la madre más lejana) de una facción de la ficha: la que agrupa a toda la familia. */
export function raizDe(faccion: FichaTcg["facciones"][number]): string {
  const madres = faccion.madres ?? [];
  return madres.length ? madres[madres.length - 1] : faccion.slug;
}

/** ¿Se cruzan dos linajes? (dos cartas comparten facción, contando subfacciones). */
export function compartenFaccion(a: readonly string[], b: readonly string[]): boolean {
  return a.length > 0 && b.some((f) => a.includes(f));
}

/**
 * Nombre visible de una facción de la ficha. Una subfacción se escribe «Madre › Hija» para que se vea
 * de quién cuelga. El catálogo suele nombrarlas «Madre (Hija)» (`nombreDeSubfaccion` del mantenedor):
 * se quita la madre repetida para no escribir «Glovecaller › Glovecaller (Elfs)». Sin regex: el nombre
 * lo escribe el mantenedor y una expresión con `(.+)` puede retroceder de más.
 */
export function nombreDeFaccion(faccion: FichaTcg["facciones"][number]): string {
  const madre = faccion.madreLabel?.trim();
  if (!madre) {
    return faccion.label;
  }
  const label = faccion.label.trim();
  let propio = label;
  if (label.toLowerCase().startsWith(madre.toLowerCase()) && label.length > madre.length) {
    const resto = label.slice(madre.length).trim();
    propio = resto.startsWith("(") && resto.endsWith(")") ? resto.slice(1, -1).trim() : resto;
  }
  return `${madre} › ${propio || label}`;
}
