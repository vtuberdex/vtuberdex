// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
// Vigía de la VPS: revisa la web, los servicios, el disco, el certificado, el respaldo, la publicación, la cola de
// correo y los errores de la web, y avisa por Discord y/o correo cuando algo se rompe y cuando vuelve.
//   node scripts/vigilar.mjs            una vuelta (la lanza vtuberdex-vigia.timer cada 2 min)
//   node scripts/vigilar.mjs --seco     enseña todo sin avisar ni guardar
//   node scripts/vigilar.mjs --prueba   manda un aviso de prueba por los canales configurados
// Configuración en /etc/vtuberdex-vigia.env (docs/operacion.md): VTD_VIGIA_DISCORD, VTD_VIGIA_CORREO.
// Una VPS caída no puede avisar de sí misma: eso lo cubre .github/workflows/vigia.yml desde fuera.
import { spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { hostname } from "node:os";
import { dirname } from "node:path";

import {
  decidir,
  revisarCertificado,
  revisarColaDeCorreo,
  revisarDespliegue,
  revisarDisco,
  revisarErrores,
  revisarRespaldo,
  revisarServicio,
  revisarWeb,
  textoDelAviso,
} from "./lib/vigia.mjs";

const { env } = process;
const DOMINIO = env.VTD_VIGIA_DOMINIO ?? "vtuberdex.com";
const ESTADO = env.VTD_VIGIA_ESTADO ?? `${env.HOME}/.local/share/vtuberdex-vigia/estado.json`;
const SERVICIOS = (env.VTD_VIGIA_SERVICIOS ?? "vtuberdex nginx exim4").split(/\s+/).filter(Boolean);
const seco = process.argv.includes("--seco");

/** Cada grupo tiene nombre para poder pedir solo algunos (`VTD_VIGIA_SOLO=respaldo,disco`). */
const GRUPOS = {
  web: () => [
    revisarWeb({ clave: "web", url: "http://127.0.0.1:3100/api/health" }),
    revisarWeb({ clave: "web por internet", url: `https://${DOMINIO}/api/health` }),
  ],
  servicios: () => SERVICIOS.map(revisarServicio),
  disco: () => [revisarDisco("/")],
  certificado: () => [revisarCertificado(DOMINIO)],
  respaldo: () => [revisarRespaldo({ carpeta: env.VTD_RESPALDO_DIR ?? `${env.HOME}/backups/vtuberdex` })],
  despliegue: () => [revisarDespliegue({ carpeta: `${env.HOME}/.local/share/vtuberdex-auto` })],
  correo: () => [revisarColaDeCorreo()],
  errores: () => [revisarErrores({ archivo: "/var/lib/vtuberdex/errores-web.jsonl" })],
};

async function avisarPorDiscord(texto) {
  const r = await fetch(env.VTD_VIGIA_DISCORD, {
    method: "POST",
    headers: { "content-type": "application/json" },
    // Sin menciones: el texto de un error no puede llamar a todo el servidor.
    body: JSON.stringify({ content: texto.slice(0, 1900), allowed_mentions: { parse: [] } }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!r.ok) {
    throw new Error(`Discord responde ${r.status}`);
  }
}

function avisarPorCorreo(texto) {
  const de = env.VTD_VIGIA_DE ?? `avisos@${DOMINIO}`;
  const mensaje = [
    `From: VTuberDex avisos <${de}>`,
    `To: ${env.VTD_VIGIA_CORREO}`,
    "Subject: [VTuberDex] aviso del servidor",
    "MIME-Version: 1.0",
    "Content-Type: text/plain; charset=utf-8",
    "Content-Transfer-Encoding: 8bit",
    "",
    texto.replaceAll("**", ""),
    "",
  ].join("\n");
  const r = spawnSync(env.VTD_VIGIA_SENDMAIL ?? "/usr/sbin/sendmail", ["-t", "-i", "-f", de], { input: mensaje, encoding: "utf8", timeout: 20_000 });
  if (r.status !== 0) {
    throw new Error(`sendmail: ${r.error?.message ?? (r.stderr.trim() || `salió con ${r.status}`)}`);
  }
}

/** Manda por todos los canales configurados. Basta con que uno funcione; si ninguno, se lanza. */
async function avisar(texto) {
  const canales = [env.VTD_VIGIA_DISCORD && avisarPorDiscord, env.VTD_VIGIA_CORREO && avisarPorCorreo].filter(Boolean);
  if (!canales.length) {
    throw new Error("sin canales: pon VTD_VIGIA_DISCORD o VTD_VIGIA_CORREO en /etc/vtuberdex-vigia.env");
  }
  const r = await Promise.allSettled(canales.map(async (c) => c(texto)));
  const fallos = r.filter((x) => x.status === "rejected").map((x) => x.reason.message);
  fallos.forEach((f) => console.error(`✖ ${f}`));
  if (fallos.length === canales.length) {
    throw new Error("ningún canal funcionó: se reintenta en la próxima vuelta");
  }
}

function leerEstado() {
  try {
    return JSON.parse(readFileSync(ESTADO, "utf8"));
  } catch {
    return {};
  }
}

async function principal() {
  if (process.argv.includes("--prueba")) {
    await avisar("🔔 Prueba del vigía de VTuberDex: si lees esto, los avisos llegan.");
    console.log("✓ aviso de prueba enviado");
    return;
  }
  const solo = env.VTD_VIGIA_SOLO?.split(",");
  const revisiones = await Promise.all(
    Object.entries(GRUPOS)
      .filter(([nombre]) => !solo || solo.includes(nombre))
      .flatMap(([, revisar]) => revisar()),
  );
  for (const r of revisiones.filter((x) => seco || !x.ok)) {
    console.log(`${r.ok === null ? "?" : r.ok ? "✓" : "✖"} ${r.clave}: ${r.detalle}`);
  }
  if (seco) {
    return;
  }
  const { estado, avisos } = decidir(leerEstado(), revisiones, Date.now());
  if (avisos.length) {
    // Antes de guardar: si no se pudo avisar, el estado queda como estaba y la próxima vuelta lo intenta otra vez.
    await avisar(`${textoDelAviso(avisos)}\n(${hostname()})`);
  }
  mkdirSync(dirname(ESTADO), { recursive: true });
  writeFileSync(`${ESTADO}.nuevo`, JSON.stringify(estado));
  renameSync(`${ESTADO}.nuevo`, ESTADO);
}

try {
  await principal();
} catch (error) {
  console.error(`✖ ${error.message}`);
  process.exitCode = 1;
}
