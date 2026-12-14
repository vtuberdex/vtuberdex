// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
"use client";
/**
 * Contexto del idioma de la interfaz.
 *
 * El layout raíz resuelve el idioma de la petición (`servidor.ts`) y lo pasa como `inicial`, junto
 * con su diccionario si no es el español: el servidor y la primera pasada del cliente renderizan
 * en ese idioma y la hidratación no discrepa. Sin `inicial` (pruebas, o cualquier árbol sin
 * layout), arranca en español y, ya hidratado, aplica la elección guardada o la del navegador
 * (`elegirLocale`). Sin proveedor, `useI18n` devuelve el español: los componentes y sus pruebas
 * funcionan sin envolver nada.
 */
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

import {
  BCP47,
  CLAVE_IDIOMA,
  COOKIE_IDIOMA,
  LOCALE_POR_DEFECTO,
  elegirLocale,
  esLocale,
  type Locale,
} from "./locales";
import type { Mensajes } from "./es";
import {
  cargarDiccionario,
  diccionarioCargado,
  registrarDiccionario,
  traducir,
  type Clave,
  type Variables,
} from "./mensajes";

export interface ContextoI18n {
  locale: Locale;
  setLocale: (locale: Locale) => void;
  t: (clave: Clave, variables?: Variables) => string;
}

const porDefecto: ContextoI18n = {
  locale: LOCALE_POR_DEFECTO,
  setLocale: () => undefined,
  t: (clave, variables) => traducir(LOCALE_POR_DEFECTO, clave, variables),
};

const Contexto = createContext<ContextoI18n>(porDefecto);

function leerGuardado(): string | null {
  try {
    return window.localStorage.getItem(CLAVE_IDIOMA);
  } catch {
    return null;
  }
}

/** Guarda la elección en una cookie de un año para que el servidor la lea en la próxima visita. */
function escribirCookie(locale: Locale): void {
  try {
    document.cookie = `${COOKIE_IDIOMA}=${locale}; path=/; max-age=31536000; samesite=lax`;
  } catch {
    /* sin cookies: el servidor seguirá usando Accept-Language */
  }
}

export function I18nProvider({
  children,
  inicial,
  mensajes,
}: Readonly<{
  children: ReactNode;
  inicial?: Locale;
  /** Diccionario de `inicial` cuando no es el español, ya resuelto en el servidor. */
  mensajes?: Mensajes;
}>) {
  // Registrar ANTES del primer render: así el servidor y la hidratación ya pintan en `inicial`.
  if (inicial && mensajes && !diccionarioCargado(inicial)) {
    registrarDiccionario(inicial, mensajes);
  }
  // El PEDIDO (lo que eligió la persona) y el que se VE: el segundo solo cambia cuando su diccionario
  // ya está cargado (`cargarDiccionario`), así la interfaz nunca mezcla dos idiomas.
  const [localeEstado, setLocaleEstado] = useState<Locale>(
    inicial ?? LOCALE_POR_DEFECTO,
  );
  const [localeVisible, setLocaleVisible] = useState<Locale>(() =>
    diccionarioCargado(localeEstado) ? localeEstado : LOCALE_POR_DEFECTO,
  );
  useEffect(() => {
    let vigente = true;
    if (diccionarioCargado(localeEstado)) {
      setLocaleVisible(localeEstado);
    } else {
      cargarDiccionario(localeEstado)
        .then(() => {
          if (vigente) {
            setLocaleVisible(localeEstado);
          }
        })
        .catch(() => undefined /* sin red: se queda el idioma que se ve */);
    }
    return () => {
      vigente = false;
    };
  }, [localeEstado]);

  useEffect(() => {
    const guardado = leerGuardado();
    if (inicial) {
      // Quien eligió idioma antes de que existiera la cookie solo lo tiene en `localStorage`:
      // se copia a la cookie (para la próxima visita) y se aplica ya en esta.
      if (esLocale(guardado)) {
        escribirCookie(guardado);
        setLocaleEstado(guardado);
      }
      return;
    }
    setLocaleEstado(
      elegirLocale(
        guardado,
        navigator.languages?.length
          ? navigator.languages
          : [navigator.language],
      ),
    );
  }, [inicial]);

  useEffect(() => {
    document.documentElement.lang = BCP47[localeVisible];
  }, [localeVisible]);

  const setLocale = useCallback((nuevo: Locale) => {
    if (!esLocale(nuevo)) {
      return;
    }
    setLocaleEstado(nuevo);
    escribirCookie(nuevo);
    try {
      window.localStorage.setItem(CLAVE_IDIOMA, nuevo);
    } catch {
      /* sin almacenamiento: la elección vale solo para esta visita */
    }
  }, []);

  const valor = useMemo<ContextoI18n>(
    () => ({
      locale: localeVisible,
      setLocale,
      t: (clave, variables) => traducir(localeVisible, clave, variables),
    }),
    [localeVisible, setLocale],
  );
  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}

export const useI18n = (): ContextoI18n => useContext(Contexto);
