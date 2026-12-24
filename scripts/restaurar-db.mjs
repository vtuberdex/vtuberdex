// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
// Prueba o restaura una copia de `scripts/respaldo-db.mjs`. Pasos completos: docs/operacion.md.
//   node scripts/restaurar-db.mjs --probar                    restaura la última en una carpeta temporal y la compara
//   node scripts/restaurar-db.mjs --restaurar [--copia X.db]  la pone en producción (con el servicio apagado)
// Otras rutas: --destino <base.db>  --carpeta <copias>. La base que había se aparta, no se borra.
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { parseArgs } from "node:util";

import { listarCopias, probarCopia, restaurar } from "./lib/respaldo.mjs";

/** Los que escriben en la base. Con uno encendido, lo que escriba durante el cambio se pierde o la corrompe. */
const SERVICIOS = ["vtuberdex", "vtuberdex-directos"];

const { values } = parseArgs({
  options: {
    probar: { type: "boolean" },
    restaurar: { type: "boolean" },
    copia: { type: "string" },
    destino: { type: "string", default: "/var/lib/vtuberdex/data/turso-local.db" },
    // Con sudo, HOME es el de root y las copias están en el de quien las hizo.
    carpeta: { type: "string", default: `${process.env.SUDO_USER ? `/home/${process.env.SUDO_USER}` : process.env.HOME}/backups/vtuberdex` },
  },
});

function principal() {
  if (Boolean(values.probar) === Boolean(values.restaurar)) {
    throw new Error("di qué hacer: --probar o --restaurar");
  }
  const copia = values.copia ?? listarCopias(values.carpeta).at(-1);
  if (!copia || !existsSync(copia)) {
    throw new Error(copia ? `la copia ${copia} no existe` : `no hay copias en ${values.carpeta}`);
  }
  if (values.probar) {
    const viva = existsSync(values.destino) ? values.destino : null;
    const { tablas, problemas } = probarCopia({ copia, viva });
    console.log(`Copia: ${copia}`);
    console.table(Object.entries(tablas).map(([tabla, filas]) => ({ tabla, filas })));
    if (problemas.length) {
      throw new Error(`la copia no sirve entera:\n  ${problemas.join("\n  ")}`);
    }
    console.log(viva ? "✓ se restaura entera y tiene todo lo que tiene la base viva" : "✓ se restaura entera (no hay base viva con la que comparar)");
    return;
  }
  const encendidos = SERVICIOS.filter((s) => spawnSync("systemctl", ["is-active", "--quiet", s]).status === 0);
  if (encendidos.length) {
    throw new Error(`apaga antes: sudo systemctl stop ${encendidos.join(" ")}`);
  }
  const { apartada } = restaurar({ copia, destino: values.destino });
  console.log(`✓ restaurada ${copia} en ${values.destino}`);
  if (apartada) {
    console.log(`  la base que había quedó en ${apartada}`);
  }
}

try {
  principal();
} catch (error) {
  console.error(`✖ ${error.message}`);
  process.exitCode = 1;
}
