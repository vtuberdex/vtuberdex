// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/**
 * `/game` — TCG Vtuberdex: partida contra la IA sobre una mesa 3D.
 *
 * El servidor elige UNA página del catálogo al azar (24 fichas: 12 por mazo) y manda al cliente
 * solo lo que la carta necesita (nombre, dex, color, personaje, facciones, stats RPG y nombres de
 * habilidad). Gasta el MISMO cupo de fichas por red que el catálogo (`gastarFichas`): una página de
 * juego cuenta como una página del libro, así el juego no abre una puerta al scraping.
 */
import type { Metadata } from "next";
import { headers } from "next/headers";

import { JuegoTcg } from "@/components/game/menu-tcg";
import { redDeLaPeticion } from "@/lib/anti-scraping.mjs";
import type { FichaTcg } from "@/lib/tcg/cartas";

import { cargarApoyoTcg, cargarFichasTcg } from "./_servidor/fichas";

export const dynamic = "force-dynamic";

const DESCRIPCION = "Duelo de cartas con las VTubers del VTuberDex: arma tu mesa, gasta tus Viewers y gana el directo.";

// Las demás pantallas de `/game/*` siguen con `noindex`: son de cada cuenta, no contenido que buscar.
export const metadata: Metadata = {
  title: "Juego de cartas",
  description: DESCRIPCION,
  alternates: { canonical: "/game" },
  openGraph: { title: "Juego de cartas del VTuberDex", description: DESCRIPCION, url: "/game" },
};

const FICHAS_POR_PARTIDA = 24;

export default async function GamePage() {
  let datos: { fichas: FichaTcg[]; esperaS: number | null } = { fichas: [], esperaS: null };
  try {
    const r = await cargarFichasTcg(redDeLaPeticion(await headers()), { tipo: "azar", cantidad: FICHAS_POR_PARTIDA });
    datos = { fichas: r.fichas, esperaS: r.esperaS };
  } catch (error) {
    console.error(`[game] sin fichas para la partida: ${(error as Error).message}`);
  }
  const apoyo = await cargarApoyoTcg();
  return <JuegoTcg fichas={datos.fichas} esperaS={datos.esperaS} apoyo={apoyo} />;
}
