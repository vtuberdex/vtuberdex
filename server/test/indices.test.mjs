// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/**
 * Tests de los ÍNDICES del catálogo.
 *
 * POR QUÉ ESTE ARCHIVO EXISTE
 * ---------------------------
 * Un índice que falta no rompe nada: la búsqueda devuelve lo mismo, solo que más lento, así que
 * ningún test de resultados lo detecta. Medido sobre la base empaquetada (785 fichas), el orden A-Z
 * sin `idx_vtuber_search_name` armaba la carta de TODAS las fichas para quedarse con 24 (~3 ms la
 * página 1, ~9 ms la 30, frente a ~1,2 y ~2,4 con el índice), y cada carta pagaba cinco B-trees
 * temporales para ordenar sus países, grupos, artistas y facciones por `position`.
 *
 * Aquí se fija el PLAN de las consultas que de verdad arma `searchVtubers` (se capturan al
 * prepararse, no se copian a mano: si la consulta cambia, el test mira la nueva), y que una base
 * anterior recibe los índices al abrirse.
 */
import { after, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { DatabaseSync } from "node:sqlite";

import { openDatabase } from "../src/db/index.mjs";
import { searchVtubers } from "../src/search.mjs";

const INDICES = [
  "idx_vtuber_search_name",
  "idx_vtuber_power",
  "idx_vtuber_country_orden",
  "idx_vtuber_tag_orden",
  "idx_vtuber_faction_orden",
];

const carpetas = [];
const tmpDb = () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "vtuberdex-idx-"));
  carpetas.push(dir);
  return path.join(dir, "test.db");
};
after(() => {
  for (const dir of carpetas) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

const indicesDe = (db) =>
  new Set(
    db
      .prepare("SELECT name FROM sqlite_master WHERE type = 'index'")
      .all()
      .map((fila) => fila.name),
  );

/** El SQL (con sus argumentos) que `searchVtubers` prepara para devolver la página. */
function consultaDePagina(db, params) {
  const capturadas = [];
  const preparar = db.prepare.bind(db);
  db.prepare = (sql) => {
    const sentencia = preparar(sql);
    return {
      get: (...args) => sentencia.get(...args),
      all: (...args) => {
        capturadas.push({ sql, args });
        return sentencia.all(...args);
      },
    };
  };
  try {
    searchVtubers(db, params);
  } finally {
    db.prepare = preparar;
  }
  // La página es la única consulta con `.all()` que lleva LIMIT (el total va con `.get()`).
  const pagina = capturadas.find(({ sql }) => /LIMIT \? OFFSET \?/.test(sql));
  assert.ok(pagina, "no se capturó la consulta de la página");
  return pagina;
}

const planDe = (db, { sql, args }) =>
  db
    .prepare(`EXPLAIN QUERY PLAN ${sql}`)
    .all(...args)
    .map((fila) => fila.detail);

test("una base nueva trae los índices del catálogo y no el de poder antiguo", () => {
  const db = openDatabase(tmpDb());
  const hay = indicesDe(db);
  for (const nombre of INDICES) {
    assert.ok(hay.has(nombre), `falta ${nombre}`);
  }
  assert.ok(!hay.has("idx_vtuber_score"), "idx_vtuber_score sobra");
  db.close();
});

test("una base anterior recibe los índices al abrirse y suelta idx_vtuber_score", () => {
  const dbPath = tmpDb();
  // Se degrada una base real al estado anterior: sin los índices nuevos, con el viejo y sin la marca.
  openDatabase(dbPath).close();
  const vieja = new DatabaseSync(dbPath);
  for (const nombre of INDICES) {
    vieja.exec(`DROP INDEX ${nombre}`);
  }
  vieja.exec(
    "CREATE INDEX idx_vtuber_score ON vtuber (power_score DESC); DELETE FROM meta WHERE key = 'migration:2026-12-indices-catalogo';",
  );
  vieja.close();

  const db = openDatabase(dbPath);
  const hay = indicesDe(db);
  for (const nombre of INDICES) {
    assert.ok(hay.has(nombre), `falta ${nombre} tras migrar`);
  }
  assert.ok(!hay.has("idx_vtuber_score"));
  db.close();
});

for (const sort of ["dex", "name", "power"]) {
  test(`la página del catálogo (sort=${sort}) sale de un índice, sin ordenar en memoria`, () => {
    const db = openDatabase(tmpDb());
    const plan = planDe(db, consultaDePagina(db, { sort, page: 3 }));
    const temporales = plan.filter((linea) => /TEMP B-TREE/.test(linea));
    assert.deepEqual(
      temporales,
      [],
      `B-tree temporal en el plan:\n${plan.join("\n")}`,
    );
    const esperado = {
      dex: /SCAN v USING INDEX (idx_vtuber_dex|sqlite_autoindex_vtuber_\d)/,
      name: /SCAN v USING INDEX idx_vtuber_search_name/,
      power: /SCAN v USING INDEX idx_vtuber_power/,
    }[sort];
    assert.ok(
      plan.some((linea) => esperado.test(linea)),
      `no recorre el índice del orden:\n${plan.join("\n")}`,
    );
    db.close();
  });
}

test("cada carta lee sus tablas puente ya ordenadas por position (índice cubriente)", () => {
  const db = openDatabase(tmpDb());
  const plan = planDe(db, consultaDePagina(db, { sort: "dex" }));
  for (const indice of [
    "idx_vtuber_country_orden",
    "idx_vtuber_tag_orden",
    "idx_vtuber_faction_orden",
  ]) {
    assert.ok(
      plan.some((linea) => linea.includes(`USING COVERING INDEX ${indice}`)),
      `${indice} no se usa:\n${plan.join("\n")}`,
    );
  }
  db.close();
});
