// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";

import { ejecutorSqlite } from "../src/solicitudes.mjs";
import { anotarPartida, diasJugados, partidasDesde } from "../src/tcg-partidas.mjs";

const partida = (duelo, dia, cuenta = "ana") => ({ duelo, cuenta, dia, resultado: "victoria", ia: true, turnos: 20, conteo: { cartas: 9 }, cartas: ["v:1"] });

test("una partida se anota una vez por cuenta, y cada cuenta ve solo las suyas", async () => {
  const e = ejecutorSqlite(new DatabaseSync(":memory:"));
  await anotarPartida(e, partida("d1", "2026-12-24"));
  await anotarPartida(e, partida("d1", "2026-12-24"));
  await anotarPartida(e, partida("d1", "2026-12-24", "beto"));
  assert.deepEqual(await partidasDesde(e, "ana", "2026-12-21"), [{ dia: "2026-12-24", resultado: "victoria", conteo: { cartas: 9 } }]);
});

test("filtra desde un día y da los días jugados sin repetir, del más nuevo al más viejo", async () => {
  const e = ejecutorSqlite(new DatabaseSync(":memory:"));
  for (const [duelo, dia] of [["a", "2026-12-20"], ["b", "2026-12-21"], ["c", "2026-12-22"], ["d", "2026-12-22"]]) {
    await anotarPartida(e, partida(duelo, dia));
  }
  assert.equal((await partidasDesde(e, "ana", "2026-12-21")).length, 3);
  assert.deepEqual(await diasJugados(e, "ana"), ["2026-12-22", "2026-12-21", "2026-12-20"]);
});
