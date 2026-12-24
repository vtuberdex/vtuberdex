// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/**
 * `GET /api/game/album` — `{ huecos, brillos }`: todas las cartas del juego en orden, con la carta solo en las que tienes.
 * `POST` — el taller: reciclar repetidas o fabricar una carta (`usarTaller`).
 */
import { usarTaller, verAlbum } from "../../../game/_servidor/cuenta";

export const dynamic = "force-dynamic";

export const GET = (request: Request) => verAlbum(request);
export const POST = (request: Request) => usarTaller(request);
