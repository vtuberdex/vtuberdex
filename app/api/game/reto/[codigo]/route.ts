// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/** `GET /api/game/reto/:codigo` — `{ reto }`: quién reta y si tiene la partida abierta; `null` si ya no está. */
import { retoDe } from "@/lib/tcg/salas";

import { respuestaDeError } from "../../../../game/_servidor/mazos";
import { recuperarSala } from "../../../../game/_servidor/salas-guardadas";

export const dynamic = "force-dynamic";

export async function GET(_request: Request, { params }: { params: Promise<{ codigo: string }> }) {
  const { codigo } = await params;
  try {
    await recuperarSala(codigo);
    return Response.json({ reto: retoDe(codigo) }, { headers: { "cache-control": "no-store" } });
  } catch (error) {
    return respuestaDeError(error);
  }
}
