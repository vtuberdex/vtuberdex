// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/**
 * `POST /api/inscripciones/evento` — aviso anónimo de hasta qué paso llegó una inscripción o qué falló en el navegador.
 * Las reglas están en `lib/embudo-inscripcion.mjs`.
 */
import { recibirEventoDeInscripcion } from "../../../../lib/embudo-inscripcion.mjs";

export const dynamic = "force-dynamic";

export function POST(request) {
  return recibirEventoDeInscripcion(request);
}
