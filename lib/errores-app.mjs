// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/**
 * Deja en un archivo lo que la web registra con `console.error`, para que `scripts/vigilar.mjs` avise cuando falla algo
 * que no tumba la web (un sobre que no se guarda, un correo que no sale). Se engancha a `console.error` y no a
 * `onRequestError` porque casi todos los fallos se atrapan en su ruta y ahí solo queda ese registro.
 *
 * El archivo se manda por Discord y correo, así que se guarda sin correos, códigos ni enlaces con token (`limpiar`).
 */
import { appendFileSync, renameSync, statSync } from "node:fs";
import { join } from "node:path";

export const ARCHIVO_DE_ERRORES = "errores-web.jsonl";
const TOPE_BYTES = 512 * 1024;
const LARGO_MAXIMO = 400;
const PUESTO = Symbol.for("vtuberdex.errores-app");

/** Una línea legible y sin datos de nadie. */
export function limpiar(texto) {
  return String(texto)
    .slice(0, LARGO_MAXIMO * 10)
    .replace(/[^\s@<>"'()]+@[^\s@<>"'()]+/g, "‹correo›")
    .replace(/#[a-z]+=[^\s"')]+/gi, "#‹token›")
    .replace(/\b[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}\b/g, "‹código›")
    .replace(/[A-Za-z0-9_-]{20,}/g, (m) => (/[a-z]/.test(m) && /[A-Z]/.test(m) && /\d/.test(m) ? "‹token›" : m))
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, LARGO_MAXIMO);
}

const comoTexto = (valor) => {
  if (valor instanceof Error) {
    return valor.message;
  }
  if (typeof valor === "string") {
    return valor;
  }
  try {
    return JSON.stringify(valor) ?? String(valor);
  } catch {
    return String(valor);
  }
};

/** Pasado el tope, lo escrito pasa a `.1` (pisa al anterior): una avalancha ocupa como mucho dos topes. */
function recortar(archivo, tope) {
  try {
    if (statSync(archivo).size >= tope) {
      renameSync(archivo, `${archivo}.1`);
    }
  } catch {
    // todavía no existe
  }
}

/** Engancha `console.error`. Escribe en el acto: un proceso que se está cayendo no llega a vaciar una cola. */
export function registrarErrores(carpeta, { tope = TOPE_BYTES } = {}) {
  const consola = console.error;
  if (consola[PUESTO]) {
    return;
  }
  const archivo = join(carpeta, ARCHIVO_DE_ERRORES);
  const conRegistro = (...partes) => {
    consola(...partes);
    try {
      const mensaje = limpiar(partes.map(comoTexto).join(" "));
      if (/^\(node:\d+\) \w*Warning/.test(mensaje)) {
        return; // avisos del propio Node al arrancar, no fallos de la web
      }
      recortar(archivo, tope);
      appendFileSync(archivo, `${JSON.stringify({ cuando: new Date().toISOString(), mensaje })}\n`, { mode: 0o640 });
    } catch {
      // Sin sitio o sin permiso: el error ya salió por la consola, que es lo que no se puede perder.
    }
  };
  conRegistro[PUESTO] = true;
  console.error = conRegistro;
}
