// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/**
 * `POST /api/game/duelo` `{ mazo? }` — Duelo Aleatorio: entra en la sala de quien esté buscando o abre una y
 * espera. Responde `{ codigo, token }`, como crear una sala; el resto (también que se siente la IA si no
 * aparece nadie) pasa al preguntar por ella en `/api/game/salas/:codigo`.
 */
import { redDeLaPeticion } from "@/lib/anti-scraping.mjs";
import { exigirSesion } from "@/lib/sesion-visitante.mjs";

import { quienEs } from "../../../game/_servidor/cuenta";
import { emparejar } from "../../../game/_servidor/emparejar";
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
    return Response.json({ error: "demasiadas_salas", detail: "Buscaste muchos duelos seguidos. Espera un rato." }, { status: 429 });
  }
  try {
    const cuerpo = (await request.json().catch(() => ({}))) as { mazo?: unknown };
    const yo = await quienEs(request);
    const mazo = await mazoParaSala(red, cuerpo.mazo ?? null, yo);
    const entrada = await emparejar(mazo, yo?.cuenta ?? null, red);
    await podarSalas();
    await guardarSala(entrada.codigo);
    return Response.json(entrada, { headers: { "cache-control": "no-store" } });
  } catch (error) {
    return respuestaDeError(error);
  }
}
