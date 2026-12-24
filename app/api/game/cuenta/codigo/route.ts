// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/** `POST /api/game/cuenta/codigo` `{ email }` — manda el código de entrada si ese correo tiene una ficha. */
import { pedirCodigo } from "../../../../game/_servidor/cuenta";

export const dynamic = "force-dynamic";

export const POST = (request: Request) => pedirCodigo(request);
