// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/**
 * La COPA de cada sábado: quién se apuntó y con qué mazo, y el cuadro como va. JS puro sobre un EJECUTOR `{ execute, exec }`.
 * El cuadro se guarda entero (JSON): un despliegue a media copa reinicia el proceso y tiene que seguir donde iba.
 */
import { preparadorDeTablas } from "./db/tablas.mjs";

const DDL = `
  CREATE TABLE IF NOT EXISTS tcg_copa (
    id      TEXT PRIMARY KEY,
    cuadro  TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS tcg_copa_jugador (
    copa    TEXT NOT NULL,
    cuenta  TEXT NOT NULL,
    nombre  TEXT NOT NULL,
    slug    TEXT NOT NULL,
    mazo    TEXT NOT NULL,
    entro   INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (copa, cuenta)
  );
`;

const conTablas = preparadorDeTablas(DDL);

/** Se apunta, o cambia el mazo si ya estaba. */
export async function apuntarACopa(ejecutor, { copa, cuenta, nombre, slug, mazo }) {
  const e = await conTablas(ejecutor);
  await e.execute(
    `INSERT INTO tcg_copa_jugador (copa, cuenta, nombre, slug, mazo) VALUES (?, ?, ?, ?, ?)
     ON CONFLICT (copa, cuenta) DO UPDATE SET nombre = excluded.nombre, slug = excluded.slug, mazo = excluded.mazo`,
    [copa, cuenta, nombre, slug, mazo],
  );
}

export async function borrarDeCopa(ejecutor, { copa, cuenta }) {
  const e = await conTablas(ejecutor);
  await e.execute("DELETE FROM tcg_copa_jugador WHERE copa = ? AND cuenta = ?", [copa, cuenta]);
}

/** Los apuntados, por orden de llegada. `entro`: abrió al menos un duelo suyo. */
export async function apuntadosDe(ejecutor, copa) {
  const e = await conTablas(ejecutor);
  const { rows } = await e.execute("SELECT cuenta, nombre, slug, mazo, entro FROM tcg_copa_jugador WHERE copa = ? ORDER BY rowid", [copa]);
  return rows.map((r) => ({ cuenta: String(r.cuenta), nombre: String(r.nombre), slug: String(r.slug), mazo: String(r.mazo), entro: Boolean(Number(r.entro)) }));
}

export async function anotarEntrada(ejecutor, { copa, cuenta }) {
  const e = await conTablas(ejecutor);
  await e.execute("UPDATE tcg_copa_jugador SET entro = 1 WHERE copa = ? AND cuenta = ?", [copa, cuenta]);
}

export async function leerCuadro(ejecutor, copa) {
  const e = await conTablas(ejecutor);
  const { rows } = await e.execute("SELECT cuadro FROM tcg_copa WHERE id = ?", [copa]);
  return rows.length ? JSON.parse(String(rows[0].cuadro)) : null;
}

export async function guardarCuadro(ejecutor, copa, cuadro) {
  const e = await conTablas(ejecutor);
  await e.execute("INSERT OR REPLACE INTO tcg_copa (id, cuadro) VALUES (?, ?)", [copa, JSON.stringify(cuadro)]);
}
