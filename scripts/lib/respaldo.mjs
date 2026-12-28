// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/**
 * Respaldo y restauración de la base local: la ÚNICA copia de las ediciones, las imágenes del mantenedor y las
 * cuentas, mazos y sobres del juego. La usan `scripts/respaldo-db.mjs` y `scripts/restaurar-db.mjs`; la prueba de
 * punta a punta está en `server/test/respaldo.test.mjs`.
 *
 * Solo módulos de Node: tiene que poder correr sin `node_modules`, que es como estará la VPS el día que haga falta.
 */
import {
  chmodSync,
  chownSync,
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  renameSync,
  rmSync,
  statSync,
  statfsSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";
import { DatabaseSync } from "node:sqlite";

const COPIA = /^turso-local-(\d{4}-\d{2}-\d{2})-\d{2}-\d{2}-\d{2}\.db$/;
const PARCIAL = ".parcial";
const DIA_MS = 24 * 60 * 60 * 1000;
/** Lo que se guarda si no se dice otra cosa: con una copia cada 6 h, dos días enteros y luego una por día y semana. */
export const RETENCION = { recientes: 8, dias: 14, semanas: 8 };

const sello = (fecha = new Date()) => fecha.toISOString().slice(0, 19).replace(/[:T]/g, "-");
const espacioLibre = (carpeta) => {
  const { bavail, bsize } = statfsSync(carpeta);
  return bavail * bsize;
};
const mb = (bytes) => `${(bytes / 1048576).toFixed(0)} MB`;

/** Falla si el archivo no es una base entera. Un archivo cortado puede fallar al abrir o al revisar. */
function exigirIntegra(ruta) {
  let estado;
  try {
    const db = new DatabaseSync(ruta, { readOnly: true });
    try {
      estado = db.prepare("PRAGMA integrity_check").get().integrity_check;
    } finally {
      db.close();
    }
  } catch (error) {
    estado = error.message;
  }
  if (estado !== "ok") {
    throw new Error(`la copia ${ruta} está dañada: ${estado}`);
  }
}

/** Rutas de las copias terminadas, de la más vieja a la más nueva (el sello ISO ordena por fecha). */
export function listarCopias(carpeta) {
  if (!existsSync(carpeta)) {
    return [];
  }
  return readdirSync(carpeta)
    .filter((f) => COPIA.test(f))
    .sort()
    .map((f) => join(carpeta, f));
}

/**
 * Nombres que se pueden borrar: se quedan las `recientes` últimas, la última de cada uno de los `dias` más nuevos y
 * la última de cada una de las `semanas` más nuevas. Se cuentan los días que TIENEN copia, no los del calendario: si
 * el respaldo estuvo parado un mes, lo viejo es lo único que hay y no se borra.
 */
export function copiasQueSobran(nombres, { recientes, dias, semanas } = RETENCION) {
  const orden = nombres.filter((n) => COPIA.test(n)).sort().reverse();
  const quedan = new Set(orden.slice(0, recientes));
  const unaPor = (clave, cuantas) => {
    const vistas = new Set();
    for (const n of orden) {
      const c = clave(COPIA.exec(n)[1]);
      if (!vistas.has(c) && vistas.size < cuantas) {
        vistas.add(c);
        quedan.add(n);
      }
    }
  };
  unaPor((dia) => dia, dias);
  unaPor((dia) => Math.floor(Date.parse(dia) / DIA_MS / 7), semanas);
  return orden.filter((n) => !quedan.has(n));
}

/**
 * Copia consistente con el servicio encendido (`VACUUM INTO` incluye lo que sigue en el `-wal`). Solo toma el nombre
 * definitivo cuando pasó la revisión: una copia a medias no cuenta ni empuja fuera a una buena. Carpeta y copias
 * quedan cerradas a los demás usuarios porque llevan correos y nombres civiles.
 */
export function crearRespaldo({ origen, carpeta, ahora = new Date(), libres = espacioLibre }) {
  if (!existsSync(origen)) {
    throw new Error(`la base ${origen} no existe`);
  }
  mkdirSync(carpeta, { recursive: true });
  chmodSync(carpeta, 0o700);
  for (const f of readdirSync(carpeta)) {
    if (f.startsWith("turso-local-") && f.endsWith(PARCIAL)) {
      rmSync(join(carpeta, f));
    } else if (COPIA.test(f)) {
      chmodSync(join(carpeta, f), 0o600);
    }
  }
  const pesoWal = existsSync(`${origen}-wal`) ? statSync(`${origen}-wal`).size : 0;
  const necesita = Math.ceil((statSync(origen).size + pesoWal) * 1.2);
  const hay = libres(carpeta);
  if (hay < necesita) {
    throw new Error(`no hay espacio para la copia en ${carpeta}: hacen falta ${mb(necesita)} y quedan ${mb(hay)}`);
  }
  const ruta = join(carpeta, `turso-local-${sello(ahora)}.db`);
  const parcial = ruta + PARCIAL;
  try {
    const db = new DatabaseSync(origen, { readOnly: true });
    try {
      db.exec(`VACUUM INTO '${parcial.replaceAll("'", "''")}'`);
    } finally {
      db.close();
    }
    chmodSync(parcial, 0o600);
    exigirIntegra(parcial);
    renameSync(parcial, ruta);
  } catch (error) {
    rmSync(parcial, { force: true });
    throw error;
  }
  return { ruta, bytes: statSync(ruta).size };
}

/** Borra las copias que sobran y devuelve cuántas quedan. */
export function aplicarRetencion(carpeta, reglas = RETENCION) {
  const nombres = listarCopias(carpeta).map((r) => basename(r));
  const sobran = copiasQueSobran(nombres, reglas);
  for (const n of sobran) {
    rmSync(join(carpeta, n));
  }
  return nombres.length - sobran.length;
}

function filasPorTabla(ruta) {
  const db = new DatabaseSync(ruta, { readOnly: true });
  try {
    const tablas = db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name").all();
    return Object.fromEntries(
      tablas.map(({ name }) => [name, Number(db.prepare(`SELECT COUNT(*) AS n FROM "${name.replaceAll('"', '""')}"`).get().n)]),
    );
  } finally {
    db.close();
  }
}

/**
 * Restaura la copia en una carpeta temporal, la revisa entera y la compara con la base viva (si se da). La viva sigue
 * cambiando, así que no se exige el mismo número de filas: es problema que falte una tabla o que venga vacía una que
 * no lo está.
 */
export function probarCopia({ copia, viva = null }) {
  const dir = mkdtempSync(join(tmpdir(), "vtd-prueba-respaldo-"));
  try {
    const restaurada = join(dir, "restaurada.db");
    restaurar({ copia, destino: restaurada });
    const tablas = filasPorTabla(restaurada);
    const problemas = [];
    if (!Object.keys(tablas).length) {
      problemas.push("la copia no tiene ninguna tabla");
    }
    for (const [tabla, n] of Object.entries(viva ? filasPorTabla(viva) : {})) {
      if (!(tabla in tablas)) {
        problemas.push(`falta la tabla ${tabla} (la base viva tiene ${n} filas)`);
      } else if (n > 0 && tablas[tabla] === 0) {
        problemas.push(`la tabla ${tabla} viene vacía (la base viva tiene ${n} filas)`);
      }
    }
    return { tablas, problemas };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/**
 * Pone una copia en el sitio de la base. La que había NO se borra: se aparta con su `-wal` y su `-shm` (un `-wal`
 * viejo junto a la base restaurada la corrompería) y se devuelve su ruta. Hereda dueño y permisos de la anterior,
 * o los de la carpeta si ya no hay base. El servicio tiene que estar APAGADO: lo comprueba `restaurar-db.mjs`.
 */
export function restaurar({ copia, destino, ahora = new Date() }) {
  exigirIntegra(copia);
  const habia = existsSync(destino);
  const modelo = statSync(habia ? destino : dirname(destino));
  const nueva = `${destino}.nueva`;
  try {
    copyFileSync(copia, nueva);
    chmodSync(nueva, habia ? modelo.mode & 0o777 : 0o660);
    const { uid, gid } = statSync(nueva);
    if (uid !== modelo.uid || gid !== modelo.gid) {
      chownSync(nueva, modelo.uid, modelo.gid);
    }
    exigirIntegra(nueva);
  } catch (error) {
    rmSync(nueva, { force: true });
    if (error.code === "EPERM") {
      throw new Error(`no puedo dejar la base a nombre de su dueño (uid ${modelo.uid}): repítelo con sudo`, { cause: error });
    }
    throw error;
  }
  const apartada = `${destino}.antes-${sello(ahora)}`;
  for (const cola of ["", "-wal", "-shm"]) {
    if (existsSync(destino + cola)) {
      renameSync(destino + cola, apartada + cola);
    }
  }
  renameSync(nueva, destino);
  return { apartada: habia ? apartada : null };
}
