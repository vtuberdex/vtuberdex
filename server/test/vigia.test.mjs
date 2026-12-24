// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/** El vigía: cuándo avisa, cuándo calla y qué mira. */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, utimesSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import path from "node:path";
import { beforeEach, test } from "node:test";

import {
  decidir,
  revisarDespliegue,
  revisarErrores,
  revisarRespaldo,
  revisarWeb,
  textoDelAviso,
} from "../../scripts/lib/vigia.mjs";

const MIN = 60 * 1000;
const T0 = Date.parse("2026-12-24T12:00:00Z");
const mal = (clave = "disco", extra = {}) => ({ clave, ok: false, detalle: "queda poco", ...extra });
const bien = (clave = "disco") => ({ clave, ok: true, detalle: "bien" });
let dir;
beforeEach(() => {
  dir = mkdtempSync(path.join(tmpdir(), "vigia-"));
});

test("avisa una vez al fallar, calla mientras sigue igual y avisa al recuperarse", () => {
  let r = decidir({}, [mal()], T0);
  assert.deepEqual(r.avisos.map((a) => a.tipo), ["falla"]);
  r = decidir(r.estado, [mal()], T0 + 2 * MIN);
  assert.deepEqual(r.avisos, []);
  r = decidir(r.estado, [bien()], T0 + 30 * MIN);
  assert.deepEqual(r.avisos.map((a) => [a.tipo, a.duracion]), [["vuelve", 30 * MIN]]);
  assert.deepEqual(decidir(r.estado, [bien()], T0 + 32 * MIN).avisos, []);
});

test("un problema que dura se recuerda cada 12 horas", () => {
  const { estado } = decidir({}, [mal()], T0);
  assert.deepEqual(decidir(estado, [mal()], T0 + 11 * 60 * MIN).avisos, []);
  assert.deepEqual(decidir(estado, [mal()], T0 + 12 * 60 * MIN).avisos.map((a) => a.tipo), ["sigue"]);
});

test("lo que pide varias vueltas seguidas no avisa por un tropiezo (la web se reinicia al publicar)", () => {
  const web = () => mal("web", { seguidas: 2 });
  let r = decidir({}, [web()], T0);
  assert.deepEqual(r.avisos, []);
  // Se recuperó sola: ni aviso de falla ni de vuelta.
  assert.deepEqual(decidir(r.estado, [bien("web")], T0 + 2 * MIN).avisos, []);
  r = decidir(r.estado, [web()], T0 + 2 * MIN);
  assert.deepEqual(r.avisos.map((a) => a.tipo), ["falla"]);
});

test("lo que no se pudo revisar no avisa ni da por resuelto lo que fallaba", () => {
  const nose = { clave: "disco", ok: null, detalle: "sin permiso" };
  assert.deepEqual(decidir({}, [nose], T0).avisos, []);
  const { estado } = decidir({}, [mal()], T0);
  const r = decidir(estado, [nose], T0 + MIN);
  assert.deepEqual(r.avisos, []);
  assert.deepEqual(decidir(r.estado, [bien()], T0 + 2 * MIN).avisos.map((a) => a.tipo), ["vuelve"]);
});

test("el texto dice qué pasa, desde cuándo y qué hacer", () => {
  const { avisos } = decidir({}, [mal("disco", { hacer: "Borra copias viejas." })], T0);
  const t = textoDelAviso(avisos);
  assert.match(t, /queda poco/);
  assert.match(t, /Borra copias viejas/);
});

const servir = async (responder) => {
  const s = createServer(responder);
  await new Promise((r) => s.listen(0, "127.0.0.1", r));
  return { base: `http://127.0.0.1:${s.address().port}`, cerrar: () => new Promise((r) => s.close(r)) };
};

test("la web: bien solo si responde 200 y el catálogo tiene fichas", async () => {
  let cuerpo = { status: "ok", vtubers: 785 };
  let codigo = 200;
  const { base, cerrar } = await servir((_, res) => {
    res.writeHead(codigo, { "content-type": "application/json" });
    res.end(JSON.stringify(cuerpo));
  });
  const ver = () => revisarWeb({ clave: "web", url: `${base}/api/health` });
  assert.equal((await ver()).ok, true);
  cuerpo = { status: "ok", vtubers: 0 };
  assert.equal((await ver()).ok, false);
  codigo = 502;
  assert.match((await ver()).detalle, /502/);
  await cerrar();
  assert.equal((await ver()).ok, false);
});

const respaldo = (datos) => {
  writeFileSync(path.join(dir, "ultimo.json"), JSON.stringify(datos));
  return revisarRespaldo({ carpeta: dir, ahora: T0 });
};
const hace = (h) => new Date(T0 - h * 60 * MIN).toISOString();

test("el respaldo: falla si no hay, si falló, si es viejo o si no salió la copia externa", () => {
  assert.equal(revisarRespaldo({ carpeta: dir, ahora: T0 }).ok, false);
  assert.equal(respaldo({ ok: true, ultimoBueno: hace(5), remoto: null }).ok, true);
  assert.equal(respaldo({ ok: true, ultimoBueno: hace(30), remoto: null }).ok, false);
  assert.match(respaldo({ ok: false, ultimoBueno: hace(5), error: "no hay espacio" }).detalle, /no hay espacio/);
  assert.match(respaldo({ ok: true, ultimoBueno: hace(5), remoto: { ok: false, error: "rclone copyto: 401" } }).detalle, /401/);
});

test("los errores de la web: pocos no avisan, una racha sí, y un correo que no salió avisa siempre", () => {
  const archivo = path.join(dir, "errores-web.jsonl");
  const poner = (n, mensaje, h = 0.05) => writeFileSync(archivo, `${JSON.stringify({ cuando: hace(h), mensaje })}\n`.repeat(n));
  const ver = () => revisarErrores({ archivo, ahora: T0 });
  assert.equal(ver().ok, true);
  poner(4, "[game] algo");
  assert.equal(ver().ok, true);
  poner(5, "[game] algo");
  assert.match(ver().detalle, /\[game\] algo.*5/);
  poner(50, "[game] algo", 2);
  assert.equal(ver().ok, true, "los de hace dos horas ya no cuentan");
  poner(1, "[mi-ficha] no se pudo enviar el enlace: 550");
  assert.equal(ver().ok, false);
  writeFileSync(archivo, '{"cuando": a medio escribir');
  assert.equal(ver().ok, true);
});

test("el despliegue: avisa si lo último fue un fallo, no si ya se publicó otro bien", () => {
  const poner = (n, seg) => {
    writeFileSync(path.join(dir, n), "abcdef1234567");
    utimesSync(path.join(dir, n), seg, seg);
  };
  assert.equal(revisarDespliegue({ carpeta: dir }).ok, true);
  poner("web.desplegado", 1000);
  poner("web.fallido", 2000);
  assert.match(revisarDespliegue({ carpeta: dir }).detalle, /abcdef1/);
  poner("web.desplegado", 3000);
  assert.equal(revisarDespliegue({ carpeta: dir }).ok, true);
});

test("el comando avisa por Discord y por correo, no repite, y reintenta si no pudo avisar", async () => {
  const recibidos = [];
  let falla = false;
  const { base, cerrar } = await servir((req, res) => {
    let b = "";
    req.on("data", (d) => (b += d));
    req.on("end", () => {
      if (req.method === "POST") {
        recibidos.push(JSON.parse(b));
      }
      res.writeHead(falla ? 500 : 204);
      res.end();
    });
  });
  const bin = path.join(dir, "bin");
  mkdirSync(bin);
  const buzon = path.join(dir, "correo.txt");
  writeFileSync(path.join(bin, "sendmail"), `#!/bin/sh\ncat >> ${buzon}\n`, { mode: 0o755 });
  const { spawn } = await import("node:child_process");
  const correr = (extra = {}) =>
    new Promise((r) => {
      const p = spawn(process.execPath, [path.resolve(import.meta.dirname, "../../scripts/vigilar.mjs")], {
        env: {
          ...process.env,
          VTD_VIGIA_SOLO: "respaldo",
          VTD_VIGIA_ESTADO: path.join(dir, "estado.json"),
          VTD_RESPALDO_DIR: path.join(dir, "nada"),
          VTD_VIGIA_DISCORD: `${base}/hook`,
          VTD_VIGIA_SENDMAIL: path.join(bin, "sendmail"),
          ...extra,
        },
      });
      p.on("close", r);
    });
  falla = true;
  assert.notEqual(await correr(), 0, "sin ningún canal que funcione sale con error");
  assert.equal(recibidos.length, 1);
  falla = false;
  assert.equal(await correr({ VTD_VIGIA_CORREO: "ana@example.com" }), 0);
  assert.equal(recibidos.length, 2, "lo reintenta porque el primero no llegó");
  assert.deepEqual(recibidos[1].allowed_mentions, { parse: [] });
  assert.match(readFileSync(buzon, "utf8"), /^To: ana@example\.com$/m);
  assert.equal(await correr(), 0);
  assert.equal(recibidos.length, 2, "ya avisado: calla");
  await cerrar();
});

test("--seco enseña todo y no avisa ni guarda nada", () => {
  const r = spawnSync(process.execPath, [path.resolve(import.meta.dirname, "../../scripts/vigilar.mjs"), "--seco"], {
    encoding: "utf8",
    env: { ...process.env, VTD_VIGIA_SOLO: "respaldo,despliegue", VTD_VIGIA_ESTADO: path.join(dir, "e.json"), VTD_RESPALDO_DIR: dir },
  });
  assert.match(r.stdout, /respaldo/);
  assert.throws(() => readFileSync(path.join(dir, "e.json")));
});
