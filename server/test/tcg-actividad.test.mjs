// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";

import { ejecutorSqlite } from "../src/solicitudes.mjs";
import { actividadTcg } from "../src/tcg-actividad.mjs";
import { abrirSesionDeJuego } from "../src/tcg-cuentas.mjs";
import { anotarPartida } from "../src/tcg-partidas.mjs";
import { abrirSobre, darInicial, darSobre, sobresDeCuenta } from "../src/tcg-sobres.mjs";

const AHORA = Date.parse("2026-12-24T18:00:00Z"); // jueves
const catalogo = new DatabaseSync(":memory:");
catalogo.exec("CREATE TABLE vtuber (id INTEGER PRIMARY KEY, name TEXT); INSERT INTO vtuber VALUES (1, 'Luna'), (2, 'Sol'), (3, 'Nio')");

async function escena() {
  const e = ejecutorSqlite(new DatabaseSync(":memory:"));
  const cuentas = {};
  for (const [id, nombre] of [[1, "luna"], [2, "sol"], [3, "nio"]]) {
    cuentas[nombre] = (await abrirSesionDeJuego(e, { fichas: [id], email: `${nombre}@example.com` })).cuenta;
  }
  let duelo = 0;
  const jugar = (dia, ...quienes) => {
    duelo += 1;
    return Promise.all(quienes.map((q) => anotarPartida(e, { duelo: `d${duelo}`, cuenta: cuentas[q], dia, resultado: "victoria", ia: 0, turnos: 9, conteo: {}, cartas: [] })));
  };
  return { e, cuentas, jugar };
}

test("cada día: cuántos jugaron, cuántos por primera vez, los duelos y los sobres", async () => {
  const { e, cuentas, jugar } = await escena();
  await jugar("2026-12-10", "luna");
  await jugar("2026-12-23", "luna", "sol");
  await jugar("2026-12-23", "luna");
  await darInicial(e, { cuenta: cuentas.luna, cartas: ["v:1"], ahora: AHORA });
  await darSobre(e, { cuenta: cuentas.luna, origen: "duelo:a", tope: 9, ahora: AHORA });
  await darSobre(e, { cuenta: cuentas.luna, origen: "duelo:b", tope: 9, ahora: AHORA });
  const [{ id }] = await sobresDeCuenta(e, cuentas.luna);
  // 01:30 UTC del 24 es todavía el 23 en Chile.
  await abrirSobre(e, { cuenta: cuentas.luna, id, sortear: async () => ["v:2"], ahora: Date.parse("2026-12-24T01:30:00Z") });

  const r = await actividadTcg(e, catalogo, { ahora: AHORA });
  assert.equal(r.dias.length, 30);
  assert.deepEqual(r.dias.at(-1), { dia: "2026-12-24", jugadores: 0, nuevos: 0, duelos: 0, abiertos: 0 });
  assert.deepEqual(r.dias.at(-2), { dia: "2026-12-23", jugadores: 2, nuevos: 1, duelos: 2, abiertos: 1 });
  assert.deepEqual([r.cuentas, r.jugaron, r.porAbrir], [3, 2, 1]);
  assert.deepEqual(r.semana, { jugadores: 2, antes: 0 });
  assert.deepEqual(r.jugadores, [
    { nombre: "Luna", dias: 2, duelos: 3, ultimo: "2026-12-23" },
    { nombre: "Sol", dias: 1, duelos: 1, ultimo: "2026-12-23" },
  ]);
});

test("vuelve quien juega otro día en su primera semana; a quien acaba de llegar no se le cuenta todavía", async () => {
  const { e, jugar } = await escena();
  await jugar("2026-12-07", "luna");
  await jugar("2026-12-14", "luna");
  await jugar("2026-12-08", "sol");
  await jugar("2026-12-22", "sol");
  await jugar("2026-12-20", "nio");
  const r = await actividadTcg(e, catalogo, { ahora: AHORA });
  assert.deepEqual(r.vuelven, { de: 2, n: 1 });
  assert.deepEqual(r.cohortes, [
    { lunes: "2026-12-14", entraron: 1, semanas: [0] },
    { lunes: "2026-12-07", entraron: 2, semanas: [1, 1] },
  ]);
});

test("un juego recién estrenado no rompe el panel, y un rango raro es el de siempre", async () => {
  const r = await actividadTcg(ejecutorSqlite(new DatabaseSync(":memory:")), catalogo, { dias: "7; DROP", ahora: AHORA });
  assert.equal(r.dias.length, 30);
  assert.deepEqual([r.cuentas, r.jugaron, r.vuelven, r.cohortes, r.jugadores], [0, 0, { de: 0, n: 0 }, [], []]);
});
