// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/**
 * CRUCES del Duelo Aleatorio: quién se encontró con quién en las últimas 24 h. Sirve para que dos que se ponen de
 * acuerdo no se regalen victorias (y sus sobres) toda la tarde: pasados unos cruces dejan de encontrarse.
 *
 * Cada persona tiene hasta dos identidades, su cuenta y su red (la IP ya con hash y sal, nunca la IP): si solo contara
 * la cuenta, bastaría con que el que se deja ganar jugara como invitado. Lo de más de 24 h se borra al anotar.
 * JS puro sobre un EJECUTOR `{ execute, exec }`.
 */
import { preparadorDeTablas } from "./db/tablas.mjs";

const DDL = `
  CREATE TABLE IF NOT EXISTS tcg_cruce (
    duelo  TEXT NOT NULL,
    uno    TEXT NOT NULL,
    otro   TEXT NOT NULL,
    fecha  INTEGER NOT NULL,
    PRIMARY KEY (uno, otro, duelo)
  );
  CREATE INDEX IF NOT EXISTS idx_tcg_cruce_fecha ON tcg_cruce (fecha);
`;

const DIA_MS = 24 * 60 * 60 * 1000;
export const CRUCES_POR_DIA = 3;

const conTablas = preparadorDeTablas(DDL);

/** Anota que se encontraron. `identidades` son las de cada lado. */
export async function anotarCruce(ejecutor, { duelo, identidades: [unos, otros], ahora = Date.now() }) {
  const e = await conTablas(ejecutor);
  await e.execute("DELETE FROM tcg_cruce WHERE fecha < ?", [ahora - DIA_MS]);
  for (const a of unos) {
    for (const b of otros) {
      await e.execute("INSERT OR IGNORE INTO tcg_cruce (duelo, uno, otro, fecha) VALUES (?, ?, ?, ?), (?, ?, ?, ?)", [duelo, a, b, ahora, duelo, b, a, ahora]);
    }
  }
}

/** Las identidades con las que alguien ya se cruzó demasiado en las últimas 24 h. */
export async function yaCruzados(ejecutor, identidades, ahora = Date.now()) {
  if (!identidades.length) {
    return [];
  }
  const e = await conTablas(ejecutor);
  const { rows } = await e.execute(
    `SELECT otro FROM tcg_cruce WHERE uno IN (${identidades.map(() => "?").join(",")}) AND fecha >= ?
     GROUP BY otro HAVING COUNT(DISTINCT duelo) >= ${CRUCES_POR_DIA}`,
    [...identidades, ahora - DIA_MS],
  );
  return rows.map((r) => String(r.otro));
}
