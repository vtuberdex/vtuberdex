// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/**
 * `GET /api/game/tienda` — fragmentos, sobres y si se puede comprar.
 * `POST { canjear: "lunar", tenia }` cambia lunares por un sobre, `{ cosmetico, precio }` compra un cosmético con solares, `{ comprar: centavos, terminos }` da la
 * página de PayPal (`{ orden, ir }`) y `{ cobrar: orden }` termina la compra al volver. Hace falta cuenta.
 */
import { usarTienda } from "../../../game/_servidor/cuenta";

export const dynamic = "force-dynamic";

export const GET = (request: Request) => usarTienda(request);
export const POST = (request: Request) => usarTienda(request);
