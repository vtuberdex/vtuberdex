// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/**
 * Códigos canjeables: un VTuber los dice en directo y quien los escribe en el juego recibe sobres. Se crean y se anulan
 * en el mantenedor, con cupo de personas y hora de cierre.
 *
 * El cupo, la caducidad y el tope diario de la cuenta se comprueban en la misma escritura que apunta el canje: cien
 * personas a la vez (lo normal en un directo) no pasan del cupo. JS puro sobre un EJECUTOR `{ execute, exec }`.
 */
import crypto from "node:crypto";

import { CANJES_POR_DIA, limpiarCodigo, nuevoCodigo, validarCodigo } from "../../shared/tcg-codigos.mjs";

import { preparadorDeTablas } from "./db/tablas.mjs";
import { TcgError } from "./tcg-habilidades.mjs";
import { darSobre, origenesPorDar } from "./tcg-sobres.mjs";

const DDL = `
  CREATE TABLE IF NOT EXISTS tcg_codigo (
    codigo    TEXT PRIMARY KEY,
    vtuber    INTEGER,
    nombre    TEXT NOT NULL,
    sobres    INTEGER NOT NULL,
    personas  INTEGER NOT NULL,
    creado    INTEGER NOT NULL,
    vence     INTEGER NOT NULL,
    autor     TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS tcg_canje (
    codigo  TEXT NOT NULL,
    cuenta  TEXT NOT NULL,
    fecha   INTEGER NOT NULL,
    PRIMARY KEY (codigo, cuenta)
  );
  CREATE INDEX IF NOT EXISTS idx_tcg_canje_cuenta ON tcg_canje (cuenta, fecha);
`;
const HORA_MS = 60 * 60 * 1000;
const EN_LA_LISTA = 50;

const conTablas = preparadorDeTablas(DDL);

/** Los últimos códigos, del más nuevo al más viejo, con cuántos los canjearon. */
export async function listarCodigos(ejecutor) {
  const e = await conTablas(ejecutor);
  const { rows } = await e.execute(
    `SELECT c.*, (SELECT COUNT(*) FROM tcg_canje j WHERE j.codigo = c.codigo) AS canjes FROM tcg_codigo c ORDER BY creado DESC, rowid DESC LIMIT ${EN_LA_LISTA}`,
  );
  return {
    codigos: rows.map((r) => ({
      codigo: String(r.codigo),
      nombre: String(r.nombre),
      sobres: Number(r.sobres),
      personas: Number(r.personas),
      canjes: Number(r.canjes),
      creado: Number(r.creado),
      vence: Number(r.vence),
    })),
  };
}

/** `{ slug?, sobres, personas, horas }`. Sin `slug`, regala el VTuberDex. `db` es el catálogo. */
export async function crearCodigo(ejecutor, db, cuerpo, autor, { ahora = Date.now() } = {}) {
  const r = validarCodigo(cuerpo);
  if ("problema" in r) {
    throw new TcgError("codigo_invalido", 400, r.problema);
  }
  const ficha = cuerpo.slug ? db.prepare("SELECT id, name FROM vtuber WHERE slug = ?").get(String(cuerpo.slug)) : null;
  if (cuerpo.slug && !ficha) {
    throw new TcgError("ficha_no_encontrada", 404, "Ese VTuber ya no está en el catálogo.");
  }
  const e = await conTablas(ejecutor);
  const nombre = ficha ? String(ficha.name) : "VTuberDex";
  const codigo = nuevoCodigo(nombre, (n) => crypto.randomInt(n));
  await e.execute("INSERT INTO tcg_codigo (codigo, vtuber, nombre, sobres, personas, creado, vence, autor) VALUES (?, ?, ?, ?, ?, ?, ?, ?)", [
    codigo,
    ficha ? Number(ficha.id) : null,
    nombre,
    r.sobres,
    r.personas,
    ahora,
    ahora + r.horas * HORA_MS,
    autor,
  ]);
  return { ...(await listarCodigos(e)), nuevo: codigo };
}

/** Deja de valer ya. Quien lo canjeó se queda con lo suyo. */
export async function cerrarCodigo(ejecutor, codigo, { ahora = Date.now() } = {}) {
  const e = await conTablas(ejecutor);
  await e.execute("UPDATE tcg_codigo SET vence = MIN(vence, ?) WHERE codigo = ?", [ahora, limpiarCodigo(codigo)]);
  return listarCodigos(e);
}

/**
 * Canjea. `{ problema }` con `no_existe`, `vencido`, `agotado`, `repetido` o `muchos_hoy`, o `{ sobres, vtuber, nombre }`.
 * Si un corte dejó el canje apuntado sin todos sus sobres, repetirlo entrega los que faltaban.
 */
export async function canjearCodigo(ejecutor, { cuenta, codigo, ahora = Date.now() }) {
  const e = await conTablas(ejecutor);
  const c = (await e.execute("SELECT * FROM tcg_codigo WHERE codigo = ?", [limpiarCodigo(codigo)])).rows[0];
  if (!c) {
    return { problema: "no_existe" };
  }
  const id = String(c.codigo);
  const r = await e.execute(
    `INSERT OR IGNORE INTO tcg_canje (codigo, cuenta, fecha) SELECT ?, ?, ?
     WHERE (SELECT vence FROM tcg_codigo WHERE codigo = ?) > ?
       AND (SELECT COUNT(*) FROM tcg_canje WHERE codigo = ?) < ?
       AND (SELECT COUNT(*) FROM tcg_canje WHERE cuenta = ? AND fecha > ?) < ?`,
    [id, cuenta, ahora, id, ahora, id, Number(c.personas), cuenta, ahora - 24 * HORA_MS, CANJES_POR_DIA],
  );
  const nuevo = Number(r.rowsAffected) > 0;
  if (!nuevo && !(await e.execute("SELECT 1 FROM tcg_canje WHERE codigo = ? AND cuenta = ?", [id, cuenta])).rows.length) {
    const canjes = Number((await e.execute("SELECT COUNT(*) AS n FROM tcg_canje WHERE codigo = ?", [id])).rows[0].n);
    return { problema: Number(c.vence) <= ahora ? "vencido" : canjes >= Number(c.personas) ? "agotado" : "muchos_hoy" };
  }
  const origenes = Array.from({ length: Number(c.sobres) }, (_, i) => `codigo:${id}:${i + 1}`);
  const faltan = await origenesPorDar(e, cuenta, origenes);
  for (const origen of faltan) {
    await darSobre(e, { cuenta, origen, tope: Number.MAX_SAFE_INTEGER, ahora });
  }
  return faltan.length ? { sobres: faltan.length, vtuber: c.vtuber === null ? null : Number(c.vtuber), nombre: String(c.nombre) } : { problema: "repetido" };
}
