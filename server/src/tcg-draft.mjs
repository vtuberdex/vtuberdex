// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/**
 * DRAFT de cada día: las cartas que eligió cada cuenta y los duelos de su serie. JS puro sobre un EJECUTOR `{ execute, exec }`.
 *
 * El duelo se anota como derrota AL EMPEZAR y pasa a victoria si se gana. Al revés, cerrar la página cuando va mal dejaría
 * el duelo sin anotar y se podría repetir hasta ganarlo.
 */
import { preparadorDeTablas } from "./db/tablas.mjs";

const DDL = `
  CREATE TABLE IF NOT EXISTS tcg_draft (
    cuenta  TEXT NOT NULL,
    dia     TEXT NOT NULL,
    cartas  TEXT NOT NULL,
    PRIMARY KEY (cuenta, dia)
  );
  CREATE TABLE IF NOT EXISTS tcg_draft_duelo (
    duelo   TEXT PRIMARY KEY,
    cuenta  TEXT NOT NULL,
    dia     TEXT NOT NULL,
    gano    INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_tcg_draft_duelo ON tcg_draft_duelo (cuenta, dia);
`;

const conTablas = preparadorDeTablas(DDL);

export async function draftDe(ejecutor, { cuenta, dia }) {
  const e = await conTablas(ejecutor);
  const { rows } = await e.execute("SELECT cartas FROM tcg_draft WHERE cuenta = ? AND dia = ?", [cuenta, dia]);
  const duelos = await e.execute("SELECT SUM(gano) AS victorias, SUM(1 - gano) AS derrotas FROM tcg_draft_duelo WHERE cuenta = ? AND dia = ?", [cuenta, dia]);
  return {
    cartas: rows.length ? JSON.parse(String(rows[0].cartas)) : [],
    victorias: Number(duelos.rows[0].victorias ?? 0),
    derrotas: Number(duelos.rows[0].derrotas ?? 0),
  };
}

/** Añade una carta si el mazo sigue como lo veía quien la eligió (`antes`): un doble toque no elige dos veces. */
export async function elegirEnDraft(ejecutor, { cuenta, dia, antes, carta }) {
  const e = await conTablas(ejecutor);
  await e.execute("INSERT OR IGNORE INTO tcg_draft (cuenta, dia, cartas) VALUES (?, ?, '[]')", [cuenta, dia]);
  const r = await e.execute("UPDATE tcg_draft SET cartas = ? WHERE cuenta = ? AND dia = ? AND cartas = ?", [JSON.stringify([...antes, carta]), cuenta, dia, JSON.stringify(antes)]);
  return Number(r.rowsAffected) > 0;
}

export async function empezarDueloDeDraft(ejecutor, { cuenta, dia, duelo }) {
  const e = await conTablas(ejecutor);
  await e.execute("INSERT INTO tcg_draft_duelo (duelo, cuenta, dia, gano) VALUES (?, ?, ?, 0)", [duelo, cuenta, dia]);
}

/** Cómo acabó. Un empate no cuenta: se juega otra vez. */
export async function cerrarDueloDeDraft(ejecutor, { duelo, resultado }) {
  const e = await conTablas(ejecutor);
  if (resultado === "victoria") {
    await e.execute("UPDATE tcg_draft_duelo SET gano = 1 WHERE duelo = ?", [duelo]);
  } else if (resultado === "empate") {
    await e.execute("DELETE FROM tcg_draft_duelo WHERE duelo = ?", [duelo]);
  }
}
