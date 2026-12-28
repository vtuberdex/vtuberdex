// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/** `GET /api/game/clasificacion` — la tabla de la temporada; también para invitados. */
import { verClasificacion } from "../../../game/_servidor/cuenta";

export const dynamic = "force-dynamic";

export const GET = (request: Request) => verClasificacion(request);
