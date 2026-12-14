// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/**
 * El idioma de la PETICIÓN, para el layout raíz: cookie del selector primero, `Accept-Language`
 * después y español al final (las reglas de `locales.ts`). Solo para el servidor: usa
 * `next/headers`, así que la página que lo llama se renderiza en cada petición.
 */
import { cookies, headers } from "next/headers";

import type { Mensajes } from "./es";
import {
  COOKIE_IDIOMA,
  elegirLocale,
  idiomasAceptados,
  type Locale,
} from "./locales";

export async function localeDePeticion(): Promise<Locale> {
  const [almacen, cabeceras] = await Promise.all([cookies(), headers()]);
  return elegirLocale(
    almacen.get(COOKIE_IDIOMA)?.value,
    idiomasAceptados(cabeceras.get("accept-language")),
  );
}

/**
 * El diccionario que el cliente necesita para hidratar en `locale` sin esperar otra descarga.
 * El español ya viaja en el JS (`mensajes.ts`), así que para él no hace falta mandar nada.
 */
export async function diccionarioInicial(
  locale: Locale,
): Promise<Mensajes | undefined> {
  if (locale === "en") {
    return (await import("./en")).en;
  }
  if (locale === "ja") {
    return (await import("./ja")).ja;
  }
  return undefined;
}
