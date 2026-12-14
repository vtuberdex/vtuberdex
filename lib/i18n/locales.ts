// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/**
 * Idiomas de la interfaz y cómo se elige uno.
 *
 * Reglas (el orden importa):
 *   1. La elección guardada del visitante (el selector de la cabecera) manda siempre. Vive en la
 *      cookie `COOKIE_IDIOMA` (la lee el servidor) y en `localStorage` (respaldo y migración).
 *   2. Si nunca eligió, el primer idioma de `Accept-Language` (en el servidor) o de
 *      `navigator.languages` (en el cliente) que soportemos (`en-GB` → `en`, `ja-JP` → `ja`).
 *   3. Si ninguno se soporta (francés, alemán…), español: es el idioma del proyecto.
 *
 * No hay prefijo de idioma en la URL: la URL es el estado de la BÚSQUEDA (regla 6 del repo) y
 * los enlaces compartidos no deben cambiar de catálogo según quién los abra. El idioma lo resuelve
 * el layout raíz en cada petición (`lib/i18n/servidor.ts`), así el primer HTML ya sale en el idioma
 * del visitante, con su `<html lang>`, sin un salto del español al hidratar.
 */
export const LOCALES = ["es", "en", "ja"] as const;
export type Locale = (typeof LOCALES)[number];
export const LOCALE_POR_DEFECTO: Locale = "es";

/** Clave de `localStorage` con la elección explícita del visitante. */
export const CLAVE_IDIOMA = "vtuberdex:idioma";

/** Cookie con la misma elección, para que el servidor renderice ya en ese idioma. */
export const COOKIE_IDIOMA = "vtuberdex_idioma";

/** Cómo se llama cada idioma EN SÍ MISMO: quien lo busca no lee el idioma actual. */
export const NOMBRE_PROPIO: Record<Locale, string> = {
  es: "Español",
  en: "English",
  ja: "日本語",
};

/** Código BCP 47 para `Intl` y para `<html lang>`. */
export const BCP47: Record<Locale, string> = { es: "es", en: "en", ja: "ja" };

export function esLocale(valor: unknown): valor is Locale {
  return (
    typeof valor === "string" && (LOCALES as readonly string[]).includes(valor)
  );
}

/** `en-GB` → `en`; `ja_JP` → `ja`; lo que no es un idioma soportado → `null`. */
export function localeDeEtiqueta(etiqueta: string): Locale | null {
  const base = etiqueta.trim().toLowerCase().split(/[-_]/)[0];
  return esLocale(base) ? base : null;
}

/** Aplica las tres reglas de arriba. Pura: recibe lo guardado y las preferencias del navegador. */
export function elegirLocale(
  guardado: string | null | undefined,
  preferidos: readonly string[] = [],
): Locale {
  if (esLocale(guardado)) {
    return guardado;
  }
  for (const etiqueta of preferidos) {
    const locale = localeDeEtiqueta(etiqueta);
    if (locale) {
      return locale;
    }
  }
  return LOCALE_POR_DEFECTO;
}

/**
 * `Accept-Language` → etiquetas ordenadas por preferencia (`q`), sin las de `q=0`.
 * `"ja,en-US;q=0.8,es;q=0.5"` → `["ja", "en-US", "es"]`.
 */
export function idiomasAceptados(cabecera: string | null | undefined): string[] {
  if (!cabecera) {
    return [];
  }
  return cabecera
    .split(",")
    .map((parte, orden) => {
      const [etiqueta, ...parametros] = parte.trim().split(";");
      const q = parametros
        .map((x) => x.trim())
        .find((x) => x.startsWith("q="));
      const peso = q ? Number(q.slice(2)) : 1;
      return { etiqueta: etiqueta.trim(), peso: Number.isFinite(peso) ? peso : 0, orden };
    })
    .filter((x) => x.etiqueta && x.etiqueta !== "*" && x.peso > 0)
    .sort((a, b) => b.peso - a.peso || a.orden - b.orden)
    .map((x) => x.etiqueta);
}
