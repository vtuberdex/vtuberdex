// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/**
 * PARTIDAS del Duelo Aleatorio terminadas, una fila por cuenta que jugó. Es el único registro: las misiones, la
 * racha, el perfil y la maestría de cada carta se calculan de aquí (`lib/tcg/misiones.ts`), sin contadores aparte.
 *
 * `dia` es el de Chile y lo pone quien anota. `cartas` son las claves `v:<id de ficha>` de los VTubers que bajó a la
 * mesa, como en `tcg_sobre`. JS puro sobre un EJECUTOR `{ execute, exec }`.
 */
import { preparadorDeTablas } from "./db/tablas.mjs";

const DDL = `
  CREATE TABLE IF NOT EXISTS tcg_partida (
    duelo     TEXT NOT NULL,
    cuenta    TEXT NOT NULL,
    dia       TEXT NOT NULL,
    fin       INTEGER NOT NULL,
    resultado TEXT NOT NULL,
    ia        INTEGER NOT NULL,
    turnos    INTEGER NOT NULL,
    conteo    TEXT NOT NULL,
    cartas    TEXT NOT NULL,
    PRIMARY KEY (duelo, cuenta)
  );
  CREATE INDEX IF NOT EXISTS idx_tcg_partida_cuenta ON tcg_partida (cuenta, dia);
  CREATE INDEX IF NOT EXISTS idx_tcg_partida_dia ON tcg_partida (dia);
`;

const conTablas = preparadorDeTablas(DDL);

/** Anota una partida. Repetirla no la cuenta dos veces. */
export async function anotarPartida(ejecutor, { duelo, cuenta, dia, resultado, ia, turnos, conteo, cartas, ahora = Date.now() }) {
  const e = await conTablas(ejecutor);
  await e.execute(
    "INSERT OR IGNORE INTO tcg_partida (duelo, cuenta, dia, fin, resultado, ia, turnos, conteo, cartas) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
    [duelo, cuenta, dia, ahora, resultado, Number(ia), turnos, JSON.stringify(conteo), JSON.stringify(cartas)],
  );
}

/** Las partidas de la cuenta desde ese día (incluido). */
export async function partidasDesde(ejecutor, cuenta, dia) {
  const e = await conTablas(ejecutor);
  const { rows } = await e.execute("SELECT dia, resultado, conteo FROM tcg_partida WHERE cuenta = ? AND dia >= ?", [cuenta, dia]);
  return rows.map((r) => ({ dia: String(r.dia), resultado: String(r.resultado), conteo: JSON.parse(String(r.conteo)) }));
}

/** Los días en que jugó, del más nuevo al más viejo. */
export async function diasJugados(ejecutor, cuenta) {
  const e = await conTablas(ejecutor);
  const { rows } = await e.execute("SELECT DISTINCT dia FROM tcg_partida WHERE cuenta = ? ORDER BY dia DESC LIMIT 400", [cuenta]);
  return rows.map((r) => String(r.dia));
}

/** Cómo acabaron todas sus partidas, de la más nueva a la más vieja. */
export async function resultadosDe(ejecutor, cuenta) {
  const e = await conTablas(ejecutor);
  const { rows } = await e.execute("SELECT resultado FROM tcg_partida WHERE cuenta = ? ORDER BY fin DESC, rowid DESC", [cuenta]);
  return rows.map((r) => String(r.resultado));
}

/** Partidas y victorias con cada VTuber que bajó a la mesa: `{ carta, partidas, victorias }`. */
export async function cartasJugadas(ejecutor, cuenta) {
  const e = await conTablas(ejecutor);
  const { rows } = await e.execute(
    `SELECT c.value AS carta, COUNT(*) AS partidas, SUM(p.resultado = 'victoria') AS victorias
     FROM tcg_partida p, json_each(p.cartas) c WHERE p.cuenta = ? GROUP BY c.value`,
    [cuenta],
  );
  return rows.map((r) => ({ carta: String(r.carta), partidas: Number(r.partidas), victorias: Number(r.victorias) }));
}

/** Partidas y victorias de los DEMÁS con esa carta en la mesa. */
export async function usoAjeno(ejecutor, { carta, cuenta }) {
  const e = await conTablas(ejecutor);
  const { rows } = await e.execute(
    `SELECT COUNT(*) AS partidas, SUM(resultado = 'victoria') AS victorias FROM tcg_partida
     WHERE cuenta != ? AND EXISTS (SELECT 1 FROM json_each(cartas) WHERE value = ?)`,
    [cuenta, carta],
  );
  return { partidas: Number(rows[0].partidas), victorias: Number(rows[0].victorias ?? 0) };
}

const POR_DIA = `cuenta, dia, SUM(resultado = 'victoria' AND ia = 0) AS persona, SUM(resultado = 'victoria' AND ia = 1) AS ia,
  SUM(resultado = 'victoria' AND ia = 2) AS facil, SUM(resultado = 'victoria' AND ia = 3) AS dificil,
  SUM(resultado = 'empate') AS empates, SUM(resultado = 'derrota') AS derrotas`;
const filaPorDia = (r) => ({
  cuenta: String(r.cuenta),
  dia: String(r.dia),
  persona: Number(r.persona),
  ia: Number(r.ia),
  facil: Number(r.facil),
  dificil: Number(r.dificil),
  empates: Number(r.empates),
  derrotas: Number(r.derrotas),
});

/** Lo que hizo cada cuenta cada día de un mes (`AAAA-MM`), para la clasificación. */
export async function mesPorDias(ejecutor, mes) {
  const e = await conTablas(ejecutor);
  const { rows } = await e.execute(`SELECT ${POR_DIA} FROM tcg_partida WHERE dia >= ? AND dia <= ? GROUP BY cuenta, dia`, [`${mes}-01`, `${mes}-31`]);
  return rows.map(filaPorDia);
}

/** Lo que hizo una cuenta cada día que jugó. */
export async function historiaPorDias(ejecutor, cuenta) {
  const e = await conTablas(ejecutor);
  const { rows } = await e.execute(`SELECT ${POR_DIA} FROM tcg_partida WHERE cuenta = ? GROUP BY dia ORDER BY dia`, [cuenta]);
  return rows.map(filaPorDia);
}
