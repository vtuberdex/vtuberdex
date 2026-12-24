// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
// Respaldo de la base local (la única copia de las ediciones, las imágenes del mantenedor y las cuentas del juego).
// Uso: node scripts/respaldo-db.mjs [origen.db] [carpeta] [recientes]
//   VTD_RESPALDO_REMOTO=remoto:carpeta  sube además una copia por día con rclone (usa un remoto `crypt`: lleva correos)
// Cada copia se PRUEBA restaurándola en una carpeta temporal. El resultado queda en `ultimo.json`, que lee
// `scripts/vigilar.mjs` para avisar si el respaldo falla o deja de correr. Cómo restaurar: docs/operacion.md.
import { spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";

import { RETENCION, aplicarRetencion, crearRespaldo, probarCopia } from "./lib/respaldo.mjs";

const origen = process.argv[2] || `${process.env.HOME}/data/vtuberdex/turso-local.db`;
const carpeta = process.argv[3] || `${process.env.HOME}/backups/vtuberdex`;
const recientes = Number(process.argv[4] ?? RETENCION.recientes);
const remoto = (process.env.VTD_RESPALDO_REMOTO ?? "").replace(/\/+$/, "");
/** Cuánto se guarda fuera. Solo se poda tras una subida buena: si el respaldo se rompe, fuera no se borra nada. */
const DIAS_FUERA = 60;

const archivoDeEstado = join(carpeta, "ultimo.json");
const anterior = (() => {
  try {
    return JSON.parse(readFileSync(archivoDeEstado, "utf8"));
  } catch {
    return {};
  }
})();
const anotar = (estado) => {
  mkdirSync(carpeta, { recursive: true, mode: 0o700 });
  writeFileSync(archivoDeEstado, `${JSON.stringify(estado, null, 2)}\n`, { mode: 0o600 });
};

const rclone = (...args) => {
  const r = spawnSync("rclone", args, { encoding: "utf8", timeout: 30 * 60 * 1000 });
  if (r.status !== 0) {
    throw new Error(`rclone ${args[0]}: ${(r.error?.message ?? r.stderr ?? "").trim().slice(0, 300) || `salió con ${r.status}`}`);
  }
};

function subir(ruta, ahora) {
  try {
    // Una por día: la de las 12 pisa a la de las 6. rclone comprueba tamaño y suma al terminar.
    rclone("copyto", ruta, `${remoto}/${ahora.slice(0, 10)}.db`);
    rclone("delete", remoto, "--include", "*.db", "--min-age", `${DIAS_FUERA}d`);
    return { ok: true, cuando: ahora, ultimoBueno: ahora };
  } catch (error) {
    return { ok: false, cuando: ahora, ultimoBueno: anterior.remoto?.ultimoBueno ?? null, error: error.message };
  }
}

const ahora = new Date().toISOString();
try {
  const { ruta, bytes } = crearRespaldo({ origen, carpeta });
  const { tablas, problemas } = probarCopia({ copia: ruta, viva: origen });
  if (problemas.length) {
    throw new Error(`la copia ${basename(ruta)} no pasa la prueba: ${problemas.join("; ")}`);
  }
  // Se poda DESPUÉS de probar: una copia mala no empuja fuera a ninguna buena.
  const quedan = aplicarRetencion(carpeta, { ...RETENCION, recientes });
  const fuera = remoto ? subir(ruta, ahora) : null;
  anotar({ ok: true, cuando: ahora, ultimoBueno: ahora, archivo: basename(ruta), bytes, remoto: fuera });
  const filas = Object.values(tablas).reduce((a, n) => a + n, 0);
  console.log(`✓ ${ruta} (${(bytes / 1048576).toFixed(0)} MB, ${filas} filas), restaurada y comprobada; ${quedan} copias`);
  if (fuera && !fuera.ok) {
    console.error(`✖ la copia externa falló: ${fuera.error}`);
    process.exitCode = 1;
  }
} catch (error) {
  anotar({ ...anterior, ok: false, cuando: ahora, ultimoBueno: anterior.ultimoBueno ?? null, error: error.message });
  console.error(`✖ ${error.message}`);
  process.exitCode = 1;
}
