// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/**
 * Respuesta única para un error INTERNO de la API del mantenedor (Express): se registra entero en
 * el log del servidor y al cliente solo le llega un código estable. Antes cada ruta devolvía
 * `detail: error.message`, que podía filtrar rutas, SQL o el nombre de un servicio interno.
 *
 * Los errores de dominio (`MutationError`, `SolicitudError`) NO pasan por aquí: su `code` y su
 * `detail` están escritos para la UI a propósito.
 */
export function responderErrorInterno(res, error, codigo, status = 500) {
  console.error(`[api] ${codigo}`, error);
  res.status(status).json({ error: codigo });
}
