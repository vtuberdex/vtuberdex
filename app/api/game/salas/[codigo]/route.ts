// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/**
 * `GET /api/game/salas/:codigo?desde=N` — la partida vista por quien manda el token (`x-sala-token`),
 *   con los eventos posteriores a la versión `desde`. El cliente la pide cada segundo.
 * `POST /api/game/salas/:codigo` — entrar como segundo jugador (`{ mazo? }`); empieza la partida.
 * `DELETE /api/game/salas/:codigo` — salir (token en `x-sala-token`): en partida es rendirse; esperando rival, cerrarla.
 */
import { redDeLaPeticion } from "@/lib/anti-scraping.mjs";
import { exigirSesion } from "@/lib/sesion-visitante.mjs";
import { esperaIa, leerSala, salirDeSala, sentarIa, unirseASala } from "@/lib/tcg/salas";

import { quienEs } from "../../../../game/_servidor/cuenta";
import { mazoParaSala, respuestaDeError } from "../../../../game/_servidor/mazos";
import { conPremio, darPremio, guardarSala, olvidarSala, recuperarSala } from "../../../../game/_servidor/salas-guardadas";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ codigo: string }> };

export async function GET(request: Request, { params }: Ctx) {
  const { codigo } = await params;
  try {
    const desde = Number(new URL(request.url).searchParams.get("desde")) || 0;
    await recuperarSala(codigo);
    const token = request.headers.get("x-sala-token") ?? "";
    let vista = leerSala(codigo, token, desde);
    if (esperaIa(codigo)) {
      sentarIa(codigo, await mazoParaSala(null, null, null));
      vista = leerSala(codigo, token, desde);
    }
    // Preguntar también puede cambiar la partida: aquí se comprueba si a alguien se le acabó el tiempo.
    await guardarSala(codigo);
    vista = await conPremio(codigo, vista, token);
    return Response.json(vista, { headers: { "cache-control": "no-store" } });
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
    const mazo = await mazoParaSala(redDeLaPeticion(request.headers), cuerpo.mazo ?? null, await quienEs(request));
    await recuperarSala(codigo);
    const entrada = unirseASala(codigo, mazo);
    await guardarSala(codigo);
    return Response.json(entrada, { headers: { "cache-control": "no-store" } });
  } catch (error) {
    return respuestaDeError(error);
  }
}

export async function DELETE(request: Request, { params }: Ctx) {
  const { codigo } = await params;
  try {
    await recuperarSala(codigo);
    const resultado = salirDeSala(codigo, request.headers.get("x-sala-token") ?? "");
    await (resultado === "cerrada" ? olvidarSala(codigo) : guardarSala(codigo));
    // El sobre del rival no espera a que él pregunte: puede haber cerrado la página.
    await darPremio(codigo);
    return Response.json({ resultado }, { headers: { "cache-control": "no-store" } });
  } catch (error) {
    return respuestaDeError(error);
  }
}
