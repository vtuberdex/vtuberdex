// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/**
 * ADORNOS de una cuenta del juego: los logros que consiguió y lo que lleva puesto (título, marco, reverso y tablero).
 *
 * Los logros se calculan (`lib/tcg/logros.ts`), pero se anota cuándo se consiguió cada uno: así se celebra una vez y no
 * se pierde si la cuenta baja, por ejemplo al reciclar cartas. JS puro sobre un EJECUTOR `{ execute, exec }`.
 *
 * El título es un logro y el marco una facción, o los dos un cosmético de la tienda (`shared/tcg-cosmeticos.mjs`); el
 * reverso y el tablero siempre son de la tienda.
 */
import { TIPOS_DE_COSMETICO } from "../../shared/tcg-cosmeticos.mjs";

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

const conTablas = preparadorDeTablas(DDL, ["ALTER TABLE tcg_adorno ADD COLUMN reverso TEXT", "ALTER TABLE tcg_adorno ADD COLUMN tablero TEXT"]);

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

const texto = (valor) => (valor == null ? null : String(valor));

/** Los ids de lo que lleva puesto, `{ titulo, marco, reverso, tablero }`; `null` = nada. */
export async function adornoDe(ejecutor, cuenta) {
  const e = await conTablas(ejecutor);
  const r = (await e.execute("SELECT * FROM tcg_adorno WHERE cuenta = ?", [cuenta])).rows[0];
  return Object.fromEntries(TIPOS_DE_COSMETICO.map((t) => [t, texto(r?.[t])]));
}

/** El título y el marco de todas las cuentas que llevan alguno, para la clasificación. */
export async function adornos(ejecutor) {
  const e = await conTablas(ejecutor);
  const { rows } = await e.execute("SELECT cuenta, titulo, marco FROM tcg_adorno WHERE titulo IS NOT NULL OR marco IS NOT NULL");
  return new Map(rows.map((r) => [String(r.cuenta), { titulo: texto(r.titulo), marco: texto(r.marco) }]));
}

/** Se pone o se quita (`null`) cada adorno que se nombra; los demás quedan como estaban. Que sea suyo lo comprueba quien llama. */
export async function ponerAdorno(ejecutor, { cuenta, ...cambio }) {
  const e = await conTablas(ejecutor);
  for (const tipo of TIPOS_DE_COSMETICO.filter((t) => t in cambio)) {
    await e.execute(`INSERT INTO tcg_adorno (cuenta, ${tipo}) VALUES (?, ?) ON CONFLICT (cuenta) DO UPDATE SET ${tipo} = excluded.${tipo}`, [cuenta, cambio[tipo]]);
  }
}

/** Le quita lo que lleva puesto de la tienda; lo que ganó jugando se queda, también si se lo está poniendo ahora mismo. */
export async function quitarCosmeticos(ejecutor, cuenta) {
  const e = await conTablas(ejecutor);
  await e.execute(`UPDATE tcg_adorno SET ${TIPOS_DE_COSMETICO.map((t) => `${t} = CASE WHEN ${t} LIKE '${t}:%' THEN NULL ELSE ${t} END`).join(", ")} WHERE cuenta = ?`, [cuenta]);
}
