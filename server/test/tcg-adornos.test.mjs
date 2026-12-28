// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";

import { ejecutorSqlite } from "../src/solicitudes.mjs";
import { adornoDe, adornos, anotarLogro, logrosDe, ponerAdorno, quitarCosmeticos } from "../src/tcg-adornos.mjs";

test("un logro se anota una vez y conserva su fecha", async () => {
  const e = ejecutorSqlite(new DatabaseSync(":memory:"));
  assert.equal(await anotarLogro(e, { cuenta: "ana", logro: "clip", ahora: 5 }), true);
  assert.equal(await anotarLogro(e, { cuenta: "ana", logro: "clip", ahora: 9 }), false);
  assert.equal(await anotarLogro(e, { cuenta: "beto", logro: "clip", ahora: 9 }), true);
  assert.deepEqual(await logrosDe(e, "ana"), { clip: 5 });
});

const NADA = { titulo: null, marco: null, reverso: null, tablero: null };

test("el título se pone, se cambia y se quita", async () => {
  const e = ejecutorSqlite(new DatabaseSync(":memory:"));
  assert.deepEqual(await adornoDe(e, "ana"), NADA);
  await ponerAdorno(e, { cuenta: "ana", titulo: "clip" });
  await ponerAdorno(e, { cuenta: "ana", titulo: "debut" });
  assert.deepEqual((await adornos(e)).get("ana"), { titulo: "debut", marco: null });
  // Cada uno va por su lado: cambiar uno no quita el otro.
  await ponerAdorno(e, { cuenta: "ana", marco: "terran" });
  assert.deepEqual(await adornoDe(e, "ana"), { ...NADA, titulo: "debut", marco: "terran" });
  await ponerAdorno(e, { cuenta: "ana", titulo: null });
  assert.deepEqual(await adornoDe(e, "ana"), { ...NADA, marco: "terran" });
  await ponerAdorno(e, { cuenta: "ana", marco: null });
  assert.equal((await adornos(e)).size, 0);
});

test("quitar lo de la tienda deja lo que se ganó jugando", async () => {
  const e = ejecutorSqlite(new DatabaseSync(":memory:"));
  await quitarCosmeticos(e, "ana");
  await ponerAdorno(e, { cuenta: "ana", titulo: "debut", marco: "marco:luna", reverso: "reverso:luna", tablero: "tablero:luna" });
  // Si se está poniendo uno ganado mientras se le quitan los de la tienda, el ganado se queda.
  await Promise.all([quitarCosmeticos(e, "ana"), ponerAdorno(e, { cuenta: "ana", marco: "terran" })]);
  assert.deepEqual(await adornoDe(e, "ana"), { ...NADA, titulo: "debut", marco: "terran" });
});

test("la tabla de antes de los cosméticos gana sus columnas sin perder lo puesto", async () => {
  const db = new DatabaseSync(":memory:");
  db.exec("CREATE TABLE tcg_adorno (cuenta TEXT PRIMARY KEY, titulo TEXT, marco TEXT); INSERT INTO tcg_adorno VALUES ('ana', 'clip', NULL)");
  // Dos arranques: la segunda vez las columnas ya están.
  for (const e of [ejecutorSqlite(db), ejecutorSqlite(db)]) {
    await ponerAdorno(e, { cuenta: "ana", reverso: "reverso:eclipse" });
    assert.deepEqual(await adornoDe(e, "ana"), { ...NADA, titulo: "clip", reverso: "reverso:eclipse" });
  }
});
