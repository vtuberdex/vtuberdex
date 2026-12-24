// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/**
 * `POST /api/inscripciones/evento`: el aviso anónimo de por dónde va (o qué falló) una inscripción. Qué se guarda y qué
 * no, en `server/src/embudo-inscripcion.mjs`.
 *
 * Es un «beacon», como `/api/stats`: responde 204 pase lo que pase (salvo un cuerpo enorme) y no da pistas. No lee la
 * red ni cookies. El navegador y el sistema salen del `User-Agent` de ESTA petición, reducidos a su familia; lo que el
 * cuerpo diga de eso se ignora.
 */
import { anotarEvento } from "../server/src/embudo-inscripcion.mjs";
import { origenPermitido } from "./likes.mjs";
import { ejecutorDeSolicitudes } from "./solicitudes.mjs";
import { clasificarUserAgent } from "./user-agent.mjs";

const MAX_BYTES = 2048;

/**
 * Tope global por minuto. No se mira quién llama (habría que leer la red): basta con que una avalancha no se convierta
 * en escrituras. Una inscripción completa son ~7 avisos, así que da para más de 40 personas a la vez.
 */
export const EVENTOS_POR_MINUTO = 300;
let ventana = { minuto: 0, n: 0 };

/** Solo para los tests: olvida lo contado en el minuto en curso. */
export function reiniciarFrenoDeEventos() {
  ventana = { minuto: 0, n: 0 };
}

function hayCupo() {
  const minuto = Math.floor(Date.now() / 60_000);
  if (ventana.minuto !== minuto) {
    ventana = { minuto, n: 0 };
  }
  ventana.n += 1;
  return ventana.n <= EVENTOS_POR_MINUTO;
}

const responder = (status) =>
  new Response(null, { status, headers: { "cache-control": "no-store" } });

export async function recibirEventoDeInscripcion(request, ejecutor) {
  // Se corta ANTES de leer si el cliente anuncia un cuerpo grande (mismo motivo que en `/api/stats`).
  if (Number(request.headers.get("content-length")) > MAX_BYTES) {
    return responder(413);
  }
  try {
    const texto = await request.text();
    if (texto.length > MAX_BYTES) {
      return responder(413);
    }
    const { navegador, so, robot } = clasificarUserAgent(
      request.headers.get("user-agent"),
    );
    if (!robot && origenPermitido(request.headers) && hayCupo()) {
      await anotarEvento(ejecutor ?? (await ejecutorDeSolicitudes()), {
        cuerpo: JSON.parse(texto),
        navegador,
        so,
      });
    }
  } catch {
    /* un aviso ilegible o una base caída no son asunto de quien se inscribe */
  }
  return responder(204);
}
