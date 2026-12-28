// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/**
 * `GET /api/game/sobres` — cuándo vuelve cada sobre de duelo ganado en las últimas 24 h: `{ cupos: [ms que faltan] }`.
 * `POST /api/game/sobres` `{ id }` — abre un sobre de tu cuenta: `{ cartas: [{ carta, copias, nueva }], sobres }`.
 */
import { abrirSobre, verCupos } from "../../../game/_servidor/cuenta";

export const dynamic = "force-dynamic";

export const GET = (request: Request) => verCupos(request);
export const POST = (request: Request) => abrirSobre(request);
