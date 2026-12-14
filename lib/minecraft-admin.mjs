// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/**
 * Mantenedor de plugins de Minecraft: rol, enlace mágico, subida de jars y configuración.
 *
 * POR QUÉ EXISTE ESTE ARCHIVO
 * ---------------------------
 * El sitio ya tiene un mantenedor de catálogo (`lib/admin-auth.mjs`, `/admin`) con contraseña
 * y sesiones en Turso. Este es OTRO mantenedor: el de los plugins y la configuración del
 * servidor de Minecraft, en `/minecraft-admin`, y no comparte credenciales con el anterior.
 * La gente que lo usa no tiene por qué recordar una contraseña más, así que entra con un
 * enlace mágico: se pide el correo, se envía un enlace de un solo uso y ese enlace abre una
 * sesión con rol `mantenedor`.
 *
 * LAS REGLAS QUE NO SE PUEDEN RELAJAR
 * -----------------------------------
 * 1. Cada endpoint comprueba el rol. La página escondida no protege nada: quien tenga la URL
 *    llama a la API directamente, así que `autorizar()` se ejecuta en la ruta, no solo en la UI.
 * 2. El enlace caduca (15 min), es de un solo uso y NO se guarda en claro: se guarda su huella
 *    SHA-256. Quien lea el almacén no puede canjear los enlaces que encuentre.
 * 3. Un jar es código que se ejecuta en el servidor: se exige extensión `.jar`, nombre sin
 *    rutas y un tamaño máximo. Rechazar aquí es lo único que separa «subir un plugin» de
 *    «ejecutar lo que me dé la gana en la máquina».
 * 4. La configuración se valida ANTES de escribir: un `server.properties` con una línea rota
 *    deja el servidor sin arrancar y el error aparece mucho después, en el reinicio.
 */
import crypto from "node:crypto";
import fs from "node:fs/promises";
import fsSync from "node:fs";
import path from "node:path";

import { correosDeAdmin } from "./admin-enlace.mjs";
import { escribirDentroDe, leerTextoDentroDe } from "./archivo-sin-enlaces.mjs";
import { DIRECTORIO_DE_ESTADO } from "./estado-servicio.mjs";
import { enviarCorreo, urlDelSitio } from "./correo.mjs";
import { esCorreoBienFormado } from "./correo-formato.mjs";

/**
 * Los dos roles del panel. Se escriben una sola vez aquí para que no haya dos cadenas distintas.
 *
 * - `admin`: los administradores del sitio (`correosDeAdmin`). Todo: subir jars, editar la
 *   configuración (incluido `server.properties`, que lleva la clave RCON) y vetar.
 * - `mantenedor`: gente de confianza que opera el servidor pero NO es admin. Acciones de
 *   operación (ver quién juega, guardar, anunciar, expulsar, lista blanca) y ver los plugins.
 *   No sube código ni toca la configuración.
 */
export const ROL_MANTENEDOR = "mantenedor";
export const ROL_ADMIN = "admin";

const normalizarCorreo = (correo) =>
  String(correo ?? "")
    .trim()
    .toLowerCase();

/**
 * QUIÉN PUEDE ENTRAR, y con qué rol. Lista CERRADA: un correo que no está aquí no recibe enlace
 * ni sesión. Antes cualquiera pedía un enlace con su propio correo y entraba como mantenedor.
 * Un correo en las dos listas se queda con el rol más alto.
 */
export function rolDeCorreo(correo, env = process.env) {
  const limpio = normalizarCorreo(correo);
  if (!limpio) {
    return null;
  }
  if (correosDeAdmin(env).includes(limpio)) {
    return ROL_ADMIN;
  }
  // Mantenedores que NO son admin, SOLO desde el entorno: sin la variable no hay ninguno.
  const mantenedores = (env.VTUBERDEX_MINECRAFT_MANTENEDORES ?? "")
    .split(",")
    .map(normalizarCorreo)
    .filter(Boolean);
  return mantenedores.includes(limpio) ? ROL_MANTENEDOR : null;
}

/**
 * Un jar de plugin ronda los pocos MB, pero los pesados (MythicMobs y compañía) pasan de 20 MB:
 * 50 MB deja margen para esos y sigue cortando un volcado accidental. nginx debe permitir al menos este tamaño en
 * `/api/minecraft-admin/plugins` (`client_max_body_size`, hoy 100m en snippets/vtuberdex-locations.conf).
 */
export const LIMITE_JAR_BYTES = 50 * 1024 * 1024;

/** `server.properties` y los yml de plugin son texto: 256 KB es holgado. */
export const LIMITE_CONFIG_BYTES = 256 * 1024;

/** Una hora: el correo puede tardar y Gmail agrupa los enlaces en un hilo (15 min se quedaba corto, 2026-11-23). */
export const VIGENCIA_ENLACE_MS = 60 * 60 * 1000;

export const DESTINO_POR_DEFECTO = "deploy/minecraft";

/* ------------------------------------------------------------------ */
/* Rol                                                                 */
/* ------------------------------------------------------------------ */

/**
 * Saca el rol de una sesión, aceptando las dos formas que hay en el proyecto:
 * `{ role }` (token del mantenedor) y `{ user: { role } }` (respuesta del login).
 */
export function rolDe(sesion) {
  if (!sesion || typeof sesion !== "object") {
    return null;
  }
  if (typeof sesion.role === "string") {
    return sesion.role;
  }
  const anidado = sesion.user?.role;
  return typeof anidado === "string" ? anidado : null;
}

/** ¿La sesión puede entrar al panel? (mantenedor o admin). */
export function esMantenedor(sesion) {
  const rol = rolDe(sesion);
  return rol === ROL_MANTENEDOR || rol === ROL_ADMIN;
}

/** ¿La sesión es de un admin? */
export function esAdmin(sesion) {
  return rolDe(sesion) === ROL_ADMIN;
}

/**
 * La comprobación que hace CADA endpoint (y la página). Devuelve un objeto en vez de lanzar
 * para que la ruta decida el código HTTP, y para que la prueba pueda mirar el 403 sin montar
 * un servidor.
 */
export function autorizar(sesion, minimo = ROL_MANTENEDOR) {
  if (!sesion) {
    return {
      ok: false,
      status: 401,
      cuerpo: {
        error: "sin_sesion",
        detail: "hace falta una sesión de mantenedor",
      },
    };
  }
  if (!esMantenedor(sesion)) {
    return {
      ok: false,
      status: 403,
      cuerpo: {
        error: "prohibido",
        detail: "esta sección requiere el rol mantenedor",
      },
    };
  }
  if (minimo === ROL_ADMIN && !esAdmin(sesion)) {
    return {
      ok: false,
      status: 403,
      cuerpo: {
        error: "solo_admin",
        detail: "esta acción es solo para administradores",
      },
    };
  }
  return { ok: true };
}

/* ------------------------------------------------------------------ */
/* Enlace mágico                                                       */
/* ------------------------------------------------------------------ */

const enlaces = new Map();

const huella = (token) =>
  crypto.createHash("sha256").update(String(token)).digest("hex");

/** Forma de correo con TLD de un carácter o más (la regla del panel, más laxa que la de los formularios). */
const correoValido = (texto) => esCorreoBienFormado(texto, { tldMinimo: 1 });

/** Solo para los tests: vacía los enlaces emitidos. */
export function __reiniciarEnlaces() {
  ENVIOS_DE_ENLACE.clear();
  enlaces.clear();
}

/** Emite un enlace de un solo uso y devuelve el token EN CLARO (para el correo) y su caducidad. */
export function emitirEnlace({ email, ahora = Date.now() } = {}) {
  const limpio = String(email ?? "")
    .trim()
    .toLowerCase();
  if (!correoValido(limpio)) {
    return {
      ok: false,
      status: 400,
      cuerpo: {
        error: "correo_invalido",
        detail: "hace falta una dirección de correo",
      },
    };
  }
  const token = crypto.randomBytes(32).toString("base64url");
  const caducaEn = ahora + VIGENCIA_ENLACE_MS;
  enlaces.set(huella(token), { email: limpio, caducaEn, usado: false });
  return { ok: true, token, email: limpio, caducaEn };
}

/**
 * Canjea el enlace. Devuelve la sesión de mantenedor o el motivo del rechazo: caducado,
 * ya usado o inventado. El token se quema en el mismo acto de canjearlo.
 */
export function canjearEnlace(token, { ahora = Date.now() } = {}) {
  const clave = huella(String(token ?? ""));
  const enlace = enlaces.get(clave);
  if (!enlace) {
    return { ok: false, status: 400, cuerpo: { error: "enlace_invalido" } };
  }
  if (enlace.caducaEn <= ahora) {
    enlaces.delete(clave);
    return { ok: false, status: 400, cuerpo: { error: "enlace_caducado" } };
  }
  enlace.usado = true;
  enlaces.delete(clave);
  return {
    ok: true,
    sesion: {
      username: enlace.email,
      email: enlace.email,
      role: ROL_MANTENEDOR,
    },
  };
}

/**
 * Envíos del enlace por correo: 1 por minuto y 20 al día (en memoria: un reinicio lo borra).
 * Con 5 al día (2026-11-19) un mantenedor que entraba varias veces se quedaba sin enlace y, como la
 * respuesta no lo delata, parecía que el correo fallaba al azar (2026-11-24). 20 es el tope del acceso
 * de admin (`lib/admin-enlace.mjs`); el de 5 pedidos cada 15 min por red sigue frenando a un script.
 */
const ENVIOS_DE_ENLACE = new Map();
export const ESPERA_ENTRE_ENLACES_MS = 60_000;
export const ENLACES_POR_DIA = 20;

function envioDeEnlacePermitido(email, ahora) {
  const recientes = (ENVIOS_DE_ENLACE.get(email) ?? []).filter(
    (t) => ahora - t < 24 * 60 * 60 * 1000,
  );
  const ultimo = recientes[recientes.length - 1];
  if (
    recientes.length >= ENLACES_POR_DIA ||
    (ultimo !== undefined && ahora - ultimo < ESPERA_ENTRE_ENLACES_MS)
  ) {
    ENVIOS_DE_ENLACE.set(email, recientes);
    return false;
  }
  ENVIOS_DE_ENLACE.set(email, [...recientes, ahora]);
  return true;
}

/**
 * El alta del rol: valida el correo, emite el enlace y manda el correo con el enlace.
 * La URL sale de `SITE_URL` (no de la cabecera `Host`), igual que los demás correos del sitio.
 * El token va en el FRAGMENTO: no viaja al servidor ni aparece en los logs de nginx.
 */
export async function enviarEnlaceMantenedor({
  email,
  ahora = Date.now(),
  env = process.env,
} = {}) {
  // Valida la FORMA primero (400); la pertenencia a la lista no se delata: un correo que no
  // puede entrar recibe la misma respuesta de éxito, pero no se emite ni se envía nada.
  if (!correoValido(normalizarCorreo(email))) {
    return emitirEnlace({ email, ahora });
  }
  if (!rolDeCorreo(email, env)) {
    return { ok: true, email: normalizarCorreo(email), enviado: false };
  }
  // Tope por correo (auditoría 2026-11-19): sin él se podía inundar el buzón de las personas de la lista.
  if (!envioDeEnlacePermitido(normalizarCorreo(email), ahora)) {
    // Solo al log del servidor: la respuesta sigue siendo la misma para no delatar la lista.
    console.warn(
      `[minecraft-admin] enlace no enviado a ${normalizarCorreo(email)}: tope de envíos (1 por minuto, ${ENLACES_POR_DIA} al día)`,
    );
    return { ok: true, email: normalizarCorreo(email), enviado: false };
  }
  const emision = emitirEnlace({ email, ahora });
  if (!emision.ok) {
    return emision;
  }

  const enlace = `${urlDelSitio(env)}/minecraft-admin#t=${emision.token}`;
  const texto = [
    "Hola:",
    "",
    "Has pedido entrar al mantenedor de plugins de VTuberDex.",
    `Abre este enlace para entrar: ${enlace}`,
    "",
    "El enlace sirve una sola vez y caduca en 1 hora.",
    "Si no lo has pedido tú, ignora este mensaje: no se ha dado acceso a nadie.",
    "",
    "Con cariño, el equipo de VTuberDex ✦ vtuberdex.com",
  ].join("\n");

  try {
    await enviarCorreo(
      {
        para: emision.email,
        asunto: "Tu acceso al mantenedor de Minecraft",
        texto,
      },
      env,
    );
  } catch (error) {
    // Al log, no a la respuesta: un 502 con el mensaje del servidor de correo solo podía salir para un
    // correo de la lista, así que delataba quién mantiene el servidor (y contaba detalles del SMTP).
    console.error(
      "[minecraft-admin] no se pudo enviar el enlace:",
      error instanceof Error ? error.message : error,
    );
    return { ok: true, email: emision.email, enviado: false };
  }
  return { ok: true, email: emision.email, enlace, caducaEn: emision.caducaEn };
}

/* ------------------------------------------------------------------ */
/* Subida de plugins                                                   */
/* ------------------------------------------------------------------ */

/**
 * Valida el jar ANTES de tocar el disco. Rechaza: nombre vacío, nombre con rutas
 * (`../../etc/passwd.jar`), extensión distinta de `.jar`, tamaño no numérico, cero y
 * por encima del límite.
 */
export function validarJar({ nombre, tamano } = {}) {
  const limpio = String(nombre ?? "").trim();
  if (!limpio) {
    return { ok: false, status: 400, cuerpo: { error: "falta_nombre" } };
  }
  if (path.basename(limpio) !== limpio || limpio.includes("\\")) {
    return {
      ok: false,
      status: 400,
      cuerpo: {
        error: "nombre_invalido",
        detail: "el nombre no puede llevar rutas",
      },
    };
  }
  if (!/\.jar$/i.test(limpio)) {
    return {
      ok: false,
      status: 415,
      cuerpo: {
        error: "extension_no_permitida",
        detail: "solo se aceptan archivos .jar",
      },
    };
  }
  const bytes = Number(tamano);
  if (!Number.isFinite(bytes) || bytes <= 0) {
    return { ok: false, status: 400, cuerpo: { error: "archivo_vacio" } };
  }
  if (bytes > LIMITE_JAR_BYTES) {
    return {
      ok: false,
      status: 413,
      cuerpo: {
        error: "archivo_demasiado_grande",
        detail: `el máximo son ${LIMITE_JAR_BYTES} bytes`,
        limite: LIMITE_JAR_BYTES,
      },
    };
  }
  return { ok: true, nombre: limpio, tamano: bytes };
}

/** Los metadatos que la API devuelve tras guardar el jar. */
export function metadatosJar({
  nombre,
  tamano,
  ruta,
  ahora = Date.now(),
} = {}) {
  return {
    nombre,
    tamano,
    bytes: tamano,
    ruta,
    subidoEn: new Date(ahora).toISOString(),
  };
}

/* ------------------------------------------------------------------ */
/* Rutas seguras                                                       */
/* ------------------------------------------------------------------ */

/** Más largo que esto no es un nombre de archivo: es un intento de otra cosa. */
export const LIMITE_NOMBRE_ARCHIVO = 128;

/**
 * Lo que puede llevar un nombre de archivo: letras (con acentos), números, espacio, punto,
 * guion, guion bajo, más y paréntesis. Fuera quedan las barras, los dos puntos (letra de
 * unidad de Windows), los bytes de control y todo lo que empiece por algo que no sea letra o
 * número (un punto inicial, un guion que un `rm` leería como opción).
 */
const NOMBRE_ARCHIVO_VALIDO = /^[\p{L}\p{N}][\p{L}\p{N} ._+()-]*$/u;

/** Rechazo con la forma del resto del módulo, para que la ruta devuelva su status. */
function nombreInvalido(detail) {
  return {
    ok: false,
    status: 400,
    cuerpo: { error: "nombre_invalido", detail },
  };
}

/**
 * ¿El texto lleva caracteres de control? Se mira por código, no con una regex, para no
 * escribir un rango de control literal (eslint `no-control-regex`).
 */
function tieneCaracteresDeControl(texto) {
  for (const caracter of texto) {
    const codigo = caracter.codePointAt(0);
    if (codigo <= 0x1f || codigo === 0x7f) {
      return true;
    }
  }
  return false;
}

/** Cada regla del nombre de archivo de `resolverRutaEnBase`: `[falla(nombre), motivo]`. */
const REGLAS_DE_NOMBRE = [
  [
    (n) => n.length > LIMITE_NOMBRE_ARCHIVO,
    `el nombre pasa de ${LIMITE_NOMBRE_ARCHIVO} caracteres`,
  ],
  [tieneCaracteresDeControl, "el nombre lleva caracteres de control"],
  [(n) => n.includes(".."), 'el nombre no puede llevar ".."'],
  [
    (n) => n.includes("/") || n.includes("\\"),
    "el nombre no puede llevar separadores de ruta",
  ],
  [(n) => n.includes(":"), "el nombre no puede llevar dos puntos"],
  [
    (n) => path.isAbsolute(n) || path.basename(n) !== n,
    "hace falta un nombre, no una ruta",
  ],
  [
    (n) => !NOMBRE_ARCHIVO_VALIDO.test(n),
    "solo letras, números, espacio, punto, guion, guion bajo, más y paréntesis",
  ],
];

/** La base explícita si llega una, si no la del entorno o la de siempre; siempre absoluta. */
function raizDelServidor(base) {
  const elegida =
    typeof base === "string" && base
      ? base
      : process.env.VTUBERDEX_MINECRAFT_DIR || DESTINO_POR_DEFECTO;
  return path.resolve(elegida);
}

/** Una ruta relativa vacía, que sube (`..`) o absoluta no queda DENTRO del directorio. */
const seSaleDelDirectorio = (relativa) =>
  !relativa || relativa.startsWith("..") || path.isAbsolute(relativa);

/**
 * Sanea un nombre que viene de la red y devuelve la ruta final ya resuelta dentro de `base`
 * (y de `carpeta`, si se pasa). Rechaza vacíos, rutas absolutas, `..`, separadores y cualquier
 * nombre cuya ruta resuelta se salga del directorio permitido.
 *
 * Es el ÚNICO sitio donde un dato de la petición se convierte en ruta: si esto devuelve
 * `ok: true`, la ruta está dentro de la base; si devuelve `ok: false`, no hay ruta que usar.
 */
export function resolverRutaEnBase(nombre, { base, carpeta } = {}) {
  const original =
    typeof nombre === "string" ? nombre.normalize("NFC").trim() : "";
  if (!original) {
    return nombreInvalido("hace falta un nombre de archivo");
  }
  // Las comprobaciones van EN ORDEN y gana la primera que falla: el mensaje es el de siempre.
  const problema = REGLAS_DE_NOMBRE.find(([falla]) => falla(original));
  if (problema) {
    return nombreInvalido(problema[1]);
  }

  const raiz = raizDelServidor(base);
  const directorio = carpeta ? path.resolve(raiz, String(carpeta)) : raiz;
  const ruta = path.resolve(directorio, original);
  if (seSaleDelDirectorio(path.relative(directorio, ruta))) {
    return nombreInvalido("la ruta se sale del directorio permitido");
  }
  return { ok: true, nombre: original, ruta, base: raiz };
}

/** Rechazo común cuando el destino es un enlace o una carpeta del camino lleva fuera. */
const DESTINO_ENLAZADO = {
  ok: false,
  status: 400,
  cuerpo: { error: "destino_no_valido", detail: "el destino es un enlace" },
};

/** Errores de `archivo-sin-enlaces`: el archivo o una carpeta del camino es un enlace. */
const esEnlace = (error) =>
  error?.code === "ELOOP" || error?.code === "FUERA_DE_LA_CARPETA";

/**
 * Escribe dentro de la carpeta del servidor sin seguir enlaces (ver `archivo-sin-enlaces.mjs`).
 * Un enlace devuelve 400 `destino_no_valido`; cualquier otro error se propaga como antes.
 */
async function escribir(raiz, ruta, contenido) {
  try {
    await escribirDentroDe(raiz, ruta, contenido);
  } catch (error) {
    if (esEnlace(error)) {
      return DESTINO_ENLAZADO;
    }
    throw error;
  }
  return { ok: true, ruta, bytes: Buffer.byteLength(contenido, "utf8") };
}

/** Guarda el jar ya validado en el directorio de plugins del servidor. */
export async function guardarJar({
  nombre,
  contenido,
  dir,
  reemplazar = false,
} = {}) {
  const datos = contenido instanceof Uint8Array ? contenido : null;
  const validacion = validarJar({ nombre, tamano: datos?.byteLength });
  if (!validacion.ok) {
    return validacion;
  }
  // El nombre viene de la red: la única ruta que se escribe es la que devuelve el saneador.
  const destino = resolverRutaEnBase(validacion.nombre, {
    base: dir,
    carpeta: "plugins",
  });
  if (!destino.ok) {
    return destino;
  }
  /**
   * Un jar con ese nombre ya instalado NO se pisa sin confirmarlo (`reemplazar`): antes, subir otro
   * `VTuberDex.jar` reemplazaba el plugin principal sin preguntar. Y nunca se escribe a través de un
   * enlace simbólico (llevaría la escritura fuera de `plugins/`).
   */
  const existente = await fs.lstat(destino.ruta).catch(() => null);
  if (existente?.isSymbolicLink()) {
    return DESTINO_ENLAZADO;
  }
  if (existente && !reemplazar) {
    return {
      ok: false,
      status: 409,
      cuerpo: {
        error: "jar_existe",
        detail: `ya hay un plugin llamado ${destino.nombre}; confirma para reemplazarlo`,
        plugin: destino.nombre,
      },
    };
  }
  // Copia byte a byte (cada byte reducido a 0-255): se escribe una copia propia del jar ya
  // validado, no el búfer crudo que llegó por la red.
  const copia = Buffer.alloc(datos.byteLength);
  for (let i = 0; i < datos.byteLength; i += 1) {
    copia[i] = datos[i] & 0xff;
  }
  const escrito = await escribir(destino.base, destino.ruta, copia);
  if (!escrito.ok) {
    return escrito;
  }
  return {
    ok: true,
    metadatos: metadatosJar({
      nombre: destino.nombre,
      tamano: validacion.tamano,
      ruta: destino.ruta,
    }),
  };
}

/* ------------------------------------------------------------------ */
/* Configuración                                                       */
/* ------------------------------------------------------------------ */

/**
 * Lee un `server.properties` y devuelve sus pares clave/valor. Se rechaza la línea sin `=`
 * porque es justo lo que Minecraft se traga sin decir nada y luego arranca con los valores
 * por defecto, que es peor que fallar.
 */
/**
 * Prepara un texto de configuración que llega de la red: normaliza los saltos de línea y
 * rechaza lo que no es un fichero de configuración (vacío, por encima del límite o con bytes
 * nulos). Devuelve `{ ok: true, contenido }` o el rechazo con su status, como el resto del módulo.
 */
function prepararConfiguracion(texto) {
  const contenido = String(texto ?? "").replaceAll("\r\n", "\n");
  if (!contenido.trim()) {
    return { ok: false, status: 400, cuerpo: { error: "vacio" } };
  }
  if (Buffer.byteLength(contenido, "utf8") > LIMITE_CONFIG_BYTES) {
    return {
      ok: false,
      status: 413,
      cuerpo: { error: "configuracion_demasiado_grande" },
    };
  }
  if (contenido.includes("\u0000")) {
    return { ok: false, status: 400, cuerpo: { error: "contenido_invalido" } };
  }
  return { ok: true, contenido };
}

export function analizarServerProperties(texto) {
  const preparado = prepararConfiguracion(texto);
  if (!preparado.ok) {
    return preparado;
  }
  const contenido = preparado.contenido;
  const valores = {};
  const lineas = contenido.split("\n");
  for (const [i, bruta] of lineas.entries()) {
    const linea = bruta.trim();
    if (!linea || linea.startsWith("#")) {
      continue;
    }
    const corte = linea.indexOf("=");
    if (corte <= 0) {
      return {
        ok: false,
        status: 400,
        cuerpo: {
          error: "linea_invalida",
          detail: `línea ${i + 1}: falta la clave o el '='`,
        },
      };
    }
    const clave = linea.slice(0, corte).trim();
    if (!/^[A-Za-z0-9._-]+$/.test(clave)) {
      return {
        ok: false,
        status: 400,
        cuerpo: { error: "clave_invalida", detail: `línea ${i + 1}` },
      };
    }
    valores[clave] = linea.slice(corte + 1);
  }
  if (Object.keys(valores).length === 0) {
    return { ok: false, status: 400, cuerpo: { error: "sin_valores" } };
  }
  return { ok: true, valores };
}

/**
 * Valida un yml de plugin. No se traga un parser YAML entero: se comprueba lo que rompe de
 * verdad al cargar —vacío, tamaño, bytes nulos, tabuladores de indentación (YAML los prohíbe)
 * y líneas absurdamente largas—.
 */
export function validarConfiguracionDePlugin(texto) {
  const preparado = prepararConfiguracion(texto);
  if (!preparado.ok) {
    return preparado;
  }
  const lineas = preparado.contenido.split("\n");
  for (const [i, linea] of lineas.entries()) {
    if (linea.startsWith("\t")) {
      return {
        ok: false,
        status: 400,
        cuerpo: {
          error: "yaml_invalido",
          detail: `línea ${i + 1}: tabulador de indentación`,
        },
      };
    }
    if (linea.length > 4096) {
      return {
        ok: false,
        status: 400,
        cuerpo: { error: "linea_demasiado_larga", detail: `línea ${i + 1}` },
      };
    }
  }
  return { ok: true };
}

/**
 * Deja el texto con saltos `\n` y un único salto final. Guardar configuración normaliza
 * igual en sus dos ramas, así que la regla vive en un solo sitio.
 */
function normalizarTexto(texto) {
  return conUnSaltoFinal(texto.replaceAll("\r\n", "\n"));
}

/**
 * El texto con UN solo `\n` final, quitando los que sobren. Sin `/\n*$/`: ese regex reintentaba
 * desde cada salto de línea y era cuadrático con un texto lleno de ellos. Lo usa también el
 * explorador de archivos al guardar.
 */
export function conUnSaltoFinal(texto) {
  let fin = texto.length;
  while (fin > 0 && texto[fin - 1] === "\n") {
    fin -= 1;
  }
  return `${texto.slice(0, fin)}\n`;
}

/**
 * Resuelve el yml de un plugin dentro de `plugins/`: sin rutas y con extensión `.yml` o
 * `.yaml`. Lo usan tanto guardar como leer, que antes comprobaban lo mismo por separado.
 */
function rutaDePlugin(archivo, base) {
  const nombre = String(archivo ?? "").trim();
  // `Carpeta/archivo.yml` (la config de cada plugin vive en `plugins/<Plugin>/`) o `archivo.yml`
  // suelto. Nunca más de un nivel ni segmentos que empiecen por punto (`..`, `.oculto`).
  const trozos = nombre.split("/");
  const valido =
    trozos.length >= 1 &&
    trozos.length <= 2 &&
    trozos.every((t) => /^\w[\w.-]*$/.test(t)) &&
    /\.(yml|yaml)$/i.test(trozos.at(-1));
  if (!valido) {
    return {
      ok: false,
      status: 400,
      cuerpo: {
        error: "archivo_invalido",
        detail: "hace falta un .yml, solo o dentro de la carpeta de su plugin",
      },
    };
  }
  const archivoFinal = trozos.at(-1);
  return resolverRutaEnBase(archivoFinal, {
    base,
    carpeta: trozos.length === 2 ? `plugins/${trozos[0]}` : "plugins",
  });
}

const SERVER_PROPERTIES = "server.properties";
const MASCARA_SECRETO = "********";
/**
 * Claves de `server.properties` que un mantenedor sin admin no puede ver ni cambiar: RCON y, desde la
 * auditoría del 2026-11-19, cualquier clave que parezca un secreto o abra un canal de gestión
 * (`management-server-*` de 26.x, `*secret*`, `*password*`, `*token*`). Antes solo eran las de RCON.
 */
const CLAVES_PROTEGIDAS =
  /^\s*(rcon\.[\w.-]+|enable-rcon|management-server[\w.-]*|[\w.-]*(?:secret|password|token)[\w.-]*)\s*=/i;
/** De las protegidas, las que se ven enmascaradas (su VALOR es un secreto). */
const CLAVES_SECRETAS = /^\s*([\w.-]*(?:secret|password|token)[\w.-]*)\s*=/i;

/** Cambia el valor de cada clave secreta por una máscara: el mantenedor no lo necesita para editar. */
function enmascararRcon(texto) {
  return texto
    .split("\n")
    .map((l) => {
      const m = CLAVES_SECRETAS.exec(l);
      return m ? `${m[1]}=${MASCARA_SECRETO}` : l;
    })
    .join("\n");
}

/**
 * Para quien no es admin: las líneas protegidas del texto recibido se descartan y se ponen las que ya
 * tiene el archivo. Así no puede leer los secretos (vienen enmascarados) ni cambiarlos, y guardar lo
 * que abrió no rompe nada.
 *
 * Las líneas fijas van AL PRINCIPIO: en `.properties` una línea que acaba en `\` continúa en la
 * siguiente, así que con las fijas al final un `\` en la última línea del mantenedor se tragaba la
 * primera de ellas (por ejemplo `enable-rcon`) y apagaba RCON.
 */
function conRconDelArchivo(nuevo, actual) {
  const fijas = actual.split("\n").filter((l) => CLAVES_PROTEGIDAS.test(l));
  const resto = nuevo.split("\n").filter((l) => !CLAVES_PROTEGIDAS.test(l));
  while (resto.length && resto[resto.length - 1] === "") {
    resto.pop();
  }
  return [...fijas, ...resto].join("\n");
}

/**
 * Guarda la configuración del servidor o de un plugin.
 * `tipo: "servidor"` escribe `server.properties`; `tipo: "plugin"` escribe
 * `plugins/<archivo>.yml`. Se valida antes de escribir y nunca se sale del directorio base.
 */
export async function guardarConfiguracion({
  tipo,
  contenido,
  archivo,
  dir,
  rol,
} = {}) {
  const base =
    dir || process.env.VTUBERDEX_MINECRAFT_DIR || DESTINO_POR_DEFECTO;
  let texto = String(contenido ?? "");

  if (tipo === "servidor") {
    if (rol !== ROL_ADMIN) {
      const actual = await leerTextoDentroDe(
        base,
        path.join(base, SERVER_PROPERTIES),
      ).catch(() => "");
      texto = conRconDelArchivo(texto, actual);
    }
    const revision = analizarServerProperties(texto);
    if (!revision.ok) {
      return revision;
    }
    return escribir(
      base,
      path.join(base, SERVER_PROPERTIES),
      normalizarTexto(texto),
    );
  }

  if (tipo === "plugin") {
    const revision = validarConfiguracionDePlugin(texto);
    if (!revision.ok) {
      return revision;
    }
    const destino = rutaDePlugin(archivo, base);
    if (!destino.ok) {
      return destino;
    }
    return escribir(destino.base, destino.ruta, normalizarTexto(texto));
  }

  return {
    ok: false,
    status: 400,
    cuerpo: { error: "tipo_invalido", detail: 'usa "servidor" o "plugin"' },
  };
}

/** El listado del panel: jars ya subidos y configuraciones presentes. */
export async function listarMinecraft({ dir } = {}) {
  const base =
    dir || process.env.VTUBERDEX_MINECRAFT_DIR || DESTINO_POR_DEFECTO;
  // Si la carpeta no se puede abrir, el panel debe decirlo: una lista vacía parecería «sin plugins».
  let legible = true;
  try {
    await fs.readdir(path.join(base, "plugins"));
  } catch {
    legible = false;
  }
  const leer = async (carpeta, filtro) => {
    try {
      const nombres = await fs.readdir(path.join(base, carpeta));
      return nombres
        .filter((nombre) => filtro(nombre))
        .sort((a, b) => a.localeCompare(b));
    } catch {
      return [];
    }
  };
  const nombresJar = await leer("plugins", (n) =>
    n.toLowerCase().endsWith(".jar"),
  );
  const detalle = [];
  for (const nombre of nombresJar) {
    try {
      const st = await fs.stat(path.join(base, "plugins", nombre));
      detalle.push({
        nombre,
        bytes: st.size,
        modificado: st.mtime.toISOString(),
      });
    } catch {
      detalle.push({ nombre, bytes: 0, modificado: null });
    }
  }
  return {
    plugins: nombresJar,
    pluginsDetalle: detalle,
    configuraciones: await leer("plugins", (n) => /\.(yml|yaml)$/i.test(n)),
    servidor: (await leer(".", (n) => n === SERVER_PROPERTIES)).length > 0,
    directorio: base,
    legible,
  };
}

/** Lee `server.properties` o el yml de un plugin; 404 si el archivo no está. */
export async function leerConfiguracion({ tipo, archivo, dir, rol } = {}) {
  const base =
    dir || process.env.VTUBERDEX_MINECRAFT_DIR || DESTINO_POR_DEFECTO;
  let ruta;
  if (tipo === "servidor") {
    ruta = path.join(base, SERVER_PROPERTIES);
  } else if (tipo === "plugin") {
    const destino = rutaDePlugin(archivo, base);
    if (!destino.ok) {
      return destino;
    }
    ruta = destino.ruta;
  } else {
    return {
      ok: false,
      status: 400,
      cuerpo: { error: "tipo_invalido", detail: 'usa "servidor" o "plugin"' },
    };
  }
  try {
    let contenido = await leerTextoDentroDe(base, ruta);
    if (tipo === "servidor" && rol !== ROL_ADMIN) {
      contenido = enmascararRcon(contenido);
    }
    return { ok: true, tipo, archivo: path.basename(ruta), contenido };
  } catch (error) {
    if (esEnlace(error)) {
      return DESTINO_ENLAZADO;
    }
    return {
      ok: false,
      status: 404,
      cuerpo: { error: "no_existe", archivo: path.basename(ruta) },
    };
  }
}

/* ------------------------------------------------------------------ */
/* Sesión del mantenedor (cookie firmada)                              */
/* ------------------------------------------------------------------ */

/**
 * Envuelve un manejador de ruta del panel: comprueba el rol `mantenedor` y, si no lo hay,
 * devuelve el rechazo tal cual; si lo hay, llama a `manejar` con el acceso. Así las rutas
 * comprueban el rol en un solo sitio en vez de repetir las mismas dos líneas en cada método.
 */
export async function conMantenedor(request, manejar, opciones = {}) {
  const acceso = accesoDeMantenedor(request, opciones);
  if (acceso.rechazo) {
    return acceso.rechazo;
  }
  const sinCabecera = rechazoSinCabeceraDelPanel(request);
  if (sinCabecera) {
    return sinCabecera;
  }
  return manejar(acceso);
}

/** Métodos que no cambian nada: no necesitan la cabecera del panel. */
const METODOS_DE_LECTURA = new Set(["GET", "HEAD", "OPTIONS"]);

/**
 * Las peticiones que CAMBIAN algo deben traer `X-Panel: 1`. Un formulario o un `fetch` de otro
 * sitio no puede poner esa cabecera sin una consulta previa CORS que aquí nadie contesta, así que
 * esto cierra el CSRF aunque la cookie `SameSite=Lax` viajara. `conMantenedor` lo aplica a todas
 * las rutas del panel; las lecturas (GET/HEAD/OPTIONS) quedan libres.
 */
export function rechazoSinCabeceraDelPanel(request) {
  const metodo = String(request?.method ?? "GET").toUpperCase();
  if (METODOS_DE_LECTURA.has(metodo)) {
    return null;
  }
  return request.headers.get("x-panel") === "1"
    ? null
    : respuestaJson({ error: "falta_cabecera_del_panel" }, 403);
}

/** La cookie que abre el panel. Va HttpOnly y SameSite=Lax, como la de los visitantes. */
export const COOKIE_MANTENEDOR = "sesion_mantenedor";

/**
 * Ocho horas, como la sesión de admin (`emitirSesion`). Con dos (2026-11-24) había que pedir un
 * enlace nuevo varias veces al día y se agotaba el tope de envíos. «Salir» la revoca en el servidor.
 */
export const VIDA_SESION_MANTENEDOR_MS = 8 * 60 * 60 * 1000;

/**
 * El secreto que firma la cookie. En PRODUCCIÓN es obligatorio y no hay respaldo: el repo es
 * público, así que un secreto escrito en el código dejaría a cualquiera fabricarse una cookie
 * con rol de mantenedor. Sin secreto no se crea ni se acepta ninguna sesión. El respaldo solo
 * existe fuera de producción, para desarrollo y pruebas.
 */
function secretoDeSesion(env = process.env) {
  if (env.VTUBERDEX_MANTENEDOR_SECRETO) {
    return env.VTUBERDEX_MANTENEDOR_SECRETO;
  }
  if (env.NODE_ENV === "production") {
    return null;
  }
  return "desarrollo-solo-local-no-usar-en-produccion";
}

const firmar = (datos, secreto) =>
  crypto.createHmac("sha256", secreto).update(datos).digest("base64url");

/**
 * Crea el valor de la cookie: `carga.firma`. La carga dice correo, rol y caducidad; la firma
 * HMAC impide que alguien se fabrique un rol `mantenedor` editando el JSON.
 */
export function crearSesionMantenedor({
  email,
  role = ROL_MANTENEDOR,
  ahora = Date.now(),
  secreto,
} = {}) {
  const limpio = String(email ?? "")
    .trim()
    .toLowerCase();
  if (!correoValido(limpio) || typeof role !== "string" || !role) {
    return null;
  }
  const clave = secreto || secretoDeSesion();
  if (!clave) {
    return null;
  }
  const datos = Buffer.from(
    JSON.stringify({
      email: limpio,
      role,
      iat: ahora,
      exp: ahora + VIDA_SESION_MANTENEDOR_MS,
    }),
  ).toString("base64url");
  return `${datos}.${firmar(datos, clave)}`;
}

/** Devuelve `{ email, role }` o null si la firma no cuadra, la carga está rota o caducó. */
export function leerSesionMantenedor(
  token,
  { ahora = Date.now(), secreto } = {},
) {
  const partes = String(token ?? "").split(".");
  if (partes.length !== 2) {
    return null;
  }
  const [datos, recibida] = partes;
  const clave = secreto || secretoDeSesion();
  if (!clave) {
    return null;
  }
  if (!firmaValida(datos, recibida, clave)) {
    return null;
  }
  const carga = cargaDeSesion(datos);
  if (!carga) {
    return null;
  }
  // `isNaN` primero: una `exp` ausente o que no es número caduca, igual que si ya pasó.
  const exp = Number(carga.exp);
  if (Number.isNaN(exp) || exp <= ahora) {
    return null;
  }
  // Cerrada en el servidor: vale solo si se emitió DESPUÉS del último cierre de sesión de ese correo.
  if ((Number(carga.iat) || 0) <= revocadaDesde(carga.email)) {
    return null;
  }
  return { email: carga.email, role: carga.role };
}

/**
 * Cierre de sesión EN EL SERVIDOR (auditoría 2026-11-19). La cookie va firmada y no hay tabla de
 * sesiones, así que antes «salir» solo borraba la cookie del navegador: una copia robada seguía
 * valiendo hasta su caducidad (8 h). Ahora salir anota el instante por correo y toda sesión de ese
 * correo emitida antes deja de valer (en todos los dispositivos). Va a un archivo junto al de la
 * auditoría para sobrevivir a los reinicios; si no se puede leer, no se revoca nada (no echa a nadie).
 */
let archivoRevocadas = path.join(
  DIRECTORIO_DE_ESTADO,
  "minecraft-sesiones-revocadas.json",
);
let revocadas = { leido: -1, datos: {} };

/** Apunta las revocaciones a otro archivo (pruebas). */
export function usarArchivoDeRevocadas(ruta) {
  archivoRevocadas = path.resolve(ruta);
  revocadas = { leido: -1, datos: {} };
}

function leerRevocadas() {
  // UN solo descriptor para mirar la fecha y leer: con `statSync` + `readFileSync` por ruta, el archivo
  // podía cambiar entre las dos llamadas (CodeQL js/file-system-race).
  let fd = null;
  try {
    fd = fsSync.openSync(archivoRevocadas, "r");
    const { mtimeMs } = fsSync.fstatSync(fd);
    if (mtimeMs !== revocadas.leido) {
      revocadas = {
        leido: mtimeMs,
        datos: JSON.parse(fsSync.readFileSync(fd, "utf8")) ?? {},
      };
    }
  } catch {
    // Sin archivo (nadie cerró sesión todavía) o ilegible: nada revocado.
  } finally {
    if (fd !== null) {
      fsSync.closeSync(fd);
    }
  }
  return revocadas.datos;
}

function revocadaDesde(email) {
  return Number(leerRevocadas()[String(email ?? "").toLowerCase()]) || 0;
}

/** Cierra en el servidor todas las sesiones de `email` emitidas hasta `ahora`. */
export function revocarSesionesDe(email, ahora = Date.now()) {
  const limpio = String(email ?? "")
    .trim()
    .toLowerCase();
  if (!correoValido(limpio)) {
    return false;
  }
  const datos = { ...leerRevocadas(), [limpio]: ahora };
  const temporal = `${archivoRevocadas}.${process.pid}.tmp`;
  fsSync.mkdirSync(path.dirname(archivoRevocadas), { recursive: true });
  fsSync.writeFileSync(temporal, JSON.stringify(datos), { mode: 0o600 });
  fsSync.renameSync(temporal, archivoRevocadas);
  return true;
}

/** Compara la firma en tiempo constante (el largo distinto se descarta antes: `timingSafeEqual` lanzaría). */
function firmaValida(datos, recibida, clave) {
  const esperada = firmar(datos, clave);
  if (recibida.length !== esperada.length) {
    return false;
  }
  return crypto.timingSafeEqual(Buffer.from(recibida), Buffer.from(esperada));
}

/** La carga ya firmada, o `null` si no es JSON o no trae `email` y `role` como texto. */
function cargaDeSesion(datos) {
  let carga;
  try {
    carga = JSON.parse(Buffer.from(datos, "base64url").toString("utf8"));
  } catch {
    return null;
  }
  if (
    !carga ||
    typeof carga.email !== "string" ||
    typeof carga.role !== "string"
  ) {
    return null;
  }
  return carga;
}

/** La sesión que trae la petición, a partir de su cookie. */
/** Cabeceras de las respuestas del mantenedor: nada de esto se guarda en caché. */
export const SIN_CACHE = { "cache-control": "no-store" };

/**
 * Respuesta JSON del mantenedor, sin caché.
 *
 * Centraliza el `Response.json` de las rutas para que todas contesten con las mismas
 * cabeceras; sin `status` la respuesta es un 200.
 */
export function respuestaJson(cuerpo, status = 200) {
  const init =
    status === 200 ? { headers: SIN_CACHE } : { status, headers: SIN_CACHE };
  return Response.json(cuerpo, init);
}

/**
 * Comprueba el rol de la petición antes de tocar nada.
 *
 * Devuelve `{ sesion }` si quien llama puede pasar, o `{ rechazo }` con la respuesta de
 * error ya montada (401/403) para que cada ruta la devuelva tal cual.
 */
export function accesoDeMantenedor(request, opciones = {}) {
  const sesion = sesionDeLaPeticion(request, opciones);
  const permiso = autorizar(sesion, opciones.minimo);
  if (permiso.ok) {
    return { sesion };
  }
  return { rechazo: respuestaJson(permiso.cuerpo, permiso.status) };
}

export function sesionDeLaPeticion(request, opciones = {}) {
  const cookie = request?.headers?.get?.("cookie") ?? "";
  const trozo = cookie
    .split(";")
    .map((s) => s.trim())
    .find((s) => s.startsWith(`${COOKIE_MANTENEDOR}=`));
  if (!trozo) {
    return null;
  }
  const valor = decodeURIComponent(trozo.slice(COOKIE_MANTENEDOR.length + 1));
  const sesion = leerSesionMantenedor(valor, opciones);
  if (!sesion) {
    return null;
  }
  // El rol NO se toma de la cookie: se vuelve a leer de la lista en cada petición. Quitar un
  // correo de la lista le corta el acceso al instante, sin esperar a que caduque la cookie.
  const role = rolDeCorreo(sesion.email, opciones.env ?? process.env);
  return role ? { email: sesion.email, role } : null;
}

/** La cabecera `set-cookie` de una sesión recién abierta. */
export function cookieDeSesion(token, { seguro = true } = {}) {
  return `${COOKIE_MANTENEDOR}=${encodeURIComponent(token)}; Path=/; Max-Age=${Math.floor(
    VIDA_SESION_MANTENEDOR_MS / 1000,
  )}; HttpOnly; SameSite=Lax${seguro ? "; Secure" : ""}`;
}
