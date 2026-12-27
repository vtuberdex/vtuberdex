// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/**
 * Variables de entorno de la web: un solo esquema (zod) con todas las que lee la app.
 *
 * DOS USOS
 * - `validarEntorno()` se llama UNA vez al arrancar (`instrumentation.ts`). Un valor mal escrito
 *   (una URL sin esquema, una lista de correos con un nombre suelto, un número que no es número)
 *   para el arranque en producción con el nombre de la variable, en vez de fallar horas después
 *   en la primera petición que la use. En desarrollo solo avisa.
 * - `variable(nombre)` lee una variable ya validada. Se lee en CADA llamada y no se cachea: los
 *   tests cambian `process.env` entre casos y el código que lo usa debe verlo.
 *
 * Todas son opcionales: la app arranca en local sin ninguna. Lo que en producción conviene tener
 * pero no rompe nada (la sal de likes, un token corto) sale como ADVERTENCIA, no como error.
 *
 * Al añadir una variable nueva, añádela aquí: el test `lib/entorno.test.ts` comprueba que cada
 * `process.env.X` del código esté en el esquema.
 */
import { z } from "zod";

/** @typedef {Record<string, string | undefined>} Fuente */
/** @typedef {{ warn: (m: string) => void, error: (m: string) => void }} Registro */

const texto = z.string().trim().min(1);

/** URL con uno de los esquemas dados. */
const url = (...esquemas) =>
  texto.refine(
    (v) => {
      try {
        return esquemas.includes(new URL(v).protocol.replace(/:$/, ""));
      } catch {
        return false;
      }
    },
    { message: `debe ser una URL ${esquemas.join("/")}` },
  );

const entero = z
  .string()
  .trim()
  .regex(/^\d+$/, { message: "debe ser un entero positivo" });

const listaDeCorreos = z.string().refine(
  (v) =>
    v
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean)
      .every((s) => z.email().safeParse(s).success),
  { message: "debe ser una lista de correos separados por comas" },
);

const URL_DE_BASE = url("libsql", "https", "http", "wss", "ws", "file");

export const ESQUEMA = z.object({
  NODE_ENV: z.enum(["development", "production", "test"]).optional(),
  PORT: entero.optional(),
  HOST: texto.optional(),
  SITE_URL: url("https", "http").optional(),

  VTUBERDEX_DB: texto.optional(),
  VTUBERDEX_DB_URL: URL_DE_BASE.optional(),
  TURSO_DATABASE_URL: URL_DE_BASE.optional(),
  TURSO_AUTH_TOKEN: texto.optional(),
  VTUBERDEX_BLOB_BASE: url("https", "http").optional(),

  VTUBERDEX_ADMIN_URL: url("https", "http").optional(),
  VTUBERDEX_ADMIN_USER: texto.optional(),
  VTUBERDEX_ADMIN_PASSWORD_HASH: texto.optional(),
  VTUBERDEX_ADMIN_EMAILS: listaDeCorreos.optional(),
  VTUBERDEX_MINECRAFT_MANTENEDORES: listaDeCorreos.optional(),

  VTUBERDEX_STATS_TOKEN: texto.optional(),
  VTUBERDEX_LIKES_SAL: texto.optional(),
  VTUBERDEX_EXIGIR_IP_REAL: z.enum(["0", "1"]).optional(),

  VTUBERDEX_VOCES_DIR: texto.optional(),
  VTUBERDEX_MINECRAFT_DIR: texto.optional(),
  VTUBERDEX_MC_AGENTE_SOCKET: texto.optional(),
  VTUBERDEX_MC_AGENTE_TOKEN: texto.optional(),
  VTUBERDEX_STANDALONE: z.enum(["0", "1"]).optional(),
  // Versión que muestra el pie; si no está, `lib/version-build.mjs` la toma de git.
  VTUBERDEX_VERSION: texto.optional(),
  VTUBERDEX_MANTENEDOR_SECRETO: texto.optional(),
  VTUBERDEX_MINECRAFT_TOKEN: texto.optional(),
  VTUBERDEX_MINECRAFT_CONSOLA_PREFIJOS: texto.optional(),
  VTUBERDEX_MINECRAFT_RCON_HOST: texto.optional(),
  VTUBERDEX_MINECRAFT_RCON_PORT: entero.optional(),
  VTUBERDEX_MINECRAFT_RCON_PASSWORD: texto.optional(),
  VTUBERDEX_MINECRAFT_RCON_PASSWORD_FILE: texto.optional(),

  VTUBERDEX_MAIL: texto.optional(),
  VTUBERDEX_SMTP_HOST: texto.optional(),
  VTUBERDEX_SMTP_PORT: entero.optional(),
  VTUBERDEX_MAIL_FROM: texto.optional(),
  VTUBERDEX_MAIL_REPLY_TO: texto.optional(),

  VTUBERDEX_YOUTUBE_API_KEY: texto.optional(),
  VTUBERDEX_TWITCH_ID_CLIENT: texto.optional(),
  VTUBERDEX_TWITCH_SECRET: texto.optional(),

  // Tienda del juego: sin cliente y secreto no se vende. `PRUEBAS=1` usa el sandbox de PayPal (dinero de mentira).
  VTUBERDEX_PAYPAL_CLIENTE: texto.optional(),
  VTUBERDEX_PAYPAL_SECRETO: texto.optional(),
  VTUBERDEX_PAYPAL_PRUEBAS: z.enum(["0", "1"]).optional(),
  // Cierra la venta sin quitar las credenciales: así se siguen resolviendo pagos retenidos y devoluciones.
  VTUBERDEX_TIENDA_CERRADA: z.enum(["0", "1"]).optional(),

  VERCEL_PROJECT_PRODUCTION_URL: texto.optional(),
  NEXT_RUNTIME: z.enum(["nodejs", "edge"]).optional(),
});

/**
 * Las vacías cuentan como ausentes: `VAR=` en un `.env` es lo mismo que no ponerla.
 * @param {Fuente} fuente
 * @returns {Record<string, string>}
 */
function sinVacias(fuente) {
  const salida = {};
  for (const clave of Object.keys(ESQUEMA.shape)) {
    const valor = fuente[clave];
    if (typeof valor === "string" && valor.trim() !== "") {
      salida[clave] = valor;
    }
  }
  return salida;
}

/**
 * Lo que en producción conviene revisar aunque no impida arrancar.
 * @param {Record<string, string>} e
 */
function advertencias(e) {
  const lista = [];
  if (!e.VTUBERDEX_LIKES_SAL) {
    lista.push(
      "VTUBERDEX_LIKES_SAL sin definir: los hashes de IP usan la sal por defecto",
    );
  }
  if (e.VTUBERDEX_STATS_TOKEN && e.VTUBERDEX_STATS_TOKEN.length < 16) {
    lista.push(
      "VTUBERDEX_STATS_TOKEN tiene menos de 16 caracteres: /api/stats/resumen lo rechaza",
    );
  }
  if (e.VTUBERDEX_MC_AGENTE_TOKEN && e.VTUBERDEX_MC_AGENTE_TOKEN.length < 32) {
    lista.push(
      "VTUBERDEX_MC_AGENTE_TOKEN tiene menos de 32 caracteres: el agente lo rechaza",
    );
  }
  if (Boolean(e.VTUBERDEX_PAYPAL_CLIENTE) !== Boolean(e.VTUBERDEX_PAYPAL_SECRETO)) {
    lista.push(
      "VTUBERDEX_PAYPAL_CLIENTE y VTUBERDEX_PAYPAL_SECRETO van juntas: falta una y la tienda no vende",
    );
  }
  if (
    Boolean(e.VTUBERDEX_MC_AGENTE_SOCKET) !==
    Boolean(e.VTUBERDEX_MC_AGENTE_TOKEN)
  ) {
    lista.push(
      "VTUBERDEX_MC_AGENTE_SOCKET y VTUBERDEX_MC_AGENTE_TOKEN van juntas: falta una",
    );
  }
  return lista;
}

/**
 * Valida todo el entorno. Devuelve `{ ok, errores, advertencias }`; los mensajes nombran la
 * variable y el problema, NUNCA su valor (puede ser un secreto).
 * @param {Fuente} [fuente]
 */
export function revisarEntorno(fuente = process.env) {
  const datos = sinVacias(fuente);
  const r = ESQUEMA.safeParse(datos);
  const errores = r.success
    ? []
    : r.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`);
  return {
    ok: r.success,
    errores,
    advertencias: advertencias(datos),
  };
}

/**
 * Valida al arrancar. En producción un error lanza (el proceso no arranca con la config rota);
 * fuera de producción solo se registra. Las advertencias siempre se registran.
 * @param {Fuente} [fuente]
 * @param {Registro} [registro]
 */
export function validarEntorno(fuente = process.env, registro = console) {
  const r = revisarEntorno(fuente);
  for (const a of r.advertencias) {
    registro.warn(`[entorno] ${a}`);
  }
  if (r.ok) {
    return r;
  }
  const mensaje = `[entorno] configuración no válida:\n- ${r.errores.join("\n- ")}`;
  if (fuente.NODE_ENV === "production") {
    throw new Error(mensaje);
  }
  registro.error(mensaje);
  return r;
}

/**
 * Valor de UNA variable del esquema, o `undefined` si falta, está vacía o no pasa su validación.
 * Así un valor roto nunca llega al código (el arranque ya avisó de él).
 * @param {string} nombre
 * @param {Fuente} [fuente]
 * @returns {string | undefined}
 */
export function variable(nombre, fuente = process.env) {
  const regla = /** @type {Record<string, z.ZodType<string>>} */ (
    /** @type {unknown} */ (ESQUEMA.shape)
  )[nombre];
  if (!regla) {
    throw new Error(`variable de entorno desconocida: ${nombre}`);
  }
  const bruto = fuente[nombre];
  if (typeof bruto !== "string" || bruto.trim() === "") {
    return undefined;
  }
  const r = regla.safeParse(bruto);
  return r.success ? r.data : undefined;
}
