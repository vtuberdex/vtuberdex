// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/**
 * `GET /api/game/salas/:codigo?desde=N` — la partida vista por quien manda el token (`x-sala-token`),
 *   con los eventos posteriores a la versión `desde`. El cliente la pide cada segundo.
 * `POST /api/game/salas/:codigo` — entrar como segundo jugador (`{ mazo? }`); empieza la partida.
 */
import { redDeLaPeticion } from "@/lib/anti-scraping.mjs";
import { exigirSesion } from "@/lib/sesion-visitante.mjs";
import { leerSala, unirseASala } from "@/lib/tcg/salas";

import { mazoParaSala, respuestaDeError } from "../../../../game/_servidor/mazos";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ codigo: string }> };

export async function GET(request: Request, { params }: Ctx) {
  const { codigo } = await params;
  try {
    const desde = Number(new URL(request.url).searchParams.get("desde")) || 0;
    return Response.json(leerSala(codigo, request.headers.get("x-sala-token") ?? "", desde), {
      headers: { "cache-control": "no-store" },
    });
  } catch (error) {
    return respuestaDeError(error);
  }
}

export async function POST(request: Request, { params }: Ctx) {
  const sinSesion = exigirSesion(request);
  if (sinSesion) {
    return sinSesion;
  }
  const { codigo } = await params;
  try {
    const cuerpo = (await request.json().catch(() => ({}))) as { mazo?: unknown };
    const mazo = await mazoParaSala(redDeLaPeticion(request.headers), cuerpo.mazo ?? null);
    return Response.json(unirseASala(codigo, mazo), { headers: { "cache-control": "no-store" } });
  } catch (error) {
    return respuestaDeError(error);
  }
}
