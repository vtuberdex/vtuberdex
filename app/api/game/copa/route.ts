// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/**
 * `GET /api/game/copa` — la Copa de esta semana: apuntados, cuadro y campeón. La ve cualquiera.
 * `POST { mazo }` te apunta, `{ borrarme: true }` te quita y `{ entrar: true }` da tu sitio en el duelo que te toca
 * (`{ codigo, token }`). Hace falta cuenta.
 */
import { usarCopa } from "../../../game/_servidor/cuenta";

export const dynamic = "force-dynamic";

export const GET = (request: Request) => usarCopa(request);
export const POST = (request: Request) => usarCopa(request);
