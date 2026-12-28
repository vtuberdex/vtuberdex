// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/** Respaldo y restauración de punta a punta: lo que se restaura tiene que servir para jugar, no solo pesar lo mismo. */
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, statSync, truncateSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { DatabaseSync } from "node:sqlite";
import { beforeEach, test } from "node:test";

import { copiasQueSobran, crearRespaldo, listarCopias, probarCopia, restaurar } from "../../scripts/lib/respaldo.mjs";
import { ejecutorSqlite } from "../src/solicitudes.mjs";
import { abrirSesionDeJuego, guardarMazoDeCuenta, mazosDeCuenta, sesionDeJuego } from "../src/tcg-cuentas.mjs";
import { abrirSobre, coleccionDeCuenta, darSobre, sobresDeCuenta } from "../src/tcg-sobres.mjs";

const raiz = path.resolve(import.meta.dirname, "../..");
let dir;
let origen;
let carpeta;
let db;
let e;
let token;
let cuenta;

/** Una base como la de producción: WAL abierto (el servicio sigue encendido) con cuenta, mazo y sobres. */
beforeEach(async () => {
  dir = mkdtempSync(path.join(tmpdir(), "respaldo-"));
  origen = path.join(dir, "turso-local.db");
  carpeta = path.join(dir, "copias");
  db = new DatabaseSync(origen);
  db.exec("PRAGMA journal_mode = WAL; PRAGMA wal_autocheckpoint = 0;");
  e = ejecutorSqlite(db);
  ({ token, cuenta } = await abrirSesionDeJuego(e, { fichas: [7], email: "ana@example.com" }));
  await guardarMazoDeCuenta(e, { cuenta, datos: '{"nombre":"Mi mazo"}' });
  await darSobre(e, { cuenta, origen: "duelo:a", tope: 3 });
  await darSobre(e, { cuenta, origen: "duelo:b", tope: 3 });
  const [{ id }] = await sobresDeCuenta(e, cuenta);
  await abrirSobre(e, { cuenta, id, sortear: async () => ["v:ana", "v:beto"] });
});

const loQueTiene = async (ruta) => {
  const otra = new DatabaseSync(ruta);
  const ej = ejecutorSqlite(otra);
  const r = {
    sesion: (await sesionDeJuego(ej, token))?.cuenta,
    mazos: (await mazosDeCuenta(ej, cuenta)).length,
    sobres: (await sobresDeCuenta(ej, cuenta)).length,
    coleccion: await coleccionDeCuenta(ej, cuenta),
  };
  otra.close();
  return r;
};

test("se pierde la base y se recupera la cuenta con su mazo, su colección y sus sobres", async () => {
  assert.ok(statSync(`${origen}-wal`).size > 0, "lo guardado sigue en el -wal: copiar solo el .db lo perdería");
  const { ruta } = crearRespaldo({ origen, carpeta });
  db.close();
  writeFileSync(origen, "basura");
  restaurar({ copia: ruta, destino: origen });
  assert.deepEqual(await loQueTiene(origen), { sesion: cuenta, mazos: 1, sobres: 1, coleccion: { "v:ana": 1, "v:beto": 1 } });
});

test("restaurar aparta la base que había, con su -wal, y no la borra", async () => {
  const { ruta } = crearRespaldo({ origen, carpeta });
  await darSobre(e, { cuenta, origen: "duelo:c", tope: 9 });
  // Sin cerrar la conexión: así queda el -wal que dejaría una caída.
  const { apartada } = restaurar({ copia: ruta, destino: origen });
  assert.ok(!existsSync(`${origen}-wal`), "un -wal viejo encima de la base restaurada la corrompería");
  assert.equal((await loQueTiene(apartada)).sobres, 2);
  assert.equal((await loQueTiene(origen)).sobres, 1);
});

test("restaurar conserva los permisos de la base que había", () => {
  const { ruta } = crearRespaldo({ origen, carpeta });
  spawnSync("chmod", ["660", origen]);
  restaurar({ copia: ruta, destino: origen });
  assert.equal(statSync(origen).mode & 0o777, 0o660);
});

test("una copia dañada no se restaura y la base actual queda intacta", async () => {
  const { ruta } = crearRespaldo({ origen, carpeta });
  truncateSync(ruta, statSync(ruta).size - 4096);
  assert.throws(() => restaurar({ copia: ruta, destino: origen }), /dañada/);
  assert.equal((await loQueTiene(origen)).mazos, 1);
});

test("la copia guarda correos: solo la lee su dueño", () => {
  const { ruta } = crearRespaldo({ origen, carpeta });
  assert.equal(statSync(carpeta).mode & 0o777, 0o700);
  assert.equal(statSync(ruta).mode & 0o777, 0o600);
});

test("cierra también una carpeta y copias que ya existían abiertas", () => {
  mkdirSync(carpeta, { mode: 0o755 });
  const vieja = path.join(carpeta, "turso-local-2026-12-20-03-30-00.db");
  writeFileSync(vieja, "", { mode: 0o644 });
  crearRespaldo({ origen, carpeta });
  assert.equal(statSync(carpeta).mode & 0o777, 0o700);
  assert.equal(statSync(vieja).mode & 0o777, 0o600);
});

test("sin sitio en el disco no empieza y no deja nada a medias", () => {
  assert.throws(() => crearRespaldo({ origen, carpeta, libres: () => 10 }), /espacio/);
  assert.deepEqual(readdirSync(carpeta), []);
});

test("si el origen no existe, lo dice en vez de crear una base vacía", () => {
  assert.throws(() => crearRespaldo({ origen: path.join(dir, "otra.db"), carpeta }), /no existe/);
});

test("un respaldo que se cortó a la mitad no cuenta como copia y se limpia en el siguiente", () => {
  mkdirSync(carpeta);
  writeFileSync(path.join(carpeta, "turso-local-2026-12-24-03-30-00.db.parcial"), "a medias");
  const { ruta } = crearRespaldo({ origen, carpeta });
  assert.deepEqual(readdirSync(carpeta), [path.basename(ruta)]);
  assert.deepEqual(listarCopias(carpeta), [ruta]);
});

test("la prueba de una copia compara cada tabla con la base viva", () => {
  const { ruta } = crearRespaldo({ origen, carpeta });
  const { tablas, problemas } = probarCopia({ copia: ruta, viva: origen });
  assert.deepEqual(problemas, []);
  assert.equal(tablas.tcg_sobre, 2);
  assert.equal(tablas.tcg_mazo, 1);
});

test("la prueba avisa si a la copia le falta una tabla o la trae vacía", () => {
  const { ruta } = crearRespaldo({ origen, carpeta });
  const c = new DatabaseSync(ruta);
  c.exec("DROP TABLE tcg_mazo; DELETE FROM tcg_sobre;");
  c.close();
  const { problemas } = probarCopia({ copia: ruta, viva: origen });
  assert.equal(problemas.length, 2);
  assert.match(problemas.join("\n"), /tcg_mazo/);
  assert.match(problemas.join("\n"), /tcg_sobre/);
});

test("probar una copia no la modifica ni deja archivos junto a ella", () => {
  const { ruta } = crearRespaldo({ origen, carpeta });
  const antes = readFileSync(ruta);
  probarCopia({ copia: ruta, viva: origen });
  assert.ok(antes.equals(readFileSync(ruta)));
  assert.deepEqual(readdirSync(carpeta), [path.basename(ruta)]);
});

test("retención: las últimas, una por día y una por semana", () => {
  // Cuatro copias al día durante 100 días.
  const copias = [];
  for (let h = 0; h < 100 * 24; h += 6) {
    const s = new Date(Date.UTC(2026, 8, 1, h)).toISOString().slice(0, 19).replace(/[:T]/g, "-");
    copias.push(`turso-local-${s}.db`);
  }
  const sobran = new Set(copiasQueSobran(copias, { recientes: 8, dias: 14, semanas: 8 }));
  const quedan = copias.filter((c) => !sobran.has(c));
  assert.deepEqual(quedan.slice(-8), copias.slice(-8));
  assert.equal(new Set(quedan.map((c) => c.slice(12, 22))).size >= 14, true);
  assert.ok(quedan.length <= 8 + 14 + 8, `quedan ${quedan.length}`);
  const masVieja = Date.parse(quedan[0].slice(12, 22));
  const masNueva = Date.parse(copias.at(-1).slice(12, 22));
  assert.ok(masNueva - masVieja >= 7 * 7 * 864e5, "llega casi dos meses atrás");
});

test("retención: con pocas copias no sobra ninguna", () => {
  assert.deepEqual(copiasQueSobran(["turso-local-2026-12-24-03-30-00.db"], { recientes: 8, dias: 14, semanas: 8 }), []);
});

const correr = (script, args, env = {}) =>
  spawnSync(process.execPath, [path.join(raiz, "scripts", script), ...args], { encoding: "utf8", env: { ...process.env, ...env } });

/** `systemctl` simulado. El autodeploy corre estas pruebas EN la VPS, con la web encendida: sin esto preguntarían por el
    servicio real, fallarían solo allí y ninguna versión se publicaría (pasó de la v1.2.149 a la v1.2.169). */
const conServicios = (encendidos) => {
  const bin = path.join(dir, "bin-systemctl");
  mkdirSync(bin, { recursive: true });
  writeFileSync(path.join(bin, "systemctl"), `#!/bin/sh\nexit ${encendidos ? 0 : 3}\n`, { mode: 0o755 });
  return { PATH: `${bin}:${process.env.PATH}` };
};

test("los comandos: respaldar, probar la última copia y restaurarla", async () => {
  const r = correr("respaldo-db.mjs", [origen, carpeta]);
  assert.equal(r.status, 0, r.stderr);
  const estado = JSON.parse(readFileSync(path.join(carpeta, "ultimo.json"), "utf8"));
  assert.equal(estado.ok, true);
  const p = correr("restaurar-db.mjs", ["--probar", "--destino", origen, "--carpeta", carpeta]);
  assert.equal(p.status, 0, p.stderr);
  assert.match(p.stdout, /tcg_sobre/);
  db.close();
  writeFileSync(origen, "basura");
  const s = correr("restaurar-db.mjs", ["--restaurar", "--destino", origen, "--carpeta", carpeta], conServicios(false));
  assert.equal(s.status, 0, s.stderr);
  assert.equal((await loQueTiene(origen)).sobres, 1);
});

test("con la web encendida, el comando de restaurar se niega y no toca la base", () => {
  crearRespaldo({ origen, carpeta });
  const antes = statSync(origen).mtimeMs;
  const r = correr("restaurar-db.mjs", ["--restaurar", "--destino", origen, "--carpeta", carpeta], conServicios(true));
  assert.notEqual(r.status, 0);
  assert.match(r.stderr, /systemctl stop vtuberdex/);
  assert.equal(statSync(origen).mtimeMs, antes);
});

test("sin decir qué hacer, el comando de restaurar no toca nada", () => {
  crearRespaldo({ origen, carpeta });
  const antes = statSync(origen).mtimeMs;
  const r = correr("restaurar-db.mjs", ["--destino", origen, "--carpeta", carpeta]);
  assert.notEqual(r.status, 0);
  assert.equal(statSync(origen).mtimeMs, antes);
});

test("un respaldo que falla queda anotado, con salida distinta de cero, y no pierde la fecha del último bueno", () => {
  assert.equal(correr("respaldo-db.mjs", [origen, carpeta]).status, 0);
  const bueno = JSON.parse(readFileSync(path.join(carpeta, "ultimo.json"), "utf8"));
  const r = correr("respaldo-db.mjs", [path.join(dir, "no-esta.db"), carpeta]);
  assert.notEqual(r.status, 0);
  const estado = JSON.parse(readFileSync(path.join(carpeta, "ultimo.json"), "utf8"));
  assert.equal(estado.ok, false);
  assert.match(estado.error, /no existe/);
  assert.equal(estado.ultimoBueno, bueno.ultimoBueno);
});

test("la copia externa se sube cifrada por rclone y un fallo ahí no invalida la local", () => {
  const bin = path.join(dir, "bin");
  mkdirSync(bin);
  const registro = path.join(dir, "rclone.log");
  writeFileSync(path.join(bin, "rclone"), `#!/bin/sh\necho "$@" >> ${registro}\nexit \${FALLA:-0}\n`, { mode: 0o755 });
  const env = { PATH: `${bin}:${process.env.PATH}`, VTD_RESPALDO_REMOTO: "cifrado:respaldo" };
  assert.equal(correr("respaldo-db.mjs", [origen, carpeta], env).status, 0);
  assert.match(readFileSync(registro, "utf8"), /copyto .*\.db cifrado:respaldo\/\d{4}-\d\d-\d\d\.db/);
  const r = correr("respaldo-db.mjs", [origen, carpeta], { ...env, FALLA: "3" });
  assert.notEqual(r.status, 0);
  const estado = JSON.parse(readFileSync(path.join(carpeta, "ultimo.json"), "utf8"));
  assert.equal(estado.ok, true);
  assert.equal(estado.remoto.ok, false);
});
