// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/** `POST /api/game/guerra` `{ faccion }` — elegir bando en la guerra de la semana. Responde cómo va. Hace falta cuenta. */
import { elegirFaccion } from "../../../game/_servidor/cuenta";

export const dynamic = "force-dynamic";

export const POST = (request: Request) => elegirFaccion(request);
