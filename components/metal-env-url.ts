// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/**
 * URL del mapa de entorno del metal. Vive en su propio archivo, sin `three`, para que el DOM del libro
 * pueda adelantar la descarga sin arrastrar la escena 3D al JS de la ruta.
 *
 * En Next, importar una imagen da un OBJETO (`{ src, width, height }`), no una cadena; el
 * `as unknown as string` anterior lo pasaba a `new Image().src` tal cual, que lo convierte en
 * `"[object Object]"`: pedía `/[object Object]` (404), el entorno nunca cargaba y el metal salía sin
 * reflejo, sin ningún error visible. Vitest sí entrega la cadena, por eso ningún test lo vio.
 */
import metalEnvImport from "./metal-env.webp";

export const METAL_ENV_URL: string =
  typeof metalEnvImport === "string"
    ? metalEnvImport
    : (metalEnvImport as { src: string }).src;
