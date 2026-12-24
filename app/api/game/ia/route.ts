// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/**
 * `POST /api/game/ia` `{ mazo, nivel, rapida? }` — una partida contra la IA jugada en el servidor, para que ganarla
 * pueda dar fans y sobres. Solo con cuenta: un invitado no tiene dónde guardarlos y juega en su navegador.
 * Responde `{ codigo, token }`, como el Duelo Aleatorio.
 */
import { redDeLaPeticion } from "@/lib/anti-scraping.mjs";
import { exigirSesion } from "@/lib/sesion-visitante.mjs";
import { NIVELES_IA } from "@/lib/tcg/niveles-ia";
import { crearDueloIa } from "@/lib/tcg/salas";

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
    return Response.json({ error: "demasiadas_salas", detail: "Empezaste muchas partidas seguidas. Espera un rato." }, { status: 429 });
  }
  try {
    const cuerpo = (await request.json().catch(() => ({}))) as { mazo?: unknown; nivel?: unknown; rapida?: unknown };
    const yo = await quienEs(request);
    if (!yo) {
      return Response.json({ error: "sin_sesion", detail: "Tu sesión terminó. Entra otra vez con tu ficha." }, { status: 401 });
    }
    const nivel = NIVELES_IA.find((n) => n.id === cuerpo.nivel)?.id ?? "normal";
    // El mazo de la IA no gasta el cupo de fichas de la red, como en el Duelo Aleatorio.
    const [mio, suyo] = await Promise.all([mazoParaSala(red, cuerpo.mazo ?? null, yo), mazoParaSala(null, null, null)]);
    const entrada = crearDueloIa(mio, suyo, { cuenta: yo.cuenta, nivel, rapida: cuerpo.rapida === true });
    await podarSalas();
    await guardarSala(entrada.codigo);
    return Response.json(entrada, { headers: { "cache-control": "no-store" } });
  } catch (error) {
    return respuestaDeError(error);
  }
}
