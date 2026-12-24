// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
// Revisa el DNS del correo saliente (SPF, DKIM, DMARC, MX y nombre inverso). Sale con error si algo está mal.
// Uso: node scripts/correo-dns.mjs [dominio]. Lo corre cada semana .github/workflows/correo-dns.yml.
import dns from "node:dns/promises";

import { revisarDnsDelCorreo } from "./lib/correo-dns.mjs";

const SIGNO = { bien: "✓", aviso: "⚠", mal: "✖" };

try {
  const filas = await revisarDnsDelCorreo({ dominio: process.argv[2] ?? "vtuberdex.com", dns });
  for (const { clave, nivel, detalle } of filas) {
    console.log(`${SIGNO[nivel]} ${clave}: ${detalle}`);
  }
  if (filas.some((f) => f.nivel === "mal")) {
    console.error("\nCómo arreglarlo: docs/operacion.md, «Que los correos lleguen».");
    process.exitCode = 1;
  }
} catch (error) {
  console.error(`✖ el DNS no contestó: ${error.message}`);
  process.exitCode = 1;
}
