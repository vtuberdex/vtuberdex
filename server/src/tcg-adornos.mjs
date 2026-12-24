// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/**
 * ADORNOS de una cuenta del juego: los logros que consiguió y lo que lleva puesto (título y marco).
 *
 * Los logros se calculan (`lib/tcg/logros.ts`), pero se anota cuándo se consiguió cada uno: así se celebra una vez y no
 * se pierde si la cuenta baja, por ejemplo al reciclar cartas. JS puro sobre un EJECUTOR `{ execute, exec }`.
 */
import { preparadorDeTablas } from "./db/tablas.mjs";

const DDL = `
  CREATE TABLE IF NOT EXISTS tcg_logro (
    cuenta  TEXT NOT NULL,
    logro   TEXT NOT NULL,
    fecha   INTEGER NOT NULL,
    PRIMARY KEY (cuenta, logro)
  );
  CREATE TABLE IF NOT EXISTS tcg_adorno (
    cuenta  TEXT PRIMARY KEY,
    titulo  TEXT,
    marco   TEXT
  );
`;

const conTablas = preparadorDeTablas(DDL);

/** Anota un logro. `false` si ya lo tenía. */
export async function anotarLogro(ejecutor, { cuenta, logro, ahora = Date.now() }) {
  const e = await conTablas(ejecutor);
  const r = await e.execute("INSERT OR IGNORE INTO tcg_logro (cuenta, logro, fecha) VALUES (?, ?, ?)", [cuenta, logro, ahora]);
  return Number(r.rowsAffected) > 0;
}

/** Sus logros, y también sus guerras cerradas (`guerra:<lunes>`) y sus marcos (`marco:<facción>`): id → cuándo lo consiguió (ms). */
export async function logrosDe(ejecutor, cuenta) {
  const e = await conTablas(ejecutor);
  const { rows } = await e.execute("SELECT logro, fecha FROM tcg_logro WHERE cuenta = ?", [cuenta]);
  return Object.fromEntries(rows.map((r) => [String(r.logro), Number(r.fecha)]));
}

const fila = (r) => ({ titulo: r?.titulo == null ? null : String(r.titulo), marco: r?.marco == null ? null : String(r.marco) });

/** Lo que lleva puesto: ids de título y de marco. */
export async function adornoDe(ejecutor, cuenta) {
  const e = await conTablas(ejecutor);
  return fila((await e.execute("SELECT titulo, marco FROM tcg_adorno WHERE cuenta = ?", [cuenta])).rows[0]);
}

/** Lo de todas las cuentas que llevan algo, para la clasificación. */
export async function adornos(ejecutor) {
  const e = await conTablas(ejecutor);
  const { rows } = await e.execute("SELECT cuenta, titulo, marco FROM tcg_adorno WHERE titulo IS NOT NULL OR marco IS NOT NULL");
  return new Map(rows.map((r) => [String(r.cuenta), fila(r)]));
}

/** Se pone o se quita (`null`) el título o el marco; el que no se nombra queda como estaba. Que sea suyo lo comprueba quien llama. */
export async function ponerAdorno(ejecutor, { cuenta, ...cambio }) {
  const e = await conTablas(ejecutor);
  const { titulo, marco } = { ...(await adornoDe(e, cuenta)), ...cambio };
  await e.execute("INSERT OR REPLACE INTO tcg_adorno (cuenta, titulo, marco) VALUES (?, ?, ?)", [cuenta, titulo, marco]);
}
