// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/** Sobres y colección del juego: un premio por duelo, tope diario, abrir una sola vez y qué se tiene. */
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { beforeEach, test } from "node:test";

import { ejecutorSqlite } from "../src/solicitudes.mjs";
import { abrirSobre, aperturasPorHora, brillosDe, coleccionDeCuenta, cuposGastados, darInicial, darSobre, difusionDeCarta, duenosDeCartas, gastarExtra, lunaresPorExtras, mejoradasDe, moverEnTaller, retirarSobres, sobresDeCuenta } from "../src/tcg-sobres.mjs";

const HORA = 60 * 60 * 1000;
let e;
beforeEach(() => {
  e = ejecutorSqlite(new DatabaseSync(":memory:"));
});

const dar = (origen, extra = {}) => darSobre(e, { cuenta: "ana", origen, tope: 3, ahora: 1000, ...extra });
const abrir = (id, cartas = ["v:1", "a:x"], cuenta = "ana") => abrirSobre(e, { cuenta, id, sortear: async () => cartas });

test("un duelo da un solo sobre aunque se pida dos veces", async () => {
  assert.equal(await dar("duelo:a"), "dado");
  assert.equal(await dar("duelo:a"), "dado");
  assert.equal((await sobresDeCuenta(e, "ana")).length, 1);
  assert.deepEqual(await sobresDeCuenta(e, "beto"), []);
});

test("el tope es de 24 horas y no le quita su sobre a un duelo ya premiado", async () => {
  for (const o of ["a", "b", "c"]) {
    await dar(o);
  }
  assert.equal(await dar("d"), "tope");
  assert.equal(await dar("a"), "dado");
  assert.equal(await dar("d", { ahora: 1000 + 25 * HORA }), "dado");
  assert.equal((await sobresDeCuenta(e, "ana")).length, 4);
});

test("el tope es por clase de premio: una compensación no gasta los sobres de los duelos", async () => {
  assert.equal(await dar("retirada:v:1", { tope: 1 }), "dado");
  assert.equal(await dar("duelo:a", { tope: 1 }), "dado");
  assert.equal(await dar("duelo:b", { tope: 1 }), "tope");
});

test("abrir un sobre suma sus cartas; abrirlo otra vez devuelve las mismas sin sumar", async () => {
  await dar("a");
  const [{ id }] = await sobresDeCuenta(e, "ana");
  assert.deepEqual(await abrir(id), { cartas: ["v:1", "a:x"], tengo: { "v:1": 1, "a:x": 1 } });
  assert.deepEqual(await abrir(id, ["v:9"]), { cartas: ["v:1", "a:x"], tengo: { "v:1": 1, "a:x": 1 } });
  assert.deepEqual(await sobresDeCuenta(e, "ana"), []);
  assert.deepEqual(await coleccionDeCuenta(e, "ana"), { "v:1": 1, "a:x": 1 });
});

test("dos aperturas a la vez del mismo sobre dan un solo resultado", async () => {
  await dar("a");
  const [{ id }] = await sobresDeCuenta(e, "ana");
  const [r1, r2] = await Promise.all([abrir(id, ["v:1"]), abrir(id, ["v:2"])]);
  assert.deepEqual(r1, r2);
  assert.equal(Object.keys(await coleccionDeCuenta(e, "ana")).length, 1);
});

test("nadie abre el sobre de otro", async () => {
  await dar("a");
  const [{ id }] = await sobresDeCuenta(e, "ana");
  assert.equal(await abrir(id, ["v:1"], "beto"), null);
  assert.equal((await sobresDeCuenta(e, "ana")).length, 1);
});

test("si no sale ninguna carta (colección completa) el sobre no se gasta", async () => {
  await dar("a");
  const [{ id }] = await sobresDeCuenta(e, "ana");
  assert.deepEqual((await abrir(id, [])).cartas, []);
  assert.deepEqual(await sobresDeCuenta(e, "ana"), [{ id, clase: "estandar" }]);
});

test("el mazo inicial entra una vez, con sus copias, y no cuenta como sobre", async () => {
  assert.equal(await darInicial(e, { cuenta: "ana", cartas: ["v:1", "v:1", "a:x"] }), true);
  assert.equal(await darInicial(e, { cuenta: "ana", cartas: ["v:7"] }), false);
  assert.deepEqual(await coleccionDeCuenta(e, "ana"), { "v:1": 2, "a:x": 1 });
  assert.deepEqual(await sobresDeCuenta(e, "ana"), []);
  await dar("a");
  await abrirSobre(e, {
    cuenta: "ana",
    id: (await sobresDeCuenta(e, "ana"))[0].id,
    sortear: async ({ tengo, ultimos }) => {
      assert.deepEqual(tengo, { "v:1": 2, "a:x": 1 });
      assert.deepEqual(ultimos, []);
      return ["v:1"];
    },
  });
  assert.deepEqual(await coleccionDeCuenta(e, "ana"), { "v:1": 3, "a:x": 1 });
});

test("al sortear se conocen los últimos sobres abiertos, el más nuevo primero", async () => {
  for (const o of ["a", "b", "c"]) {
    await dar(o);
  }
  const ids = (await sobresDeCuenta(e, "ana")).map((s) => s.id);
  await abrirSobre(e, { cuenta: "ana", id: ids[0], ahora: 10, sortear: async () => ["v:1"] });
  await abrirSobre(e, { cuenta: "ana", id: ids[1], ahora: 20, sortear: async () => ["v:2"] });
  await abrirSobre(e, {
    cuenta: "ana",
    id: ids[2],
    sortear: async ({ ultimos }) => {
      assert.deepEqual(ultimos, [["v:2"], ["v:1"]]);
      return ["v:3"];
    },
  });
});

test("los especiales van primero y dicen su clase; los de una carta no cuentan entre los últimos abiertos", async () => {
  for (const [i, o] of ["duelo:a", "epica:O", "duelo:b", "solar:1", "legendaria:O"].entries()) {
    await dar(o, { ahora: 1000 + i });
  }
  const sobres = await sobresDeCuenta(e, "ana");
  assert.deepEqual(
    sobres.map((s) => s.clase),
    ["epica", "solar", "legendaria", "estandar", "estandar"],
  );
  const vistos = [];
  for (const [i, { id }] of sobres.entries()) {
    await abrirSobre(e, {
      cuenta: "ana",
      id,
      ahora: 2000 + i,
      sortear: async ({ clase, ultimos }) => {
        vistos.push([clase, ultimos.flat()]);
        return [`v:${i}`];
      },
    });
  }
  assert.deepEqual(vistos, [
    ["epica", []],
    ["solar", []],
    ["legendaria", ["v:1"]],
    ["estandar", ["v:1"]],
    ["estandar", ["v:3", "v:1"]],
  ]);
});

test("un sobre retirado no se abre, no se vuelve a dar y no cuenta como abierto", async () => {
  await dar("compra:O:1");
  await dar("compra:O:2");
  const [a, b] = await sobresDeCuenta(e, "ana");
  await abrir(a.id);
  await retirarSobres(e, { cuenta: "ana", origenes: ["compra:O:1", "compra:O:2"], ahora: 1000 });
  await retirarSobres(e, { cuenta: "ana", origenes: [] });
  assert.equal(await abrir(b.id), null);
  assert.deepEqual((await abrir(a.id)).cartas, ["v:1", "a:x"]);
  assert.equal(await dar("compra:O:2"), "dado");
  assert.deepEqual(await sobresDeCuenta(e, "ana"), []);
  assert.equal(
    (await aperturasPorHora(e, 0)).reduce((n, h) => n + h.abiertos, 0),
    1,
  );
});

test("el taller: reciclar resta copias y da brillos, fabricar los gasta, y repetir la petición no hace nada", async () => {
  await darInicial(e, { cuenta: "ana", cartas: ["v:1", "v:1", "v:1"] });
  const mover = (carta, copias, brillos, tenia) => moverEnTaller(e, { cuenta: "ana", carta, copias, brillos, tenia });
  assert.equal(await mover("v:1", -1, 5, 3), true);
  assert.equal(await mover("v:1", -1, 5, 3), false);
  assert.equal(await mover("v:1", -1, 5, 2), true);
  assert.equal(await brillosDe(e, "ana"), 10);
  // Ni a crédito ni dos veces con los mismos brillos.
  assert.equal(await mover("v:2", 1, -30, 0), false);
  assert.equal(await mover("v:2", 1, -10, 0), true);
  assert.equal(await mover("v:3", 1, -10, 0), false);
  assert.deepEqual(await coleccionDeCuenta(e, "ana"), { "v:1": 1, "v:2": 1 });
  assert.equal(await brillosDe(e, "ana"), 0);
  // La fabricada también cuenta como tenida, aunque no salió en ningún sobre.
  assert.deepEqual(await duenosDeCartas(e), [{ carta: "v:1", duenos: 1 }, { carta: "v:2", duenos: 1 }]);
  assert.deepEqual(await difusionDeCarta(e, { carta: "v:2", cuenta: "beto" }), { sobres: 0, jugadores: 1 });
});

test('una copia extra se gasta una vez: en mejorar la carta, que es para siempre, o a cambio de lunares', async () => {
  await darInicial(e, { cuenta: "ana", cartas: ["v:1", "v:1", "v:1", "v:1", "v:1"] });
  const gastar = (lunares, tenia) => gastarExtra(e, { cuenta: "ana", carta: "v:1", lunares, tenia });
  // Un doble toque trae las mismas copias: solo entra uno.
  assert.deepEqual((await Promise.all([gastar(null, 5), gastar(null, 5)])).toSorted(), [false, true]);
  assert.equal(await gastar(null, 4), false, "ya está mejorada");
  assert.deepEqual((await Promise.all([gastar(2, 4), gastar(2, 4)])).toSorted(), [false, true]);
  assert.deepEqual(await coleccionDeCuenta(e, "ana"), { "v:1": 3 });
  assert.deepEqual(await mejoradasDe(e, "ana"), ["v:1"]);
  assert.equal(await lunaresPorExtras(e, "ana"), 2);
  // El taller cuenta las mismas copias.
  assert.equal(await moverEnTaller(e, { cuenta: "ana", carta: "v:1", copias: -1, brillos: 5, tenia: 4 }), false);
  assert.equal(await moverEnTaller(e, { cuenta: "ana", carta: "v:1", copias: -1, brillos: 5, tenia: 3 }), true);
  assert.deepEqual([await mejoradasDe(e, "beto"), await lunaresPorExtras(e, "beto")], [[], 0]);
});

test("cada cupo vuelve a las 24 horas de su sobre, y justo entonces se puede ganar otro", async () => {
  // 8 por la tarde y 2 por la noche: al día siguiente a la tarde solo hay 8 libres (pasó el 2026-12-28).
  for (let i = 0; i < 10; i++) {
    await dar(`duelo:${i}`, { tope: 10, ahora: i < 8 ? 0 : 5 * HORA });
  }
  await dar("jefe:1", { ahora: 0 });
  await dar("duelo:x", { cuenta: "beto", ahora: 0 });
  const cupos = (ahora) => cuposGastados(e, { cuenta: "ana", clase: "duelo:", ahora });
  assert.deepEqual(await cupos(6 * HORA), [...Array(8).fill(18 * HORA), 23 * HORA, 23 * HORA]);
  assert.equal((await cupos(24 * HORA - 1)).length, 10);
  assert.equal(await dar("duelo:antes", { tope: 10, ahora: 24 * HORA - 1 }), "tope");
  assert.deepEqual(await cupos(24 * HORA), [5 * HORA, 5 * HORA]);
  for (let i = 0; i < 8; i++) {
    assert.equal(await dar(`duelo:hoy${i}`, { tope: 10, ahora: 24 * HORA }), "dado");
  }
  assert.equal(await dar("duelo:noveno", { tope: 10, ahora: 24 * HORA }), "tope");
  assert.equal(await dar("duelo:noveno", { tope: 10, ahora: 29 * HORA }), "dado");
});
