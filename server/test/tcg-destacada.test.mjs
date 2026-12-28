// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";

import { ejecutorSqlite } from "../src/solicitudes.mjs";
import { destacadaElegida, destacadasParaAdmin, ponerDestacada } from "../src/tcg-destacada.mjs";

const catalogo = new DatabaseSync(":memory:");
catalogo.exec("CREATE TABLE vtuber (id INTEGER, slug TEXT, name TEXT); INSERT INTO vtuber VALUES (7, 'nio', 'Nio'), (8, 'luna', 'Luna')");
const jueves = { ahora: Date.parse("2026-12-24T15:00:00Z") };

test("se elige por semana, se cambia y se vuelve al azar", async () => {
  const e = ejecutorSqlite(new DatabaseSync(":memory:"));
  assert.equal(await destacadaElegida(e, "2026-12-21"), null);
  await ponerDestacada(e, catalogo, "2026-12-21", { slug: "nio" }, "mad", jueves);
  await ponerDestacada(e, catalogo, "2026-12-28", { slug: "nio" }, "mad", jueves);
  const r = await ponerDestacada(e, catalogo, "2026-12-28", { slug: "luna" }, "mad", jueves);
  assert.deepEqual(r.destacadas, [
    { semana: "2026-12-21", slug: "nio", nombre: "Nio" },
    { semana: "2026-12-28", slug: "luna", nombre: "Luna" },
  ]);
  assert.equal(await destacadaElegida(e, "2026-12-28"), 8);
  await ponerDestacada(e, catalogo, "2026-12-28", { slug: null }, "mad", jueves);
  assert.equal(await destacadaElegida(e, "2026-12-28"), null);
  // Las semanas pasadas ya no se enseñan.
  assert.deepEqual((await destacadasParaAdmin(e, catalogo, { ahora: Date.parse("2026-12-30T15:00:00Z") })).destacadas, []);
});

test("ni semanas pasadas, ni a mitad de semana, ni fichas que no existen", async () => {
  const e = ejecutorSqlite(new DatabaseSync(":memory:"));
  for (const semana of ["2026-12-14", "2026-12-22", "2030-01-07", "hoy"]) {
    await assert.rejects(ponerDestacada(e, catalogo, semana, { slug: "nio" }, "mad", jueves), (x) => x.code === "semana_invalida");
  }
  await assert.rejects(ponerDestacada(e, catalogo, "2026-12-28", { slug: "nadie" }, "mad", jueves), (x) => x.code === "ficha_no_encontrada");
});
