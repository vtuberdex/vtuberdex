// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";

import { cosmeticoPorId } from "../../shared/tcg-cosmeticos.mjs";
import { claseDeSobre, enDolares, esCompraValida, solaresPor } from "../../shared/tcg-fragmentos.mjs";
import { ejecutorSqlite } from "../src/solicitudes.mjs";
import { adornoDe, ponerAdorno } from "../src/tcg-adornos.mjs";
import { abrirSesionDeJuego } from "../src/tcg-cuentas.mjs";
import {
  canjearLunares,
  completarCanjes,
  comprarCosmetico,
  comprasCon,
  comprasEnElAire,
  comprasParaAdmin,
  cosmeticosDe,
  crearCompra,
  deshacerCompra,
  entregarCompra,
  ganarLunares,
  leerCompra,
  listarCompras,
  lunaresDeHoy,
  marcarCompra,
  registrarPago,
  revertirCompra,
  saldoDe,
} from "../src/tcg-fragmentos.mjs";
import { abrirSobre, darInicial, gastarExtra, sobresDeCuenta } from "../src/tcg-sobres.mjs";

const DIA = 24 * 3_600_000;
const base = () => ejecutorSqlite(new DatabaseSync(":memory:"));
const clases = async (e, cuenta = "ana") => (await sobresDeCuenta(e, cuenta)).map((s) => s.clase);
const comprar = async (e, orden, centavos, ahora = 1000) => {
  await crearCompra(e, { orden, cuenta: "ana", centavos, ahora });
  return entregarCompra(e, orden, { captura: `C-${orden}`, ahora });
};
/** Una de antes del 2026-12-27, que prometía un regalo. */
const comprarConRegalo = async (e, orden, centavos, carta) => {
  await crearCompra(e, { orden, cuenta: "ana", centavos, ahora: 1000 });
  await e.execute("UPDATE tcg_compra SET carta = ?, sobres = 2 WHERE orden = ?", [carta, orden]);
};
const ganarCien = async (e) => {
  for (let i = 0; i < 5; i++) {
    await ganarLunares(e, { cuenta: "ana", duelo: `d${i}`, cantidad: 20, ahora: 1000 });
  }
};
/** El mismo ejecutor, que se cae al llegar a la escritura `n` que coincide. */
const seCorta = (e, coincide, n = 1) => {
  let van = 0;
  return {
    exec: (ddl) => e.exec(ddl),
    execute: (sql, args) => {
      if (coincide.test(sql) && ++van === n) {
        throw new Error("corte");
      }
      return e.execute(sql, args);
    },
  };
};

test("los números: 5 USD son 500 solares, lo que cuesta un marco", () => {
  assert.equal(solaresPor(500), 500);
  assert.equal(cosmeticoPorId("marco:eclipse").precio, 500);
  assert.deepEqual([0, 499, 500, 750, 5000, 5500, "500", null, 1e9].map(esCompraValida), [false, false, true, false, true, false, false, false, false]);
  assert.deepEqual([500, 750, 1205].map(enDolares), ["5 USD", "7,50 USD", "12,05 USD"]);
  assert.deepEqual(["duelo:x", "lunar:1", "solar:1", "epica:O", "legendaria:O", "compra:O:1", "inicial"].map(claseDeSobre), [
    "estandar",
    "estandar",
    "solar",
    "epica",
    "legendaria",
    "estandar",
    "estandar",
  ]);
});

test("cada victoria suma una vez, hasta el tope de 24 horas", async () => {
  const e = base();
  const gana = (duelo, cantidad, ahora = 1000) => ganarLunares(e, { cuenta: "ana", duelo, cantidad, ahora });
  assert.equal(await gana("d1", 20), 20);
  assert.equal(await gana("d1", 20), 0);
  for (let i = 2; i <= 9; i++) {
    await gana(`d${i}`, 20);
  }
  assert.equal(await gana("d10", 15), 15);
  assert.equal(await lunaresDeHoy(e, "ana", 2000), 195);
  // El último roza el tope: suma lo que cabe.
  assert.equal(await gana("d11", 20), 5);
  assert.equal(await gana("d12", 20), 0);
  assert.deepEqual(await saldoDe(e, "ana"), { lunar: 200, solar: 0 });
  assert.equal(await gana("d13", 20, 1001 + DIA), 20);
  assert.deepEqual(await saldoDe(e, "beto"), { lunar: 0, solar: 0 });
});

test("cien lunares son un sobre estándar; gastarlos no abre hueco en el tope del día", async () => {
  const e = base();
  for (let i = 0; i < 10; i++) {
    await ganarLunares(e, { cuenta: "ana", duelo: `d${i}`, cantidad: 20, ahora: 1000 });
  }
  const canjear = (tenia) => canjearLunares(e, { cuenta: "ana", tenia, ahora: 1000 });
  assert.equal(await canjear(99), false);
  assert.equal(await canjear(100), false, "el saldo que ve no es el que tiene");
  assert.equal(await canjear(200), true);
  assert.equal(await canjear(200), false, "un doble toque no cobra dos veces");
  assert.deepEqual(await saldoDe(e, "ana"), { lunar: 100, solar: 0 });
  assert.deepEqual(await clases(e), ["estandar"]);
  assert.equal(await ganarLunares(e, { cuenta: "ana", duelo: "otro", cantidad: 20, ahora: 1000 }), 0);
});

test("los lunares de las copias extra se suman y se gastan con los demás, y no cuentan en el tope del día", async () => {
  const e = base();
  await darInicial(e, { cuenta: "ana", cartas: Array(6).fill("v:1") });
  const cambiar = (tenia) => gastarExtra(e, { cuenta: "ana", carta: "v:1", lunares: 80, tenia, ahora: 1000 });
  assert.equal(await cambiar(6), true);
  await ganarLunares(e, { cuenta: "ana", duelo: "d1", cantidad: 20, ahora: 1000 });
  assert.deepEqual([await saldoDe(e, "ana"), await lunaresDeHoy(e, "ana", 1000)], [{ lunar: 100, solar: 0 }, 20]);
  const pedido = { cuenta: "ana", tenia: 100, ahora: 1000 };
  assert.deepEqual((await Promise.all([canjearLunares(e, pedido), canjearLunares(e, pedido)])).toSorted(), [false, true]);
  assert.deepEqual([await saldoDe(e, "ana"), await clases(e)], [{ lunar: 0, solar: 0 }, ["estandar"]]);
  // Con el saldo de duelos en rojo, los de una copia nueva siguen valiendo.
  await cambiar(5);
  assert.equal((await saldoDe(e, "ana")).lunar, 80);
  assert.equal(await canjearLunares(e, { ...pedido, tenia: 80 }), false);
});

test("dos canjes a la vez del mismo saldo dan un solo sobre", async () => {
  const e = base();
  await ganarCien(e);
  const pedido = { cuenta: "ana", tenia: 100, ahora: 2000 };
  const r = await Promise.all([canjearLunares(e, pedido), canjearLunares(e, pedido)]);
  assert.deepEqual(r.toSorted(), [false, true]);
  assert.deepEqual(await clases(e), ["estandar"]);
  assert.equal((await saldoDe(e, "ana")).lunar, 0);
});

test("un cosmético se paga una vez, con lo que hay, y queda para siempre", async () => {
  const e = base();
  const pide = (id) => comprarCosmetico(e, { cuenta: "ana", id, ahora: 2000 });
  assert.equal(await pide("marco:luna"), "no_alcanza");
  await comprar(e, "O1", 1000);
  assert.deepEqual((await Promise.all([pide("marco:luna"), pide("marco:luna")])).toSorted(), ["nuevo", "suyo"]);
  assert.equal(await pide("titulo:luna"), "nuevo");
  assert.equal(await pide("tablero:luna"), "no_alcanza");
  assert.equal(await pide("marco:luna"), "suyo", "aunque ya no le alcance para otro");
  assert.deepEqual([await cosmeticosDe(e, "ana"), await saldoDe(e, "ana")], [["marco:luna", "titulo:luna"], { lunar: 0, solar: 250 }]);
  assert.deepEqual(await cosmeticosDe(e, "beto"), []);
  assert.deepEqual(await clases(e), [], "nada de lo que se paga da sobres");
});

test("dos compras distintas a la vez no gastan más de lo que hay", async () => {
  const e = base();
  await comprar(e, "O1", 500);
  const r = await Promise.all(["marco:luna", "reverso:luna"].map((id) => comprarCosmetico(e, { cuenta: "ana", id })));
  assert.deepEqual(r.toSorted(), ["no_alcanza", "nuevo"]);
  assert.equal((await saldoDe(e, "ana")).solar, 0);
});

test("quien recupera el dinero ya gastado se queda sin sus cosméticos hasta cubrir la deuda", async () => {
  const e = base();
  await comprar(e, "O1", 1000);
  await comprarCosmetico(e, { cuenta: "ana", id: "tablero:cerezo" });
  await ponerAdorno(e, { cuenta: "ana", tablero: "tablero:cerezo", titulo: "clip" });
  await revertirCompra(e, "O1");
  assert.equal((await saldoDe(e, "ana")).solar, -500);
  assert.deepEqual(await cosmeticosDe(e, "ana"), []);
  assert.deepEqual(await cosmeticosDe(e, "ana", { aunqueDeba: true }), ["tablero:cerezo"]);
  // Lo que ganó jugando no se le quita.
  assert.deepEqual(await adornoDe(e, "ana"), { marco: null, reverso: null, tablero: null, titulo: "clip" });
  assert.equal(await comprarCosmetico(e, { cuenta: "ana", id: "tablero:cerezo" }), "no_alcanza");
  await comprar(e, "O2", 500);
  assert.deepEqual([await cosmeticosDe(e, "ana"), (await saldoDe(e, "ana")).solar], [["tablero:cerezo"], 0]);
});

test("devolver una compra que aún no se gastó no quita los cosméticos pagados con otra", async () => {
  const e = base();
  await comprar(e, "O1", 500);
  await comprarCosmetico(e, { cuenta: "ana", id: "marco:luna" });
  await ponerAdorno(e, { cuenta: "ana", marco: "marco:luna" });
  await comprar(e, "O2", 500);
  await revertirCompra(e, "O2");
  assert.deepEqual([await cosmeticosDe(e, "ana"), (await adornoDe(e, "ana")).marco], [["marco:luna"], "marco:luna"]);
});

test("un canje cortado después de cobrar entrega su sobre al volver, una sola vez", async () => {
  const e = base();
  await ganarCien(e);
  await assert.rejects(canjearLunares(seCorta(e, /INSERT OR IGNORE INTO tcg_sobre/), { cuenta: "ana", tenia: 100, ahora: 2000 }), /corte/);
  assert.equal((await saldoDe(e, "ana")).lunar, 0);
  assert.deepEqual(await clases(e), []);
  await completarCanjes(e, "ana");
  await completarCanjes(e, "ana");
  assert.deepEqual(await clases(e), ["estandar"]);
});

test("un sobre solar canjeado antes del 2026-12-27 se entrega si se había cortado", async () => {
  const e = base();
  await comprar(e, "O1", 500);
  await e.execute("INSERT INTO tcg_fragmento (cuenta, tipo, cantidad, origen, fecha) VALUES ('ana', 'solar', -500, 'sobre:x', 1)");
  await completarCanjes(e, "ana");
  assert.deepEqual(await clases(e), ["solar"]);
});

test("una compra entrega sus fragmentos y nada más", async () => {
  const e = base();
  await crearCompra(e, { orden: "O1", cuenta: "ana", centavos: 2500, terminos: "v1", ahora: 1000 });
  await entregarCompra(e, "O1", { captura: "C1", ahora: 3000 });
  await entregarCompra(e, "O1");
  assert.deepEqual([await saldoDe(e, "ana"), await clases(e)], [{ lunar: 0, solar: 2500 }, []]);
});

test("una compra de antes entrega el regalo que prometía, aunque se repita o se corte a la mitad", async () => {
  const e = base();
  await comprarConRegalo(e, "O1", 2500, "legendaria");
  for (const [sql, n] of [
    [/INSERT OR IGNORE INTO tcg_sobre/, 2],
    [/UPDATE tcg_compra SET estado = 'pagada'/, 1],
  ]) {
    await assert.rejects(entregarCompra(seCorta(e, sql, n), "O1"), /corte/);
    assert.equal((await leerCompra(e, "O1")).estado, "creada");
  }
  const compra = await entregarCompra(e, "O1", { captura: "C1", ahora: 3000 });
  assert.deepEqual([compra.estado, compra.captura, compra.pagada, compra.fragmentos, compra.carta, compra.sobres], ["pagada", "C1", 3000, 2500, "legendaria", 2]);
  await entregarCompra(e, "O1");
  assert.deepEqual(await saldoDe(e, "ana"), { lunar: 0, solar: 2500 });
  // Los especiales van primero.
  assert.deepEqual(await clases(e), ["legendaria", "estandar", "estandar"]);
  assert.equal(await entregarCompra(e, "no-existe"), null);
});

test("devolver el dinero descuenta los fragmentos y retira el regalo que no se abrió; no se vuelve a entregar", async () => {
  const e = base();
  await comprarConRegalo(e, "O1", 1000, "epica");
  await entregarCompra(e, "O1");
  await comprarCosmetico(e, { cuenta: "ana", id: "marco:luna" });
  const estandar = (await sobresDeCuenta(e, "ana")).filter((s) => s.clase === "estandar");
  await abrirSobre(e, { cuenta: "ana", id: estandar[0].id, sortear: async () => ["a:x"], ahora: 2500 });

  await assert.rejects(revertirCompra(seCorta(e, /UPDATE tcg_compra/), "O1"), /corte/);
  const r = await revertirCompra(e, "O1", { ahora: 3000 });
  assert.equal(r.estado, "revertida");
  await revertirCompra(e, "O1");
  assert.equal((await entregarCompra(e, "O1")).estado, "revertida");
  // Gastó 500 y devolvió 1000: debe 500.
  assert.equal((await saldoDe(e, "ana")).solar, -500);
  // El que abrió se queda; la Épica y el otro de regalo se van.
  assert.deepEqual(await clases(e), []);
  assert.equal(await abrirSobre(e, { cuenta: "ana", id: estandar[1].id, sortear: async () => ["a:y"] }), null);
});

test("una compra rechazada antes de entregarse se cierra sin descontar nada", async () => {
  const e = base();
  await crearCompra(e, { orden: "O1", cuenta: "ana", centavos: 1000, ahora: 1000 });
  await marcarCompra(e, "O1", { estado: "pendiente", captura: "C1" });
  assert.deepEqual((await comprasEnElAire(e, "ana", { desde: 0, recientes: 0 })).map((c) => [c.orden, c.estado, c.captura]), [["O1", "pendiente", "C1"]]);
  const r = await revertirCompra(e, "O1");
  assert.deepEqual([r.estado, r.pagada], ["revertida", null]);
  assert.deepEqual(await saldoDe(e, "ana"), { lunar: 0, solar: 0 });
  assert.deepEqual(await clases(e), []);
  await marcarCompra(e, "O1", { estado: "cobrando" });
  assert.equal((await leerCompra(e, "O1")).estado, "revertida");
  // El comprador tiene que enterarse de que ese pago no llegó.
  assert.deepEqual((await comprasEnElAire(e, "ana", { desde: 0, recientes: 0 })).map((c) => c.estado), ["revertida"]);
  assert.deepEqual(await comprasEnElAire(e, "ana", { desde: 1000, recientes: 0 }), []);
});

test("una devolución que llega mientras se entrega no deja nada en la cuenta", async () => {
  const e = base();
  await crearCompra(e, { orden: "O1", cuenta: "ana", centavos: 1000, ahora: 1000 });
  const cruzada = {
    exec: (ddl) => e.exec(ddl),
    async execute(sql, args) {
      if (/INSERT OR IGNORE INTO tcg_fragmento/.test(sql) && args.includes("compra:O1") && (await leerCompra(e, "O1")).estado !== "revertida") {
        await revertirCompra(e, "O1");
      }
      return e.execute(sql, args);
    },
  };
  assert.equal((await entregarCompra(cruzada, "O1", { captura: "C1" })).estado, "revertida");
  assert.deepEqual(await saldoDe(e, "ana"), { lunar: 0, solar: 0 });
  assert.deepEqual(await clases(e), []);
});

test("una entrega que termina mientras se devuelve tampoco deja nada", async () => {
  const e = base();
  await crearCompra(e, { orden: "O1", cuenta: "ana", centavos: 1000, ahora: 1000 });
  const cruzada = {
    exec: (ddl) => e.exec(ddl),
    async execute(sql, args) {
      if (sql.startsWith("UPDATE tcg_compra SET estado = 'revertida'")) {
        await entregarCompra(e, "O1", { captura: "C1" });
      }
      return e.execute(sql, args);
    },
  };
  assert.equal((await revertirCompra(cruzada, "O1")).estado, "revertida");
  assert.deepEqual(await saldoDe(e, "ana"), { lunar: 0, solar: 0 });
});

test("de una compra a medias se acuerda un día; de una aprobada sin cobrar, hasta que se resuelva", async () => {
  const e = base();
  for (const [orden, estado, creada] of [
    ["vieja", "creada", 1000],
    ["reciente", "creada", 5000],
    ["aprobada", "sin_cobrar", 1000],
    ["rechazada", "descartada", 5000],
  ]) {
    await crearCompra(e, { orden, cuenta: "ana", centavos: 500, ahora: creada });
    await marcarCompra(e, orden, { estado });
  }
  assert.deepEqual((await comprasEnElAire(e, "ana", { desde: 0, recientes: 4000 })).map((c) => c.orden), ["aprobada", "reciente"]);
  assert.deepEqual((await listarCompras(e, { desde: 0 })).compras.map((c) => c.orden), ["aprobada"]);
  // Rechazada o caducada, si el comprador vuelve con otra forma de pago se entrega igual.
  assert.equal((await entregarCompra(e, "rechazada")).estado, "pagada");
});

test("la lista del mantenedor suma solo lo cobrado y no enseña las que se abandonaron", async () => {
  const e = base();
  await comprar(e, "vieja", 500, 1000);
  await comprar(e, "nueva", 1000, 5000);
  await comprar(e, "devuelta", 5000, 6000);
  await revertirCompra(e, "devuelta");
  await crearCompra(e, { orden: "abandonada", cuenta: "ana", centavos: 500, ahora: 7000 });
  const r = await listarCompras(e, { desde: 4000 });
  assert.deepEqual(r.compras.map((c) => c.orden), ["devuelta", "nueva", "vieja"]);
  assert.deepEqual([r.pagadas, r.centavos, r.centavosDelMes], [2, 1500, 1000]);
  assert.deepEqual((await comprasCon(e, ["C-nueva", "vieja", "x"])).map((c) => c.orden).toSorted(), ["nueva", "vieja"]);
  assert.deepEqual(await comprasCon(e, []), []);
  await crearCompra(e, { orden: "otra", cuenta: "ana", centavos: 500, ahora: 7001 + 30 * DIA });
  assert.equal(await leerCompra(e, "abandonada"), null);
});

test("un pago a mano se entrega una vez aunque se repita o se corte, y se puede deshacer", async () => {
  const e = base();
  const db = new DatabaseSync(":memory:");
  db.exec("CREATE TABLE vtuber (id INTEGER PRIMARY KEY, slug TEXT, name TEXT); INSERT INTO vtuber VALUES (7, 'nio', 'Nio'), (8, 'sol', 'Sol')");
  const { cuenta } = await abrirSesionDeJuego(e, { fichas: [7], email: "nio@example.com" });
  const pago = { slug: "nio", centavos: 2500, id: "0f8fad5b-d9cb-469f-a165-70867728950e" };

  await assert.rejects(registrarPago(seCorta(e, /INSERT OR IGNORE INTO tcg_fragmento/), db, pago, "mad"), /corte/);
  const aMedias = await comprasParaAdmin(e, db);
  assert.deepEqual([aMedias.compras[0].estado, aMedias.pagadas], ["creada", 0]);
  // La limpieza de las abandonadas no se lleva un pago que ya se recibió.
  await crearCompra(e, { orden: "otra", cuenta, centavos: 500, ahora: Date.now() + 31 * DIA });
  assert.equal((await comprasParaAdmin(e, db)).compras.length, 1);
  await registrarPago(e, db, pago, "mad");
  const r = await registrarPago(e, db, pago, "mad");
  assert.deepEqual([r.compras.length, r.compras[0].nombre, r.compras[0].autor, r.compras[0].estado, r.centavosDelMes], [1, "Nio", "mad", "pagada", 2500]);
  assert.equal("cuenta" in r.compras[0], false);
  assert.deepEqual(await saldoDe(e, cuenta), { lunar: 0, solar: 2500 });

  const tras = await deshacerCompra(e, db, r.compras[0].orden);
  assert.deepEqual([tras.compras[0].estado, tras.centavos], ["revertida", 0]);
  assert.deepEqual(await saldoDe(e, cuenta), { lunar: 0, solar: 0 });

  await assert.rejects(registrarPago(e, db, { ...pago, slug: "sol" }, "mad"), { code: "sin_cuenta" });
  await assert.rejects(registrarPago(e, db, { ...pago, slug: "nadie" }, "mad"), { code: "ficha_no_encontrada" });
  await assert.rejects(registrarPago(e, db, { ...pago, centavos: 50001 }, "mad"), { code: "pago_invalido" });
  await assert.rejects(registrarPago(e, db, { ...pago, id: "x' OR 1" }, "mad"), { code: "pago_invalido" });
  await assert.rejects(registrarPago(e, db, null, "mad"), { code: "pago_invalido" });
  await assert.rejects(deshacerCompra(e, db, "no-existe"), { code: "compra_no_encontrada" });
});
