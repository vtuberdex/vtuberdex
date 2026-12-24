// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/**
 * CUENTAS DEL JUEGO (`/game`): quién es la persona y qué mazos tiene.
 *
 * Solo tienen cuenta los VTubers inscritos (decisión de mad, 2026-12-24): se entra con un código al correo de
 * la ficha. Los demás juegan como invitados.
 *
 * LA CUENTA CUELGA DE LA FICHA, NO DEL CORREO: el correo de una ficha se puede corregir y su mazo (y después
 * su colección) tiene que seguir ahí. Quien tiene varias fichas tiene UNA cuenta: `tcg_cuenta_ficha` apunta
 * todas a la misma. El correo no se guarda, solo su hash en la sesión: si a la ficha le cambian el correo, la
 * primera entrada con el nuevo cierra las sesiones abiertas con el anterior.
 *
 * De la sesión se guarda el sha256 del token, como en `token_correo`. JS puro sobre un EJECUTOR `{ execute, exec }`.
 */
import crypto from "node:crypto";

import { preparadorDeTablas } from "./db/tablas.mjs";

const DDL = `
  CREATE TABLE IF NOT EXISTS tcg_cuenta_ficha (
    vtuber_id  INTEGER PRIMARY KEY,
    cuenta     TEXT NOT NULL,
    creado     INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_tcg_cuenta_ficha ON tcg_cuenta_ficha (cuenta);
  CREATE TABLE IF NOT EXISTS tcg_sesion (
    hash    TEXT PRIMARY KEY,
    cuenta  TEXT NOT NULL,
    correo  TEXT NOT NULL,
    expira  INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_tcg_sesion_cuenta ON tcg_sesion (cuenta);
  CREATE TABLE IF NOT EXISTS tcg_mazo (
    id           TEXT PRIMARY KEY,
    cuenta       TEXT NOT NULL,
    datos        TEXT NOT NULL,
    actualizado  INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_tcg_mazo_cuenta ON tcg_mazo (cuenta, actualizado);
`;

export const VIDA_SESION_JUEGO_MS = 90 * 24 * 60 * 60 * 1000;
export const MAZOS_MAXIMOS = 10;

const conTablas = preparadorDeTablas(DDL);
const sha256 = (texto) => crypto.createHash("sha256").update(String(texto)).digest("hex");

/**
 * Abre sesión para quien demostró tener el correo de estas fichas; crea la cuenta la primera vez. Devuelve el
 * token EN CLARO (para la cookie). `fichas` son ids y no puede venir vacío.
 */
export async function abrirSesionDeJuego(ejecutor, { fichas, email, ahora = Date.now() }) {
  if (!fichas.length) {
    throw new Error("una cuenta del juego necesita una ficha");
  }
  const e = await conTablas(ejecutor);
  const huecos = fichas.map(() => "?").join(",");
  const cuentaExistente = async () => {
    const { rows } = await e.execute(
      `SELECT cuenta FROM tcg_cuenta_ficha WHERE vtuber_id IN (${huecos}) ORDER BY creado, vtuber_id LIMIT 1`,
      fichas,
    );
    return rows[0] ? String(rows[0].cuenta) : null;
  };
  const propuesta = (await cuentaExistente()) ?? crypto.randomUUID();
  for (const id of fichas) {
    // `OR IGNORE`: una ficha que ya tiene cuenta no se cambia de cuenta por entrar con otra.
    await e.execute("INSERT OR IGNORE INTO tcg_cuenta_ficha (vtuber_id, cuenta, creado) VALUES (?, ?, ?)", [id, propuesta, ahora]);
  }
  // Se vuelve a leer: si dos entradas se cruzaron, las dos terminan en la cuenta que quedó escrita.
  const cuenta = (await cuentaExistente()) ?? propuesta;
  const correo = sha256(String(email).trim().toLowerCase());
  await e.execute("DELETE FROM tcg_sesion WHERE expira < ? OR (cuenta = ? AND correo != ?)", [ahora, cuenta, correo]);
  const token = crypto.randomBytes(32).toString("base64url");
  await e.execute("INSERT INTO tcg_sesion (hash, cuenta, correo, expira) VALUES (?, ?, ?, ?)", [
    sha256(token),
    cuenta,
    correo,
    ahora + VIDA_SESION_JUEGO_MS,
  ]);
  return { token, cuenta };
}

/** `{ cuenta, fichas }` (ids, la primera es la más antigua) del token de la cookie, o `null`. */
export async function sesionDeJuego(ejecutor, token, ahora = Date.now()) {
  if (typeof token !== "string" || token.length < 20 || token.length > 100) {
    return null;
  }
  const e = await conTablas(ejecutor);
  const { rows } = await e.execute(
    `SELECT f.cuenta, f.vtuber_id FROM tcg_sesion s JOIN tcg_cuenta_ficha f ON f.cuenta = s.cuenta
     WHERE s.hash = ? AND s.expira > ? ORDER BY f.creado, f.vtuber_id`,
    [sha256(token), ahora],
  );
  return rows.length ? { cuenta: String(rows[0].cuenta), fichas: rows.map((r) => Number(r.vtuber_id)) } : null;
}

export async function cerrarSesionDeJuego(ejecutor, token) {
  const e = await conTablas(ejecutor);
  await e.execute("DELETE FROM tcg_sesion WHERE hash = ?", [sha256(token)]);
}

/** Los mazos de una cuenta, el último tocado primero. `datos` es el JSON tal como se guardó. */
export async function mazosDeCuenta(ejecutor, cuenta) {
  const e = await conTablas(ejecutor);
  const { rows } = await e.execute("SELECT id, datos FROM tcg_mazo WHERE cuenta = ? ORDER BY actualizado DESC, id", [cuenta]);
  return rows.map((r) => ({ id: String(r.id), datos: String(r.datos) }));
}

/**
 * Guarda un mazo y devuelve su id, o `null` si `id` no es de la cuenta o ya no caben más. Crear dos veces el
 * mismo contenido (un reintento cuya respuesta se perdió) devuelve el que ya estaba en vez de duplicarlo.
 * @param {any} ejecutor
 * @param {{ cuenta: string, id?: string | null, datos: string, ahora?: number }} mazo
 * @returns {Promise<string | null>}
 */
export async function guardarMazoDeCuenta(ejecutor, { cuenta, id = null, datos, ahora = Date.now() }) {
  const e = await conTablas(ejecutor);
  if (id) {
    const r = await e.execute("UPDATE tcg_mazo SET datos = ?, actualizado = ? WHERE id = ? AND cuenta = ?", [datos, ahora, id, cuenta]);
    return Number(r.rowsAffected) ? id : null;
  }
  // Todo en una sentencia: el tope y el duplicado se comprueban al insertar, no antes.
  await e.execute(
    `INSERT INTO tcg_mazo (id, cuenta, datos, actualizado) SELECT ?, ?, ?, ?
     WHERE (SELECT COUNT(*) FROM tcg_mazo WHERE cuenta = ?) < ${MAZOS_MAXIMOS}
       AND NOT EXISTS (SELECT 1 FROM tcg_mazo WHERE cuenta = ? AND datos = ?)`,
    [crypto.randomUUID(), cuenta, datos, ahora, cuenta, cuenta, datos],
  );
  const { rows } = await e.execute("SELECT id FROM tcg_mazo WHERE cuenta = ? AND datos = ? LIMIT 1", [cuenta, datos]);
  return rows[0] ? String(rows[0].id) : null;
}

export async function borrarMazoDeCuenta(ejecutor, { cuenta, id }) {
  const e = await conTablas(ejecutor);
  const r = await e.execute("DELETE FROM tcg_mazo WHERE id = ? AND cuenta = ?", [id, cuenta]);
  return Number(r.rowsAffected) > 0;
}

/** La cuenta a la que pertenece una ficha, o `null` si su dueño nunca entró al juego. */
export async function cuentaDeFicha(ejecutor, id) {
  const e = await conTablas(ejecutor);
  const { rows } = await e.execute("SELECT cuenta FROM tcg_cuenta_ficha WHERE vtuber_id = ?", [id]);
  return rows[0] ? String(rows[0].cuenta) : null;
}

/** Ids de las fichas de una cuenta. */
export async function fichasDeCuenta(ejecutor, cuenta) {
  const e = await conTablas(ejecutor);
  const { rows } = await e.execute("SELECT vtuber_id FROM tcg_cuenta_ficha WHERE cuenta = ? ORDER BY creado, vtuber_id", [cuenta]);
  return rows.map((r) => Number(r.vtuber_id));
}

/** Cuántos mazos de OTROS llevan ese VTuber (los mazos guardan el slug). */
export async function mazosAjenosCon(ejecutor, { slug, cuenta }) {
  const e = await conTablas(ejecutor);
  const { rows } = await e.execute(
    "SELECT COUNT(*) AS n FROM tcg_mazo WHERE cuenta != ? AND EXISTS (SELECT 1 FROM json_each(datos, '$.vtubers') WHERE key = ?)",
    [cuenta, slug],
  );
  return Number(rows[0].n);
}

/** Ids de las fichas de todas las cuentas, la primera de cada una delante. */
export async function fichasPorCuenta(ejecutor) {
  const e = await conTablas(ejecutor);
  const { rows } = await e.execute("SELECT cuenta, vtuber_id FROM tcg_cuenta_ficha ORDER BY creado, vtuber_id");
  const mapa = new Map();
  for (const r of rows) {
    const cuenta = String(r.cuenta);
    mapa.set(cuenta, [...(mapa.get(cuenta) ?? []), Number(r.vtuber_id)]);
  }
  return mapa;
}

/** En cuántos mazos guardados va cada carta: `{ vtuber, carta, mazos }`, con el slug del VTuber o el código de la de apoyo. */
export async function cartasDeMazos(ejecutor) {
  const e = await conTablas(ejecutor);
  const { rows } = await e.execute(
    `SELECT 1 AS vtuber, j.key AS carta, COUNT(*) AS mazos FROM tcg_mazo, json_each(datos, '$.vtubers') j GROUP BY j.key
     UNION ALL SELECT 0, j.key, COUNT(*) FROM tcg_mazo, json_each(datos, '$.apoyo') j GROUP BY j.key`,
  );
  return rows.map((r) => ({ vtuber: Number(r.vtuber) === 1, carta: String(r.carta), mazos: Number(r.mazos) }));
}
