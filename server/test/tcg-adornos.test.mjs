// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";

import { ejecutorSqlite } from "../src/solicitudes.mjs";
import { adornoDe, adornos, anotarLogro, logrosDe, ponerAdorno } from "../src/tcg-adornos.mjs";

test("un logro se anota una vez y conserva su fecha", async () => {
  const e = ejecutorSqlite(new DatabaseSync(":memory:"));
  assert.equal(await anotarLogro(e, { cuenta: "ana", logro: "clip", ahora: 5 }), true);
  assert.equal(await anotarLogro(e, { cuenta: "ana", logro: "clip", ahora: 9 }), false);
  assert.equal(await anotarLogro(e, { cuenta: "beto", logro: "clip", ahora: 9 }), true);
  assert.deepEqual(await logrosDe(e, "ana"), { clip: 5 });
});

test("el título se pone, se cambia y se quita", async () => {
  const e = ejecutorSqlite(new DatabaseSync(":memory:"));
  assert.deepEqual(await adornoDe(e, "ana"), { titulo: null, marco: null });
  await ponerAdorno(e, { cuenta: "ana", titulo: "clip" });
  await ponerAdorno(e, { cuenta: "ana", titulo: "debut" });
  assert.deepEqual((await adornos(e)).get("ana"), { titulo: "debut", marco: null });
  // Cada uno va por su lado: cambiar uno no quita el otro.
  await ponerAdorno(e, { cuenta: "ana", marco: "terran" });
  assert.deepEqual(await adornoDe(e, "ana"), { titulo: "debut", marco: "terran" });
  await ponerAdorno(e, { cuenta: "ana", titulo: null });
  assert.deepEqual(await adornoDe(e, "ana"), { titulo: null, marco: "terran" });
  await ponerAdorno(e, { cuenta: "ana", marco: null });
  assert.equal((await adornos(e)).size, 0);
});
