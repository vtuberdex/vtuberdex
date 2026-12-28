// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/**
 * Acceso a SQLite y utilidades de esquema.
 *
 * Se usa `node:sqlite` (incluido en Node 22+) para que el contenedor de datos
 * sea un único archivo, sin dependencias nativas que compilar.
 */
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";

import { consolidarFacciones } from "./../mutations.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));

export const SCHEMA_PATH = path.join(HERE, "schema.sql");
export const DEFAULT_DB_PATH = process.env.VTUBERDEX_DB
  ? path.resolve(process.env.VTUBERDEX_DB)
  : path.resolve(HERE, "..", "..", "..", "data", "vtuberdex.db");

/**
 * Migraciones incrementales.
 *
 * El esquema usa `CREATE TABLE IF NOT EXISTS`, así que una columna nueva NO se
 * añade a una base ya existente. Cada migración se aplica una sola vez y queda
 * registrada en `meta` para que abrir la base sea idempotente.
 */
const MIGRATIONS = [
  {
    /** Origen del grado premium (premium8 / misiones / donacion). Las cartas que ya existían vienen de donaciones. */
    id: "2026-11-premium-origin",
    sql: `ALTER TABLE premium ADD COLUMN origin TEXT NOT NULL DEFAULT 'donacion';`,
  },
  {
    /**
     * Encuadre del dibujo (Ritcher Code vía mad, 2026-12-18): `{x, y, zoom}` en JSON para alinear el
     * personaje dentro de la carta sin volver a recortar la imagen. `NULL` = como siempre.
     */
    id: "2026-12-encuadre-del-dibujo",
    sql: `ALTER TABLE vtuber ADD COLUMN art_frame TEXT;`,
  },
  {
    /**
     * Quién hizo la ilustración (mad, 2026-12-27): el id de otra ficha de la dex o, si no tiene ficha, su
     * nombre en texto libre. Por id y no por nombre: el crédito sigue a la ficha si cambia de nombre o de URL.
     */
    id: "2026-12-ilustrador",
    sql: `ALTER TABLE vtuber ADD COLUMN illustrator_id INTEGER REFERENCES vtuber (id) ON DELETE SET NULL;
          ALTER TABLE vtuber ADD COLUMN illustrator_name TEXT;`,
  },
  {
    id: "2026-09-add-card-text",
    sql: `ALTER TABLE vtuber ADD COLUMN card_text TEXT;
          ALTER TABLE vtuber ADD COLUMN card_text_confidence INTEGER;`,
  },
  {
    /**
     * Da cabida al asset `character`: la figura recortada y normalizada al
     * lienzo de la carta (720x1008). Antes las vistas dibujaban al VTuber con
     * `avatar`, que llega con proporción arbitraria (hay avatares de 1.76 y de
     * 0.42), y al meterlos en un marco de carta salían deformados.
     *
     * SQLite no deja modificar un CHECK con ALTER TABLE, así que la tabla se
     * reconstruye: se copia a una tabla nueva con el CHECK ampliado y se
     * renombra. Los índices y la FK se recrean con ella.
     */
    id: "2026-09-asset-character-kind",
    sql: `DROP VIEW IF EXISTS v_vtuber_card;
          CREATE TABLE asset_new (
            id         INTEGER PRIMARY KEY,
            vtuber_id  INTEGER NOT NULL REFERENCES vtuber (id) ON DELETE CASCADE,
            kind       TEXT NOT NULL CHECK (kind IN ('card', 'thumb', 'logo', 'avatar', 'radar', 'character')),
            path       TEXT NOT NULL,
            source_url TEXT,
            width      INTEGER,
            height     INTEGER,
            bytes      INTEGER,
            UNIQUE (vtuber_id, kind)
          );
          INSERT INTO asset_new (id, vtuber_id, kind, path, source_url, width, height, bytes)
            SELECT id, vtuber_id, kind, path, source_url, width, height, bytes FROM asset;
          DROP TABLE asset;
          ALTER TABLE asset_new RENAME TO asset;
          CREATE INDEX IF NOT EXISTS idx_asset_vtuber ON asset (vtuber_id);`,
  },
  {
    /**
     * Unifica `avatar` en `character`.
     *
     * Durante un tiempo el personaje se guardó bajo DOS claves (`avatar` y
     * `character`) apuntando al MISMO archivo `images/character/<slug>.webp`, y
     * las vistas leían una u otra según el archivo: bastaba tocar una para que
     * la carta 3D se quedara sin imagen. Ahora la imagen del VTuber es una sola,
     * `character`, y la ficha apaisada del sitio queda solo como respaldo en
     * disco (nunca como asset).
     */
    id: "2026-09-unify-character-asset",
    sql: `UPDATE OR REPLACE asset SET kind = 'character' WHERE kind = 'avatar';`,
  },
  {
    /**
     * Da cabida al asset `background`: la imagen que la carta 3D pinta POR DETRÁS
     * del personaje. Es un cuarto tipo de imagen fuente, y el único que puede
     * faltar sin que se note: sin fila, `uHasBackground` queda en 0 y la carta se
     * dibuja exactamente como antes.
     *
     * Se reconstruye la tabla porque SQLite no permite modificar un CHECK con
     * ALTER TABLE, igual que en la migración de `character`. La vista se suelta
     * primero: la recrea `VIEWS_SQL` al terminar de aplicar las migraciones.
     */
    id: "2026-09-asset-background-kind",
    sql: `DROP VIEW IF EXISTS v_vtuber_card;
          CREATE TABLE asset_new (
            id         INTEGER PRIMARY KEY,
            vtuber_id  INTEGER NOT NULL REFERENCES vtuber (id) ON DELETE CASCADE,
            kind       TEXT NOT NULL CHECK (kind IN ('card', 'thumb', 'logo', 'avatar', 'radar', 'character', 'background')),
            path       TEXT NOT NULL,
            source_url TEXT,
            width      INTEGER,
            height     INTEGER,
            bytes      INTEGER,
            UNIQUE (vtuber_id, kind)
          );
          INSERT INTO asset_new (id, vtuber_id, kind, path, source_url, width, height, bytes)
            SELECT id, vtuber_id, kind, path, source_url, width, height, bytes FROM asset;
          DROP TABLE asset;
          ALTER TABLE asset_new RENAME TO asset;
          CREATE INDEX IF NOT EXISTS idx_asset_vtuber ON asset (vtuber_id);`,
  },
  {
    /**
     * Limpia las facciones: el scrape trajo variantes con errata (`Netherbane2`, `Mythical Lecagy`…)
     * que se sembraron como facciones distintas (26 en vez de 22) y fichas con 3-4 facciones
     * cuando la carta solo tiene dos emblemas. Se fusionan las variantes y se conservan las dos
     * primeras de cada ficha; el resto se reasigna a mano desde el mantenedor.
     */
    id: "2026-10-facciones-canonicas",
    run: (db) => consolidarFacciones(db),
  },
  {
    /**
     * SUBFACCIONES REALES: una facción puede tener madre.
     *
     * Hasta ahora la relación no existía en la base: se adivinaba del TEXTO del nombre (se
     * descartaba el paréntesis de «Glovecaller (Elfs)» o el sufijo del slug). Eso obligaba a
     * escribir la madre a mano dentro del nombre y se rompía con cualquier otro formato. Aquí la
     * relación pasa a ser un dato (`parent_id`), editable desde el mantenedor.
     *
     * La semilla es de UNA SOLA VEZ y solo para no perder lo que ya estaba escrito con paréntesis:
     *   · `label` con paréntesis («Glovecaller (Elfs)»): la madre es lo que hay antes.
     *   · si no hay paréntesis, el prefijo del slug (`glovecaller-elfs` → `glovecaller`).
     * Después de esta migración nada vuelve a mirar el nombre: manda la columna.
     */
    id: "2026-11-faccion-madre",
    run: (db) => {
      const columnas = db.prepare("PRAGMA table_info(faction)").all();
      if (!columnas.some((columna) => columna.name === "parent_id")) {
        db.exec(
          "ALTER TABLE faction ADD COLUMN parent_id INTEGER REFERENCES faction (id) ON DELETE SET NULL;",
        );
      }
      db.exec(
        "CREATE INDEX IF NOT EXISTS idx_faction_parent ON faction (parent_id);",
      );
      const facciones = db
        .prepare("SELECT id, slug, label, parent_id AS parentId FROM faction")
        .all();
      if (facciones.length < 2) {
        return;
      }

      const porEtiqueta = new Map(
        facciones.map((f) => [String(f.label).trim().toLowerCase(), f]),
      );
      const enlazar = db.prepare(
        "UPDATE faction SET parent_id = ? WHERE id = ? AND parent_id IS NULL",
      );

      for (const hija of facciones) {
        if (hija.parentId) {
          continue;
        }
        const madre = madreSembrada(hija, facciones, porEtiqueta);
        if (
          !madre ||
          madre.id === hija.id ||
          formariaCiclo(madre, hija, facciones)
        ) {
          continue;
        }
        enlazar.run(madre.id, hija.id);
        hija.parentId = madre.id;
      }
    },
  },
  {
    /**
     * Índices del catálogo público (ver los comentarios en `schema.sql`): orden A-Z, orden «poder»
     * completo y el orden por `position` de las tablas puente que arma cada carta.
     *
     * `schema.sql` ya los crea con `IF NOT EXISTS` al abrir una base escribible; esta migración deja
     * constancia del cambio y suelta `idx_vtuber_score`, que el índice compuesto de «poder» deja de
     * sobra (es su prefijo). La base empaquetada (`deploy/data/`) se abre en SOLO LECTURA y no los
     * recibe hasta el siguiente `npm run build:data`; la copia del diario (`dbConDiario`) sí, porque
     * se abre escribible.
     */
    id: "2026-12-indices-catalogo",
    sql: `CREATE INDEX IF NOT EXISTS idx_vtuber_search_name ON vtuber (search_name);
          CREATE INDEX IF NOT EXISTS idx_vtuber_power ON vtuber (power_score DESC, dex_number);
          CREATE INDEX IF NOT EXISTS idx_vtuber_country_orden ON vtuber_country (vtuber_id, position, country_id);
          CREATE INDEX IF NOT EXISTS idx_vtuber_tag_orden ON vtuber_tag (vtuber_id, position, tag_id);
          CREATE INDEX IF NOT EXISTS idx_vtuber_faction_orden ON vtuber_faction (vtuber_id, position, faction_id);
          DROP INDEX IF EXISTS idx_vtuber_score;`,
  },
];

/**
 * Madre que la migración `2026-11-faccion-madre` deduce del texto: lo que va antes del paréntesis
 * en la etiqueta y, si no, el prefijo más largo del slug entre las facciones sin madre.
 */
function madreSembrada(hija, facciones, porEtiqueta) {
  const etiqueta = String(hija.label).trim();
  // `\S` al final del grupo hace que los blancos antes del paréntesis solo los pueda tomar `\s*`:
  // con `(.+?)\s*` los dos competían por ellos y la regex era cuadrática con tiras de espacios.
  // El grupo se recorta igual, así que la madre que sale es la misma.
  const entreParentesis = /^(.*?\S)\s*[([]/.exec(etiqueta);
  const madre = entreParentesis
    ? porEtiqueta.get(entreParentesis[1].trim().toLowerCase())
    : undefined;
  if (madre) {
    return madre;
  }
  // Respaldo: el slug generado del nombre («glovecaller-elfs») empieza por el de la madre.
  return facciones
    .filter(
      (otra) =>
        otra.id !== hija.id &&
        hija.slug.startsWith(`${otra.slug}-`) &&
        otra.parentId === null,
    )
    .sort((a, b) => b.slug.length - a.slug.length)[0];
}

/** Una madre que a su vez es hija de la candidata crearía un ciclo: se deja sin madre. */
function formariaCiclo(madre, hija, facciones) {
  let subiendo = madre;
  let saltos = 0;
  while (subiendo?.parentId && saltos < 16) {
    if (subiendo.parentId === hija.id) {
      return true;
    }
    subiendo = facciones.find((f) => f.id === subiendo.parentId);
    saltos += 1;
  }
  return false;
}

/**
 * Vistas de apoyo. Se (re)crean en CADA apertura y SIEMPRE después de las
 * migraciones: una migración que reconstruya una tabla referenciada por una
 * vista tiene que poder soltarla primero, y así queda recreada al terminar en
 * vez de quedar caída hasta el siguiente arranque.
 */
const VIEWS_SQL = `
DROP VIEW IF EXISTS v_vtuber_card;
CREATE VIEW v_vtuber_card AS
SELECT
  v.id,
  v.dex_number      AS dexNumber,
  v.slug,
  v.name,
  v.phrase,
  v.theme_color     AS themeColor,
  v.power_score     AS powerScore,
  v.has_detail      AS hasDetail,
  v.status,
  (SELECT path FROM asset WHERE vtuber_id = v.id AND kind = 'card')  AS cardImage,
  (SELECT path FROM asset WHERE vtuber_id = v.id AND kind = 'thumb') AS thumbImage,
  (SELECT path FROM asset WHERE vtuber_id = v.id AND kind = 'logo')  AS logoImage,
  (SELECT path FROM asset WHERE vtuber_id = v.id AND kind = 'radar') AS radarImage,
  (SELECT path FROM asset WHERE vtuber_id = v.id AND kind = 'character') AS characterImage,
  (SELECT path FROM asset WHERE vtuber_id = v.id AND kind = 'background') AS backgroundImage,
  (SELECT group_concat(c.name, ', ') FROM vtuber_country vc
     JOIN country c ON c.id = vc.country_id WHERE vc.vtuber_id = v.id) AS countryNames,
  (SELECT c.name FROM vtuber_country vc JOIN country c ON c.id = vc.country_id
     WHERE vc.vtuber_id = v.id ORDER BY vc.position LIMIT 1) AS primaryCountry,
  (SELECT c.slug FROM vtuber_country vc JOIN country c ON c.id = vc.country_id
     WHERE vc.vtuber_id = v.id ORDER BY vc.position LIMIT 1) AS primaryCountrySlug,
  (SELECT c.flag FROM vtuber_country vc JOIN country c ON c.id = vc.country_id
     WHERE vc.vtuber_id = v.id ORDER BY vc.position LIMIT 1) AS primaryCountryFlag,
  (SELECT group_concat(t.label, ', ') FROM vtuber_tag vt JOIN tag t ON t.id = vt.tag_id
     WHERE vt.vtuber_id = v.id AND t.kind = 'group') AS groupNames,
  (SELECT group_concat(t.label, ', ') FROM vtuber_tag vt JOIN tag t ON t.id = vt.tag_id
     WHERE vt.vtuber_id = v.id AND t.kind = 'artist') AS artistNames
FROM vtuber v;
`;

function applyMigrations(db) {
  for (const migration of MIGRATIONS) {
    const key = `migration:${migration.id}`;
    const already = db.prepare("SELECT value FROM meta WHERE key = ?").get(key);
    if (already) {
      continue;
    }
    try {
      if (migration.run) {
        migration.run(db);
      } else {
        db.exec(migration.sql);
      }
    } catch (error) {
      // Columna ya presente (base creada con el esquema nuevo): no es un fallo.
      if (!/duplicate column name/i.test(String(error))) {
        throw error;
      }
    }
    db.prepare(
      "INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value",
    ).run(key, new Date().toISOString());
  }
}

/** Abre (creando si hace falta) la base y aplica el esquema. */
export function openDatabase(
  dbPath = DEFAULT_DB_PATH,
  { readonly = false } = {},
) {
  if (!readonly) {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  }
  const db = new DatabaseSync(dbPath, { readOnly: readonly });
  db.exec("PRAGMA foreign_keys = ON;");
  if (!readonly) {
    db.exec(fs.readFileSync(SCHEMA_PATH, "utf8"));
    applyMigrations(db);
    db.exec(VIEWS_SQL);
  }
  return db;
}

/** Ejecuta una función dentro de una transacción. */
export function transaction(db, fn) {
  db.exec("BEGIN");
  try {
    const result = fn();
    db.exec("COMMIT");
    return result;
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}

/** Lee un valor de `meta`. */
export function getMeta(db, key) {
  const row = db.prepare("SELECT value FROM meta WHERE key = ?").get(key);
  return row?.value ?? null;
}

/** Escribe un valor de `meta`. */
export function setMeta(db, key, value) {
  db.prepare(
    "INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value",
  ).run(key, String(value));
}
