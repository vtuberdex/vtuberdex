// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/** `GET /api/game/album` — `{ huecos }`: todas las cartas del juego en orden, con la carta solo en las que tienes. */
import { verAlbum } from "../../../game/_servidor/cuenta";

export const dynamic = "force-dynamic";

export const GET = (request: Request) => verAlbum(request);
