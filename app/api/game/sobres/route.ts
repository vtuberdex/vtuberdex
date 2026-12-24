// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/** `POST /api/game/sobres` `{ id }` — abre un sobre de tu cuenta: `{ cartas: [{ carta, copias, nueva }], sobres }`. */
import { abrirSobre } from "../../../game/_servidor/cuenta";

export const dynamic = "force-dynamic";

export const POST = (request: Request) => abrirSobre(request);
