// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/**
 * GUERRA DE FACCIONES: qué bando eligió cada cuenta cada semana (`semana` = su lunes). Los puntos no se guardan: salen de
 * las partidas anotadas (`lib/tcg/guerra.ts`). JS puro sobre un EJECUTOR `{ execute, exec }`.
 */
import { preparadorDeTablas } from "./db/tablas.mjs";

const DDL = `
  CREATE TABLE IF NOT EXISTS tcg_bando (
    semana   TEXT NOT NULL,
    cuenta   TEXT NOT NULL,
    faccion  TEXT NOT NULL,
    dia      TEXT NOT NULL,
    PRIMARY KEY (semana, cuenta)
  );
  CREATE INDEX IF NOT EXISTS idx_tcg_bando_cuenta ON tcg_bando (cuenta);
`;

const conTablas = preparadorDeTablas(DDL);

/** Elige bando. `false` si ya tenía: vale para toda la semana. */
export async function elegirBando(ejecutor, { semana, cuenta, faccion, dia }) {
  const e = await conTablas(ejecutor);
  const r = await e.execute("INSERT OR IGNORE INTO tcg_bando (semana, cuenta, faccion, dia) VALUES (?, ?, ?, ?)", [semana, cuenta, faccion, dia]);
  return Number(r.rowsAffected) > 0;
}

/** Los bandos de una semana: `{ cuenta, faccion, dia }`. */
export async function bandosDeSemana(ejecutor, semana) {
  const e = await conTablas(ejecutor);
  const { rows } = await e.execute("SELECT cuenta, faccion, dia FROM tcg_bando WHERE semana = ?", [semana]);
  return rows.map((r) => ({ cuenta: String(r.cuenta), faccion: String(r.faccion), dia: String(r.dia) }));
}

/** Las guerras de una cuenta, de la más vieja a la más nueva: `{ semana, faccion }`. */
export async function guerrasDeCuenta(ejecutor, cuenta) {
  const e = await conTablas(ejecutor);
  const { rows } = await e.execute("SELECT semana, faccion FROM tcg_bando WHERE cuenta = ? ORDER BY semana", [cuenta]);
  return rows.map((r) => ({ semana: String(r.semana), faccion: String(r.faccion) }));
}
