// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/**
 * Eventos de la semana y misiones diarias puestos desde el mantenedor. Sin nada guardado, el juego usa los suyos
 * (`lib/tcg/misiones.ts`).
 *
 * Nadie ve moverse una meta a la mitad: el evento se cambia hasta el domingo anterior y la lista de misiones empieza a
 * valer al día siguiente. Por eso `tcg_misiones` guarda una lista por fecha de inicio y no una sola. JS puro sobre un
 * EJECUTOR `{ execute, exec }`.
 */
import { diaDe, esDia, lunesDe, sumarDias } from "../../shared/tcg-dias.mjs";
import { validarEvento, validarMisiones } from "../../shared/tcg-metas.mjs";

import { preparadorDeTablas } from "./db/tablas.mjs";
import { TcgError } from "./tcg-habilidades.mjs";

const DDL = `
  CREATE TABLE IF NOT EXISTS tcg_evento (
    semana   TEXT PRIMARY KEY,
    nombre   TEXT NOT NULL,
    metrica  TEXT NOT NULL,
    meta     INTEGER NOT NULL,
    sobres   INTEGER NOT NULL,
    autor    TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS tcg_misiones (
    desde  TEXT PRIMARY KEY,
    lista  TEXT NOT NULL,
    autor  TEXT NOT NULL
  );
`;
/** Hasta cuándo se puede preparar un evento. */
const SEMANAS_POR_DELANTE = 26;

const conTablas = preparadorDeTablas(DDL);
const filaDeEvento = (r) => ({ semana: String(r.semana), nombre: String(r.nombre), metrica: String(r.metrica), meta: Number(r.meta), sobres: Number(r.sobres) });

/** Lo que vale ese día, `null` en lo que nadie cambió: `{ evento, misiones }`. */
export async function metasDelDia(ejecutor, dia) {
  const e = await conTablas(ejecutor);
  const evento = await e.execute("SELECT * FROM tcg_evento WHERE semana = ?", [lunesDe(dia)]);
  const misiones = await e.execute("SELECT lista FROM tcg_misiones WHERE desde <= ? ORDER BY desde DESC LIMIT 1", [dia]);
  return {
    evento: evento.rows[0] ? filaDeEvento(evento.rows[0]) : null,
    misiones: misiones.rows[0] ? JSON.parse(String(misiones.rows[0].lista)) : null,
  };
}

/** Lo que ve el mantenedor: los eventos preparados desde esta semana y la lista de misiones de hoy y de mañana. */
export async function metasParaAdmin(ejecutor, { ahora = Date.now() } = {}) {
  const e = await conTablas(ejecutor);
  const hoy = diaDe(ahora);
  const { rows } = await e.execute("SELECT * FROM tcg_evento WHERE semana >= ? ORDER BY semana", [lunesDe(hoy)]);
  return {
    hoy,
    eventos: rows.map(filaDeEvento),
    misionesHoy: (await metasDelDia(e, hoy)).misiones,
    misiones: (await metasDelDia(e, sumarDias(hoy, 1))).misiones,
  };
}

/** El lunes de una semana que todavía no empieza. */
function semanaFutura(semana, ahora) {
  const esta = lunesDe(diaDe(ahora));
  if (!esDia(semana) || lunesDe(semana) !== semana) {
    throw new TcgError("semana_invalida", 400, "La semana se indica con su lunes.");
  }
  if (semana <= esta) {
    throw new TcgError("semana_empezada", 409, "Esa semana ya empezó: su evento no se puede cambiar.");
  }
  if (semana > sumarDias(esta, SEMANAS_POR_DELANTE * 7)) {
    throw new TcgError("semana_invalida", 400, `Solo se preparan las próximas ${SEMANAS_POR_DELANTE} semanas.`);
  }
  return semana;
}

export async function ponerEvento(ejecutor, semana, cuerpo, autor, { ahora = Date.now() } = {}) {
  semanaFutura(semana, ahora);
  const r = validarEvento(cuerpo);
  if ("problema" in r) {
    throw new TcgError("evento_invalido", 400, r.problema);
  }
  const { nombre, metrica, meta, sobres } = r.evento;
  const e = await conTablas(ejecutor);
  await e.execute("INSERT OR REPLACE INTO tcg_evento (semana, nombre, metrica, meta, sobres, autor) VALUES (?, ?, ?, ?, ?, ?)", [semana, nombre, metrica, meta, sobres, autor]);
  return metasParaAdmin(e, { ahora });
}

/** Esa semana vuelve al evento que le toque por turno. */
export async function quitarEvento(ejecutor, semana, { ahora = Date.now() } = {}) {
  semanaFutura(semana, ahora);
  const e = await conTablas(ejecutor);
  await e.execute("DELETE FROM tcg_evento WHERE semana = ?", [semana]);
  return metasParaAdmin(e, { ahora });
}

export async function ponerMisiones(ejecutor, cuerpo, autor, { ahora = Date.now() } = {}) {
  const r = validarMisiones(cuerpo?.misiones);
  if ("problema" in r) {
    throw new TcgError("misiones_invalidas", 400, r.problema);
  }
  const e = await conTablas(ejecutor);
  await e.execute("INSERT OR REPLACE INTO tcg_misiones (desde, lista, autor) VALUES (?, ?, ?)", [sumarDias(diaDe(ahora), 1), JSON.stringify(r.misiones), autor]);
  return metasParaAdmin(e, { ahora });
}
