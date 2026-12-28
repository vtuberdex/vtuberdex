// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/** `POST /api/game/tienda/paypal` — avisos (webhooks) de PayPal: un pago retenido que se libera, una devolución… */
import { recibirAviso } from "../../../../game/_servidor/cuenta";

export const dynamic = "force-dynamic";

export const POST = (request: Request) => recibirAviso(request);
