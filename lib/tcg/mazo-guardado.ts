// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/**
 * Mazo armado en el constructor (`/game/mazo`). Se guarda en el navegador por SLUG de VTuber y
 * CÓDIGO de carta de apoyo, nunca la carta calculada: si cambian las perillas de `cartas.ts` el
 * mazo guardado sigue valiendo y se recalcula igual en el cliente y en el servidor.
 *
 * El servidor de salas vuelve a validar todo (`mazoDesdeGuardado`): lo que manda un navegador no
 * se cree, se recalcula desde el catálogo.
 *
 * Dos modos de mazo (pedido de mad, 2026-12-16):
 *  - **Indie**: cualquier VTuber del catálogo. Los mazos guardados antes de los modos son Indie.
 *  - **Facción**: se elige una carta INSIGNIA (una VTuber con facciones, que va en el mazo) y solo
 *    valen las VTubers que comparten alguna de sus facciones. Las cartas de apoyo no se filtran.
 *    Las SUBFACCIONES cuentan como su madre (como en el catálogo): con una insignia de «Glovecaller
 *    (Elfs)» valen las de Glovecaller y las de sus otras subfacciones, y al revés.
 *
 * Los VTubers CREADOS en el mantenedor (`VTC-<id>`, 2026-12-17) no son fichas del catálogo (no tienen
 * slug): van en `apoyo` por código, como las demás cartas creadas, pero cuentan como VTubers para el
 * mínimo del mazo y en modo Facción tienen que compartir facción con la insignia.
 */
import { CARTAS_DE_APOYO, cartaDeFicha, type FichaTcg } from "./cartas";
import { compartenFaccion, linajeDeFicha } from "./facciones";
import { copiasPermitidas, REGLAS_POR_DEFECTO, type Reglas } from "./reglas";
import type { DefCarta } from "./tipos";

export type ModoMazo = "indie" | "faccion";

export type MazoGuardado = {
  nombre: string;
  /** Sin modo = Indie (mazos de antes de los modos) o, con el mazo vacío, aún por elegir. */
  modo?: ModoMazo;
  /** Modo Facción: slug de la VTuber insignia; sus facciones filtran el resto de VTubers. */
  insignia?: string;
  /** slug → copias */
  vtubers: Record<string, number>;
  /** código de apoyo (`SUP-A1`, o de una carta creada: `ARM-3`, `VTC-3`…) → copias */
  apoyo: Record<string, number>;
};

export const CLAVE_MAZO = "vtd-tcg-mazo";

export const mazoVacio = (): MazoGuardado => ({ nombre: "Mi mazo", vtubers: {}, apoyo: {} });

/** Modo efectivo: los mazos sin modo son Indie. */
export const modoDe = (m: MazoGuardado): ModoMazo => (m.modo === "faccion" ? "faccion" : "indie");

/**
 * Facciones (slugs, con sus madres) que una VTuber necesita compartir con la insignia, o `null` si la
 * insignia no se conoce.
 */
export function faccionesDeInsignia(m: MazoGuardado, fichas: Iterable<FichaTcg>): string[] | null {
  if (modoDe(m) !== "faccion" || !m.insignia) {
    return null;
  }
  for (const f of fichas) {
    if (f.slug === m.insignia) {
      return linajeDeFicha(f);
    }
  }
  return null;
}

/**
 * ¿Puede ir esta VTuber en el mazo? Indie: siempre. Facción: si su linaje (facciones y madres) se cruza
 * con el de la insignia.
 */
export function encajaEnMazo(ficha: FichaTcg, facciones: string[] | null): boolean {
  return !facciones || compartenFaccion(facciones, linajeDeFicha(ficha));
}

/**
 * Slugs de las VTubers del mazo que NO comparten facción con la insignia (solo las de `fichas`: las
 * que no se conocen no se juzgan aquí; el servidor siempre las conoce todas).
 */
export function fueraDeFaccion(m: MazoGuardado, fichas: Iterable<FichaTcg>): string[] {
  const lista = [...fichas];
  const facciones = faccionesDeInsignia(m, lista);
  if (!facciones) {
    return [];
  }
  const porSlug = new Map(lista.map((f) => [f.slug, f]));
  return Object.keys(m.vtubers).filter((slug) => {
    const f = porSlug.get(slug);
    return f ? !encajaEnMazo(f, facciones) : false;
  });
}

/**
 * Códigos de los VTubers creados del mazo (en `apoyo`) que NO comparten facción con la insignia. Igual
 * que `fueraDeFaccion`, pero con su carta (`apoyos`): su linaje ya viene en `DefCarta.facciones`.
 */
export function creadosFueraDeFaccion(m: MazoGuardado, fichas: Iterable<FichaTcg>, apoyos: DefCarta[]): string[] {
  const facciones = faccionesDeInsignia(m, fichas);
  if (!facciones) {
    return [];
  }
  const porCodigo = new Map(apoyos.map((c) => [c.codigo, c]));
  return Object.keys(m.apoyo).filter((codigo) => {
    const def = porCodigo.get(codigo);
    return def?.tipo === "vtuber" && !compartenFaccion(facciones, def.facciones);
  });
}

export function totalDe(m: MazoGuardado): number {
  return [...Object.values(m.vtubers), ...Object.values(m.apoyo)].reduce((a, n) => a + n, 0);
}

/**
 * Motivos por los que el mazo no sirve para jugar (lista vacía = listo). `apoyos` = las cartas de apoyo
 * vigentes (con las cartas creadas en el mantenedor, `cartasDeApoyo`). `fichas` = las fichas que se
 * conocen del mazo: con ellas se comprueba el filtro de Facción (sin ellas, solo que haya insignia).
 */
export function problemasDelMazo(
  m: MazoGuardado,
  reglas: Reglas = REGLAS_POR_DEFECTO,
  apoyos: DefCarta[] = CARTAS_DE_APOYO,
  fichas?: Iterable<FichaTcg>,
): string[] {
  const problemas: string[] = [];
  // Una sola pasada: `fichas` puede ser un iterador (`Map.values()`) y se usa dos veces.
  const listaFichas = fichas ? [...fichas] : undefined;
  if (modoDe(m) === "faccion") {
    if (!m.insignia) {
      problemas.push("Elige la carta insignia del mazo de Facción.");
    } else if (!m.vtubers[m.insignia]) {
      problemas.push("La carta insignia tiene que ir en el mazo: añade al menos una copia.");
    } else if (listaFichas) {
      const lista = listaFichas;
      const facciones = faccionesDeInsignia(m, lista);
      if (!facciones) {
        problemas.push("La carta insignia ya no está en el juego: elige otra.");
      } else if (!facciones.length) {
        problemas.push("La carta insignia no tiene facción: elige otra.");
      } else {
        const nombres = new Map<string, string>([
          ...lista.map((f) => [f.slug, f.nombre] as const),
          ...apoyos.map((c) => [c.codigo, c.nombre] as const),
        ]);
        const fuera = [...fueraDeFaccion(m, lista), ...creadosFueraDeFaccion(m, lista, apoyos)];
        if (fuera.length) {
          problemas.push(`No comparten facción con la insignia: ${fuera.map((s) => nombres.get(s) ?? s).join(", ")}.`);
        }
      }
    }
  }
  const total = totalDe(m);
  if (total < reglas.mazoMinimo) {
    problemas.push(`Faltan ${reglas.mazoMinimo - total} cartas (mínimo ${reglas.mazoMinimo}).`);
  }
  if (total > reglas.mazoMaximo) {
    problemas.push(`Sobran ${total - reglas.mazoMaximo} cartas (máximo ${reglas.mazoMaximo}).`);
  }
  const apoyoConocido = new Map(apoyos.map((c) => [c.codigo, c]));
  // Los VTubers creados en el mantenedor van en `apoyo` (no tienen slug), pero son VTubers.
  const creados = Object.entries(m.apoyo)
    .filter(([codigo]) => apoyoConocido.get(codigo)?.tipo === "vtuber")
    .reduce((a, [, n]) => a + n, 0);
  const vtubers = Object.values(m.vtubers).reduce((a, n) => a + n, 0) + creados;
  if (vtubers < 8) {
    problemas.push("Pon al menos 8 VTubers: sin ellas no hay con qué atacar.");
  }
  // Copias: 3 por carta, y 1 si es Legendaria (Ritcher Code, 2026-12-19). La rareza de una VTuber del
  // catálogo sale de su ficha: sin `fichas` solo se comprueba el tope general.
  const cartaPorSlug = new Map((listaFichas ?? []).map((f) => [f.slug, cartaDeFicha(f)] as const));
  for (const [tipo, clave, n] of [
    ...Object.entries(m.vtubers).map(([k, v]) => ["vtubers", k, v] as const),
    ...Object.entries(m.apoyo).map(([k, v]) => ["apoyo", k, v] as const),
  ]) {
    const def = tipo === "vtubers" ? cartaPorSlug.get(clave) : apoyoConocido.get(clave);
    const tope = copiasPermitidas(def?.rareza, reglas);
    if (n > tope) {
      problemas.push(
        tope < reglas.copiasMaximas
          ? `${def?.nombre ?? clave} es Legendaria: solo ${tope === 1 ? "cabe 1 copia" : `caben ${tope} copias`} por mazo (tiene ${n}).`
          : `${clave}: ${n} copias (máximo ${reglas.copiasMaximas}).`,
      );
    }
  }
  for (const codigo of Object.keys(m.apoyo)) {
    const def = apoyoConocido.get(codigo);
    if (!def) {
      problemas.push(`La carta ${codigo} ya no existe.`);
    } else if (def.portador && !m.vtubers[def.portador]) {
      problemas.push(`${def.nombre} solo la porta ${def.portadorNombre ?? "su VTuber"}: añádelo al mazo o quítala.`);
    }
  }
  return problemas;
}

/**
 * Mazos guardados antes de la regla de Legendarias (Ritcher Code, 2026-12-19) pueden traer 2 o 3
 * copias de una. No se recortan solos: el menú y el servidor de salas no los dejan jugar
 * (`problemasDelMazo`) y el constructor ofrece dejarlas en su tope con un botón. Devuelve las claves
 * (slug o código) que se pasan, con su tope. Las VTubers sin ficha en `fichas` no se juzgan.
 */
export function legendariasDeMas(
  m: MazoGuardado,
  fichas: Iterable<FichaTcg>,
  apoyos: DefCarta[] = CARTAS_DE_APOYO,
  reglas: Reglas = REGLAS_POR_DEFECTO,
): { tipo: "vtubers" | "apoyo"; clave: string; tope: number }[] {
  const porSlug = new Map([...fichas].map((f) => [f.slug, f]));
  const porCodigo = new Map(apoyos.map((c) => [c.codigo, c]));
  const sobran: { tipo: "vtubers" | "apoyo"; clave: string; tope: number }[] = [];
  for (const [slug, n] of Object.entries(m.vtubers)) {
    const f = porSlug.get(slug);
    const tope = f ? copiasPermitidas(cartaDeFicha(f).rareza, reglas) : n;
    if (n > tope && tope < reglas.copiasMaximas) {
      sobran.push({ tipo: "vtubers", clave: slug, tope });
    }
  }
  for (const [codigo, n] of Object.entries(m.apoyo)) {
    const tope = copiasPermitidas(porCodigo.get(codigo)?.rareza, reglas);
    if (n > tope && tope < reglas.copiasMaximas) {
      sobran.push({ tipo: "apoyo", clave: codigo, tope });
    }
  }
  return sobran;
}

/** El mazo con cada Legendaria dejada en su tope de copias (el botón del constructor). */
export function sinLegendariasDeMas(
  m: MazoGuardado,
  fichas: Iterable<FichaTcg>,
  apoyos: DefCarta[] = CARTAS_DE_APOYO,
  reglas: Reglas = REGLAS_POR_DEFECTO,
): MazoGuardado {
  const sobran = legendariasDeMas(m, fichas, apoyos, reglas);
  if (!sobran.length) {
    return m;
  }
  const vtubers = { ...m.vtubers };
  const apoyo = { ...m.apoyo };
  for (const { tipo, clave, tope } of sobran) {
    (tipo === "vtubers" ? vtubers : apoyo)[clave] = tope;
  }
  return { ...m, vtubers, apoyo };
}

/**
 * El mazo guardado sin las VTubers que ya no están en el juego: las que el servidor no devolvió al
 * pedirlas por slug (Black Label de VTubers fallecidos, bajas, slug cambiado). Sin esto se quedaban en
 * el mazo del navegador: salían en la lista del constructor y contaban para el total aunque en la
 * partida no se jugaran. `vigentes` = slugs que SÍ trajo el servidor; solo se llama con una respuesta
 * buena (un 429 o un error no puede vaciar el mazo).
 */
export function sinFichasRetiradas(m: MazoGuardado, vigentes: Iterable<string>): { mazo: MazoGuardado; quitadas: number } {
  const siguen = new Set(vigentes);
  let quitadas = 0;
  const vtubers: Record<string, number> = {};
  for (const [slug, n] of Object.entries(m.vtubers)) {
    if (siguen.has(slug)) {
      vtubers[slug] = n;
    } else {
      quitadas += n;
    }
  }
  return quitadas ? { mazo: { ...m, vtubers }, quitadas } : { mazo: m, quitadas: 0 };
}

/** Lee lo guardado sin fiarse de la forma (puede venir de otra versión o editado a mano). */
export function leerMazo(texto: string | null): MazoGuardado | null {
  if (!texto) {
    return null;
  }
  try {
    const crudo = JSON.parse(texto) as Partial<MazoGuardado>;
    const limpiar = (o: unknown) =>
      Object.fromEntries(
        Object.entries(typeof o === "object" && o ? o : {})
          .filter(([k, v]) => typeof k === "string" && k.length <= 120 && Number.isInteger(v) && (v as number) > 0)
          .slice(0, 60)
          .map(([k, v]) => [k, Math.min(9, v as number)]),
      ) as Record<string, number>;
    const mazo: MazoGuardado = {
      nombre: typeof crudo.nombre === "string" ? crudo.nombre.slice(0, 40) : "Mi mazo",
      vtubers: limpiar(crudo.vtubers),
      apoyo: limpiar(crudo.apoyo),
    };
    if (crudo.modo === "indie" || crudo.modo === "faccion") {
      mazo.modo = crudo.modo;
    }
    if (mazo.modo === "faccion" && typeof crudo.insignia === "string" && crudo.insignia && crudo.insignia.length <= 120) {
      mazo.insignia = crudo.insignia;
    }
    return mazo;
  } catch {
    return null;
  }
}

/**
 * Del mazo guardado a cartas de partida, con las fichas que trajo el servidor. Las VTubers que ya
 * no están en el catálogo (baja, slug cambiado) se omiten y se cuentan en `faltan`. En modo Facción,
 * `insignia` es el código de la carta insignia (para el requisito «Insignia» de las habilidades).
 */
export function mazoDesdeGuardado(
  m: MazoGuardado,
  fichas: FichaTcg[],
  apoyos: DefCarta[] = CARTAS_DE_APOYO,
): { defs: DefCarta[]; codigos: string[]; faltan: number; insignia?: string } {
  const porSlug = new Map(fichas.map((f) => [f.slug, cartaDeFicha(f)]));
  const apoyo = new Map(apoyos.map((c) => [c.codigo, c]));
  const defs = new Map<string, DefCarta>();
  const codigos: string[] = [];
  let faltan = 0;
  for (const [slug, n] of Object.entries(m.vtubers)) {
    const def = porSlug.get(slug);
    if (!def) {
      faltan += n;
      continue;
    }
    defs.set(def.codigo, def);
    codigos.push(...Array<string>(n).fill(def.codigo));
  }
  for (const [codigo, n] of Object.entries(m.apoyo)) {
    const def = apoyo.get(codigo);
    if (!def) {
      faltan += n;
      continue;
    }
    defs.set(def.codigo, def);
    codigos.push(...Array<string>(n).fill(def.codigo));
  }
  const insignia = modoDe(m) === "faccion" && m.insignia ? porSlug.get(m.insignia)?.codigo : undefined;
  return { defs: [...defs.values()], codigos, faltan, ...(insignia && codigos.includes(insignia) ? { insignia } : {}) };
}
