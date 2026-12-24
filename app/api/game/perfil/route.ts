// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/** `GET /api/game/perfil` — tu perfil de jugador; con `?de=<slug>`, el de otro. Hace falta cuenta. */
import { verPerfil } from "../../../game/_servidor/cuenta";

export const dynamic = "force-dynamic";

export const GET = (request: Request) => verPerfil(request);
