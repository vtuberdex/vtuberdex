// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/**
 * Música de fondo del TCG: cinco pistas sin copyright (créditos en `public/game/musica/CREDITS.md`)
 * que suenan una tras otra y vuelven a empezar al terminar la última.
 *
 * - Un solo `<audio>` con `preload="none"`: cada pista (≈1,5–2 MB) se baja cuando le toca sonar.
 * - Los navegadores bloquean el audio hasta un gesto: arranca con el primer toque, clic o tecla.
 * - Respeta el silencio general del juego (`vtd-tcg-silencio`) y tiene su propio volumen y
 *   pausa, guardados en `localStorage`.
 * - Se pausa con la pestaña oculta y se detiene al salir de la partida.
 */
import { useCallback, useEffect, useRef, useState } from "react";

export type Pista = { archivo: string; titulo: string; autor: string };

export const PISTAS: readonly Pista[] = [
  { archivo: "/game/musica/01-kawaii-lofi.mp3", titulo: "Kawaii Lofi", autor: "lofi_nemuko" },
  { archivo: "/game/musica/02-lofi.mp3", titulo: "Lofi", autor: "lofi_nemuko" },
  { archivo: "/game/musica/03-kawaiilofi.mp3", titulo: "Kawaii Lofi II", autor: "lofi_nemuko" },
  { archivo: "/game/musica/04-kawaii-lofi-2.mp3", titulo: "Kawaii Lofi III", autor: "lofi_nemuko" },
  { archivo: "/game/musica/05-happy-stream-sparkle.mp3", titulo: "Happy Stream Sparkle", autor: "habib_ahmad" },
];

const CLAVE_VOLUMEN = "vtd-tcg-musica-volumen";
const CLAVE_PAUSA = "vtd-tcg-musica-pausa";
export const VOLUMEN_INICIAL = 0.35;

/**
 * Índice de la pista que sigue, AL AZAR (mad, 2026-12-16: «haz que la música sea aleatoria»), sin
 * repetir la que acaba de sonar. `azar` se inyecta para probarlo.
 */
export function siguientePista(actual: number, total = PISTAS.length, azar: () => number = Math.random): number {
  if (total <= 1) {
    return 0;
  }
  // Se elige entre las otras `total - 1` y se salta la actual: misma probabilidad para cada una.
  const k = Math.floor(azar() * (total - 1));
  return k >= actual ? k + 1 : k;
}

/** Volumen guardado (0–1); si falta o no es un número, el inicial. */
export function leerVolumen(guardado: string | null): number {
  const n = guardado === null || guardado.trim() === "" ? Number.NaN : Number(guardado);
  return Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : VOLUMEN_INICIAL;
}

function leer(clave: string): string | null {
  try {
    return localStorage.getItem(clave);
  } catch {
    return null;
  }
}

function guardar(clave: string, valor: string) {
  try {
    localStorage.setItem(clave, valor);
  } catch {
    // modo privado: dura la sesión
  }
}

export type ControlMusica = {
  pista: Pista;
  sonando: boolean;
  /** La persona la pausó (independiente del silencio general). */
  pausada: boolean;
  volumen: number;
  alternar: () => void;
  saltar: () => void;
  fijarVolumen: (v: number) => void;
};

/** Reproductor de la lista; `mudo` es el silencio general del juego. */
export function useMusica(mudo: boolean): ControlMusica {
  const audio = useRef<HTMLAudioElement | null>(null);
  const [indice, setIndice] = useState(0);
  // La primera también al azar; en un efecto (no en el estado inicial) para que el servidor y el
  // primer render del navegador coincidan.
  useEffect(() => {
    setIndice(Math.floor(Math.random() * PISTAS.length));
  }, []);
  const [volumen, setVolumen] = useState(VOLUMEN_INICIAL);
  const [pausada, setPausada] = useState(false);
  const [sonando, setSonando] = useState(false);
  const [desbloqueada, setDesbloqueada] = useState(false);
  const [oculta, setOculta] = useState(false);

  // Preferencias guardadas y elemento de audio (solo en el navegador).
  useEffect(() => {
    setVolumen(leerVolumen(leer(CLAVE_VOLUMEN)));
    setPausada(leer(CLAVE_PAUSA) === "1");
    const a = new Audio();
    a.preload = "none";
    a.onplaying = () => setSonando(true);
    a.onpause = () => setSonando(false);
    a.onended = () => setIndice((i) => siguientePista(i));
    // Una pista que no carga no debe trabar la lista: pasa a la siguiente.
    a.onerror = () => setIndice((i) => siguientePista(i));
    audio.current = a;
    return () => {
      a.pause();
      a.removeAttribute("src");
      a.load();
      audio.current = null;
    };
  }, []);

  // Primer gesto de la persona: desde ahí el navegador deja sonar.
  useEffect(() => {
    if (desbloqueada) {
      return;
    }
    const abrir = () => setDesbloqueada(true);
    const opciones = { once: true, capture: true } as const;
    window.addEventListener("pointerdown", abrir, opciones);
    window.addEventListener("keydown", abrir, opciones);
    return () => {
      window.removeEventListener("pointerdown", abrir, opciones);
      window.removeEventListener("keydown", abrir, opciones);
    };
  }, [desbloqueada]);

  useEffect(() => {
    const cambio = () => setOculta(document.hidden);
    document.addEventListener("visibilitychange", cambio);
    return () => document.removeEventListener("visibilitychange", cambio);
  }, []);

  useEffect(() => {
    if (audio.current) {
      audio.current.volume = volumen;
    }
  }, [volumen]);

  // Cambia de pista o arranca/para según el estado.
  useEffect(() => {
    const a = audio.current;
    if (!a) {
      return;
    }
    const archivo = PISTAS[indice].archivo;
    if (!a.src.endsWith(archivo)) {
      a.src = archivo;
    }
    if (desbloqueada && !mudo && !pausada && !oculta) {
      a.play().catch(() => setSonando(false));
    } else {
      a.pause();
    }
  }, [indice, desbloqueada, mudo, pausada, oculta]);

  const alternar = useCallback(() => {
    setDesbloqueada(true);
    setPausada((p) => {
      guardar(CLAVE_PAUSA, p ? "0" : "1");
      return !p;
    });
  }, []);

  const saltar = useCallback(() => {
    setDesbloqueada(true);
    setIndice((i) => siguientePista(i));
  }, []);

  const fijarVolumen = useCallback((v: number) => {
    const limpio = Math.min(1, Math.max(0, v));
    setVolumen(limpio);
    guardar(CLAVE_VOLUMEN, String(limpio));
  }, []);

  return { pista: PISTAS[indice], sonando, pausada, volumen, alternar, saltar, fijarVolumen };
}
