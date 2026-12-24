// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/** `GET /api/game/coleccion` — tus cartas: `{ fichas, apoyo, coleccion }` (copias por slug y por código). */
import { verColeccion } from "../../../game/_servidor/cuenta";

export const dynamic = "force-dynamic";

export const GET = (request: Request) => verColeccion(request);
