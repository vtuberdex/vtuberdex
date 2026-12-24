// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";

import { ejecutorSqlite } from "../src/solicitudes.mjs";
import { anotarCruce, CRUCES_POR_DIA, yaCruzados } from "../src/tcg-cruces.mjs";

const HORA = 60 * 60 * 1000;

test("tras unos cruces en un día dejan de encontrarse, aunque uno cambie de cuenta a invitado", async () => {
  const e = ejecutorSqlite(new DatabaseSync(":memory:"));
  assert.deepEqual(await yaCruzados(e, ["cuenta:ana"], 0), []);
  const beto = [["cuenta:beto", "red:b"], ["red:b"], ["cuenta:otra", "red:b"]];
  for (let i = 0; i < CRUCES_POR_DIA; i++) {
    assert.deepEqual(await yaCruzados(e, ["cuenta:ana", "red:a"], i * HORA), []);
    await anotarCruce(e, { duelo: `d${i}`, identidades: [["cuenta:ana", "red:a"], beto[i]], ahora: i * HORA });
  }
  const ahora = 5 * HORA;
  // Es la misma red las tres veces; las cuentas, una vez cada una.
  assert.deepEqual(await yaCruzados(e, ["cuenta:ana", "red:a"], ahora), ["red:b"]);
  // Y vale al revés, busque quien busque primero.
  assert.deepEqual((await yaCruzados(e, ["red:b"], ahora)).sort(), ["cuenta:ana", "red:a"]);
  assert.deepEqual(await yaCruzados(e, ["cuenta:carla"], ahora), []);
  assert.deepEqual(await yaCruzados(e, [], ahora), []);
});

test("al día siguiente vuelven a poder encontrarse, y lo viejo se borra", async () => {
  const db = new DatabaseSync(":memory:");
  const e = ejecutorSqlite(db);
  for (let i = 0; i < CRUCES_POR_DIA; i++) {
    await anotarCruce(e, { duelo: `d${i}`, identidades: [["cuenta:ana"], ["cuenta:beto"]], ahora: 0 });
  }
  assert.deepEqual(await yaCruzados(e, ["cuenta:ana"], 23 * HORA), ["cuenta:beto"]);
  assert.deepEqual(await yaCruzados(e, ["cuenta:ana"], 25 * HORA), []);
  await anotarCruce(e, { duelo: "nuevo", identidades: [["cuenta:ana"], ["cuenta:carla"]], ahora: 25 * HORA });
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM tcg_cruce").get().n, 2);
});
