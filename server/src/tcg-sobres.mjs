// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/**
 * SOBRES y COLECCIÓN de las cuentas del juego.
 *
 * Hay una sola tabla: la colección es la SUMA de las cartas de los sobres abiertos (el mazo inicial es un sobre
 * que nace abierto). Así abrir es una sola escritura: ni un corte a la mitad ni dos peticiones a la vez pueden
 * gastar el sobre sin dar las cartas, o darlas dos veces.
 *
 * `origen` dice de dónde salió y es único por cuenta: un duelo ganado premia una vez aunque se pida cien.
 * `cartas` son claves estables: `v:<id de la ficha>` (el slug puede cambiar) y `a:<código>` de apoyo. Qué
 * sale en un sobre lo decide `lib/tcg/coleccion.ts`. JS puro sobre un EJECUTOR `{ execute, exec }`.
 */
import crypto from "node:crypto";

import { preparadorDeTablas } from "./db/tablas.mjs";

const DDL = `
  CREATE TABLE IF NOT EXISTS tcg_sobre (
    id       TEXT PRIMARY KEY,
    cuenta   TEXT NOT NULL,
    origen   TEXT NOT NULL,
    creado   INTEGER NOT NULL,
    abierto  INTEGER,
    cartas   TEXT
  );
  CREATE UNIQUE INDEX IF NOT EXISTS idx_tcg_sobre_origen ON tcg_sobre (cuenta, origen);
`;

const INICIAL = "inicial";
const DIA_MS = 24 * 60 * 60 * 1000;

const conTablas = preparadorDeTablas(DDL);

/**
 * Da un sobre cerrado, si no llegó a `tope` en las últimas 24 h con otros de su clase (lo que va antes de `:` en
 * `origen`: `duelo`, `retirada`…). Repetir el mismo `origen` no da otro.
 */
export async function darSobre(ejecutor, { cuenta, origen, tope, ahora = Date.now() }) {
  const e = await conTablas(ejecutor);
  await e.execute(
    `INSERT OR IGNORE INTO tcg_sobre (id, cuenta, origen, creado) SELECT ?, ?, ?, ?
     WHERE (SELECT COUNT(*) FROM tcg_sobre WHERE cuenta = ? AND origen != '${INICIAL}' AND creado > ?
       AND substr(origen, 1, instr(origen, ':')) = substr(?, 1, instr(?, ':'))) < ?`,
    [crypto.randomUUID(), cuenta, origen, ahora, cuenta, ahora - DIA_MS, origen, origen, tope],
  );
  const { rows } = await e.execute("SELECT 1 AS hay FROM tcg_sobre WHERE cuenta = ? AND origen = ?", [cuenta, origen]);
  return rows.length ? "dado" : "tope";
}

/** De esos orígenes, los que aún no dieron su sobre a la cuenta. */
export async function origenesPorDar(ejecutor, cuenta, origenes) {
  if (!origenes.length) {
    return [];
  }
  const e = await conTablas(ejecutor);
  const { rows } = await e.execute(`SELECT origen FROM tcg_sobre WHERE cuenta = ? AND origen IN (${origenes.map(() => "?").join(",")})`, [
    cuenta,
    ...origenes,
  ]);
  const dados = new Set(rows.map((r) => String(r.origen)));
  return origenes.filter((o) => !dados.has(o));
}

/** Las cartas del mazo inicial (con repetidas). `false` si la cuenta ya lo tenía. */
export async function darInicial(ejecutor, { cuenta, cartas, ahora = Date.now() }) {
  const e = await conTablas(ejecutor);
  const r = await e.execute("INSERT OR IGNORE INTO tcg_sobre (id, cuenta, origen, creado, abierto, cartas) VALUES (?, ?, ?, ?, ?, ?)", [
    crypto.randomUUID(),
    cuenta,
    INICIAL,
    ahora,
    ahora,
    JSON.stringify(cartas),
  ]);
  return Number(r.rowsAffected) > 0;
}

/** Clave de carta → copias. Vacía = la cuenta aún no tiene ni el mazo inicial. */
export async function coleccionDeCuenta(ejecutor, cuenta) {
  const e = await conTablas(ejecutor);
  const { rows } = await e.execute(
    `SELECT c.value AS carta, COUNT(*) AS copias FROM tcg_sobre s, json_each(s.cartas) c
     WHERE s.cuenta = ? AND s.abierto IS NOT NULL GROUP BY c.value`,
    [cuenta],
  );
  return Object.fromEntries(rows.map((r) => [String(r.carta), Number(r.copias)]));
}

/** Ids de los sobres sin abrir, el más antiguo primero. */
export async function sobresDeCuenta(ejecutor, cuenta) {
  const e = await conTablas(ejecutor);
  const { rows } = await e.execute("SELECT id FROM tcg_sobre WHERE cuenta = ? AND abierto IS NULL ORDER BY creado, rowid", [cuenta]);
  return rows.map((r) => String(r.id));
}

/**
 * Abre un sobre y devuelve sus cartas y la colección resultante; `null` si no es de la cuenta. Si ya estaba
 * abierto (un reintento cuya respuesta se perdió) devuelve lo que salió la primera vez.
 *
 * `sortear({ tengo, ultimos })` da las claves; `ultimos` son las cartas de los sobres abiertos antes, del más
 * nuevo al más viejo. Si no da ninguna, el sobre queda cerrado.
 */
export async function abrirSobre(ejecutor, { cuenta, id, sortear, ahora = Date.now() }) {
  const e = await conTablas(ejecutor);
  const leer = async () => (await e.execute("SELECT abierto, cartas FROM tcg_sobre WHERE id = ? AND cuenta = ?", [id, cuenta])).rows[0];
  const sobre = await leer();
  if (!sobre) {
    return null;
  }
  if (sobre.abierto === null) {
    const { rows } = await e.execute(
      `SELECT cartas FROM tcg_sobre WHERE cuenta = ? AND abierto IS NOT NULL AND origen != '${INICIAL}' ORDER BY abierto DESC, rowid DESC LIMIT 50`,
      [cuenta],
    );
    const cartas = await sortear({ tengo: await coleccionDeCuenta(e, cuenta), ultimos: rows.map((r) => JSON.parse(String(r.cartas))) });
    if (!cartas.length) {
      return { cartas: [], tengo: await coleccionDeCuenta(e, cuenta) };
    }
    await e.execute("UPDATE tcg_sobre SET abierto = ?, cartas = ? WHERE id = ? AND cuenta = ? AND abierto IS NULL", [
      ahora,
      JSON.stringify(cartas),
      id,
      cuenta,
    ]);
  }
  // Se vuelve a leer: si dos aperturas se cruzaron, vale lo que escribió la primera.
  return { cartas: JSON.parse(String((await leer()).cartas)), tengo: await coleccionDeCuenta(e, cuenta) };
}

/** Sobres AJENOS en los que salió la carta, y cuántos jugadores más la tienen (también por su mazo inicial). */
export async function difusionDeCarta(ejecutor, { carta, cuenta }) {
  const e = await conTablas(ejecutor);
  const { rows } = await e.execute(
    `SELECT SUM(origen != '${INICIAL}') AS sobres, COUNT(DISTINCT cuenta) AS jugadores FROM tcg_sobre
     WHERE cuenta != ? AND abierto IS NOT NULL AND EXISTS (SELECT 1 FROM json_each(cartas) WHERE value = ?)`,
    [cuenta, carta],
  );
  return { sobres: Number(rows[0].sobres ?? 0), jugadores: Number(rows[0].jugadores) };
}

/** Cuántas cuentas tienen cada carta. */
export async function duenosDeCartas(ejecutor) {
  const e = await conTablas(ejecutor);
  const { rows } = await e.execute(
    "SELECT c.value AS carta, COUNT(DISTINCT s.cuenta) AS duenos FROM tcg_sobre s, json_each(s.cartas) c WHERE s.abierto IS NOT NULL GROUP BY c.value",
  );
  return rows.map((r) => ({ carta: String(r.carta), duenos: Number(r.duenos) }));
}
