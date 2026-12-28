// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/**
 * Mazo de un jugador online, armado EN EL SERVIDOR: con su mazo guardado (se revalida: que tenga las cartas,
 * el filtro de Facción con las fichas del catálogo, y las cartas se recalculan desde el catálogo; nada de lo
 * que mande el navegador se cree) o, sin mazo, uno prestado con 12 VTubers al azar más apoyo.
 */
import { armarMazo, armasLegendarias, cartaDeFicha, cartasDeApoyo } from "@/lib/tcg/cartas";
import { problemaDeColeccion } from "@/lib/tcg/coleccion";
import { leerMazo, mazoDesdeGuardado, problemasDelMazo } from "@/lib/tcg/mazo-guardado";
import { REGLAS_POR_DEFECTO } from "@/lib/tcg/reglas";
import { ErrorDeSala, type MazoDeSala } from "@/lib/tcg/salas";

import { coleccionDe } from "./coleccion";
import { adornoDeCuenta } from "./cosmeticos";
import { cargarApoyoTcg, cargarFichasTcg } from "./fichas";

type Yo = { cuenta: string; fichas: number[] } | null;

/** `yo`: la cuenta de quien juega. Un invitado no tiene colección, así que juega siempre con un mazo prestado. */
export async function mazoParaSala(red: string | null, mazoCrudo: unknown, yo: Yo): Promise<MazoDeSala> {
  const mazo = await cartasParaSala(red, mazoCrudo, yo);
  const reverso = yo && (await adornoDeCuenta(yo.cuenta)).reverso;
  return reverso ? { ...mazo, reverso } : mazo;
}

async function cartasParaSala(red: string | null, mazoCrudo: unknown, yo: Yo): Promise<MazoDeSala> {
  const apoyos = cartasDeApoyo(await cargarApoyoTcg());
  if (mazoCrudo && yo) {
    const mazo = leerMazo(JSON.stringify(mazoCrudo));
    if (!mazo) {
      throw new ErrorDeSala("mazo_invalido", 400, "El mazo guardado no se pudo leer.");
    }
    const problemas = problemasDelMazo(mazo, REGLAS_POR_DEFECTO, apoyos);
    if (problemas.length) {
      throw new ErrorDeSala("mazo_invalido", 400, problemas.join(" "));
    }
    // Sin gastar el cupo anti-scraping: son sus cartas.
    const r = await cargarFichasTcg(null, { tipo: "slugs", slugs: Object.keys(mazo.vtubers) });
    const retiradas = Object.keys(mazo.vtubers).length - r.fichas.length;
    if (retiradas > 0) {
      const cuantas = retiradas === 1 ? "1 VTuber que ya no está" : `${retiradas} VTubers que ya no están`;
      throw new ErrorDeSala("mazo_invalido", 400, `Este mazo tiene ${cuantas} en el juego. Ábrelo en Armar mazo y complétalo con otras cartas.`);
    }
    const nombres = new Map([...r.fichas.map((f) => [f.slug, f.nombre] as const), ...apoyos.map((c) => [c.codigo, c.nombre] as const)]);
    const coleccion = await coleccionDe(yo);
    const sinTener = problemaDeColeccion(mazo, coleccion, (clave) => nombres.get(clave));
    if (sinTener) {
      throw new ErrorDeSala("mazo_invalido", 400, sinTener);
    }
    // Modo Facción: las facciones se miran en el catálogo, no en lo que diga el navegador.
    const fuera = problemasDelMazo(mazo, REGLAS_POR_DEFECTO, apoyos, r.fichas);
    if (fuera.length) {
      throw new ErrorDeSala("mazo_invalido", 400, fuera.join(" "));
    }
    const { faltan, ...armado } = mazoDesdeGuardado(mazo, r.fichas, apoyos, coleccion.mejoradas);
    if (faltan && armado.codigos.length < REGLAS_POR_DEFECTO.mazoMinimo) {
      throw new ErrorDeSala("mazo_invalido", 400, `A tu mazo le faltan ${faltan} cartas que ya no están en el catálogo.`);
    }
    return armado;
  }
  const r = await cargarFichasTcg(red, { tipo: "azar", cantidad: 24 });
  if (r.esperaS) {
    throw new ErrorDeSala("cupo_agotado", 429, `Demasiadas fichas vistas desde tu red. Espera ${Math.ceil(r.esperaS / 60)} min.`);
  }
  const vtubers = r.fichas
    .map(cartaDeFicha)
    .sort(() => Math.random() - 0.5)
    .slice(0, 12);
  if (vtubers.length < 4) {
    throw new ErrorDeSala("sin_cartas", 503, "No se pudieron cargar las fichas del catálogo.");
  }
  return { defs: [...vtubers, ...armasLegendarias(vtubers), ...apoyos], codigos: armarMazo(vtubers, apoyos, Math.random, 40, true) };
}

/** Tope de salas creadas por red (memoria del proceso, como las salas). */
const creadas = new Map<string, number[]>();
export function puedeCrearSala(red: string, ahora = Date.now()): boolean {
  const hora = 60 * 60 * 1000;
  const lista = (creadas.get(red) ?? []).filter((t) => ahora - t < hora);
  if (lista.length >= 20) {
    creadas.set(red, lista);
    return false;
  }
  lista.push(ahora);
  creadas.set(red, lista);
  if (creadas.size > 5000) {
    creadas.clear();
  }
  return true;
}

export function respuestaDeError(error: unknown): Response {
  if (error instanceof ErrorDeSala) {
    return Response.json({ error: error.codigoError, detail: error.message }, { status: error.status, headers: { "cache-control": "no-store" } });
  }
  console.error(`[game] ${(error as Error).message}`);
  return Response.json({ error: "error_interno" }, { status: 500 });
}
