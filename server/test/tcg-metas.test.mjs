// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";

import { ejecutorSqlite } from "../src/solicitudes.mjs";
import { metasDelDia, metasParaAdmin, ponerEvento, ponerMisiones, quitarEvento } from "../src/tcg-metas.mjs";

const base = () => ejecutorSqlite(new DatabaseSync(":memory:"));
const jueves = { ahora: Date.parse("2026-12-24T15:00:00Z") };
const EVENTO = { nombre: "  Semana   de Nio ", metrica: "dano", meta: 200, sobres: 3 };
const LISTA = [
  { metrica: "duelos", meta: 3 },
  { metrica: "dano", meta: 30 },
  { metrica: "cartas", meta: 40 },
];
const falla = (code) => (e) => e.code === code;

test("sin nada puesto, el juego usa lo suyo", async () => {
  const e = base();
  assert.deepEqual(await metasDelDia(e, "2026-12-24"), { evento: null, misiones: null });
  assert.deepEqual(await metasParaAdmin(e, jueves), { hoy: "2026-12-24", eventos: [], misionesHoy: null, misiones: null });
});

test("un evento vale toda su semana y solo esa, y se puede quitar antes de que empiece", async () => {
  const e = base();
  await ponerEvento(e, "2026-12-28", EVENTO, "mad", jueves);
  const guardado = { semana: "2026-12-28", nombre: "Semana de Nio", metrica: "dano", meta: 200, sobres: 3 };
  assert.deepEqual((await metasDelDia(e, "2027-01-03")).evento, guardado);
  assert.equal((await metasDelDia(e, "2027-01-04")).evento, null);
  assert.deepEqual((await quitarEvento(e, "2026-12-28", jueves)).eventos, []);
});

test("la semana en curso no se toca: hay gente a medias", async () => {
  const e = base();
  await assert.rejects(ponerEvento(e, "2026-12-21", EVENTO, "mad", jueves), falla("semana_empezada"));
  await assert.rejects(quitarEvento(e, "2026-12-21", jueves), falla("semana_empezada"));
  await assert.rejects(ponerEvento(e, "2026-12-29", EVENTO, "mad", jueves), falla("semana_invalida"));
  await assert.rejects(ponerEvento(e, "2036-12-29", EVENTO, "mad", jueves), falla("semana_invalida"));
});

test("las misiones nuevas empiezan mañana, y las de hoy se quedan como están", async () => {
  const e = base();
  const r = await ponerMisiones(e, { misiones: LISTA }, "mad", jueves);
  assert.equal(r.misionesHoy, null);
  assert.deepEqual(r.misiones, LISTA);
  assert.deepEqual((await metasDelDia(e, "2026-12-25")).misiones, LISTA);
  // Guardar otra vez el mismo día corrige la de mañana.
  const otra = [...LISTA, { metrica: "victorias", meta: 1 }];
  await ponerMisiones(e, { misiones: otra }, "mad", jueves);
  assert.deepEqual((await metasDelDia(e, "2027-02-01")).misiones, otra);
});

test("no se guardan metas imposibles ni listas cortas", async () => {
  const e = base();
  for (const mal of [{ meta: 0 }, { meta: 99999 }, { meta: 2.5 }, { metrica: "constructor" }, { sobres: 6 }, { nombre: " " }, { nombre: "x".repeat(33) }]) {
    await assert.rejects(ponerEvento(e, "2026-12-28", { ...EVENTO, ...mal }, "mad", jueves), falla("evento_invalido"));
  }
  for (const misiones of [null, LISTA.slice(1), [...LISTA, LISTA[0]], [...LISTA.slice(1), { metrica: "victorias", meta: 6 }]]) {
    await assert.rejects(ponerMisiones(e, { misiones }, "mad", jueves), falla("misiones_invalidas"));
  }
});
