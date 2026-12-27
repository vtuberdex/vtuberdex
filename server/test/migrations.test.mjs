/**
 * Tests de las MIGRACIONES del esquema.
 *
 * POR QUÉ ESTE ARCHIVO EXISTE
 * ---------------------------
 * Una migración que reconstruye una tabla (necesario cuando hay que ampliar un
 * CHECK, porque SQLite no permite modificarlo) es el punto más delicado del
 * esquema: si el `INSERT ... SELECT` copia mal, si la vista no se suelta antes o si
 * el renombrado deja los índices colgando, la base se abre igual y el fallo no
 * aparece hasta que alguien busca una imagen. Los tests de búsqueda y de API
 * arrancan siempre de una base NUEVA, así que nunca ejercitan ese camino: aquí se
 * parte de una base REAL degradada al estado anterior, que es el de cualquier
 * instalación existente.
 *
 * POR QUÉ SE DEGRADA UNA BASE REAL Y NO SE CONSTRUYE UNA A MANO
 * ------------------------------------------------------------
 * El primer intento creaba a mano un `vtuber` mínimo y `openDatabase` falló con
 * "no such column: power_score": como el esquema real usa `CREATE TABLE IF NOT
 * EXISTS`, la tabla incompleta se quedaba tal cual y la vista de apoyo no podía
 * crearse. Construir el esquema a mano es frágil y se desincroniza en cuanto se
 * añade una columna; partir de la base de verdad y deshacer SOLO la migración que
 * se prueba sí ejercita el camino real de actualización.
 */
import { after, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { DatabaseSync } from "node:sqlite";

import { openDatabase } from "../src/db/index.mjs";
import { getVtuberBySlug } from "../src/search.mjs";

const MIGRATION_ID = "migration:2026-09-asset-background-kind";

// Cada base temporal va en su carpeta; se borran todas al acabar (antes se quedaban: 215 en /tmp, que es RAM en la VPS).
const carpetas = [];
const tmpDb = () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "vtuberdex-mig-"));
  carpetas.push(dir);
  return path.join(dir, "test.db");
};
after(() => {
  for (const dir of carpetas) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

/**
 * Devuelve una base con el esquema actual EXCEPTO la migración de `background`:
 * `asset` con el CHECK antiguo, la vista dependiente y los datos de siempre.
 *
 * Deshacer la migración es exactamente lo contrario de aplicarla: soltar la vista,
 * reconstruir `asset` sin el tipo nuevo, borrar su marca en `meta`.
 */
function baseSinBackground(dbPath) {
  const db = openDatabase(dbPath);
  db.prepare(
    "INSERT INTO vtuber (dex_number, slug, name, search_name) VALUES (18, ?, ?, ?)",
  ).run("gkuro", "GKuro", "gkuro");
  const vtuberId = db
    .prepare("SELECT id FROM vtuber WHERE slug = ?")
    .get("gkuro").id;
  const insert = db.prepare(
    "INSERT INTO asset (vtuber_id, kind, path, width, height, bytes) VALUES (?, ?, ?, ?, ?, ?)",
  );
  insert.run(
    vtuberId,
    "character",
    "images/character/gkuro.webp",
    720,
    1008,
    1234,
  );
  insert.run(vtuberId, "logo", "images/logo/gkuro.webp", 900, 300, 5678);

  db.exec(`
    DROP VIEW IF EXISTS v_vtuber_card;
    CREATE TABLE asset_viejo (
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
    INSERT INTO asset_viejo (id, vtuber_id, kind, path, source_url, width, height, bytes)
      SELECT id, vtuber_id, kind, path, source_url, width, height, bytes FROM asset;
    DROP TABLE asset;
    ALTER TABLE asset_viejo RENAME TO asset;
    CREATE INDEX IF NOT EXISTS idx_asset_vtuber ON asset (vtuber_id);
    CREATE VIEW v_vtuber_card AS
      SELECT v.id, v.slug,
        (SELECT path FROM asset WHERE vtuber_id = v.id AND kind = 'character') AS characterImage
      FROM vtuber v;
  `);
  db.prepare("DELETE FROM meta WHERE key = ?").run(MIGRATION_ID);
  db.close();
}

/** El CHECK antiguo rechaza `background`: comprobación de que la base está degradada. */
function rechazaBackground(dbPath) {
  const db = new DatabaseSync(dbPath);
  assert.throws(
    () =>
      db
        .prepare(
          "INSERT INTO asset (vtuber_id, kind, path) VALUES (1, 'background', 'x.webp')",
        )
        .run(),
    /constraint/i,
  );
  db.close();
}

test("la migración de `background` amplía el CHECK sin perder las filas existentes", () => {
  const dbPath = tmpDb();
  baseSinBackground(dbPath);
  rechazaBackground(dbPath);

  // Abrir con el código actual aplica la migración pendiente.
  const db = openDatabase(dbPath);

  const filas = db
    .prepare("SELECT kind, path, bytes FROM asset ORDER BY kind")
    .all();
  assert.equal(filas.length, 2, "no se perdió ninguna fila de asset");
  assert.deepEqual(
    filas.map((row) => row.kind),
    ["character", "logo"],
  );
  assert.equal(filas[0].path, "images/character/gkuro.webp");
  assert.equal(filas[0].bytes, 1234);
  assert.equal(
    filas[1].bytes,
    5678,
    "los bytes del logo sobreviven al copiado",
  );

  // El tipo nuevo YA se puede insertar: es el objetivo de la migración.
  const vtuberId = db
    .prepare("SELECT id FROM vtuber WHERE slug = ?")
    .get("gkuro").id;
  db.prepare(
    "INSERT INTO asset (vtuber_id, kind, path, bytes) VALUES (?, 'background', 'images/background/gkuro.webp', 999)",
  ).run(vtuberId);
  assert.equal(
    db.prepare("SELECT path FROM asset WHERE kind = 'background'").get().path,
    "images/background/gkuro.webp",
  );

  // El CHECK sigue rechazando un tipo inventado: la ampliación no lo abrió de más.
  assert.throws(
    () =>
      db
        .prepare(
          "INSERT INTO asset (vtuber_id, kind, path) VALUES (?, 'inventado', 'x.webp')",
        )
        .run(vtuberId),
    /CHECK constraint failed|constraint/i,
  );

  db.close();
});

test("la vista dependiente se recrea tras la migración", () => {
  const dbPath = tmpDb();
  baseSinBackground(dbPath);
  const db = openDatabase(dbPath);

  // Si la migración la hubiera dejado caída, esto fallaría con "no such view".
  const row = db
    .prepare("SELECT slug, characterImage FROM v_vtuber_card")
    .get();
  assert.equal(row.slug, "gkuro");
  assert.equal(row.characterImage, "images/character/gkuro.webp");

  db.close();
});

test("la migración es idempotente: reabrir la base no la vuelve a aplicar", () => {
  const dbPath = tmpDb();
  baseSinBackground(dbPath);

  openDatabase(dbPath).close();
  // Segunda apertura sobre la base ya migrada: no debe lanzar (un segundo renombrado
  // de tabla o un CREATE sobre una tabla existente sí lo haría).
  const db = openDatabase(dbPath);
  assert.ok(
    db.prepare("SELECT value FROM meta WHERE key = ?").get(MIGRATION_ID),
  );
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM asset").get().n, 2);
  db.close();
});

test("la vista de apoyo expone el fondo como columna propia", () => {
  const dbPath = tmpDb();
  const db = openDatabase(dbPath);
  const columnas = db
    .prepare("PRAGMA table_info(v_vtuber_card)")
    .all()
    .map((c) => c.name);
  assert.ok(
    columnas.includes("backgroundImage"),
    "la vista declara backgroundImage",
  );
  db.close();
});

test("la base de desarrollo declara el tipo `background` en su CHECK", () => {
  // Guardia contra el desajuste clásico: el esquema y el código evolucionan juntos.
  const dbPath = path.resolve(
    import.meta.dirname,
    "..",
    "..",
    "data",
    "vtuberdex.db",
  );
  if (!fs.existsSync(dbPath)) {
    return; // sin base local no hay nada que comprobar
  }
  const db = openDatabase(dbPath, { readonly: true });
  const sql = db
    .prepare(
      "SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'asset'",
    )
    .get().sql;
  assert.match(
    sql,
    /background/,
    "el CHECK de asset incluye el tipo background",
  );
  db.close();
});

/**
 * La migración de facciones: fusiona las variantes con errata del scrape y recorta cada ficha a
 * dos facciones. Se ejercita sobre una base con el estado REAL del problema (26 facciones, fichas
 * con 4), no sobre una limpia: una base nueva nunca pasa por este camino.
 */
test("2026-10-facciones-canonicas fusiona duplicados y deja máximo dos por ficha", () => {
  const dbPath = tmpDb();
  const db = openDatabase(dbPath);
  const faccion = (slug, label) =>
    db
      .prepare("INSERT INTO faction (slug, label) VALUES (?, ?)")
      .run(slug, label);
  faccion("mythical-legacy", "Mythical Legacy");
  faccion("mythical-lecagy", "Mythical Lecagy");
  faccion("netherbane", "Netherbane");
  faccion("netherbane2", "Netherbane2");
  faccion("primal-monarch", "Primal Monarch");
  const id = (slug) =>
    db.prepare("SELECT id FROM faction WHERE slug = ?").get(slug).id;

  db.prepare(
    "INSERT INTO vtuber (dex_number, slug, name, search_name) VALUES (1, ?, ?, ?)",
  ).run("uno", "Uno", "uno");
  db.prepare(
    "INSERT INTO vtuber (dex_number, slug, name, search_name) VALUES (2, ?, ?, ?)",
  ).run("dos", "Dos", "dos");
  const link = db.prepare(
    "INSERT INTO vtuber_faction (vtuber_id, faction_id, position) VALUES (?, ?, ?)",
  );
  // Uno: la variante y la real a la vez (debe quedar UNA) + dos más (se recortan).
  link.run(1, id("mythical-lecagy"), 0);
  link.run(1, id("mythical-legacy"), 1);
  link.run(1, id("netherbane"), 2);
  link.run(1, id("primal-monarch"), 3);
  // Dos: solo la variante (debe pasar a la real).
  link.run(2, id("netherbane2"), 0);

  db.prepare(
    `DELETE FROM meta WHERE key = 'migration:2026-10-facciones-canonicas'`,
  ).run();
  db.close();

  const migrada = openDatabase(dbPath);
  const slugs = migrada
    .prepare("SELECT slug FROM faction ORDER BY slug")
    .all()
    .map((f) => f.slug);
  assert.deepEqual(slugs, ["mythical-legacy", "netherbane", "primal-monarch"]);
  const de = (vtuber) =>
    migrada
      .prepare(
        "SELECT f.slug FROM vtuber_faction vf JOIN faction f ON f.id = vf.faction_id WHERE vf.vtuber_id = ? ORDER BY vf.position",
      )
      .all(vtuber)
      .map((f) => f.slug);
  assert.deepEqual(de(1), ["mythical-legacy", "netherbane"]);
  assert.deepEqual(de(2), ["netherbane"]);
  assert.equal(
    migrada
      .prepare(
        "SELECT vtuber_count AS n FROM faction WHERE slug = 'netherbane'",
      )
      .get().n,
    2,
  );
  migrada.close();
});

test("la base empaquetada (faction sin parent_id) se abre y la migración crea columna e índice", () => {
  // Caso real de producción (2026-11-10): el diario materializa sobre una copia de la base
  // empaquetada, anterior a `parent_id`. Un índice sobre esa columna en schema.sql corría antes
  // de la migración y fallaba con «no such column: parent_id»: el diario entero no se aplicaba
  // y las fichas creadas por él daban 404.
  const origen = new URL("../../deploy/data/vtuberdex.db", import.meta.url);
  const archivo = tmpDb();
  fs.copyFileSync(origen, archivo);
  const previo = new DatabaseSync(archivo);
  previo.exec("DROP INDEX IF EXISTS idx_faction_parent");
  const columnas = previo.prepare("PRAGMA table_info(faction)").all();
  if (columnas.some((c) => c.name === "parent_id")) {
    previo.exec("ALTER TABLE faction DROP COLUMN parent_id");
  }
  previo
    .prepare("DELETE FROM meta WHERE key = ?")
    .run("migration:2026-11-faccion-madre");
  previo.close();

  const db = openDatabase(archivo);
  const ahora = db.prepare("PRAGMA table_info(faction)").all();
  assert.ok(ahora.some((c) => c.name === "parent_id"));
  const indices = db.prepare("PRAGMA index_list(faction)").all();
  assert.ok(indices.some((i) => i.name === "idx_faction_parent"));
  db.close();
});

test("una base sin las columnas del ilustrador se lee igual y la migración las añade", () => {
  // La base empaquetada se abre en SOLO LECTURA y no recibe migraciones: sin la columna, la ficha
  // tiene que salir sin crédito en vez de fallar con «no such column».
  const archivo = tmpDb();
  fs.copyFileSync(new URL("../../deploy/data/vtuberdex.db", import.meta.url), archivo);
  const previo = new DatabaseSync(archivo);
  previo.exec("DROP VIEW IF EXISTS v_vtuber_card");
  for (const { name } of previo.prepare("PRAGMA table_info(vtuber)").all()) {
    if (name.startsWith("illustrator_")) {
      previo.exec(`ALTER TABLE vtuber DROP COLUMN ${name}`);
    }
  }
  previo.prepare("DELETE FROM meta WHERE key = ?").run("migration:2026-12-ilustrador");
  const { slug } = previo
    .prepare("SELECT slug FROM vtuber WHERE status = 'published' ORDER BY dex_number LIMIT 1")
    .get();
  previo.close();

  const lectura = openDatabase(archivo, { readonly: true });
  assert.equal(getVtuberBySlug(lectura, slug).illustrator, null);
  lectura.close();

  const migrada = openDatabase(archivo);
  const columnas = migrada.prepare("PRAGMA table_info(vtuber)").all().map((c) => c.name);
  assert.ok(columnas.includes("illustrator_id"));
  assert.ok(columnas.includes("illustrator_name"));
  assert.equal(getVtuberBySlug(migrada, slug).illustrator, null);
  migrada.close();
});
