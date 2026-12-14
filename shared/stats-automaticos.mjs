// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/**
 * Stats que suben solos con el nivel (velocidad, evasión, precisión, crítico y suerte). Puro: lo
 * usan el servidor (`server/src/mi-ficha.mjs`) y la página de niveles.
 */
/**
 * Los stats que suben SOLOS con los niveles ganados con likes, sin gastar nada: `suma` cada `cada` niveles.
 * Son derivados como la experiencia (no se guardan: función de `nivelesGanados`), así que no pueden desincronizarse.
 * `tope` es el valor máximo absoluto: la Evasión no pasa de 100 y la Suerte, de 20.
 */
export const STATS_AUTOMATICOS = Object.freeze({
  speed: { cada: 10, suma: 1 },
  evasion: { cada: 10, suma: 1, tope: 100 },
  accuracy: { cada: 10, suma: 1 },
  critic: { cada: 10, suma: 1 },
  luck: { cada: 20, suma: 1, tope: 20 },
});

/** Cuánto suma un stat automático por `nivelesGanados` (0 si no lo es). Sin pasar del tope. */
export function bonoAutomatico(slug, base, nivelesGanados) {
  const regla = STATS_AUTOMATICOS[slug];
  if (!regla || !Number.isFinite(base)) {
    return 0;
  }
  const bono =
    Math.floor(
      Math.max(0, Math.trunc(Number(nivelesGanados) || 0)) / regla.cada,
    ) * regla.suma;
  return regla.tope === undefined
    ? bono
    : Math.max(0, Math.min(bono, regla.tope - base));
}
