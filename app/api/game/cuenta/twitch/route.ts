// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/** `GET /api/game/cuenta/twitch` — manda a Twitch a demostrar que el canal es tuyo. */
import { irATwitch } from "../../../../game/_servidor/twitch";

export const dynamic = "force-dynamic";

export const GET = (request: Request) => irATwitch(request);
