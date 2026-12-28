// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/**
 * SOBRES y COLECCIÓN de las cuentas del juego.
 *
 * La colección es la SUMA de las cartas de los sobres abiertos (el mazo inicial es un sobre que nace abierto), de los
 * movimientos del taller (reciclar resta copias y da brillos, fabricar al revés) y de las copias extra gastadas en mejorar
 * la carta o en fragmentos lunares. Nada se borra ni se pisa. Así cada cosa es una sola escritura: ni un corte a la mitad
 * ni dos peticiones a la vez pueden gastar el sobre sin dar las cartas, o darlas dos veces.
 *
 * `origen` dice de dónde salió y es único por cuenta: un duelo ganado premia una vez aunque se pida cien.
 * También dice su clase (`claseDeSobre`): los de `solar:`, `epica:` y `legendaria:` los daba la tienda hasta el 2026-12-27.
 * `cartas` son claves estables: `v:<id de la ficha>` (el slug puede cambiar) y `a:<código>` de apoyo. Qué
 * sale en un sobre lo decide `lib/tcg/coleccion.ts`. JS puro sobre un EJECUTOR `{ execute, exec }`.
 */
import crypto from "node:crypto";

import { claseDeSobre } from "../../shared/tcg-fragmentos.mjs";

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
  CREATE TABLE IF NOT EXISTS tcg_taller (
    id       INTEGER PRIMARY KEY,
    cuenta   TEXT NOT NULL,
    carta    TEXT NOT NULL,
    copias   INTEGER NOT NULL,
    brillos  INTEGER NOT NULL,
    fecha    INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_tcg_taller_cuenta ON tcg_taller (cuenta);
  -- Cada fila gasta UNA copia. lunares: los que dio; NULL = se gastó en mejorar la carta, y eso se hace una sola vez.
  CREATE TABLE IF NOT EXISTS tcg_extra (
    id       INTEGER PRIMARY KEY,
    cuenta   TEXT NOT NULL,
    carta    TEXT NOT NULL,
    lunares  INTEGER,
    fecha    INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_tcg_extra_cuenta ON tcg_extra (cuenta);
  CREATE UNIQUE INDEX IF NOT EXISTS idx_tcg_extra_mejora ON tcg_extra (cuenta, carta) WHERE lunares IS NULL;
`;

const INICIAL = "inicial";
const RETIRADO = "[]";
const HORA_MS = 60 * 60 * 1000;
const DIA_MS = 24 * HORA_MS;

const conTablas = preparadorDeTablas(DDL);

/** Todo lo que suma o resta copias a una cuenta, `(carta, copias)`. Lleva la cuenta tres veces. */
const MOVIMIENTOS = `(SELECT c.value AS carta, 1 AS copias FROM tcg_sobre s, json_each(s.cartas) c WHERE s.cuenta = ? AND s.abierto IS NOT NULL
  UNION ALL SELECT carta, copias FROM tcg_taller WHERE cuenta = ?
  UNION ALL SELECT carta, -1 FROM tcg_extra WHERE cuenta = ?)`;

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

/**
 * Los cupos gastados de una clase de premio (`duelo:`…): cuántos ms falta para que vuelva cada uno, primero el más próximo.
 * No hay una hora de reinicio: `darSobre` mira las últimas 24 h, así que cada cupo vuelve a las 24 h de haber ganado ESE sobre.
 * Se responde lo que falta y no la hora: el reloj del aparato de quien juega puede ir mal.
 */
export async function cuposGastados(ejecutor, { cuenta, clase, ahora = Date.now() }) {
  const e = await conTablas(ejecutor);
  const { rows } = await e.execute("SELECT creado FROM tcg_sobre WHERE cuenta = ? AND creado > ? AND substr(origen, 1, instr(origen, ':')) = ? ORDER BY creado", [
    cuenta,
    ahora - DIA_MS,
    clase,
  ]);
  return rows.map((r) => Number(r.creado) + DIA_MS - ahora);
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

/** Cuántos sobres recibió con un origen así (`LIKE`), abiertos o no. */
export async function contarOrigenes(ejecutor, { cuenta, como }) {
  const e = await conTablas(ejecutor);
  return Number((await e.execute("SELECT COUNT(*) AS n FROM tcg_sobre WHERE cuenta = ? AND origen LIKE ?", [cuenta, como])).rows[0].n);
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
  const { rows } = await e.execute(`SELECT carta, SUM(copias) AS copias FROM ${MOVIMIENTOS} GROUP BY carta HAVING SUM(copias) > 0`, [cuenta, cuenta, cuenta]);
  return Object.fromEntries(rows.map((r) => [String(r.carta), Number(r.copias)]));
}

/** Los sobres sin abrir, `{ id, clase }`: primero los especiales y, dentro de cada grupo, el más antiguo. */
export async function sobresDeCuenta(ejecutor, cuenta) {
  const e = await conTablas(ejecutor);
  const { rows } = await e.execute("SELECT id, origen FROM tcg_sobre WHERE cuenta = ? AND abierto IS NULL ORDER BY creado, rowid", [cuenta]);
  const sobres = rows.map((r) => ({ id: String(r.id), clase: claseDeSobre(String(r.origen)) }));
  const especial = (s) => Number(s.clase !== "estandar");
  return sobres.sort((a, b) => especial(b) - especial(a));
}

/** Quita los de esos orígenes que sigan sin abrir (se devolvió su compra). Quedan como abiertos y vacíos, no borrados: así su `origen` no los vuelve a dar. */
export async function retirarSobres(ejecutor, { cuenta, origenes, ahora = Date.now() }) {
  if (!origenes.length) {
    return;
  }
  const e = await conTablas(ejecutor);
  await e.execute(`UPDATE tcg_sobre SET abierto = ?, cartas = '${RETIRADO}' WHERE cuenta = ? AND abierto IS NULL AND origen IN (${origenes.map(() => "?").join(",")})`, [
    ahora,
    cuenta,
    ...origenes,
  ]);
}

/**
 * Abre un sobre y devuelve sus cartas y la colección resultante; `null` si no es de la cuenta. Si ya estaba
 * abierto (un reintento cuya respuesta se perdió) devuelve lo que salió la primera vez.
 *
 * `sortear({ clase, tengo, ultimos })` da las claves; `ultimos` son las cartas de los sobres abiertos antes, del más
 * nuevo al más viejo, sin contar los de una sola carta. Si no da ninguna, el sobre queda cerrado.
 */
export async function abrirSobre(ejecutor, { cuenta, id, sortear, ahora = Date.now() }) {
  const e = await conTablas(ejecutor);
  const leer = async () => (await e.execute("SELECT origen, abierto, cartas FROM tcg_sobre WHERE id = ? AND cuenta = ?", [id, cuenta])).rows[0];
  const sobre = await leer();
  if (!sobre || sobre.cartas === RETIRADO) {
    return null;
  }
  if (sobre.abierto === null) {
    const { rows } = await e.execute(
      `SELECT cartas FROM tcg_sobre WHERE cuenta = ? AND abierto IS NOT NULL AND origen != '${INICIAL}' AND cartas != '${RETIRADO}'
         AND origen NOT LIKE 'epica:%' AND origen NOT LIKE 'legendaria:%' ORDER BY abierto DESC, rowid DESC LIMIT 50`,
      [cuenta],
    );
    const cartas = await sortear({ clase: claseDeSobre(String(sobre.origen)), tengo: await coleccionDeCuenta(e, cuenta), ultimos: rows.map((r) => JSON.parse(String(r.cartas))) });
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
    `SELECT SUM(sobre) AS sobres, COUNT(DISTINCT cuenta) AS jugadores FROM (
       SELECT cuenta, origen != '${INICIAL}' AS sobre FROM tcg_sobre WHERE abierto IS NOT NULL AND EXISTS (SELECT 1 FROM json_each(cartas) WHERE value = ?)
       UNION ALL SELECT cuenta, 0 FROM tcg_taller WHERE carta = ? AND copias > 0
     ) WHERE cuenta != ?`,
    [carta, carta, cuenta],
  );
  return { sobres: Number(rows[0].sobres ?? 0), jugadores: Number(rows[0].jugadores) };
}

/** Los brillos que tiene. */
export async function brillosDe(ejecutor, cuenta) {
  const e = await conTablas(ejecutor);
  return Number((await e.execute("SELECT SUM(brillos) AS n FROM tcg_taller WHERE cuenta = ?", [cuenta])).rows[0].n ?? 0);
}

/**
 * Recicla (`copias` negativo, `brillos` positivo) o fabrica (al revés). `tenia` son las copias que veía quien lo pidió:
 * si ya no son esas, es un doble toque o un reintento y no se hace nada. Todo va en una sola escritura, así que ni dos
 * peticiones a la vez pueden gastar los mismos brillos. `false` si no se pudo.
 */
export async function moverEnTaller(ejecutor, { cuenta, carta, copias, brillos, tenia, ahora = Date.now() }) {
  const e = await conTablas(ejecutor);
  const r = await e.execute(
    `INSERT INTO tcg_taller (cuenta, carta, copias, brillos, fecha) SELECT ?, ?, ?, ?, ?
     WHERE (SELECT COALESCE(SUM(copias), 0) FROM ${MOVIMIENTOS} WHERE carta = ?) = ?
       AND (SELECT COALESCE(SUM(brillos), 0) FROM tcg_taller WHERE cuenta = ?) + ? >= 0`,
    [cuenta, carta, copias, brillos, ahora, cuenta, cuenta, cuenta, carta, tenia, cuenta, brillos],
  );
  return Number(r.rowsAffected) > 0;
}

/**
 * Gasta una copia que ya no cabe en un mazo: en mejorar la carta (`lunares` null; una sola vez) o a cambio de esos lunares.
 * `tenia`, como en `moverEnTaller`. `false` si no se pudo.
 * @param {any} ejecutor
 * @param {{ cuenta: string, carta: string, lunares: number | null, tenia: number, ahora?: number }} gasto
 */
export async function gastarExtra(ejecutor, { cuenta, carta, lunares, tenia, ahora = Date.now() }) {
  const e = await conTablas(ejecutor);
  const r = await e.execute(
    `INSERT OR IGNORE INTO tcg_extra (cuenta, carta, lunares, fecha) SELECT ?, ?, ?, ?
     WHERE (SELECT COALESCE(SUM(copias), 0) FROM ${MOVIMIENTOS} WHERE carta = ?) = ?`,
    [cuenta, carta, lunares, ahora, cuenta, cuenta, cuenta, carta, tenia],
  );
  return Number(r.rowsAffected) > 0;
}

/** Las claves de las cartas que mejoró. */
export async function mejoradasDe(ejecutor, cuenta) {
  const e = await conTablas(ejecutor);
  const { rows } = await e.execute("SELECT carta FROM tcg_extra WHERE cuenta = ? AND lunares IS NULL", [cuenta]);
  return rows.map((r) => String(r.carta));
}

/** Los lunares que le dieron sus copias extra. Solo pueden subir: por eso su saldo se puede leer aparte (`canjearLunares`). */
export async function lunaresPorExtras(ejecutor, cuenta) {
  const e = await conTablas(ejecutor);
  return Number((await e.execute("SELECT SUM(lunares) AS n FROM tcg_extra WHERE cuenta = ?", [cuenta])).rows[0].n ?? 0);
}

/** Cuántas cuentas tienen cada carta. Quien la fabricó también; reciclar nunca quita la última. */
export async function duenosDeCartas(ejecutor) {
  const e = await conTablas(ejecutor);
  const { rows } = await e.execute(
    `SELECT carta, COUNT(DISTINCT cuenta) AS duenos FROM (
       SELECT c.value AS carta, s.cuenta FROM tcg_sobre s, json_each(s.cartas) c WHERE s.abierto IS NOT NULL
       UNION ALL SELECT carta, cuenta FROM tcg_taller WHERE copias > 0
     ) GROUP BY carta`,
  );
  return rows.map((r) => ({ carta: String(r.carta), duenos: Number(r.duenos) }));
}

/** Cuántos sobres se abrieron cada hora desde ese momento: `{ hora, abiertos }`, con `hora` en ms. Por horas, para que quien pide decida qué es un día. */
export async function aperturasPorHora(ejecutor, desde) {
  const e = await conTablas(ejecutor);
  const { rows } = await e.execute(
    `SELECT abierto / ${HORA_MS} AS hora, COUNT(*) AS abiertos FROM tcg_sobre WHERE abierto >= ? AND origen != '${INICIAL}' AND cartas != '${RETIRADO}' GROUP BY hora`,
    [desde],
  );
  return rows.map((r) => ({ hora: Number(r.hora) * HORA_MS, abiertos: Number(r.abiertos) }));
}

/** Los que están ganados y sin abrir, entre todas las cuentas. */
export async function sobresPorAbrir(ejecutor) {
  const e = await conTablas(ejecutor);
  return Number((await e.execute("SELECT COUNT(*) AS n FROM tcg_sobre WHERE abierto IS NULL")).rows[0].n);
}
