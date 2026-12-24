// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/** `POST /api/game/tutorial` — terminó la primera partida: `{ nuevo }`, con su sobre la primera vez. */
import { terminarTutorial } from "../../../game/_servidor/cuenta";

export const dynamic = "force-dynamic";

export const POST = (request: Request) => terminarTutorial(request);
