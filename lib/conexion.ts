// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/**
 * ¿La conexión pide no gastar? Con «ahorro de datos» o en 2G no se adelanta nada que el visitante no haya
 * pedido (imágenes de las páginas vecinas del catálogo, la mesa 3D del juego). Safari y Firefox no exponen
 * `navigator.connection`: ahí se responde que no.
 */
export function conexionQueAhorra(): boolean {
  const c = (
    globalThis.navigator as
      | (Navigator & {
          connection?: { saveData?: boolean; effectiveType?: string };
        })
      | undefined
  )?.connection;
  return c?.saveData === true || /(^|-)2g$/.test(c?.effectiveType ?? "");
}
