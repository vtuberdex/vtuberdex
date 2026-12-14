// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/**
 * Un EJECUTOR es `{ execute(sql, args) -> { rows, rowsAffected, lastInsertRowid }, exec(sql) }`, la
 * misma forma que el cliente de Turso/libSQL. Este lo implementa sobre un `DatabaseSync` de
 * `node:sqlite`, para que likes, solicitudes y el resto de casos de uso tengan un solo SQL y se
 * prueben contra SQLite en memoria.
 *
 * Era una función duplicada en `lib/likes.mjs` y `server/src/solicitudes.mjs`, y las dos copias ya
 * habían divergido (solo una devolvía `lastInsertRowid`). Esta es la única.
 */
export function ejecutorSqlite(db) {
  return {
    async execute(sql, args = []) {
      const sentencia = db.prepare(sql);
      if (/^\s*select/i.test(sql)) {
        return {
          rows: sentencia.all(...args).map((fila) => ({ ...fila })),
          rowsAffected: 0,
        };
      }
      const info = sentencia.run(...args);
      return {
        rows: [],
        rowsAffected: Number(info.changes),
        lastInsertRowid: info.lastInsertRowid,
      };
    },
    async exec(sql) {
      db.exec(sql);
    },
  };
}
