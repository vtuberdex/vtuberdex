// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/**
 * Next llama a `register()` una vez al arrancar el servidor. Aquí se valida el entorno: en
 * producción una variable mal escrita para el arranque con su nombre (ver `lib/entorno.mjs`). También
 * se engancha el registro de errores que lee el vigía de la VPS (`lib/errores-app.mjs`).
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") {
    return;
  }
  const { validarEntorno } = await import("@/lib/entorno.mjs");
  validarEntorno();
  if (process.env.NODE_ENV === "production") {
    const { registrarErrores } = await import("@/lib/errores-app.mjs");
    const { DIRECTORIO_DE_ESTADO } = await import("@/lib/estado-servicio.mjs");
    registrarErrores(DIRECTORIO_DE_ESTADO);
  }
}
