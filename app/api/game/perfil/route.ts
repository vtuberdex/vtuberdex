// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/** `GET /api/game/perfil` — tu perfil de jugador; con `?de=<slug>`, el de otro. `POST { titulo }` elige el tuyo. Hace falta cuenta. */
import { cambiarPerfil, verPerfil } from "../../../game/_servidor/cuenta";

export const dynamic = "force-dynamic";

export const GET = (request: Request) => verPerfil(request);
export const POST = (request: Request) => cambiarPerfil(request);
