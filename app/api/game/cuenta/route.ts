// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/**
 * `GET /api/game/cuenta` — quién eres y tus mazos (`cuenta: null` = invitado).
 * `POST` `{ codigo }` — entrar con el código del correo. `DELETE` — salir.
 */
import { entrar, salir, verCuenta } from "../../../game/_servidor/cuenta";

export const dynamic = "force-dynamic";

export const GET = (request: Request) => verCuenta(request);
export const POST = (request: Request) => entrar(request);
export const DELETE = (request: Request) => salir(request);
