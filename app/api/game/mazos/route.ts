// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/** `POST /api/game/mazos` `{ id?, mazo }` — guarda un mazo en tu cuenta. `DELETE` `{ id }` — lo borra. */
import { borrarMazo, guardarMazo } from "../../../game/_servidor/cuenta";

export const dynamic = "force-dynamic";

export const POST = (request: Request) => guardarMazo(request);
export const DELETE = (request: Request) => borrarMazo(request);
