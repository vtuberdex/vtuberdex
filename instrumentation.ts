// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/**
 * Next llama a `register()` una vez al arrancar el servidor. Aquí se valida el entorno: en
 * producción una variable mal escrita para el arranque con su nombre (ver `lib/entorno.mjs`).
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") {
    return;
  }
  const { validarEntorno } = await import("@/lib/entorno.mjs");
  validarEntorno();
}
