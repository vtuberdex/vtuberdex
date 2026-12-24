// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/** `POST /api/game/codigo` `{ codigo }` — canjea el código de un VTuber: `{ regalo: { nombre, sobres, carta }, sobres }`. */
import { canjear } from "../../../game/_servidor/cuenta";

export const dynamic = "force-dynamic";

export const POST = (request: Request) => canjear(request);
