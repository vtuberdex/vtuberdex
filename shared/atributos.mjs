// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/**
 * Reglas PURAS de los atributos RPG (catálogo, bonos de facción, finales y derivados). Sin base de
 * datos: las usa tanto el servidor (`server/src/atributos.mjs`, que guarda el reparto) como la
 * ficha en el navegador, que calcula en vivo lo mismo que guardará el servidor.
 */
export class AtributoError extends Error {
  constructor(status, code, detail) {
    super(detail ?? code);
    this.name = "AtributoError";
    this.status = status;
    this.code = code;
    this.detail = detail ?? code;
  }
}

/** Los seis atributos, en el orden en que se muestran. */
export const ATRIBUTOS = Object.freeze([
  { slug: "str", label: "Fuerza" },
  { slug: "dex", label: "Destreza" },
  { slug: "con", label: "Constitución" },
  { slug: "int", label: "Inteligencia" },
  { slug: "wis", label: "Sabiduría" },
  { slug: "cha", label: "Carisma" },
]);

/** Base de cada atributo, puntos que reparte cada ficha y tope final (base y bonos incluidos). */
export const ATRIBUTO_BASE = 40;
export const PUNTOS_DE_ATRIBUTOS = 200;
export const ATRIBUTO_MAXIMO = 100;

/**
 * Bonos por facción (los fijó el mantenedor). La clave es el nombre canónico de la facción: se
 * comparan etiquetas y slugs con `canonico`, así que «Heaven's Arbiter» y `heavens-arbiter` valen.
 */
export const BONOS_DE_FACCION = Object.freeze({
  netherbane: { cha: 20, str: 15 },
  veilbreaker: { cha: 20, int: 15 },
  abyssal: { wis: 20, con: 15 },
  "aetherion-valor": { cha: 20, con: 15 },
  "apex-dualist": { dex: 20, str: 15 },
  "arcane-nexus": { int: 25, wis: 10 },
  dreamlike: { int: 20, con: 15 },
  "gaian-oracle": { wis: 20, int: 15 },
  glitchborn: { int: 25, dex: 15 },
  grovecaller: { str: 20, con: 15 },
  "heavens-arbiter": { cha: 25, wis: 10 },
  "chaos-ascendant": { cha: 20, str: 15 },
  "machina-revenant": { con: 20, str: 15 },
  mutant: { con: 15, str: 25 },
  "mythical-legacy": { str: 25, cha: 15 },
  necrotic: { int: 25, con: 15 },
  "primal-monarch": { str: 25, dex: 15 },
  resonantia: { cha: 25, dex: 10 },
  "star-wanderers": { cha: 20, int: 15 },
  terran: { str: 5, dex: 5, con: 5, int: 15, wis: 5, cha: 5 },
  inspirae: { int: 25, cha: 15 },
  feastlords: { int: 25, con: 25 },
});

/**
 * Stats que salen de los atributos: `de` son los atributos que suman y `factor` cuánto vale cada
 * punto. Los slugs son los MISMOS que ya usa la ficha y el plugin, así que el juego los lee sin
 * cambiar nada.
 */
export const DERIVADOS = Object.freeze([
  { slug: "hp", label: "HP", de: ["con"], factor: 15 },
  { slug: "mp", label: "MP", de: ["int"], factor: 10 },
  { slug: "attack", label: "Ataque", de: ["str"], factor: 2.2 },
  { slug: "defense", label: "Defensa", de: ["con"], factor: 1.5 },
  { slug: "magicAttack", label: "Ataque mágico", de: ["int"], factor: 2.2 },
  { slug: "magicDefense", label: "Defensa mágica", de: ["wis"], factor: 1.8 },
  { slug: "speed", label: "Velocidad", de: ["dex"], factor: 1.5 },
  { slug: "evasion", label: "Evasión", de: ["dex"], factor: 0.8 },
  { slug: "accuracy", label: "Precisión", de: ["dex"], factor: 1.2 },
  { slug: "critic", label: "Crítico", de: ["cha"], factor: 0.5 },
  // Suerte = REDONDEAR((WIS + CHA) / 2 / 10): un punto de cada 20 entre las dos.
  { slug: "luck", label: "Suerte", de: ["wis", "cha"], factor: 0.05 },
]);

/** Los slugs de atributo, para validar entradas. */
export const SLUGS_DE_ATRIBUTO = Object.freeze(ATRIBUTOS.map((a) => a.slug));

/** Nombre canónico de una facción: sin acentos, en minúsculas y con guiones. */
export function canonico(valor) {
  // Tras colapsar a guiones no puede haber dos seguidos: basta con quitar UNO por
  // extremo, y las cifras finales se quitan con un bucle (`/\d+$/` sin ancla de
  // inicio reintenta desde cada cifra y es cuadrática).
  const conGuiones = String(valor ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/['\u2019\u00b4`]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  return sinCifrasFinales(conGuiones)
    .replace(/-$/, "")
    .replace("lecagy", "legacy");
}

/** Quita las cifras del final (`Netherbane2` → `netherbane`). */
function sinCifrasFinales(texto) {
  let fin = texto.length;
  while (fin > 0 && texto[fin - 1] >= "0" && texto[fin - 1] <= "9") {
    fin -= 1;
  }
  return texto.slice(0, fin);
}

/** Bono total de las facciones de la ficha, atributo por atributo (0 donde no dé ninguna). */
export function bonosDeFacciones(facciones = []) {
  const bono = Object.fromEntries(SLUGS_DE_ATRIBUTO.map((s) => [s, 0]));
  for (const faccion of facciones ?? []) {
    const suyo = BONOS_DE_FACCION[canonico(faccion)];
    if (!suyo) {
      continue;
    }
    for (const [slug, puntos] of Object.entries(suyo)) {
      if (slug in bono) {
        bono[slug] += puntos;
      }
    }
  }
  return bono;
}

/** Atributos finales: base 40 + puntos repartidos + bono de facción, sin pasar del tope. */
export function atributosFinales(puntos = {}, bonos = {}) {
  return ATRIBUTOS.map(({ slug, label }) => {
    const puestos = Math.max(0, Math.trunc(Number(puntos[slug]) || 0));
    const bono = Math.max(0, Math.trunc(Number(bonos[slug]) || 0));
    // La base y el bono ya ocupan parte del tope: solo caben los puntos que faltan hasta 100.
    const maximoAsignable = Math.max(0, ATRIBUTO_MAXIMO - ATRIBUTO_BASE - bono);
    return {
      slug,
      label,
      base: ATRIBUTO_BASE,
      puntos: puestos,
      bono,
      maximoAsignable,
      valor: Math.min(ATRIBUTO_MAXIMO, ATRIBUTO_BASE + puestos + bono),
      maximo: ATRIBUTO_MAXIMO,
    };
  });
}

/** Stats derivados (redondeados al entero) de unos atributos finales. */
export function statsDerivados(finales = []) {
  const valor = new Map(finales.map((a) => [a.slug, Number(a.valor) || 0]));
  return DERIVADOS.map(({ slug, label, de, factor }) => {
    const suma = de.reduce(
      (total, clave) => total + (valor.get(clave) ?? 0),
      0,
    );
    return { slug, label, value: Math.round(suma * factor) };
  });
}

/**
 * Pone los stats derivados en la lista de stats de la ficha: reemplaza el valor de los que ya
 * existen (mismo slug) y añade los que falten, sin tocar los demás.
 */
export function aplicarAtributosAStats(stats = [], derivados = []) {
  const nuevos = new Map(derivados.map((d) => [d.slug, d]));
  const salida = (stats ?? []).map((stat) => {
    const nuevo = nuevos.get(stat.slug);
    if (!nuevo) {
      return stat;
    }
    nuevos.delete(stat.slug);
    return { ...stat, value: nuevo.value };
  });
  for (const { slug, label, value } of nuevos.values()) {
    salida.push({ slug, label, value });
  }
  return salida;
}
