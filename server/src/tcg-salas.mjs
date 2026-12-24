// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/**
 * Copia en la base de las salas online del juego (`/game`).
 *
 * Por qué existe: las partidas vivían solo en la memoria del proceso y cada fusión a `main` despliega y lo
 * reinicia, así que se cortaban todas a la vez. La memoria sigue mandando mientras el proceso vive; esto es
 * de donde se rehacen después (`app/game/_servidor/salas-guardadas.ts`).
 *
 * `datos` es opaco aquí (lo escribe y lo lee `lib/tcg/salas.ts`). Los tokens van dentro como sha256, y no hay
 * ningún dato personal. JS puro sobre un EJECUTOR `{ execute, exec }`, como `rechazos.mjs`.
 */
import { preparadorDeTablas } from "./db/tablas.mjs";

const DDL = `
  CREATE TABLE IF NOT EXISTS tcg_sala (
    codigo       TEXT PRIMARY KEY,
    datos        TEXT NOT NULL,
    version      INTEGER NOT NULL,
    actualizado  INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_tcg_sala_actualizado ON tcg_sala (actualizado);
`;

/** Lo mismo que vive una sala sin movimiento en memoria (`SALA_INACTIVA_MS`). */
export const VIDA_SALA_MS = 2 * 60 * 60 * 1000;

const conTabla = preparadorDeTablas(DDL);

/** Guarda una sala. Si dos escrituras se cruzan, gana la versión más nueva. */
export async function guardarSalaTcg(ejecutor, { codigo, version, datos }, ahora = Date.now()) {
  const e = await conTabla(ejecutor);
  await e.execute(
    `INSERT INTO tcg_sala (codigo, datos, version, actualizado) VALUES (?, ?, ?, ?)
     ON CONFLICT (codigo) DO UPDATE SET datos = excluded.datos, version = excluded.version, actualizado = excluded.actualizado
     WHERE excluded.version >= tcg_sala.version`,
    [codigo, datos, version, ahora],
  );
}

/** Los `datos` de una sala guardada, o `null` si no hay o ya caducó. */
export async function leerSalaTcg(ejecutor, codigo, ahora = Date.now()) {
  const e = await conTabla(ejecutor);
  const { rows } = await e.execute("SELECT datos FROM tcg_sala WHERE codigo = ? AND actualizado >= ?", [codigo, ahora - VIDA_SALA_MS]);
  return rows[0] ? String(rows[0].datos) : null;
}

export async function borrarSalaTcg(ejecutor, codigo) {
  const e = await conTabla(ejecutor);
  await e.execute("DELETE FROM tcg_sala WHERE codigo = ?", [codigo]);
}

/** Borra las salas caducadas; se llama al crear una nueva, así la tabla no crece. */
export async function podarSalasTcg(ejecutor, ahora = Date.now()) {
  const e = await conTabla(ejecutor);
  await e.execute("DELETE FROM tcg_sala WHERE actualizado < ?", [ahora - VIDA_SALA_MS]);
}
