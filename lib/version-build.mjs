// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/**
 * Versión que se congela en el build y se muestra en el pie del sitio.
 *
 * POR QUÉ: el autodeploy de la VPS vive fuera del repo y, si se queda atrás, el sitio sigue sirviendo
 * una versión vieja sin que nada lo diga (pasó el 2026-12-15: tres merges sin publicar). Con la
 * etiqueta en el pie basta mirar la página para saber qué corre.
 *
 * Orden: `VTUBERDEX_VERSION` si viene definida; si no, la etiqueta `v*` exacta del commit (la que
 * crea el job `etiquetar` de CI y publica el autodeploy); si no hay etiqueta, el commit corto
 * (Vercel clona sin etiquetas); y si tampoco hay git, `null` y el pie no muestra nada.
 */
import { execFileSync } from "node:child_process";

/** Ejecuta git y devuelve su salida recortada, o `null` si falla. */
function gitPorDefecto(args) {
  try {
    return execFileSync("git", args, {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
  } catch {
    return null;
  }
}

/**
 * @param {{ env?: Record<string, string | undefined>, git?: (args: string[]) => string | null }} [opciones]
 * @returns {string | null}
 */
export function versionDelBuild({
  env = process.env,
  git = gitPorDefecto,
} = {}) {
  const fija = env.VTUBERDEX_VERSION?.trim();
  if (fija) {
    return fija;
  }
  const etiqueta = git([
    "describe",
    "--tags",
    "--exact-match",
    "--match",
    "v*",
    "HEAD",
  ]);
  if (etiqueta) {
    return etiqueta;
  }
  return git(["rev-parse", "--short", "HEAD"]) || null;
}
