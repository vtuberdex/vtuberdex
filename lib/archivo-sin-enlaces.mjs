// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/**
 * Abrir archivos de la carpeta del servidor de Minecraft sin seguir enlaces simbólicos.
 *
 * La web corre con su propio usuario y lee o escribe en `VTUBERDEX_MINECRAFT_DIR`, donde también
 * escriben el servidor, sus plugins y la terminal del panel. Un enlace como
 * `plugins/Foo/config.yml -> /etc/vtuberdex.env` (o una carpeta `plugins/Foo -> /etc`) haría que el
 * panel leyera o pisara un archivo de fuera con los permisos de la web. Comprobar la ruta como texto
 * (`path.resolve`) no lo ve, porque el texto sí está dentro.
 *
 * Por eso cada apertura:
 * 1. comprueba que la carpeta real (`realpath`) del archivo está dentro de la carpeta real del servidor;
 * 2. abre con `O_NOFOLLOW`, así que si el último tramo es un enlace falla con `ELOOP`;
 * 3. vuelve a comprobar la ruta real DEL MANEJADOR ya abierto (`/proc/self/fd`), que es lo que de
 *    verdad se va a leer o escribir, por si alguien cambió una carpeta entre el paso 1 y el 2.
 *
 * Al escribir no se abre con `O_TRUNC`: se trunca después de comprobar, para no vaciar nunca un
 * archivo de fuera aunque la comprobación lo rechace.
 */
import { constants } from "node:fs";
import fs from "node:fs/promises";
import path from "node:path";

const SIN_SEGUIR = constants.O_NOFOLLOW ?? 0;

/** Error con `code: "FUERA_DE_LA_CARPETA"` (como los de `fs`, para tratarlo igual en los `catch`). */
function fueraDeLaCarpeta(ruta) {
  const error = new Error(`la ruta real sale de la carpeta del servidor: ${path.basename(ruta)}`);
  error.code = "FUERA_DE_LA_CARPETA";
  return error;
}

/** `true` si `ruta` es `raiz` o está debajo. Las dos deben ser rutas ya resueltas. */
export function estaDentroDe(raiz, ruta) {
  const relativa = path.relative(raiz, ruta);
  return relativa === "" || (!relativa.startsWith("..") && !path.isAbsolute(relativa));
}

const rutaReal = (ruta) => fs.realpath(ruta).catch(() => path.resolve(ruta));

/** Ruta real del archivo abierto. En Linux sale del propio descriptor; si no, de `realpath`. */
async function rutaDelManejador(manejador, ruta) {
  try {
    return await fs.readlink(`/proc/self/fd/${manejador.fd}`);
  } catch {
    return fs.realpath(ruta);
  }
}

/**
 * Abre `ruta` (con `flags` numéricos de `fs.constants`) solo si de verdad está dentro de `raiz`.
 * Lanza `ELOOP` si el archivo es un enlace y `FUERA_DE_LA_CARPETA` si alguna carpeta del camino
 * lleva fuera. Quien llama cierra el manejador.
 */
export async function abrirDentroDe(raiz, ruta, flags = constants.O_RDONLY, modo = 0o644) {
  const raizReal = await rutaReal(raiz);
  const carpetaReal = await rutaReal(path.dirname(ruta));
  if (!estaDentroDe(raizReal, carpetaReal)) {
    throw fueraDeLaCarpeta(ruta);
  }
  const manejador = await fs.open(ruta, flags | SIN_SEGUIR, modo);
  try {
    const real = await rutaDelManejador(manejador, ruta);
    if (!estaDentroDe(raizReal, real)) {
      throw fueraDeLaCarpeta(ruta);
    }
    return manejador;
  } catch (error) {
    await manejador.close();
    throw error;
  }
}

/** Lee un archivo de texto de dentro de `raiz` sin seguir enlaces. */
export async function leerTextoDentroDe(raiz, ruta) {
  const manejador = await abrirDentroDe(raiz, ruta, constants.O_RDONLY);
  try {
    return await manejador.readFile("utf8");
  } finally {
    await manejador.close();
  }
}

/**
 * Escribe (crea o reemplaza el contenido de) un archivo de dentro de `raiz` sin seguir enlaces.
 * Crea las carpetas que falten y luego comprueba que la carpeta real sigue dentro.
 */
export async function escribirDentroDe(raiz, ruta, contenido) {
  // Antes de crear carpetas: la más cercana que ya existe no puede ser un enlace hacia fuera
  // (si no, `mkdir` crearía carpetas fuera del servidor).
  let existente = path.dirname(path.resolve(ruta));
  while (!(await fs.lstat(existente).catch(() => null)) && path.dirname(existente) !== existente) {
    existente = path.dirname(existente);
  }
  if (!estaDentroDe(await rutaReal(raiz), await rutaReal(existente))) {
    throw fueraDeLaCarpeta(ruta);
  }
  await fs.mkdir(path.dirname(ruta), { recursive: true });
  const manejador = await abrirDentroDe(
    raiz,
    ruta,
    constants.O_WRONLY | constants.O_CREAT,
  );
  try {
    await manejador.truncate(0);
    await manejador.writeFile(contenido);
  } finally {
    await manejador.close();
  }
}
