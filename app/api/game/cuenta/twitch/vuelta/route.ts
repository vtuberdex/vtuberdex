// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/** `GET /api/game/cuenta/twitch/vuelta` — aquí devuelve Twitch. Esta dirección tiene que estar registrada en la aplicación de Twitch. */
import { volverDeTwitch } from "../../../../../game/_servidor/twitch";

export const dynamic = "force-dynamic";

export const GET = (request: Request) => volverDeTwitch(request);
