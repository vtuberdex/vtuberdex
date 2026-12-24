// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/** `POST /api/game/salas` — crea una sala online. Cuerpo: `{ mazo?: MazoGuardado }`. Responde `{ codigo, token }`. */
import { redDeLaPeticion } from "@/lib/anti-scraping.mjs";
import { crearSala } from "@/lib/tcg/salas";
import { exigirSesion } from "@/lib/sesion-visitante.mjs";

import { quienEs } from "../../../game/_servidor/cuenta";
import { mazoParaSala, puedeCrearSala, respuestaDeError } from "../../../game/_servidor/mazos";
import { guardarSala, podarSalas } from "../../../game/_servidor/salas-guardadas";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const sinSesion = exigirSesion(request);
  if (sinSesion) {
    return sinSesion;
  }
  const red = redDeLaPeticion(request.headers);
  if (!puedeCrearSala(red)) {
    return Response.json({ error: "demasiadas_salas", detail: "Creaste muchas salas seguidas. Espera un rato." }, { status: 429 });
  }
  try {
    const cuerpo = (await request.json().catch(() => ({}))) as { mazo?: unknown };
    const mazo = await mazoParaSala(red, cuerpo.mazo ?? null, await quienEs(request));
    const sala = crearSala(mazo);
    await podarSalas();
    await guardarSala(sala.codigo);
    return Response.json(sala, { headers: { "cache-control": "no-store" } });
  } catch (error) {
    return respuestaDeError(error);
  }
}
