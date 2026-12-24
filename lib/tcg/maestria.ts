// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/**
 * Maestría de cada VTuber y rachas de victorias. Puro: se calcula de las partidas anotadas (`tcg_partida`).
 *
 * La maestría no da sobres: en una partida se juegan unos diez VTubers, y premiar cada nivel llenaría la colección en
 * unos días. Es lo que distingue TU copia de la de los demás.
 */
export type Resultado = "victoria" | "derrota" | "empate";
export type Uso = { partidas: number; victorias: number };

/** Puntos para llegar a cada nivel. Bajarla a la mesa da 1 punto por partida, y ganar esa partida, otro. */
export const NIVELES_DE_MAESTRIA = [5, 15, 40, 80, 150] as const;

const puntosDe = ({ partidas, victorias }: Uso) => partidas + victorias;
const nivelDe = (puntos: number) => NIVELES_DE_MAESTRIA.filter((n) => puntos >= n).length;

export type Maestria = { nivel: number; puntos: number; /** Puntos del nivel siguiente; `null` = ya está al máximo. */ siguiente: number | null };

export function maestriaDe(uso: Uso): Maestria {
  const puntos = puntosDe(uso);
  const nivel = nivelDe(puntos);
  return { nivel, puntos, siguiente: NIVELES_DE_MAESTRIA[nivel] ?? null };
}

/** El nivel al que acaba de subir con su última partida, o `null`. `uso` ya la incluye. */
export function nivelRecien(uso: Uso, gano: boolean): number | null {
  const nivel = nivelDe(puntosDe(uso));
  return nivel > nivelDe(puntosDe(uso) - (gano ? 2 : 1)) ? nivel : null;
}

/** Victorias seguidas, ahora y en su mejor momento. `resultados` va de la partida más nueva a la más vieja. */
export function rachasDe(resultados: Resultado[]): { actual: number; mejor: number } {
  let mejor = 0;
  let seguidas = 0;
  for (const r of resultados) {
    seguidas = r === "victoria" ? seguidas + 1 : 0;
    mejor = Math.max(mejor, seguidas);
  }
  const corte = resultados.findIndex((r) => r !== "victoria");
  return { actual: corte < 0 ? resultados.length : corte, mejor };
}
