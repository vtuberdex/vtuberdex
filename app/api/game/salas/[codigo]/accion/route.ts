// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/**
 * `POST /api/game/salas/:codigo/accion` — una jugada (`{ accion, desde }`, token en `x-sala-token`).
 * La forma de la acción se valida aquí; las REGLAS las aplica el motor en `actuarEnSala`.
 */
import { accionValida, actuarEnSala } from "@/lib/tcg/salas";

import { respuestaDeError } from "../../../../../game/_servidor/mazos";
import { conPremio, guardarSala, recuperarSala } from "../../../../../game/_servidor/salas-guardadas";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ codigo: string }> };

export async function POST(request: Request, { params }: Ctx) {
  const { codigo } = await params;
  try {
    const cuerpo = (await request.json().catch(() => null)) as { accion?: unknown; desde?: unknown } | null;
    const accion = accionValida(cuerpo?.accion);
    if (!accion) {
      return Response.json({ error: "accion_invalida" }, { status: 400 });
    }
    const desde = Number(cuerpo?.desde) || 0;
    await recuperarSala(codigo);
    const token = request.headers.get("x-sala-token") ?? "";
    const vista = actuarEnSala(codigo, token, accion, desde);
    await guardarSala(codigo);
    return Response.json(await conPremio(codigo, vista, token), { headers: { "cache-control": "no-store" } });
  } catch (error) {
    return respuestaDeError(error);
  }
}
