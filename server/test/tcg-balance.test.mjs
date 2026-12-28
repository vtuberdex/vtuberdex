// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";

import { ejecutorSqlite } from "../src/solicitudes.mjs";
import { balanceTcg } from "../src/tcg-balance.mjs";
import { abrirSesionDeJuego, guardarMazoDeCuenta } from "../src/tcg-cuentas.mjs";
import { anotarPartida, cartasJugadas } from "../src/tcg-partidas.mjs";
import { darInicial } from "../src/tcg-sobres.mjs";

const DIA = 24 * 60 * 60 * 1000;
const AHORA = Date.UTC(2026, 11, 24);

function catalogo() {
  const db = new DatabaseSync(":memory:");
  db.exec("CREATE TABLE vtuber (id INTEGER PRIMARY KEY, slug TEXT, name TEXT, dex_number INTEGER)");
  db.exec("INSERT INTO vtuber VALUES (1, 'luna', 'Luna', 4), (2, 'sol', 'Sol', 5)");
  return db;
}

test("junta partidas, dueños y mazos por carta, y un duelo entre dos cuentas cuenta una vez", async () => {
  const e = ejecutorSqlite(new DatabaseSync(":memory:"));
  const { cuenta: ana } = await abrirSesionDeJuego(e, { fichas: [1], email: "ana@example.com" });
  await darInicial(e, { cuenta: ana, cartas: ["v:1", "v:1", "v:2", "a:SUP-A1"] });
  await darInicial(e, { cuenta: "beto", cartas: ["v:2"] });
  await guardarMazoDeCuenta(e, { cuenta: ana, datos: JSON.stringify({ vtubers: { luna: 2, borrada: 1 }, apoyo: { "SUP-A1": 3 } }) });
  const base = { dia: "2026-12-23", conteo: {}, ahora: AHORA - DIA };
  await anotarPartida(e, { ...base, duelo: "d1", cuenta: ana, resultado: "victoria", ia: false, turnos: 20, cartas: ["v:1", "a:INS-004"] });
  await anotarPartida(e, { ...base, duelo: "d1", cuenta: "beto", resultado: "derrota", ia: false, turnos: 20, cartas: ["v:1", "v:99"] });
  await anotarPartida(e, { ...base, duelo: "d2", cuenta: ana, resultado: "victoria", ia: true, turnos: 30, cartas: ["v:1"], ahora: AHORA - 60 * DIA });

  // Ganarle a la IA fácil (2) no dice nada de las cartas: es un duelo más, pero no cuenta como uso.
  await anotarPartida(e, { ...base, duelo: "d3", cuenta: ana, resultado: "victoria", ia: 2, turnos: 10, cartas: ["v:1"] });

  const { cartas, ...resumen } = await balanceTcg(e, catalogo(), { dias: "30", ahora: AHORA });
  assert.deepEqual(resumen, { duelos: 2, contraIa: 1, turnos: 20, jugadores: 2 });
  const de = (clave) => cartas.find((c) => c.clave === clave);
  assert.deepEqual(de("v:1"), { clave: "v:1", nombre: "Luna", partidas: 2, victorias: 1, jugadores: 2, duenos: 1, mazos: 1 });
  // Tenida y sin jugar: también sale, que es lo que se busca.
  assert.deepEqual(de("v:2"), { clave: "v:2", nombre: "Sol", partidas: 0, victorias: 0, jugadores: 0, duenos: 2, mazos: 0 });
  assert.equal(de("a:INS-004").nombre, "Insignia de Luna");
  assert.equal(de("a:SUP-A1").mazos, 1);
  // Una ficha dada de baja ya no se ajusta.
  assert.equal(de("v:99"), undefined);

  assert.equal((await balanceTcg(e, catalogo(), { dias: 0, ahora: AHORA })).duelos, 3);
  // La maestría sigue siendo solo de VTubers.
  assert.deepEqual((await cartasJugadas(e, ana)).map((c) => c.carta), ["v:1"]);
});

test("sin partidas no falla", async () => {
  const r = await balanceTcg(ejecutorSqlite(new DatabaseSync(":memory:")), catalogo(), {});
  assert.deepEqual(r, { duelos: 0, contraIa: 0, turnos: null, jugadores: 0, cartas: [] });
});
