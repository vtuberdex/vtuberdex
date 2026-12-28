// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/**
 * Qué VTuber eligió el mantenedor como carta destacada de cada semana (`semana` = su lunes). Las que nadie elige las
 * sortea el juego (`lib/tcg/destacada.ts`). JS puro sobre un EJECUTOR `{ execute, exec }`.
 */
import { diaDe, esDia, lunesDe, sumarDias } from "../../shared/tcg-dias.mjs";

import { preparadorDeTablas } from "./db/tablas.mjs";
import { TcgError } from "./tcg-habilidades.mjs";

const DDL = `
  CREATE TABLE IF NOT EXISTS tcg_destacada (
    semana  TEXT PRIMARY KEY,
    vtuber  INTEGER NOT NULL,
    autor   TEXT NOT NULL
  );
`;
const SEMANAS_POR_DELANTE = 26;

const conTablas = preparadorDeTablas(DDL);

/** El id de la ficha elegida para esa semana, o `null`. */
export async function destacadaElegida(ejecutor, semana) {
  const e = await conTablas(ejecutor);
  const { rows } = await e.execute("SELECT vtuber FROM tcg_destacada WHERE semana = ?", [semana]);
  return rows.length ? Number(rows[0].vtuber) : null;
}

/** Lo elegido desde esta semana. `db` es el catálogo, para los nombres. */
export async function destacadasParaAdmin(ejecutor, db, { ahora = Date.now() } = {}) {
  const e = await conTablas(ejecutor);
  const hoy = diaDe(ahora);
  const { rows } = await e.execute("SELECT semana, vtuber FROM tcg_destacada WHERE semana >= ? ORDER BY semana", [lunesDe(hoy)]);
  const ficha = db.prepare("SELECT slug, name FROM vtuber WHERE id = ?");
  return {
    hoy,
    destacadas: rows.flatMap((r) => {
      const f = ficha.get(Number(r.vtuber));
      return f ? [{ semana: String(r.semana), slug: String(f.slug), nombre: String(f.name) }] : [];
    }),
  };
}

/** `slug: null` = que salga al azar. También la semana en curso: solo cambia qué sale en los próximos sobres. */
export async function ponerDestacada(ejecutor, db, semana, cuerpo, autor, { ahora = Date.now() } = {}) {
  const esta = lunesDe(diaDe(ahora));
  if (!esDia(semana) || lunesDe(semana) !== semana || semana < esta || semana > sumarDias(esta, SEMANAS_POR_DELANTE * 7)) {
    throw new TcgError("semana_invalida", 400, `Se elige para esta semana o las próximas ${SEMANAS_POR_DELANTE}, con su lunes.`);
  }
  const e = await conTablas(ejecutor);
  if (cuerpo?.slug) {
    const ficha = db.prepare("SELECT id FROM vtuber WHERE slug = ?").get(String(cuerpo.slug));
    if (!ficha) {
      throw new TcgError("ficha_no_encontrada", 404, "Ese VTuber ya no está en el catálogo.");
    }
    await e.execute("INSERT OR REPLACE INTO tcg_destacada (semana, vtuber, autor) VALUES (?, ?, ?)", [semana, Number(ficha.id), autor]);
  } else {
    await e.execute("DELETE FROM tcg_destacada WHERE semana = ?", [semana]);
  }
  return destacadasParaAdmin(e, db, { ahora });
}
