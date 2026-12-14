// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/**
 * Revisa el entorno actual con el mismo esquema que valida el arranque (`lib/entorno.mjs`).
 * Útil en la VPS ANTES de desplegar un cambio del esquema:
 *
 *   set -a; . /etc/vtuberdex.env; set +a; node scripts/revisar-entorno.mjs
 *
 * Imprime nombres de variables y problemas, nunca valores. Sale con código 1 si hay errores.
 */
import { revisarEntorno } from "../lib/entorno.mjs";

const r = revisarEntorno(process.env);
for (const a of r.advertencias) {
  console.warn(`aviso: ${a}`);
}
for (const e of r.errores) {
  console.error(`error: ${e}`);
}
console.log(r.ok ? "entorno válido" : "entorno NO válido");
process.exitCode = r.ok ? 0 : 1;
