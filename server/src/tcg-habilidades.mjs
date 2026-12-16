// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/**
 * Habilidades del TCG creadas en el mantenedor y su asignación a cartas de VTuber.
 *
 * Por qué una tabla propia y no el diario de cambios: no son ediciones del CATÁLOGO (la ficha no cambia),
 * son datos del juego. Viven en el MISMO ejecutor que `solicitud` (Turso en producción, `data/solicitudes.db`
 * sin él), igual que `rechazos.mjs`, y lo comparten el Express local y las rutas de Next.
 *
 * Tablas:
 *  - `tcg_habilidad`: `{ nombre, activador, requisito (JSON), efectos (JSON), texto_propio }`, validada con
 *    `validarHabilidad` (`shared/tcg-habilidades.mjs`): el motor ejecuta los efectos tal cual; `texto_propio`
 *    (opcional) solo cambia cómo se LEE el efecto en la carta.
 *  - `tcg_asignacion`: por slug de ficha, qué habilidades (ids en orden) y qué palabras clave lleva la
 *    carta. `null` en una columna = esa parte sale como siempre (generada por `cartas.ts`).
 *
 * Borrar una habilidad la QUITA de las cartas que la tenían (no deja ids colgando) y lo dice en la respuesta.
 */
import { validarAsignacion, validarHabilidad, esSlugDeFicha } from "../../shared/tcg-habilidades.mjs";

import { preparadorDeTablas } from "./db/tablas.mjs";

const DDL = `
  CREATE TABLE IF NOT EXISTS tcg_habilidad (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    nombre      TEXT NOT NULL,
    activador   TEXT NOT NULL,
    requisito   TEXT NOT NULL,
    efectos     TEXT NOT NULL,
    creado      TEXT NOT NULL,
    actualizado TEXT NOT NULL,
    autor       TEXT
  );
  CREATE TABLE IF NOT EXISTS tcg_asignacion (
    slug        TEXT PRIMARY KEY,
    habilidades TEXT,
    claves      TEXT,
    actualizado TEXT NOT NULL,
    autor       TEXT
  );
`;

const propias = preparadorDeTablas(DDL);
const columnasAnadidas = new WeakMap();
/** `CREATE TABLE IF NOT EXISTS` no añade columnas: una tabla anterior al texto propio la recibe aquí. */
async function conTablas(ejecutor) {
  const e = await propias(ejecutor);
  if (!columnasAnadidas.has(ejecutor)) {
    columnasAnadidas.set(
      ejecutor,
      Promise.resolve(e.execute("ALTER TABLE tcg_habilidad ADD COLUMN texto_propio TEXT")).catch((error) => {
        if (!/duplicate column name/i.test(String(error?.message ?? error))) {
          columnasAnadidas.delete(ejecutor);
          throw error;
        }
      }),
    );
  }
  await columnasAnadidas.get(ejecutor);
  return e;
}

/** Error con status HTTP y código, como `SolicitudError`. */
export class TcgError extends Error {
  constructor(code, status, detail, issues) {
    super(detail ?? code);
    this.code = code;
    this.status = status;
    this.detail = detail;
    this.issues = issues;
  }
}

const json = (texto, porDefecto) => {
  if (texto === null || texto === undefined) {
    return porDefecto;
  }
  try {
    return JSON.parse(String(texto));
  } catch {
    return porDefecto;
  }
};

const filaAHabilidad = (f) => ({
  id: Number(f.id),
  nombre: String(f.nombre),
  activador: String(f.activador),
  requisito: json(f.requisito, { tipo: "indie" }),
  efectos: json(f.efectos, []),
  ...(f.texto_propio ? { textoPropio: String(f.texto_propio) } : {}),
  actualizado: String(f.actualizado),
});

const filaAAsignacion = (f) => ({
  slug: String(f.slug),
  habilidades: json(f.habilidades, null),
  claves: json(f.claves, null),
  actualizado: String(f.actualizado),
});

/** Todo lo que necesita el mantenedor: habilidades y asignaciones. Dos consultas. */
export async function listarTcg(ejecutor) {
  const e = await conTablas(ejecutor);
  const { rows: hs } = await e.execute("SELECT * FROM tcg_habilidad ORDER BY nombre COLLATE NOCASE, id");
  const { rows: as } = await e.execute("SELECT * FROM tcg_asignacion ORDER BY slug");
  return { habilidades: hs.map(filaAHabilidad), asignaciones: as.map(filaAAsignacion) };
}

function exigirValida(resultado) {
  if (!resultado.ok) {
    throw new TcgError("payload_invalido", 400, resultado.errores.map((x) => x.mensaje).join(" "), resultado.errores);
  }
}

async function leerHabilidad(e, id) {
  const { rows } = await e.execute("SELECT * FROM tcg_habilidad WHERE id = ?", [id]);
  if (!rows[0]) {
    throw new TcgError("no_encontrado", 404, "Esa habilidad ya no existe.");
  }
  return filaAHabilidad(rows[0]);
}

const idValido = (id) => {
  const n = Number(id);
  if (!Number.isInteger(n) || n < 1) {
    throw new TcgError("no_encontrado", 404, "Esa habilidad no existe.");
  }
  return n;
};

export async function crearHabilidad(ejecutor, cuerpo, autor = null, ahora = new Date()) {
  const r = validarHabilidad(cuerpo);
  exigirValida(r);
  const e = await conTablas(ejecutor);
  const h = r.habilidad;
  const marca = ahora.toISOString();
  const res = await e.execute(
    `INSERT INTO tcg_habilidad (nombre, activador, requisito, efectos, texto_propio, creado, actualizado, autor)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [h.nombre, h.activador, JSON.stringify(h.requisito), JSON.stringify(h.efectos), h.textoPropio ?? null, marca, marca, autor],
  );
  return leerHabilidad(e, Number(res.lastInsertRowid));
}

export async function editarHabilidad(ejecutor, id, cuerpo, autor = null, ahora = new Date()) {
  const n = idValido(id);
  const r = validarHabilidad(cuerpo);
  exigirValida(r);
  const e = await conTablas(ejecutor);
  const h = r.habilidad;
  const res = await e.execute(
    `UPDATE tcg_habilidad SET nombre = ?, activador = ?, requisito = ?, efectos = ?, texto_propio = ?, actualizado = ?,
     autor = ? WHERE id = ?`,
    [h.nombre, h.activador, JSON.stringify(h.requisito), JSON.stringify(h.efectos), h.textoPropio ?? null, ahora.toISOString(), autor, n],
  );
  if (!Number(res.rowsAffected)) {
    throw new TcgError("no_encontrado", 404, "Esa habilidad ya no existe.");
  }
  return leerHabilidad(e, n);
}

/** Borra la habilidad y la quita de las cartas que la llevaban. Devuelve los slugs afectados. */
export async function eliminarHabilidad(ejecutor, id, ahora = new Date()) {
  const n = idValido(id);
  const e = await conTablas(ejecutor);
  const res = await e.execute("DELETE FROM tcg_habilidad WHERE id = ?", [n]);
  if (!Number(res.rowsAffected)) {
    throw new TcgError("no_encontrado", 404, "Esa habilidad ya no existe.");
  }
  const { rows } = await e.execute("SELECT slug, habilidades FROM tcg_asignacion WHERE habilidades IS NOT NULL");
  const afectadas = [];
  for (const fila of rows) {
    const ids = json(fila.habilidades, null);
    if (Array.isArray(ids) && ids.includes(n)) {
      afectadas.push(String(fila.slug));
      await e.execute("UPDATE tcg_asignacion SET habilidades = ?, actualizado = ? WHERE slug = ?", [
        JSON.stringify(ids.filter((x) => x !== n)),
        ahora.toISOString(),
        fila.slug,
      ]);
    }
  }
  return { id: n, cartasAfectadas: afectadas };
}

/**
 * Fija lo que lleva la carta de un VTuber. Con `habilidades` y `claves` en `null` la asignación sobra
 * (la carta vuelve a ser la generada) y se borra la fila.
 */
export async function asignarACarta(ejecutor, slug, cuerpo, autor = null, ahora = new Date()) {
  if (!esSlugDeFicha(slug)) {
    throw new TcgError("no_encontrado", 404, "Ficha no válida.");
  }
  const r = validarAsignacion(cuerpo);
  exigirValida(r);
  const e = await conTablas(ejecutor);
  const { habilidades, claves } = r.asignacion;
  if (habilidades?.length) {
    const marcas = habilidades.map(() => "?").join(",");
    const { rows } = await e.execute(`SELECT id FROM tcg_habilidad WHERE id IN (${marcas})`, habilidades);
    if (rows.length !== habilidades.length) {
      throw new TcgError("payload_invalido", 400, "Alguna de esas habilidades ya no existe.");
    }
  }
  if (habilidades === null && claves === null) {
    await e.execute("DELETE FROM tcg_asignacion WHERE slug = ?", [slug]);
    return null;
  }
  await e.execute(
    `INSERT INTO tcg_asignacion (slug, habilidades, claves, actualizado, autor) VALUES (?, ?, ?, ?, ?)
     ON CONFLICT (slug) DO UPDATE SET habilidades = excluded.habilidades, claves = excluded.claves,
       actualizado = excluded.actualizado, autor = excluded.autor`,
    [
      slug,
      habilidades === null ? null : JSON.stringify(habilidades),
      claves === null ? null : JSON.stringify(claves),
      ahora.toISOString(),
      autor,
    ],
  );
  const { rows } = await e.execute("SELECT * FROM tcg_asignacion WHERE slug = ?", [slug]);
  return filaAAsignacion(rows[0]);
}

/**
 * Lo que el JUEGO necesita de una página de fichas: por slug, las habilidades ya resueltas (objetos
 * completos, en orden) y las palabras clave. DOS consultas para toda la página, nunca una por carta.
 * Los datos guardados se revalidan: una fila corrupta se ignora en vez de romper la partida.
 * @returns {Promise<Map<string, { habilidades: object[] | null, claves: { id: string, n?: number }[] | null }>>}
 */
export async function asignacionesParaJuego(ejecutor, slugs) {
  const unicos = [...new Set(slugs)].filter(esSlugDeFicha);
  const salida = new Map();
  if (!unicos.length) {
    return salida;
  }
  const e = await conTablas(ejecutor);
  const marcas = unicos.map(() => "?").join(",");
  const { rows: as } = await e.execute(`SELECT * FROM tcg_asignacion WHERE slug IN (${marcas})`, unicos);
  if (!as.length) {
    return salida;
  }
  const { rows: hs } = await e.execute("SELECT * FROM tcg_habilidad");
  const porId = new Map();
  for (const f of hs) {
    const h = filaAHabilidad(f);
    const v = validarHabilidad(h);
    if (v.ok) {
      porId.set(h.id, v.habilidad);
    }
  }
  for (const f of as) {
    const a = filaAAsignacion(f);
    const v = validarAsignacion(a);
    if (!v.ok) {
      continue;
    }
    salida.set(a.slug, {
      habilidades: v.asignacion.habilidades?.map((id) => porId.get(id)).filter(Boolean) ?? null,
      claves: v.asignacion.claves,
    });
  }
  return salida;
}
