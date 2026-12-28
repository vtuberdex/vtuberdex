// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/**
 * La colección de una cuenta, traducida entre lo guardado (`v:<id>`, `a:<código>`; `server/src/tcg-sobres.mjs`) y
 * lo que usa el juego (slug y código). También el mazo inicial y abrir un sobre: aquí se sortea, nunca en el
 * navegador.
 */
import { randomInt } from "node:crypto";

import { ejecutorDeSolicitudes } from "@/lib/solicitudes.mjs";
import { cartaDeFicha, cartasDeApoyo, type ApoyoTcg, type FichaTcg } from "@/lib/tcg/cartas";
import { armarInicial, SOBRES_SIN_LEGENDARIA, sortearSobre, type CartaSorteable, type Coleccion } from "@/lib/tcg/coleccion";
import type { DefCarta } from "@/lib/tcg/tipos";
import { guardarMazoDeCuenta } from "@/server/src/tcg-cuentas.mjs";
import { diaDe } from "@/shared/tcg-dias.mjs";
import type { ClaseDeSobre } from "@/shared/tcg-fragmentos.mjs";
import { enFechas } from "@/shared/tcg-habilidades.mjs";
import { abrirSobre, coleccionDeCuenta, darInicial, darSobre, mejoradasDe } from "@/server/src/tcg-sobres.mjs";

import { cargarApoyoTcg, cargarFichasTcg, fichasRetiradas } from "./fichas";

export type Yo = { cuenta: string; fichas: number[] };

/** Todas las cartas del juego por clave, y la clave de cada VTuber por slug. */
type Catalogo = { cartas: Map<string, { def: DefCarta; ficha?: FichaTcg }>; claveDe: Map<string, string>; apoyo: ApoyoTcg };

/** Se rehace cada tanto: montarlo lee el catálogo entero, y una carta recién creada puede tardar en salir. */
const CATALOGO_MS = 5 * 60_000;
const memoria = globalThis as unknown as { __vtdTcgCatalogo?: { hasta: number; datos: Promise<Catalogo> } };

export async function catalogo({ fresco = false } = {}): Promise<Catalogo> {
  const previo = memoria.__vtdTcgCatalogo;
  if (previo && !fresco && Date.now() < previo.hasta) {
    const datos = await previo.datos;
    // Una ficha que pasa a grado 1 o a Black Label sale del juego ya, no cuando caduque la copia.
    const { ids } = await fichasRetiradas();
    if (![...ids].some((id) => datos.cartas.has(`v:${id}`))) {
      return datos;
    }
  }
  const datos = montarCatalogo();
  const nuevo = { hasta: Date.now() + CATALOGO_MS, datos };
  memoria.__vtdTcgCatalogo = nuevo;
  datos.catch(() => {
    if (memoria.__vtdTcgCatalogo === nuevo) {
      memoria.__vtdTcgCatalogo = undefined;
    }
  });
  return datos;
}

async function montarCatalogo(): Promise<Catalogo> {
  const cartas: Catalogo["cartas"] = new Map();
  const claveDe = new Map<string, string>();
  for (let page = 1, total = 1; (page - 1) * 100 < total; page++) {
    const r = await cargarFichasTcg(null, { tipo: "pagina", q: "", page, perPage: 100 });
    total = r.total;
    r.fichas.forEach((ficha, i) => {
      cartas.set(`v:${r.ids[i]}`, { def: cartaDeFicha(ficha), ficha });
      claveDe.set(ficha.slug, `v:${r.ids[i]}`);
    });
  }
  const apoyo = await cargarApoyoTcg();
  for (const def of cartasDeApoyo(apoyo)) {
    cartas.set(`a:${def.codigo}`, { def });
  }
  return { cartas, claveDe, apoyo };
}

/** Si hoy se puede conseguir. */
export const seConsigue = (def: DefCarta): boolean => enFechas(def.evento, diaDe(Date.now()));

/** Las cartas de evento que se consiguen hoy, primero las que antes se acaban. */
export const eventosDeHoy = async (): Promise<DefCarta[]> =>
  [...(await catalogo()).cartas.values()]
    .flatMap(({ def }) => (def.evento && seConsigue(def) ? [def] : []))
    .sort((a, b) => String(a.evento?.hasta).localeCompare(String(b.evento?.hasta)));

const azar = () => randomInt(2 ** 32) / 2 ** 32;

/** Lo que tiene la cuenta. La primera vez le da el mazo inicial (también a las cuentas anteriores a los sobres). */
export async function coleccionDe(yo: Yo): Promise<Coleccion> {
  const e = await ejecutorDeSolicitudes();
  let guardada = await coleccionDeCuenta(e, yo.cuenta);
  if (!Object.keys(guardada).length) {
    await crearInicial(yo);
    guardada = await coleccionDeCuenta(e, yo.cuenta);
  }
  await compensarRetiradas(yo.cuenta, guardada);
  const { cartas } = await catalogo();
  const coleccion: Coleccion = { vtubers: {}, apoyo: {} };
  const mejoradas: string[] = [];
  const claves = new Set(await mejoradasDe(e, yo.cuenta));
  for (const [clave, copias] of Object.entries(guardada)) {
    const carta = cartas.get(clave);
    // Una carta retirada del juego se conserva en la base, pero no se enseña ni se puede jugar.
    if (carta) {
      const nombre = carta.ficha?.slug ?? carta.def.codigo;
      coleccion[carta.ficha ? "vtubers" : "apoyo"][nombre] = copias;
      if (claves.has(clave)) {
        mejoradas.push(nombre);
      }
    }
  }
  return mejoradas.length ? { ...coleccion, mejoradas } : coleccion;
}

/** Un sobre por cada carta entregada que salió del juego por su grado: quien la tenía no la pierde a cambio de nada. */
async function compensarRetiradas(cuenta: string, guardada: Record<string, number>) {
  const { ids } = await fichasRetiradas();
  for (const clave of Object.keys(guardada)) {
    if (clave.startsWith("v:") && ids.has(Number(clave.slice(2)))) {
      await darSobre(await ejecutorDeSolicitudes(), { cuenta, origen: `retirada:${clave}`, tope: Number.MAX_SAFE_INTEGER });
    }
  }
}

/** Las claves de esos VTubers (`v:<id>`), para anotar qué cartas se jugaron. */
export async function clavesDe(slugs: string[]): Promise<string[]> {
  const { claveDe } = await catalogo();
  return slugs.flatMap((slug) => claveDe.get(slug) ?? []);
}

async function crearInicial(yo: Yo) {
  // Recién leído: quien acaba de inscribirse tiene que encontrar su propia carta.
  const { cartas, claveDe } = await catalogo({ fresco: true });
  const todas = [...cartas.values()];
  const propios = yo.fichas.flatMap((id) => cartas.get(`v:${id}`)?.def ?? []);
  const mazo = armarInicial(
    propios,
    todas.filter((c) => c.ficha).map((c) => c.def),
    todas.filter((c) => !c.ficha).map((c) => c.def),
    azar,
  );
  const claves = [
    ...Object.entries(mazo.vtubers).flatMap(([slug, n]) => Array<string>(n).fill(claveDe.get(slug) as string)),
    ...Object.entries(mazo.apoyo).flatMap(([codigo, n]) => Array<string>(n).fill(`a:${codigo}`)),
  ];
  const e = await ejecutorDeSolicitudes();
  if (claves.length && (await darInicial(e, { cuenta: yo.cuenta, cartas: claves }))) {
    await guardarMazoDeCuenta(e, { cuenta: yo.cuenta, datos: JSON.stringify(mazo) });
  }
}

export async function cartasDeLaColeccion(yo: Yo): Promise<{ fichas: FichaTcg[]; apoyo: ApoyoTcg; coleccion: Coleccion }> {
  const coleccion = await coleccionDe(yo);
  const { cartas, claveDe, apoyo } = await catalogo();
  const fichas = Object.keys(coleccion.vtubers).map((slug) => cartas.get(claveDe.get(slug) as string)?.ficha as FichaTcg);
  return { fichas, apoyo, coleccion };
}

export type CartaDeSobre = { carta: DefCarta; copias: number; nueva: boolean };

/** Abre un sobre: `null` si no es de la cuenta, vacío si ya tiene todas las cartas (el sobre no se gasta). */
export async function abrirSobreDe(cuenta: string, id: string, destacada?: string): Promise<CartaDeSobre[] | null> {
  const { cartas, claveDe } = await catalogo();
  const sorteables: CartaSorteable[] = [...cartas].filter(([, { def }]) => seConsigue(def)).map(([clave, { def, ficha }]) => ({
    clave,
    rareza: def.rareza,
    vtuber: Boolean(ficha) || def.tipo === "vtuber",
    // Un portador que ya no está en el juego deja el Arma sin quien la use: con esa clave no sale nunca.
    ...(def.portador ? { portador: claveDe.get(def.portador) ?? "retirado" } : {}),
    ...(def.evento ? { evento: true } : {}),
  }));
  const esLegendaria = (clave: string) => cartas.get(clave)?.def.rareza === "legendaria";
  const e = await ejecutorDeSolicitudes();
  const r = (await abrirSobre(e, {
    cuenta,
    id,
    sortear: async ({ clase, tengo, ultimos }: { clase: ClaseDeSobre; tengo: Record<string, number>; ultimos: string[][] }) => {
      const recientes = ultimos.slice(0, SOBRES_SIN_LEGENDARIA);
      const legendariaSegura = recientes.length === SOBRES_SIN_LEGENDARIA && !recientes.flat().some(esLegendaria);
      return sortearSobre({ clase, catalogo: sorteables, tengo, legendariaSegura, destacada, azar });
    },
  })) as { cartas: string[]; tengo: Record<string, number> } | null;
  if (!r) {
    return null;
  }
  const mejoradas = new Set(await mejoradasDe(e, cuenta));
  return r.cartas.flatMap((clave) => {
    const def = cartas.get(clave)?.def;
    return def ? [{ carta: mejoradas.has(clave) ? { ...def, mejorada: true } : def, copias: r.tengo[clave], nueva: r.tengo[clave] === 1 }] : [];
  });
}
