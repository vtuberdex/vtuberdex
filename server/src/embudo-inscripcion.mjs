// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/**
 * EMBUDO DE LA INSCRIPCIÓN: hasta qué paso llega la gente, qué campo la frena y qué falla en su navegador.
 *
 * Por qué existe: `rechazos.mjs` solo ve lo que llega al servidor. Una foto que el teléfono no puede convertir, una
 * red que se corta o alguien que pulsa «Siguiente» y no entiende qué le falta no dejaban NINGÚN rastro, y las tres
 * quejas de «no me puedo inscribir» se investigaron a ciegas, pidiendo capturas.
 *
 * SON CONTADORES, NO UN REGISTRO: una fila por día + evento + paso + detalle + familia de navegador y sistema, con
 * cuántas veces pasó. No hay fila por persona, ni hora, ni identificador, ni red, ni nada escrito; `limpiarEvento` solo
 * deja pasar valores de listas cerradas. Así el tamaño está acotado aunque alguien inunde el punto de entrada.
 *
 * JS puro sobre un EJECUTOR `{ execute, exec }`, como `rechazos.mjs`. `anotarEvento` NUNCA lanza.
 */
import { preparadorDeTablas } from "./db/tablas.mjs";
import { resumenDeRechazos } from "./rechazos.mjs";

const DDL = `
  CREATE TABLE IF NOT EXISTS embudo_inscripcion (
    dia        TEXT NOT NULL,
    evento     TEXT NOT NULL,
    paso       INTEGER NOT NULL,
    detalle    TEXT NOT NULL DEFAULT '',
    navegador  TEXT NOT NULL,
    so         TEXT NOT NULL,
    n          INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (dia, evento, paso, detalle, navegador, so)
  );
`;

/** Días que se conservan los contadores. */
export const VIDA_EMBUDO_DIAS = 30;

const DIA_MS = 24 * 60 * 60 * 1000;
const PASOS = [1, 2, 3, 4, 5];
const conTabla = preparadorDeTablas(DDL);
const diaDe = (fecha) => fecha.toISOString().slice(0, 10);

/** Los `data-campo` del formulario (`validar-inscripcion.ts`); un test comprueba que no falte ninguno. */
const CAMPOS = new Set([
  "name",
  "email",
  "codigo",
  "languages",
  "socials",
  "imageId",
  "logoId",
  "cardText",
  "modeler",
  "hashtag",
  "height",
  "birthday",
  "favoriteFood",
  "dislikedFood",
  "favoriteGame",
  "favoriteSeries",
  "favoriteMusic",
  "favoriteAnime",
  "favoriteAnimal",
  "favoriteColor",
  "acepta",
]);
const MOTIVOS = new Set(["vacio", "invalido"]);

/**
 * Los códigos de fallo admitidos: sin red o un estado HTTP (también al subir una imagen, con `imagen_`), los motivos de
 * `ErrorDeImagen` y el TIPO de un error de JavaScript (nunca su mensaje, que puede citar lo escrito).
 */
const CODIGO_DE_FALLO =
  /^(?:(?:imagen_)?(?:red|http_[1-5]\d\d)|imagen_(?:tipo|peso|chica|grande|navegador|otro)|js_(?:TypeError|ReferenceError|RangeError|SyntaxError|SecurityError|QuotaExceededError|NotAllowedError|ChunkLoadError|otro))$/;

/** Los detalles válidos de cada evento; una lista vacía es un evento que no se guarda. */
const DETALLES = {
  llega: (c) => [c.detalle === "enlace" ? "enlace" : ""],
  enviada: () => [""],
  pendiente: () => [""],
  fallo: (c) =>
    typeof c.detalle === "string" && CODIGO_DE_FALLO.test(c.detalle)
      ? [c.detalle]
      : [],
  falta: (c) =>
    (Array.isArray(c.faltas) ? c.faltas.slice(0, CAMPOS.size) : [])
      .filter((f) => CAMPOS.has(f?.campo) && MOTIVOS.has(f?.motivo))
      .map((f) => `${f.campo}:${f.motivo}`),
};

/**
 * Lo que se puede guardar de un aviso del navegador, valor a valor contra listas cerradas. `[]` si nada sirve.
 * @param {any} cuerpo
 * @returns {Array<{ evento: string, paso: number, detalle: string }>}
 */
export function limpiarEvento(cuerpo) {
  if (!cuerpo || typeof cuerpo !== "object" || !PASOS.includes(cuerpo.paso)) {
    return [];
  }
  const { evento, paso } = cuerpo;
  if (typeof evento !== "string" || !Object.hasOwn(DETALLES, evento)) {
    return [];
  }
  return [...new Set(DETALLES[evento](cuerpo))].map((detalle) => ({
    evento,
    paso,
    detalle,
  }));
}

/**
 * Suma un aviso a los contadores del día y poda lo de más de 30 días.
 * @param {{ execute: Function, exec: Function }} ejecutor
 * @param {{ cuerpo: unknown, navegador: string, so: string, ahora?: Date }} aviso
 */
export async function anotarEvento(
  ejecutor,
  { cuerpo, navegador, so, ahora = new Date() },
) {
  const eventos = limpiarEvento(cuerpo);
  if (eventos.length === 0) {
    return;
  }
  try {
    const e = await conTabla(ejecutor);
    for (const { evento, paso, detalle } of eventos) {
      await e.execute(
        `INSERT INTO embudo_inscripcion (dia, evento, paso, detalle, navegador, so, n) VALUES (?, ?, ?, ?, ?, ?, 1)
         ON CONFLICT (dia, evento, paso, detalle, navegador, so) DO UPDATE SET n = n + 1`,
        [diaDe(ahora), evento, paso, detalle, navegador, so],
      );
    }
    await e.execute("DELETE FROM embudo_inscripcion WHERE dia < ?", [
      diaDe(new Date(ahora.getTime() - VIDA_EMBUDO_DIAS * DIA_MS)),
    ]);
  } catch (error) {
    console.error(`[embudo] no se pudo anotar: ${error.message}`);
  }
}

/** Suma `n` de las filas que cumplen `filtro`. */
const sumar = (filas, filtro) =>
  filas.filter(filtro).reduce((total, f) => total + f.n, 0);

/** Agrupa filas por una clave, sumando `n`, de más a menos. */
function agrupar(filas, datosDe) {
  const grupos = new Map();
  for (const fila of filas) {
    const datos = datosDe(fila);
    const clave = JSON.stringify(datos);
    const grupo = grupos.get(clave) ?? { ...datos, n: 0 };
    grupo.n += fila.n;
    grupos.set(clave, grupo);
  }
  return [...grupos.values()].sort((a, b) => b.n - a.n || a.paso - b.paso);
}

/** Cuántas empezaron y cuántas enviaron con cada navegador y sistema: donde nadie termina, hay algo roto. */
function porDispositivoDe(filas) {
  const grupos = new Map();
  for (const f of filas) {
    const empieza = f.evento === "llega" && f.paso === 1;
    if (!empieza && f.evento !== "enviada") {
      continue;
    }
    const clave = `${f.navegador}/${f.so}`;
    const grupo = grupos.get(clave) ?? {
      navegador: f.navegador,
      so: f.so,
      empezaron: 0,
      enviaron: 0,
    };
    grupo[empieza ? "empezaron" : "enviaron"] += f.n;
    grupos.set(clave, grupo);
  }
  return [...grupos.values()].sort(
    (a, b) => b.empezaron - a.empezaron || b.enviaron - a.enviaron,
  );
}

/**
 * El embudo de los últimos `dias`. Quien abre el enlace del correo ya contó en el paso 2 con la pestaña donde pidió el
 * código: va aparte (`porEnlace`) para no inflarlo.
 * @returns {Promise<{ pasos: Array<{ paso: number, n: number }>, porEnlace: number, enviadas: number, pendientes: number, porDispositivo: Array<{ navegador: string, so: string, empezaron: number, enviaron: number }>, faltas: Array<{ paso: number, campo: string, motivo: string, n: number }>, fallos: Array<{ paso: number, codigo: string, navegador: string, so: string, n: number }> }>}
 */
export async function resumenDelEmbudo(
  ejecutor,
  { dias = 7, ahora = new Date() } = {},
) {
  const e = await conTabla(ejecutor);
  const { rows } = await e.execute(
    `SELECT evento, paso, detalle, navegador, so, SUM(n) AS n FROM embudo_inscripcion WHERE dia >= ?
     GROUP BY evento, paso, detalle, navegador, so`,
    [diaDe(new Date(ahora.getTime() - dias * DIA_MS))],
  );
  const filas = rows.map((f) => ({
    evento: String(f.evento),
    paso: Number(f.paso),
    detalle: String(f.detalle),
    navegador: String(f.navegador),
    so: String(f.so),
    n: Number(f.n),
  }));
  const llega = filas.filter((f) => f.evento === "llega");
  return {
    pasos: PASOS.map((paso) => ({
      paso,
      n: sumar(llega, (f) => f.paso === paso && f.detalle !== "enlace"),
    })),
    porEnlace: sumar(llega, (f) => f.detalle === "enlace"),
    enviadas: sumar(filas, (f) => f.evento === "enviada"),
    pendientes: sumar(filas, (f) => f.evento === "pendiente"),
    porDispositivo: porDispositivoDe(filas),
    faltas: agrupar(
      filas.filter((f) => f.evento === "falta"),
      (f) => {
        const [campo, motivo] = f.detalle.split(":");
        return { paso: f.paso, campo, motivo };
      },
    ),
    fallos: agrupar(
      filas.filter((f) => f.evento === "fallo"),
      ({ paso, detalle, navegador, so }) => ({
        paso,
        codigo: detalle,
        navegador,
        so,
      }),
    ),
  };
}

/** Lo que ve el mantenedor: los rechazos del servidor y, en `embudo`, lo que pasó antes de llegar a él. */
export async function resumenDeFormularios(ejecutor, opciones) {
  const [rechazos, embudo] = await Promise.all([
    resumenDeRechazos(ejecutor, opciones),
    resumenDelEmbudo(ejecutor, opciones),
  ]);
  return { ...rechazos, embudo };
}
