// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/**
 * DDL perezoso por ejecutor: cada módulo con tablas propias (solicitudes, borradores, likes…)
 * crea las suyas la primera vez que las toca, sin un paso de migración aparte.
 *
 * Se memoiza como PROMESA por ejecutor (dos peticiones a la vez esperan el mismo `exec`); si
 * falla se suelta, para no dejar rotas las lecturas siguientes. Sin dependencias: lo importan
 * tanto el servidor como las rutas de `lib/`.
 *
 * `cambios`: los `ALTER TABLE … ADD COLUMN` para las tablas que nacieron antes que esas columnas. Se repiten en cada
 * arranque; que la columna ya exista no es un error.
 */
export function preparadorDeTablas(ddl, cambios = []) {
  const tablasListas = new WeakMap();
  const preparar = async (ejecutor) => {
    await ejecutor.exec(ddl);
    for (const sql of cambios) {
      await Promise.resolve(ejecutor.execute(sql)).catch((error) => {
        if (!/duplicate column name/i.test(String(error?.message ?? error))) {
          throw error;
        }
      });
    }
  };
  return async function conTablas(ejecutor) {
    if (!tablasListas.has(ejecutor)) {
      const promesa = preparar(ejecutor).catch((error) => {
        tablasListas.delete(ejecutor);
        throw error;
      });
      tablasListas.set(ejecutor, promesa);
    }
    await tablasListas.get(ejecutor);
    return ejecutor;
  };
}
