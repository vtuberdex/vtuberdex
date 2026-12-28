// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";

import { codigoLegible, limpiarCodigo, nuevoCodigo } from "../../shared/tcg-codigos.mjs";
import { ejecutorSqlite } from "../src/solicitudes.mjs";
import { canjearCodigo, cerrarCodigo, crearCodigo, listarCodigos } from "../src/tcg-codigos.mjs";
import { sobresDeCuenta } from "../src/tcg-sobres.mjs";

const HORA = 3_600_000;
const catalogo = new DatabaseSync(":memory:");
catalogo.exec("CREATE TABLE vtuber (id INTEGER, slug TEXT, name TEXT); INSERT INTO vtuber VALUES (7, 'nio', 'Ñío Nilak')");
const base = () => ejecutorSqlite(new DatabaseSync(":memory:"));
const PIDE = { slug: "nio", sobres: 2, personas: 2, horas: 1 };
const crear = async (e, cuerpo = {}, ahora = 1000) => (await crearCodigo(e, catalogo, { ...PIDE, ...cuerpo }, "mad", { ahora })).nuevo;

test("el código lleva el nombre de quien regala y se lee igual con guion, minúsculas o espacios", async () => {
  const e = base();
  const codigo = await crear(e);
  assert.match(codigo, /^NIONILAK[ACDEFGHJKMNPQRTUVWXY34679]{5}$/);
  assert.equal(limpiarCodigo(` ${codigoLegible(codigo).toLowerCase()} `), codigo);
  assert.deepEqual(await canjearCodigo(e, { cuenta: "ana", codigo: codigoLegible(codigo).toLowerCase(), ahora: 2000 }), { sobres: 2, vtuber: 7, nombre: "Ñío Nilak" });
  assert.equal((await sobresDeCuenta(e, "ana")).length, 2);
  assert.match(await crear(e, { slug: null }), /^VTUBERDEX.{5}$/);
});

test("el nombre no se corta a media palabra si no hace falta", () => {
  const de = (nombre) => codigoLegible(nuevoCodigo(nombre, () => 0));
  assert.deepEqual(["Sora FirefreeVT", "Supercalifragilística", "星街", "Nuls Zombie Girl"].map(de), ["SORA-AAAAA", "SUPERCALIF-AAAAA", "VTD-AAAAA", "NULSZOMBIE-AAAAA"]);
});

test("una vez por cuenta, hasta el cupo y hasta la hora", async () => {
  const e = base();
  const codigo = await crear(e);
  const canjear = (cuenta, ahora = 2000) => canjearCodigo(e, { cuenta, codigo, ahora });
  await canjear("ana");
  assert.deepEqual(await canjear("ana"), { problema: "repetido" });
  assert.deepEqual(await canjear("beto", 1000 + HORA), { problema: "vencido" });
  await canjear("beto");
  assert.deepEqual(await canjear("caro"), { problema: "agotado" });
  assert.equal((await sobresDeCuenta(e, "caro")).length, 0);
  assert.deepEqual(await canjearCodigo(e, { cuenta: "ana", codigo: "NADA" }), { problema: "no_existe" });
  assert.equal((await listarCodigos(e)).codigos[0].canjes, 2);
});

test("cien a la vez no pasan del cupo", async () => {
  const e = base();
  const codigo = await crear(e, { personas: 10 });
  const r = await Promise.all(Array.from({ length: 100 }, (_, i) => canjearCodigo(e, { cuenta: `c${i}`, codigo, ahora: 2000 })));
  assert.equal(r.filter((x) => x.sobres).length, 10);
});

test("tres códigos por cuenta al día; al siguiente, otra vez", async () => {
  const e = base();
  const codigos = [];
  for (let i = 0; i < 4; i++) {
    codigos.push(await crear(e, { horas: 72 }));
  }
  for (const codigo of codigos.slice(0, 3)) {
    assert.equal((await canjearCodigo(e, { cuenta: "ana", codigo, ahora: 2000 })).sobres, 2);
  }
  assert.deepEqual(await canjearCodigo(e, { cuenta: "ana", codigo: codigos[3], ahora: 3000 }), { problema: "muchos_hoy" });
  assert.equal((await canjearCodigo(e, { cuenta: "ana", codigo: codigos[3], ahora: 3000 + 24 * HORA })).sobres, 2);
});

test("cerrar un código lo corta ya, y no alarga uno vencido", async () => {
  const e = base();
  const codigo = await crear(e);
  await cerrarCodigo(e, codigoLegible(codigo), { ahora: 5000 });
  assert.deepEqual(await canjearCodigo(e, { cuenta: "ana", codigo, ahora: 5001 }), { problema: "vencido" });
  await cerrarCodigo(e, codigo, { ahora: 9000 });
  assert.equal((await listarCodigos(e)).codigos[0].vence, 5000);
});

test("no se crean códigos fuera de los topes ni de quien no está en el catálogo", async () => {
  const e = base();
  for (const mal of [{ sobres: 0 }, { sobres: 4 }, { personas: 501 }, { personas: 1.5 }, { horas: 2 }]) {
    await assert.rejects(crear(e, mal), (x) => x.code === "codigo_invalido");
  }
  await assert.rejects(crear(e, { slug: "nadie" }), (x) => x.code === "ficha_no_encontrada");
});
