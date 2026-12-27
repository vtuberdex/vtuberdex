// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/**
 * Colección de un jugador con cuenta: el mazo inicial, qué trae un sobre y qué cartas le faltan a un mazo.
 * Puro (el azar se pasa): quién tiene qué se guarda en `server/src/tcg-sobres.mjs`.
 *
 * Con cuenta se juega SOLO con cartas propias, también en salas con amigos (mad, 2026-12-24).
 */
import type { ClaseDeSobre } from "@/shared/tcg-fragmentos.mjs";

import { armarMazo } from "./cartas";
import type { MazoGuardado } from "./mazo-guardado";
import { copiasPermitidas } from "./reglas";
import { cabeOtra } from "./taller";
import type { DefCarta, Rareza } from "./tipos";

/** Copias que se tienen, con las mismas claves que un mazo: slug de VTuber y código de apoyo. `mejoradas`: cuáles de ellas mejoró. */
export type Coleccion = Pick<MazoGuardado, "vtubers" | "apoyo"> & { mejoradas?: string[] };

export const CARTAS_POR_SOBRE = 5;
/** Si una carta del sobre es de la rareza de la destacada de la semana, con esta probabilidad es ella. No cambia la de cada rareza. */
export const PARTE_DESTACADA = 0.25;
/** Igual con las cartas de evento mientras duran sus fechas: si no, entre cientos de cartas casi nadie las vería. */
export const PARTE_DE_EVENTO = 0.25;
/** Probabilidad de cada carta del sobre. Aparte: una Rara o mejor garantizada, y la Legendaria segura. */
export const PROBABILIDADES: Readonly<Record<Rareza, number>> = { normal: 0.6, rara: 0.28, epica: 0.1, legendaria: 0.02 };
/** Tras este número de sobres seguidos sin Legendaria, el siguiente trae una. */
export const SOBRES_SIN_LEGENDARIA = 19;
/**
 * Qué trae cada clase de sobre. Solo se consigue el estándar: los demás los daba la tienda hasta el 2026-12-27 y se siguen
 * abriendo si alguien guarda alguno. Los de una sola carta no pasan por la Legendaria segura: ni la gastan ni la acercan.
 */
export const SOBRES: Readonly<Record<ClaseDeSobre, { nombre: string; cartas: number; probabilidades: Readonly<Record<Rareza, number>> }>> = {
  estandar: { nombre: "Sobre estándar", cartas: CARTAS_POR_SOBRE, probabilidades: PROBABILIDADES },
  solar: { nombre: "Sobre solar", cartas: CARTAS_POR_SOBRE, probabilidades: { normal: 0.35, rara: 0.37, epica: 0.25, legendaria: 0.03 } },
  epica: { nombre: "Carta Épica", cartas: 1, probabilidades: { normal: 0, rara: 0, epica: 1, legendaria: 0 } },
  legendaria: { nombre: "Carta Legendaria", cartas: 1, probabilidades: { normal: 0, rara: 0, epica: 0, legendaria: 1 } },
};
/** Sobres que se pueden ganar en 24 horas: sin tope, dos cómplices fabricarían colecciones enteras. */
export const SOBRES_POR_DIA = 10;
const PARTE_VTUBERS = 0.7;

const ORDEN: Rareza[] = ["normal", "rara", "epica", "legendaria"];

/** `portador`: clave del VTuber que porta esta Arma; sin él sería una carta que no se puede jugar. */
export type CartaSorteable = { clave: string; rareza: Rareza; vtuber: boolean; portador?: string; evento?: boolean };

/**
 * Las claves de un sobre, de menor a mayor rareza. No repite cartas ni trae las que ya se tienen al tope de
 * copias: las que caben en un mazo y una extra, que sirve para mejorar la carta o para cambiarla por lunares. Por eso, a
 * quien le falta muy poco por conseguir, le salen menos de las que promete. Una Legendaria no sale repetida mientras falte
 * alguna, y un hueco que sube de rareza porque la suya se agotó nunca trae una extra: con la colección casi completa, un
 * sobre daría más lunares de los que cuesta. Solo si por eso el sobre quedaría vacío trae una, de lo menos raro. Los de una sola carta prometen una rareza: dan una que quepa en el mazo de esa o
 * mejor y, si no queda, una extra; si tampoco, no traen nada y el sobre se guarda.
 */
export function sortearSobre({
  clase = "estandar",
  catalogo,
  tengo,
  legendariaSegura,
  destacada,
  azar,
}: {
  clase?: ClaseDeSobre;
  catalogo: CartaSorteable[];
  tengo: Record<string, number>;
  legendariaSegura: boolean;
  /** La clave de la carta de la semana, que sale más dentro de su rareza. */
  destacada?: string;
  azar: () => number;
}): string[] {
  const salen: CartaSorteable[] = [];
  const copias = (c: CartaSorteable) => tengo[c.clave] ?? 0;
  const enMazo = (c: CartaSorteable) => copias(c) < copiasPermitidas(c.rareza);
  const caben = catalogo.filter((c) => cabeOtra(copias(c), c.rareza));
  const { cartas, probabilidades } = SOBRES[clase];
  const sacar = (rareza: Rareza): void => {
    // De la rareza pedida; si ya no queda ninguna, de la siguiente mejor y, si tampoco, de las peores.
    const i = ORDEN.indexOf(rareza);
    const vtuber = azar() < PARTE_VTUBERS;
    const una = (lista: CartaSorteable[]) => salen.push(lista[Math.floor(azar() * lista.length)]);
    const mejores = ORDEN.slice(i + 1).map((r): [Rareza, boolean] => [r, true]);
    const peores = ORDEN.slice(0, i).reverse().map((r): [Rareza, boolean] => [r, false]);
    const grupos: [Rareza, boolean][] =
      cartas > 1
        ? [...(rareza === "legendaria" ? [[rareza, true] as [Rareza, boolean]] : []), [rareza, false], ...mejores, ...peores]
        : [true, false].flatMap((soloNuevas) => ORDEN.slice(i).map((r): [Rareza, boolean] => [r, soloNuevas]));
    for (const [r, soloNuevas] of grupos) {
      const libres = caben.filter(
        (c) =>
          c.rareza === r &&
          (!soloNuevas || enMazo(c)) &&
          !salen.includes(c) &&
          (!c.portador || tengo[c.portador] || salen.some((s) => s.clave === c.portador)),
      );
      if (!libres.length) {
        continue;
      }
      const estrella = libres.find((c) => c.clave === destacada);
      const deEvento = libres.filter((c) => c.evento);
      // Una sola tirada para las dos: ninguna le quita su parte a la otra.
      const especial = estrella || deEvento.length ? azar() : 0.5;
      if (estrella && especial < PARTE_DESTACADA) {
        salen.push(estrella);
      } else if (deEvento.length && especial >= 1 - PARTE_DE_EVENTO) {
        una(deEvento);
      } else {
        // Las de evento solo salen por su parte, que es la que se publica.
        const deSiempre = libres.length > deEvento.length ? libres.filter((c) => !c.evento) : libres;
        const deSuClase = deSiempre.filter((c) => c.vtuber === vtuber);
        una(deSuClase.length ? deSuClase : deSiempre);
      }
      return;
    }
  };
  const rarezas: Rareza[] = Array.from({ length: cartas }, () => {
    let tirada = azar();
    return ORDEN.find((r) => (tirada -= probabilidades[r]) < 0) ?? "normal";
  });
  if (!rarezas.some((r) => r !== "normal")) {
    rarezas[0] = "rara";
  }
  if (legendariaSegura && cartas > 1 && !rarezas.includes("legendaria")) {
    rarezas[0] = "legendaria";
  }
  rarezas.forEach(sacar);
  if (cartas > 1) {
    ORDEN.forEach((r) => salen.length || sacar(r));
  }
  return salen.sort((a, b) => ORDEN.indexOf(a.rareza) - ORDEN.indexOf(b.rareza)).map((c) => c.clave);
}

/**
 * Mazo inicial de 40 cartas: los VTubers del jugador (`propios`) y otros hasta 12, con su apoyo. Las Legendarias
 * solo salen en sobres. Con Épicas también fuera, este mazo ganaba 29 de cada 100 partidas a uno prestado (IA
 * contra IA): tener cuenta era peor que ser invitado. Así gana 47.
 */
export function armarInicial(propios: DefCarta[], vtubers: DefCarta[], apoyos: DefCarta[], azar: () => number): MazoGuardado {
  const bolsa = vtubers.filter((v) => v.rareza !== "legendaria" && !propios.some((p) => p.codigo === v.codigo));
  const elegidos = propios.slice(0, 12);
  while (elegidos.length < 12 && bolsa.length) {
    elegidos.push(...bolsa.splice(Math.floor(azar() * bolsa.length), 1));
  }
  const basicos = apoyos.filter((c) => c.tipo !== "vtuber" && !c.portador && c.rareza !== "legendaria");
  const mazo: MazoGuardado = { nombre: "Mazo inicial", modo: "indie", vtubers: {}, apoyo: {} };
  const slugs = new Map(elegidos.map((v) => [v.codigo, v.slug]));
  for (const codigo of armarMazo(elegidos, basicos, azar)) {
    const slug = slugs.get(codigo);
    const lista = slug ? mazo.vtubers : mazo.apoyo;
    lista[slug ?? codigo] = (lista[slug ?? codigo] ?? 0) + 1;
  }
  return mazo;
}

/** Copias del mazo que no están en la colección. */
export function cartasQueFaltan(mazo: Coleccion, tengo: Coleccion) {
  return (["vtubers", "apoyo"] as const).flatMap((tipo) =>
    Object.entries(mazo[tipo])
      .map(([clave, n]) => ({ tipo, clave, faltan: n - (tengo[tipo][clave] ?? 0) }))
      .filter((c) => c.faltan > 0),
  );
}

/** El mazo sin las copias que no se tienen; el mismo objeto si no sobra nada. */
export function soloPropias<M extends Coleccion>(mazo: M, tengo: Coleccion): M {
  if (!cartasQueFaltan(mazo, tengo).length) {
    return mazo;
  }
  const recortar = (tipo: "vtubers" | "apoyo") =>
    Object.fromEntries(
      Object.entries(mazo[tipo])
        .map(([clave, n]) => [clave, Math.min(n, tengo[tipo][clave] ?? 0)] as const)
        .filter(([, n]) => n > 0),
    );
  return { ...mazo, vtubers: recortar("vtubers"), apoyo: recortar("apoyo") };
}

/** Por qué no se puede jugar este mazo con lo que se tiene, o `null` si se puede. */
export function problemaDeColeccion(mazo: Coleccion, tengo: Coleccion, nombre: (clave: string) => string | undefined = () => undefined): string | null {
  const faltan = cartasQueFaltan(mazo, tengo);
  if (!faltan.length) {
    return null;
  }
  const partes = faltan.slice(0, 3).map((c) => `${c.faltan} de ${nombre(c.clave) ?? c.clave}`);
  const resto = faltan.slice(3).reduce((a, c) => a + c.faltan, 0);
  const ultima = resto ? `${resto} más` : (partes.pop() as string);
  return `No tienes todas las cartas de este mazo: te faltan ${partes.length ? `${partes.join(", ")} y ${ultima}` : ultima}.`;
}
