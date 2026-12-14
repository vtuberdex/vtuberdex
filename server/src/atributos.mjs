// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/**
 * ATRIBUTOS RPG DE LA FICHA (STR, DEX, CON, INT, WIS, CHA).
 *
 * REGLA
 * -----
 * Cada atributo parte de `ATRIBUTO_BASE` (40) y la ficha reparte `PUNTOS_DE_ATRIBUTOS` (200) entre
 * los seis. Los bonos de sus dos facciones se SUMAN encima, sin gastar puntos. Todo cuenta para el
 * mismo tope, `ATRIBUTO_MAXIMO` (100): con 40 de base y un bono de +20 solo caben 40 puntos más, y
 * sin bono caben 60.
 *
 * Los stats que ve la ficha y el plugin (HP, MP, ataques, defensas, velocidad, evasión, precisión,
 * crítico y suerte) son DERIVADOS de los atributos finales: no se guardan, se calculan, así que no
 * pueden desincronizarse. Se redondean al entero más cercano, como pidió el mantenedor.
 *
 * VISIBILIDAD
 * -----------
 * Solo se reparten en fichas SIN stats propios (una ficha nueva); una ficha que ya trae stats se
 * queda como está y ni siquiera ve el bloque. Una vez repartidos, la titular los ve en modo lectura
 * para que su build no cambie por un clic. El mantenedor (`admin`) puede retocar una build ya hecha.
 *
 * JS puro sobre un EJECUTOR `{ execute, exec }` (Turso/`file:` en producción, SQLite en los tests).
 */
import { preparadorDeTablas } from "./db/tablas.mjs";
import {
  AtributoError,
  ATRIBUTOS,
  ATRIBUTO_BASE,
  PUNTOS_DE_ATRIBUTOS,
  ATRIBUTO_MAXIMO,
  SLUGS_DE_ATRIBUTO,
  bonosDeFacciones,
  atributosFinales,
  statsDerivados,
} from "../../shared/atributos.mjs";

export {
  AtributoError,
  ATRIBUTOS,
  ATRIBUTO_BASE,
  PUNTOS_DE_ATRIBUTOS,
  ATRIBUTO_MAXIMO,
  BONOS_DE_FACCION,
  DERIVADOS,
  SLUGS_DE_ATRIBUTO,
  canonico,
  bonosDeFacciones,
  atributosFinales,
  statsDerivados,
  aplicarAtributosAStats,
} from "../../shared/atributos.mjs";

const DDL = `
  CREATE TABLE IF NOT EXISTS atributo_ficha (
    vtuber_id  INTEGER NOT NULL,
    slug       TEXT NOT NULL,
    puntos     INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (vtuber_id, slug)
  );
`;

const conTablas = preparadorDeTablas(DDL);

/** Puntos repartidos guardados (solo los mayores que 0). */
export async function leerPuntosDeAtributos(ejecutor, vtuberId) {
  const e = await conTablas(ejecutor);
  const { rows } = await e.execute(
    "SELECT slug, puntos FROM atributo_ficha WHERE vtuber_id = ? AND puntos > 0",
    [Number(vtuberId)],
  );
  return new Map(
    rows
      .filter((f) => SLUGS_DE_ATRIBUTO.includes(String(f.slug)))
      .map((f) => [String(f.slug), Number(f.puntos)]),
  );
}

/** ¿La ficha ya trae stats con valor? (las del scrape). Las fichas nuevas llegan vacías. */
function tieneStatsDeOrigen(stats) {
  return (stats ?? []).some(
    (s) =>
      typeof s?.value === "number" && Number.isFinite(s.value) && s.value > 0,
  );
}

/**
 * Todo lo que necesita la pantalla: atributos, bonos, derivados y si se pueden tocar.
 * @param {{ vtuberId: number, facciones?: string[], stats?: Array<{slug: string, value: number|null}>, admin?: boolean }} entrada
 */
export async function estadoDeAtributos(
  ejecutor,
  { vtuberId, facciones = [], stats = [], admin = false },
) {
  const guardados = await leerPuntosDeAtributos(ejecutor, vtuberId);
  const puntos = Object.fromEntries(
    SLUGS_DE_ATRIBUTO.map((slug) => [slug, guardados.get(slug) ?? 0]),
  );
  const bonos = bonosDeFacciones(facciones);
  const finales = atributosFinales(puntos, bonos);
  const repartidos = finales.reduce((suma, a) => suma + a.puntos, 0);
  const conOrigen = tieneStatsDeOrigen(stats);
  // Los stats que ya trae la ficha NO se tocan: ni la titular ni el mantenedor reparten atributos
  // donde ya hay stats propios. En una ficha sin stats, la titular reparte una vez y después solo
  // mira (el mantenedor sí puede corregir una build ya repartida).
  const puedeEditar = !conOrigen && (Boolean(admin) || repartidos === 0);
  return {
    catalogo: ATRIBUTOS.map((a) => ({ ...a })),
    puntos,
    bonos,
    finales,
    derivados: statsDerivados(finales),
    total: PUNTOS_DE_ATRIBUTOS,
    maximo: ATRIBUTO_MAXIMO,
    repartidos,
    disponibles: Math.max(0, PUNTOS_DE_ATRIBUTOS - repartidos),
    tieneStatsDeOrigen: conOrigen,
    puedeEditar,
    /** `vacio` (nada repartido), `repartido` (ya tiene build) u `origen` (trae stats del scrape). */
    estado: estadoDelReparto(repartidos, conOrigen),
  };
}

function estadoDelReparto(repartidos, conOrigen) {
  if (repartidos > 0) {
    return "repartido";
  }
  return conOrigen ? "origen" : "vacio";
}

/** Valida los puntos de UN atributo y los devuelve como entero. */
function validarPuntosDeAtributo(slug, valor, bonos) {
  if (!SLUGS_DE_ATRIBUTO.includes(slug)) {
    throw new AtributoError(
      400,
      "atributo_desconocido",
      "Ese atributo no existe.",
    );
  }
  const n = Number(valor);
  if (!Number.isInteger(n) || n < 0) {
    throw new AtributoError(
      400,
      "atributo_invalido",
      "Los puntos de cada atributo tienen que ser un número entero de 0 o más.",
    );
  }
  // La base y el bono de facción ya gastan parte del tope: a cada atributo solo le caben los
  // puntos que faltan hasta 100 (60 sin bono, 40 con un bono de +20).
  const bono = Math.max(0, Math.trunc(Number(bonos[slug]) || 0));
  const tope = Math.max(0, ATRIBUTO_MAXIMO - ATRIBUTO_BASE - bono);
  if (n > tope) {
    throw new AtributoError(
      400,
      "atributo_invalido",
      tope === 0
        ? `Con la base de ${ATRIBUTO_BASE} y el bono de ${bono}, ${slug} ya llega a ${ATRIBUTO_MAXIMO}.`
        : `A ${slug} solo le caben ${tope} puntos más (base ${ATRIBUTO_BASE} y bono ${bono} incluidos).`,
    );
  }
  return n;
}

/** Valida una distribución completa y la devuelve como mapa de enteros (con el tope de cada uno). */
export function validarDistribucion(puntos, bonos = {}) {
  if (!puntos || typeof puntos !== "object" || Array.isArray(puntos)) {
    throw new AtributoError(
      400,
      "payload_invalido",
      "Faltan los atributos que quieres guardar.",
    );
  }
  const limpio = {};
  let suma = 0;
  for (const [slug, valor] of Object.entries(puntos)) {
    const n = validarPuntosDeAtributo(slug, valor, bonos);
    limpio[slug] = n;
    suma += n;
  }
  if (suma > PUNTOS_DE_ATRIBUTOS) {
    throw new AtributoError(
      400,
      "atributos_de_mas",
      `Repartiste ${suma} puntos y solo hay ${PUNTOS_DE_ATRIBUTOS}.`,
    );
  }
  return limpio;
}

/**
 * Guarda la distribución COMPLETA (lo que no venga se queda en 0). Solo si la ficha puede
 * editarse: una build ya hecha no se cambia desde la web, y una ficha con stats del scrape
 * tampoco (los suyos mandan).
 */
export async function guardarAtributos(
  ejecutor,
  { vtuberId, facciones = [], stats = [], puntos, admin = false },
) {
  const e = await conTablas(ejecutor);
  const antes = await estadoDeAtributos(e, {
    vtuberId,
    facciones,
    stats,
    admin,
  });
  if (!antes.puedeEditar) {
    throw new AtributoError(
      409,
      "atributos_bloqueados",
      antes.estado === "origen"
        ? "Tu ficha ya tiene stats propios: los atributos se rellenan solo en fichas nuevas."
        : "Tus atributos ya están repartidos. Pide al equipo que los ajuste si necesitas cambiarlos.",
    );
  }
  const limpio = validarDistribucion(puntos, bonosDeFacciones(facciones));
  await e.execute("DELETE FROM atributo_ficha WHERE vtuber_id = ?", [
    Number(vtuberId),
  ]);
  for (const [slug, n] of Object.entries(limpio)) {
    if (n === 0) {
      continue;
    }
    await e.execute(
      "INSERT INTO atributo_ficha (vtuber_id, slug, puntos) VALUES (?, ?, ?)",
      [Number(vtuberId), slug, n],
    );
  }
  return estadoDeAtributos(e, { vtuberId, facciones, stats, admin });
}

/** Los stats derivados de una ficha (lista vacía si todavía no repartió atributos). */
export async function statsDeAtributosDe(
  ejecutor,
  { vtuberId, facciones = [], stats = [] },
) {
  const estado = await estadoDeAtributos(ejecutor, {
    vtuberId,
    facciones,
    stats,
  });
  // Una ficha con stats propios nunca recibe los derivados: sus valores ya están creados y la web
  // no los reescribe (solo las fichas nuevas se calculan desde los atributos).
  return estado.repartidos > 0 && !estado.tieneStatsDeOrigen
    ? estado.derivados
    : [];
}
