// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/**
 * `GET /api/game/draft` — tu draft de hoy. `POST { paso, codigo }` elige una de las tres cartas y responde el draft como queda.
 * `POST { jugar: true }` empieza el siguiente duelo de la serie: `{ codigo, token }`, como el Duelo Aleatorio. Hace falta cuenta.
 */
import { jugarDraft } from "../../../game/_servidor/cuenta";

export const dynamic = "force-dynamic";

export const GET = (request: Request) => jugarDraft(request);
export const POST = (request: Request) => jugarDraft(request);
