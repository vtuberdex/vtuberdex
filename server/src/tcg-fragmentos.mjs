// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/**
 * FRAGMENTOS y COMPRAS de las cuentas del juego. Los números están en `shared/tcg-fragmentos.mjs`.
 *
 * El saldo es la SUMA de los movimientos: ganar o comprar suma, gastar o devolver el dinero resta, y nada se borra ni
 * se pisa. Cada movimiento tiene un `origen` único por cuenta y tipo, así que repetirlo no cuenta dos veces. Los lunares de
 * cambiar copias extra están en `tcg_extra`, con la copia que costaron: así se gasta y se cobra en una sola escritura. Por lo
 * mismo, tener un cosmético ES haberlo pagado: el movimiento `cosmetico:<id>`.
 *
 * El ejecutor no tiene transacciones, por eso lo que lleva varios pasos (canjear, entregar una compra, deshacerla) se
 * puede cortar a la mitad y repetir: cada paso se hace una sola vez y lo que faltaba se completa. Una compra se marca
 * `pagada` al FINAL, cuando ya se entregó todo.
 *
 * El saldo solar puede quedar en negativo: es quien gastó los fragmentos y después recuperó su dinero. Mientras deba, no tiene
 * sus cosméticos.
 */
import crypto from "node:crypto";

import { cosmeticoPorId } from "../../shared/tcg-cosmeticos.mjs";
import { CENTAVOS_MAXIMOS_A_MANO, enDolares, LUNARES_POR_DIA, LUNARES_POR_SOBRE, solaresPor } from "../../shared/tcg-fragmentos.mjs";

import { preparadorDeTablas } from "./db/tablas.mjs";
import { quitarCosmeticos } from "./tcg-adornos.mjs";
import { cuentaDeFicha, fichasPorCuenta } from "./tcg-cuentas.mjs";
import { TcgError } from "./tcg-habilidades.mjs";
import { darSobre, lunaresPorExtras, origenesPorDar, retirarSobres } from "./tcg-sobres.mjs";

const DDL = `
  CREATE TABLE IF NOT EXISTS tcg_fragmento (
    id        INTEGER PRIMARY KEY,
    cuenta    TEXT NOT NULL,
    tipo      TEXT NOT NULL,
    cantidad  INTEGER NOT NULL,
    origen    TEXT NOT NULL,
    fecha     INTEGER NOT NULL
  );
  CREATE UNIQUE INDEX IF NOT EXISTS idx_tcg_fragmento_origen ON tcg_fragmento (cuenta, tipo, origen);
  CREATE TABLE IF NOT EXISTS tcg_compra (
    orden       TEXT PRIMARY KEY,
    cuenta      TEXT NOT NULL,
    centavos    INTEGER NOT NULL,
    fragmentos  INTEGER NOT NULL,
    carta       TEXT,
    sobres      INTEGER NOT NULL,
    estado      TEXT NOT NULL,
    captura     TEXT,
    creada      INTEGER NOT NULL,
    pagada      INTEGER,
    terminos    TEXT,
    autor       TEXT
  );
  CREATE INDEX IF NOT EXISTS idx_tcg_compra_cuenta ON tcg_compra (cuenta, creada);
  CREATE INDEX IF NOT EXISTS idx_tcg_compra_captura ON tcg_compra (captura);
`;

const DIA_MS = 24 * 60 * 60 * 1000;
/** Un canje cortado a la mitad es de hace poco: no hace falta repasar todos los de su vida. */
const CANJES_A_REPASAR = 20;
const EN_LA_LISTA = 50;
/** Las que se dejaron a medias en PayPal: nunca se cobraron. Un pago a mano a medias no es una de ellas. */
const ABANDONADAS = "estado IN ('creada', 'descartada') AND autor IS NULL";
/** Las que todavía pueden acabar de otra forma. */
const ABIERTAS = "estado IN ('creada', 'cobrando', 'sin_cobrar', 'descartada', 'pendiente')";

const conTablas = preparadorDeTablas(DDL);

/** `{ lunar, solar }`. */
export async function saldoDe(ejecutor, cuenta) {
  const e = await conTablas(ejecutor);
  const { rows } = await e.execute("SELECT tipo, SUM(cantidad) AS n FROM tcg_fragmento WHERE cuenta = ? GROUP BY tipo", [cuenta]);
  const de = (tipo) => Number(rows.find((r) => r.tipo === tipo)?.n ?? 0);
  return { lunar: de("lunar") + (await lunaresPorExtras(e, cuenta)), solar: de("solar") };
}

const GANADO_HOY = "(SELECT COALESCE(SUM(cantidad), 0) FROM tcg_fragmento WHERE cuenta = ? AND tipo = 'lunar' AND cantidad > 0 AND fecha > ?)";

/** Los lunares que ganó en duelos en las últimas 24 horas. */
export async function lunaresDeHoy(ejecutor, cuenta, ahora = Date.now()) {
  const e = await conTablas(ejecutor);
  return Number((await e.execute(`SELECT ${GANADO_HOY} AS n`, [cuenta, ahora - DIA_MS])).rows[0].n);
}

/** Suma los lunares de una victoria, hasta el tope del día. Devuelve los que sumó: 0 si ya llegó al tope o si ese duelo ya los dio. */
export async function ganarLunares(ejecutor, { cuenta, duelo, cantidad, ahora = Date.now() }) {
  const e = await conTablas(ejecutor);
  const origen = `duelo:${duelo}`;
  const desde = ahora - DIA_MS;
  const r = await e.execute(
    `INSERT OR IGNORE INTO tcg_fragmento (cuenta, tipo, cantidad, origen, fecha)
     SELECT ?, 'lunar', MIN(?, ${LUNARES_POR_DIA} - ${GANADO_HOY}), ?, ? WHERE ${GANADO_HOY} < ${LUNARES_POR_DIA}`,
    [cuenta, cantidad, cuenta, desde, origen, ahora, cuenta, desde],
  );
  if (!Number(r.rowsAffected)) {
    return 0;
  }
  const { rows } = await e.execute("SELECT cantidad FROM tcg_fragmento WHERE cuenta = ? AND tipo = 'lunar' AND origen = ?", [cuenta, origen]);
  return Number(rows[0].cantidad);
}

/** Da los sobres de los canjes que se cortaron después de cobrar los fragmentos. */
export async function completarCanjes(ejecutor, cuenta, ahora = Date.now()) {
  const e = await conTablas(ejecutor);
  const { rows } = await e.execute(
    `SELECT tipo, origen FROM tcg_fragmento WHERE cuenta = ? AND origen LIKE 'sobre:%' ORDER BY id DESC LIMIT ${CANJES_A_REPASAR}`,
    [cuenta],
  );
  const origenes = rows.map((r) => `${r.tipo}:${String(r.origen).slice("sobre:".length)}`);
  for (const origen of await origenesPorDar(e, cuenta, origenes)) {
    await darSobre(e, { cuenta, origen, tope: Number.MAX_SAFE_INTEGER, ahora });
  }
}

/**
 * Cambia lunares por un sobre. `tenia` es el saldo que veía quien lo pidió: si ya no es ese, es un doble toque o un
 * reintento y no se cobra otra vez. `false` si no se pudo.
 */
export async function canjearLunares(ejecutor, { cuenta, tenia, ahora = Date.now() }) {
  if (!Number.isInteger(tenia) || tenia < LUNARES_POR_SOBRE) {
    return false;
  }
  const e = await conTablas(ejecutor);
  const r = await e.execute(
    `INSERT INTO tcg_fragmento (cuenta, tipo, cantidad, origen, fecha) SELECT ?, 'lunar', ?, ?, ?
     WHERE (SELECT COALESCE(SUM(cantidad), 0) FROM tcg_fragmento WHERE cuenta = ? AND tipo = 'lunar') = ?`,
    [cuenta, -LUNARES_POR_SOBRE, `sobre:${crypto.randomUUID()}`, ahora, cuenta, tenia - (await lunaresPorExtras(e, cuenta))],
  );
  await completarCanjes(e, cuenta, ahora);
  return Number(r.rowsAffected) > 0;
}

const SOLARES_DE = "(SELECT COALESCE(SUM(cantidad), 0) FROM tcg_fragmento WHERE cuenta = ? AND tipo = 'solar')";

/** Los ids de los cosméticos que puede usar: los que compró, y ninguno mientras deba solares. `aunqueDeba`: todos los que compró. */
export async function cosmeticosDe(ejecutor, cuenta, { aunqueDeba = false } = {}) {
  const e = await conTablas(ejecutor);
  const { rows } = await e.execute(
    `SELECT origen FROM tcg_fragmento WHERE cuenta = ? AND tipo = 'solar' AND origen LIKE 'cosmetico:%' AND (? OR ${SOLARES_DE} >= 0) ORDER BY id`,
    [cuenta, aunqueDeba ? 1 : 0, cuenta],
  );
  return rows.map((r) => String(r.origen).slice("cosmetico:".length)).filter(cosmeticoPorId);
}

/**
 * Compra un cosmético: `nuevo`, `suyo` si ya lo tenía (no se cobra otra vez) o `no_alcanza`. Pagar y tenerlo son la misma
 * escritura, así que no se puede quedar a medias.
 */
export async function comprarCosmetico(ejecutor, { cuenta, id, ahora = Date.now() }) {
  const { precio } = cosmeticoPorId(id);
  const e = await conTablas(ejecutor);
  const r = await e.execute(
    `INSERT OR IGNORE INTO tcg_fragmento (cuenta, tipo, cantidad, origen, fecha) SELECT ?, 'solar', ?, ?, ? WHERE ${SOLARES_DE} >= ?`,
    [cuenta, -precio, `cosmetico:${id}`, ahora, cuenta, precio],
  );
  return Number(r.rowsAffected) > 0 ? "nuevo" : (await cosmeticosDe(e, cuenta)).includes(id) ? "suyo" : "no_alcanza";
}

/**
 * Una compra. `estado`: `creada` (el comprador está en PayPal), `cobrando` (volvió y se pidió el dinero, sin saber aún cómo
 * acabó), `sin_cobrar` (la aprobó, pero PayPal dice que no se cobró: puede terminarla), `descartada` (su banco dijo que no o
 * caducó), `pendiente` (PayPal lo tiene retenido), `pagada` (entregada) o `revertida` (devuelta o rechazada; si nunca llegó a
 * pagarse, `pagada` es null).
 */
const compraDe = (r) => ({
  orden: String(r.orden),
  cuenta: String(r.cuenta),
  centavos: Number(r.centavos),
  fragmentos: Number(r.fragmentos),
  carta: r.carta === null ? null : String(r.carta),
  sobres: Number(r.sobres),
  estado: String(r.estado),
  captura: r.captura === null ? null : String(r.captura),
  creada: Number(r.creada),
  pagada: r.pagada === null ? null : Number(r.pagada),
  autor: r.autor === null ? null : String(r.autor),
});

export async function leerCompra(ejecutor, orden) {
  const e = await conTablas(ejecutor);
  const { rows } = await e.execute("SELECT * FROM tcg_compra WHERE orden = ?", [String(orden)]);
  return rows[0] ? compraDe(rows[0]) : null;
}

/**
 * Guarda lo que se prometió por ese importe: si después cambian los paquetes, esta compra entrega lo que se ofreció.
 * De paso limpia las que alguien dejó a medias en PayPal hace un mes: allí ya caducaron y nunca se cobraron.
 * @param {any} ejecutor
 * @param {{ orden: string, cuenta: string, centavos: number, terminos?: string | null, autor?: string | null, ahora?: number }} compra
 */
export async function crearCompra(ejecutor, { orden, cuenta, centavos, terminos = null, autor = null, ahora = Date.now() }) {
  const e = await conTablas(ejecutor);
  await e.execute(`DELETE FROM tcg_compra WHERE ${ABANDONADAS} AND creada < ?`, [ahora - 30 * DIA_MS]);
  await e.execute(
    `INSERT INTO tcg_compra (orden, cuenta, centavos, fragmentos, sobres, estado, creada, terminos, autor)
     VALUES (?, ?, ?, ?, 0, 'creada', ?, ?, ?)`,
    [orden, cuenta, centavos, solaresPor(centavos), ahora, terminos, autor],
  );
}

/**
 * Pasa a otro estado abierto mientras no esté cerrada (`pagada` o `revertida`).
 * @param {any} ejecutor
 * @param {string} orden
 * @param {{ estado: string, captura?: string | null }} cambio
 */
export async function marcarCompra(ejecutor, orden, { estado, captura = null }) {
  const e = await conTablas(ejecutor);
  await e.execute(`UPDATE tcg_compra SET estado = ?, captura = COALESCE(?, captura) WHERE orden = ? AND ${ABIERTAS}`, [
    estado,
    captura,
    orden,
  ]);
}

/** El regalo que llevaban las compras de antes del 2026-12-27 (`carta` y `sobres`); las de ahora no llevan nada. */
const sobresDe = ({ orden, carta, sobres }) => [
  ...(carta ? [`${carta}:${orden}`] : []),
  ...Array.from({ length: sobres }, (_, i) => `compra:${orden}:${i + 1}`),
];

/**
 * Entrega los fragmentos y el regalo de una compra ya cobrada, y la marca `pagada`. Repetirlo no entrega nada dos veces.
 * @param {any} ejecutor
 * @param {string} orden
 * @param {{ captura?: string | null, ahora?: number }} [cobro]
 */
export async function entregarCompra(ejecutor, orden, { captura = null, ahora = Date.now() } = {}) {
  const e = await conTablas(ejecutor);
  const compra = await leerCompra(e, orden);
  if (!compra || compra.estado === "pagada" || compra.estado === "revertida") {
    return compra;
  }
  const { cuenta } = compra;
  await e.execute("INSERT OR IGNORE INTO tcg_fragmento (cuenta, tipo, cantidad, origen, fecha) VALUES (?, 'solar', ?, ?, ?)", [
    cuenta,
    compra.fragmentos,
    `compra:${orden}`,
    ahora,
  ]);
  for (const origen of await origenesPorDar(e, cuenta, sobresDe(compra))) {
    await darSobre(e, { cuenta, origen, tope: Number.MAX_SAFE_INTEGER, ahora });
  }
  await e.execute(
    `UPDATE tcg_compra SET estado = 'pagada', pagada = ?, captura = COALESCE(?, captura) WHERE orden = ? AND ${ABIERTAS}`,
    [ahora, captura, orden],
  );
  const final = await leerCompra(e, orden);
  if (final?.estado === "revertida") {
    // Se devolvió mientras se entregaba: se quita lo que acaba de entrar.
    await quitarLoEntregado(e, final, ahora);
  }
  return final;
}

/** Descuenta los fragmentos de una compra, le quita los cosméticos que lleve si ya los gastó y retira su regalo sin abrir. Se puede repetir. */
async function quitarLoEntregado(e, compra, ahora) {
  const { cuenta, orden } = compra;
  await e.execute(
    `INSERT OR IGNORE INTO tcg_fragmento (cuenta, tipo, cantidad, origen, fecha) SELECT ?, 'solar', ?, ?, ?
     WHERE EXISTS (SELECT 1 FROM tcg_fragmento WHERE cuenta = ? AND tipo = 'solar' AND origen = ?)`,
    [cuenta, -compra.fragmentos, `reembolso:${orden}`, ahora, cuenta, `compra:${orden}`],
  );
  await retirarSobres(e, { cuenta, origenes: sobresDe(compra), ahora });
  if ((await saldoDe(e, cuenta)).solar < 0) {
    await quitarCosmeticos(e, cuenta);
  }
}

/** El dinero volvió al comprador (o nunca llegó): quita lo entregado y la cierra. */
export async function revertirCompra(ejecutor, orden, { ahora = Date.now() } = {}) {
  const e = await conTablas(ejecutor);
  const compra = await leerCompra(e, orden);
  if (!compra) {
    return null;
  }
  // También si ya lo estaba: repetirlo arregla una reversión que se hubiera cortado a la mitad.
  await quitarLoEntregado(e, compra, ahora);
  await e.execute("UPDATE tcg_compra SET estado = 'revertida' WHERE orden = ?", [orden]);
  // Otra vez: una entrega que se cruzó pudo escribir los fragmentos entre las dos líneas de arriba.
  await quitarLoEntregado(e, compra, ahora);
  return leerCompra(e, orden);
}

/**
 * Las que hay que mirar o contarle al comprador, primero las que siguen abiertas: las que siguen en el aire o no llegaron a
 * cobrarse desde `desde`, y las `creada` desde `recientes`, por si pagó en PayPal y no pudo volver.
 */
export async function comprasEnElAire(ejecutor, cuenta, { desde, recientes }) {
  const e = await conTablas(ejecutor);
  const { rows } = await e.execute(
    `SELECT * FROM tcg_compra WHERE cuenta = ? AND autor IS NULL AND (
       (creada > ? AND (estado IN ('cobrando', 'sin_cobrar', 'pendiente') OR (estado = 'revertida' AND pagada IS NULL))) OR (creada > ? AND estado = 'creada')
     ) ORDER BY estado = 'revertida', estado = 'creada', creada DESC LIMIT 5`,
    [cuenta, desde, recientes],
  );
  return rows.map(compraDe);
}

/** Las compras que coinciden con alguno de esos identificadores, sean de la orden o del cobro. */
export async function comprasCon(ejecutor, ids) {
  if (!ids.length) {
    return [];
  }
  const e = await conTablas(ejecutor);
  const huecos = ids.map(() => "?").join(",");
  const { rows } = await e.execute(`SELECT * FROM tcg_compra WHERE orden IN (${huecos}) OR captura IN (${huecos}) LIMIT 5`, [...ids, ...ids]);
  return rows.map(compraDe);
}

/** Las últimas, con lo cobrado en total y desde ese momento (en centavos). */
export async function listarCompras(ejecutor, { desde }) {
  const e = await conTablas(ejecutor);
  const { rows } = await e.execute(`SELECT * FROM tcg_compra WHERE NOT (${ABANDONADAS}) ORDER BY creada DESC, rowid DESC LIMIT ${EN_LA_LISTA}`);
  const total = (
    await e.execute(
      `SELECT COUNT(*) AS n, COALESCE(SUM(centavos), 0) AS todo, COALESCE(SUM(CASE WHEN pagada > ? THEN centavos END), 0) AS mes
       FROM tcg_compra WHERE estado = 'pagada'`,
      [desde],
    )
  ).rows[0];
  return { compras: rows.map(compraDe), pagadas: Number(total.n), centavos: Number(total.todo), centavosDelMes: Number(total.mes) };
}

/** Lo que ve el mantenedor: las últimas compras con el nombre de quien compró. `db` es el catálogo. */
export async function comprasParaAdmin(ejecutor, db, { ahora = Date.now() } = {}) {
  const { compras, ...totales } = await listarCompras(ejecutor, { desde: ahora - 30 * DIA_MS });
  const fichas = compras.length ? await fichasPorCuenta(ejecutor) : new Map();
  const nombre = db.prepare("SELECT name FROM vtuber WHERE id = ?");
  return {
    ...totales,
    compras: compras.map(({ cuenta, ...c }) => ({ ...c, nombre: (fichas.get(cuenta) ?? []).map((id) => nombre.get(id)?.name).find(Boolean) ?? null })),
  };
}

const ORDEN_A_MANO = /^[0-9a-f-]{36}$/;

/**
 * Entrega a mano un pago que llegó por otro lado (una transferencia). `{ slug, centavos, id }`: `id` lo pone el navegador,
 * para que repetir la petición no entregue dos veces.
 */
export async function registrarPago(ejecutor, db, cuerpo, autor, { ahora = Date.now() } = {}) {
  const { slug, centavos, id } = cuerpo ?? {};
  if (!Number.isInteger(centavos) || centavos < 100 || centavos > CENTAVOS_MAXIMOS_A_MANO || !ORDEN_A_MANO.test(String(id))) {
    throw new TcgError("pago_invalido", 400, `El importe va de ${enDolares(100)} a ${enDolares(CENTAVOS_MAXIMOS_A_MANO)}.`);
  }
  const ficha = db.prepare("SELECT id, name FROM vtuber WHERE slug = ?").get(String(slug));
  if (!ficha) {
    throw new TcgError("ficha_no_encontrada", 404, "Ese VTuber ya no está en el catálogo.");
  }
  const cuenta = await cuentaDeFicha(ejecutor, Number(ficha.id));
  if (!cuenta) {
    throw new TcgError("sin_cuenta", 409, `${ficha.name} todavía no ha entrado al juego. Tiene que entrar una vez con su ficha para poder recibirlos.`);
  }
  const orden = `MANUAL-${id}`;
  if (!(await leerCompra(ejecutor, orden))) {
    await crearCompra(ejecutor, { orden, cuenta, centavos, autor, ahora });
  }
  await entregarCompra(ejecutor, orden, { ahora });
  return comprasParaAdmin(ejecutor, db, { ahora });
}

/** Quita lo entregado por una compra. No devuelve el dinero: eso se hace en PayPal. */
export async function deshacerCompra(ejecutor, db, orden, { ahora = Date.now() } = {}) {
  if (!(await revertirCompra(ejecutor, orden, { ahora }))) {
    throw new TcgError("compra_no_encontrada", 404, "Esa compra ya no está.");
  }
  return comprasParaAdmin(ejecutor, db, { ahora });
}
