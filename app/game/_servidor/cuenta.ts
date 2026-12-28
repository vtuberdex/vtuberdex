// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/**
 * Cuenta del juego por HTTP: pedir el código, entrar, salir, los mazos y los sobres. Las tablas y sus reglas están en
 * `server/src/tcg-cuentas.mjs`; qué fichas tiene un correo lo decide «Mi ficha» (`fichasDelCorreo`).
 *
 * La sesión va en una cookie `HttpOnly` (no en `localStorage`, que lee cualquier script de la página) y
 * `SameSite=Lax`; además toda escritura comprueba el origen.
 */
import { redDeLaPeticion } from "@/lib/anti-scraping.mjs";
import { correoDeJuego, enviarCorreo } from "@/lib/correo.mjs";
import { esCorreoBienFormado } from "@/lib/correo-formato.mjs";
import { dbConDiario } from "@/lib/diario.mjs";
import { ipDelCliente, origenPermitido } from "@/lib/likes.mjs";
import { limitePorRed } from "@/lib/limite-red.mjs";
import { fichaActivaPorId, fichasDelCorreo } from "@/lib/mi-ficha.mjs";
import { ejecutorDeSolicitudes } from "@/lib/solicitudes.mjs";
import { ErrorDeSala } from "@/lib/tcg/salas";
import type { MazoRemoto } from "@/lib/tcg/mazos-cuenta";
import { leerMazo } from "@/lib/tcg/mazo-guardado";
import {
  abrirSesionDeJuego,
  borrarMazoDeCuenta,
  cuentaDeFicha,
  cerrarSesionDeJuego,
  guardarMazoDeCuenta,
  mazosDeCuenta,
  MAZOS_MAXIMOS,
  sesionDeJuego,
  VIDA_SESION_JUEGO_MS,
} from "@/server/src/tcg-cuentas.mjs";
import { ORIGEN_TUTORIAL } from "@/lib/tcg/tutorial";
import { saldoDe } from "@/server/src/tcg-fragmentos.mjs";
import { cuposGastados, darSobre, origenesPorDar, sobresDeCuenta } from "@/server/src/tcg-sobres.mjs";
import { anularToken, consumirToken, crearToken, envioPermitido } from "@/server/src/verificacion.mjs";
import { cosmeticoPorId, TIPOS_DE_COSMETICO, type TipoDeCosmetico } from "@/shared/tcg-cosmeticos.mjs";
import { esCompraValida } from "@/shared/tcg-fragmentos.mjs";
import { TERMINOS_VERSION } from "@/shared/terminos-version.mjs";

import { albumDe, fabricar, reciclar, usarExtra } from "./album";
import { abrirSobreDe, cartasDeLaColeccion, catalogo, coleccionDe, eventosDeHoy } from "./coleccion";
import { regaloDe } from "./codigos";
import { apuntarse, borrarse, copaDeLaSemana, copaParaMenu, entrarEnDuelo } from "./copa";
import { adornoDeCuenta, comprar as comprarCosmetico, cosmeticosDeCuenta, llevar } from "./cosmeticos";
import { destacadaDeHoy } from "./destacada";
import { draftDeHoy, draftParaMenu, elegirCarta, empezarDuelo } from "./draft";
import { cerrarGuerras, guerraParaMenu, unirse } from "./guerra";
import { jefeParaMenu } from "./jefe";
import { cobrarLogros } from "./logros";
import { puedeCrearSala, respuestaDeError } from "./mazos";
import { venta } from "./paypal";
import { perfilDe } from "./perfil";
import { progresoDeCuenta } from "./progreso";
import { guardarSala, podarSalas } from "./salas-guardadas";
import { cerrarTemporadas, clasificacionPara, enTemporada, historiaDe } from "./temporadas";
import { atenderAviso, canjear as canjearLunares, empezarCompra, estadoDeTienda, terminarCompra, type NoCobrada } from "./tienda";

const COOKIE = "vtd_tcg";

type Ficha = { id: number; slug: string; name: string };

const responder = (cuerpo: unknown, status = 200, cabeceras: Record<string, string> = {}) =>
  Response.json(cuerpo, { status, headers: { "cache-control": "no-store", ...cabeceras } });
const fallo = (status: number, error: string, detail: string) => responder({ error, detail }, status);

const cookie = (request: Request, valor: string, segundos: number) => {
  const seguro = request.headers.get("x-forwarded-proto") === "https";
  return { "set-cookie": `${COOKIE}=${valor}; Path=/; Max-Age=${segundos}; HttpOnly; SameSite=Lax${seguro ? "; Secure" : ""}` };
};

/** La cookie que deja dentro a quien ya demostró quién es (con el código del correo o con Twitch). */
export const cookieDeSesion = (request: Request, token: string) => cookie(request, token, VIDA_SESION_JUEGO_MS / 1000)["set-cookie"];

const tokenDe = (request: Request) => new RegExp(`(?:^|;\\s*)${COOKIE}=([\\w-]+)`).exec(request.headers.get("cookie") ?? "")?.[1] ?? null;

const mapas = globalThis as unknown as { __vtdTcgPedir?: Map<string, number[]>; __vtdTcgEntrar?: Map<string, number[]>; __vtdTcgCanjear?: Map<string, number[]>; __vtdTcgComprar?: Map<string, number[]>; __vtdTcgConsultar?: Map<string, number[]>; __vtdTcgAvisos?: Map<string, number[]> };
const pedidosAgotados = limitePorRed((mapas.__vtdTcgPedir ??= new Map()));
export const entradasAgotadas = limitePorRed((mapas.__vtdTcgEntrar ??= new Map()));
/** Más holgado que entrar: en un directo escriben muchos desde la misma red (una convención, una universidad). */
const canjesAgotados = limitePorRed((mapas.__vtdTcgCanjear ??= new Map()), { maximo: 30 });
/** Por cuenta: cada compra empezada es una orden en PayPal. */
const comprasAgotadas = limitePorRed((mapas.__vtdTcgComprar ??= new Map()));
/** Por cuenta: cada visita a la tienda y cada intento de terminar una compra pueden preguntarle a PayPal. */
const consultasAgotadas = limitePorRed((mapas.__vtdTcgConsultar ??= new Map()), { maximo: 40 });
const avisosAgotados = limitePorRed((mapas.__vtdTcgAvisos ??= new Map()), { maximo: 120 });
const DEMASIADOS = () => fallo(429, "demasiados_intentos", "Demasiados intentos desde esta red. Espera unos minutos.");

/** Envuelve una ruta: origen permitido, cuerpo JSON y 503 si falla la base. */
async function atender(request: Request, fn: (cuerpo: Record<string, unknown>) => Promise<Response>): Promise<Response> {
  if (!origenPermitido(request.headers)) {
    return fallo(403, "origen_no_permitido", "Petición no permitida.");
  }
  try {
    const cuerpo = request.method === "GET" ? null : await request.json().catch(() => null);
    return await fn((cuerpo ?? {}) as Record<string, unknown>);
  } catch (error) {
    console.error(`[game] cuenta: ${(error as Error).message}`);
    return fallo(503, "no_disponible", "No se pudo conectar con tu cuenta. Prueba en un momento.");
  }
}

/** Quién hace la petición: su cuenta, la ficha con que se la nombra y los ids de todas las suyas. `null` = invitado. */
export async function quienEs(request: Request): Promise<{ cuenta: string; ficha: Ficha; fichas: number[] } | null> {
  const token = tokenDe(request);
  if (!token) {
    return null;
  }
  const sesion = await sesionDeJuego(await ejecutorDeSolicitudes(), token);
  if (!sesion) {
    return null;
  }
  // Una ficha dada de baja deja de dar acceso, aunque la cookie siga vigente.
  const db = await dbConDiario();
  for (const id of sesion.fichas) {
    const ficha = fichaActivaPorId(db, id) as Ficha | null;
    if (ficha) {
      return { cuenta: sesion.cuenta, ficha, fichas: sesion.fichas };
    }
  }
  return null;
}

/** `{ email }`: manda el código SI ese correo tiene fichas. Responde igual en los dos casos, para no revelar quién está inscrito. */
export function pedirCodigo(request: Request): Promise<Response> {
  return atender(request, async (cuerpo) => {
    const email = typeof cuerpo.email === "string" ? cuerpo.email.trim().toLowerCase() : "";
    if (email.length > 200 || !esCorreoBienFormado(email)) {
      return fallo(400, "correo_invalido", "Escribe un correo válido.");
    }
    if (pedidosAgotados(ipDelCliente(request.headers))) {
      return DEMASIADOS();
    }
    // En segundo plano: lo que tarda en salir el correo también diría si existe.
    void enviarCodigo(email).catch((error: Error) => console.error(`[game] no se pudo enviar el código: ${error.message}`));
    return responder({ ok: true });
  });
}

async function enviarCodigo(email: string) {
  const e = await ejecutorDeSolicitudes();
  const fichas = (await fichasDelCorreo(e, await dbConDiario(), email)) as Ficha[];
  if (!fichas.length || !(await envioPermitido(e, { email, proposito: "juego" })).ok) {
    return;
  }
  const token = await crearToken(e, { proposito: "juego", email });
  try {
    await enviarCorreo({ para: email, ...correoDeJuego({ token, nombre: fichas.length === 1 ? fichas[0].name : "" }) });
  } catch (error) {
    await anularToken(e, token, "juego");
    throw error;
  }
}

/** `{ codigo }`: canjea el código (del correo o del enlace) por la cookie de sesión. */
export function entrar(request: Request): Promise<Response> {
  return atender(request, async (cuerpo) => {
    if (entradasAgotadas(ipDelCliente(request.headers))) {
      return DEMASIADOS();
    }
    const e = await ejecutorDeSolicitudes();
    const dueno = await consumirToken(e, cuerpo.codigo, "juego");
    const fichas = dueno ? ((await fichasDelCorreo(e, await dbConDiario(), dueno.email)) as Ficha[]) : [];
    if (!dueno || !fichas.length) {
      return fallo(410, "codigo_invalido", "Ese código caducó, ya se usó o está mal escrito. Pide otro.");
    }
    const { token } = await abrirSesionDeJuego(e, { fichas: fichas.map((f) => f.id), email: dueno.email });
    return responder({ ok: true }, 200, { "set-cookie": cookieDeSesion(request, token) });
  });
}

export function salir(request: Request): Promise<Response> {
  return atender(request, async () => {
    const token = tokenDe(request);
    if (token) {
      await cerrarSesionDeJuego(await ejecutorDeSolicitudes(), token);
    }
    return responder({ ok: true }, 200, cookie(request, "", 0));
  });
}

/** La cuenta y sus mazos; `{ cuenta: null }` para un invitado (no es un error). */
export function verCuenta(request: Request): Promise<Response> {
  return atender(request, async () => {
    const yo = await quienEs(request);
    if (!yo) {
      return responder({ cuenta: null, mazos: [] });
    }
    // Antes de leer los mazos: la primera vez crea el inicial, también para las cuentas anteriores a los sobres.
    const coleccion = await coleccionDe(yo);
    const historia = await historiaDe(yo.cuenta);
    // Antes de contar los sobres: al empezar el mes, la primera visita cobra los de la temporada anterior.
    const cierre = await cerrarTemporadas(yo.cuenta, historia);
    // Los que no dependen de un duelo (cartas reunidas, el podio de un mes) se cobran al volver al menú.
    const logros = (await cobrarLogros(yo.cuenta)).map(({ titulo, sobre }) => ({ titulo, sobre: Boolean(sobre) }));
    const finDeGuerra = await cerrarGuerras(yo.cuenta);
    const { reverso, tablero } = await adornoDeCuenta(yo.cuenta);
    const mazos: MazoRemoto[] = [];
    for (const { id, datos } of await mazosDeCuenta(await ejecutorDeSolicitudes(), yo.cuenta)) {
      const mazo = leerMazo(datos);
      if (mazo) {
        mazos.push({ id, mazo });
      }
    }
    return responder({
      cuenta: { nombre: yo.ficha.name, slug: yo.ficha.slug },
      mazos,
      coleccion,
      sobres: await sobresDeCuenta(await ejecutorDeSolicitudes(), yo.cuenta),
      cupos: await cuposDe(yo.cuenta),
      fragmentos: { ...(await saldoDe(await ejecutorDeSolicitudes(), yo.cuenta)), venta: venta() !== "apagada" },
      // Con lo que juega. El reverso del rival llega con la partida.
      mesa: { reverso, tablero },
      progreso: await progresoDeCuenta(yo.cuenta),
      temporada: await enTemporada(yo.cuenta, historia),
      tutorial: await tutorialPendiente(yo.cuenta),
      jefe: await jefeParaMenu(yo.cuenta),
      guerra: await guerraParaMenu(yo),
      draft: await draftParaMenu(yo.cuenta),
      copa: await copaParaMenu(yo.cuenta),
      destacada: (await destacadaDeHoy())?.def ?? null,
      eventos: await eventosDeHoy(),
      ...(cierre ? { cierre } : {}),
      ...(finDeGuerra ? { finDeGuerra } : {}),
      ...(logros.length ? { logros } : {}),
    });
  });
}

/** Lo que falta para que vuelva cada sobre de duelo ya ganado hoy (`SOBRES_POR_DIA` en 24 h). */
const cuposDe = async (cuenta: string): Promise<number[]> => cuposGastados(await ejecutorDeSolicitudes(), { cuenta, clase: "duelo:" });

/** Solo los cupos: el cierre de un duelo los pide sin pasar por `verCuenta`, que cobra premios y los anuncia una sola vez. */
export function verCupos(request: Request): Promise<Response> {
  return atender(request, async () => {
    const yo = await quienEs(request);
    return yo ? responder({ cupos: await cuposDe(yo.cuenta) }) : SIN_SESION();
  });
}

const tutorialPendiente = async (cuenta: string) => (await origenesPorDar(await ejecutorDeSolicitudes(), cuenta, [ORIGEN_TUTORIAL])).length > 0;

/**
 * Terminó la primera partida: `{ nuevo }` dice si le tocó el sobre. Se juega en el navegador, así que hay que creerle;
 * por eso vale un solo sobre por cuenta, para siempre.
 */
export function terminarTutorial(request: Request): Promise<Response> {
  return atender(request, async () => {
    const yo = await quienEs(request);
    if (!yo) {
      return SIN_SESION();
    }
    const nuevo = await tutorialPendiente(yo.cuenta);
    if (nuevo) {
      await darSobre(await ejecutorDeSolicitudes(), { cuenta: yo.cuenta, origen: ORIGEN_TUTORIAL, tope: 1 });
    }
    return responder({ nuevo });
  });
}

const SIN_SESION = () => fallo(401, "sin_sesion", "Tu sesión terminó. Entra otra vez con tu ficha.");

/** `{ id?, mazo }`: crea (sin id) o reemplaza un mazo. Se admite a medio armar: jugarlo se valida al jugar. */
export function guardarMazo(request: Request): Promise<Response> {
  return atender(request, async (cuerpo) => {
    const yo = await quienEs(request);
    if (!yo) {
      return SIN_SESION();
    }
    const mazo = cuerpo.mazo ? leerMazo(JSON.stringify(cuerpo.mazo)) : null;
    if (!mazo) {
      return fallo(400, "mazo_invalido", "El mazo no se pudo leer.");
    }
    const previo = typeof cuerpo.id === "string" ? cuerpo.id : null;
    const id = await guardarMazoDeCuenta(await ejecutorDeSolicitudes(), { cuenta: yo.cuenta, id: previo, datos: JSON.stringify(mazo) });
    if (!id) {
      return previo
        ? fallo(404, "mazo_borrado", "Ese mazo ya no está en tu cuenta.")
        : fallo(409, "demasiados_mazos", `Ya tienes ${MAZOS_MAXIMOS} mazos. Borra uno para guardar otro.`);
    }
    return responder({ id });
  });
}

export function borrarMazo(request: Request): Promise<Response> {
  return atender(request, async (cuerpo) => {
    const yo = await quienEs(request);
    if (!yo) {
      return SIN_SESION();
    }
    await borrarMazoDeCuenta(await ejecutorDeSolicitudes(), { cuenta: yo.cuenta, id: String(cuerpo.id ?? "") });
    return responder({ ok: true });
  });
}

/** Las cartas de la colección, para el constructor. No gasta el cupo anti-scraping: son las suyas. */
export function verColeccion(request: Request): Promise<Response> {
  return atender(request, async () => {
    const yo = await quienEs(request);
    return yo ? responder(await cartasDeLaColeccion(yo)) : SIN_SESION();
  });
}

export function verClasificacion(request: Request): Promise<Response> {
  return atender(request, async () => responder(await clasificacionPara((await quienEs(request))?.cuenta ?? null)));
}

/** Todas las cartas del juego en orden, con las que tiene puestas. */
export function verAlbum(request: Request): Promise<Response> {
  return atender(request, async () => {
    const yo = await quienEs(request);
    return yo ? responder(await albumDe(yo)) : SIN_SESION();
  });
}

/**
 * El taller del álbum. `{ reciclar: clave, copias }`, `{ reciclar: "todas" }`, `{ fabricar: clave, copias }` o, con una copia que
 * no cabe en un mazo, `{ mejorar: clave, copias }` y `{ cambiar: clave, copias }` (por lunares). `copias` son las que ve quien lo
 * pide. Responde el álbum como queda y, al fabricar, la carta; al cambiarla, los lunares que tiene ya.
 */
export function usarTaller(request: Request): Promise<Response> {
  return atender(request, async (cuerpo) => {
    const yo = await quienEs(request);
    if (!yo) {
      return SIN_SESION();
    }
    const copias = Number(cuerpo.copias ?? 0);
    if (typeof cuerpo.fabricar === "string") {
      const carta = await fabricar(yo, { clave: cuerpo.fabricar, copias });
      return typeof carta === "string" ? fallo(409, "no_se_puede", carta) : responder({ ...(await albumDe(yo)), carta });
    }
    for (const que of ["mejorar", "cambiar"] as const) {
      const clave = cuerpo[que];
      if (typeof clave === "string") {
        if (!(await usarExtra(yo, { clave, copias, mejorar: que === "mejorar" }))) {
          return fallo(409, "no_se_puede", "Tu álbum cambió. Míralo otra vez.");
        }
        const lunares = que === "cambiar" ? { lunares: (await saldoDe(await ejecutorDeSolicitudes(), yo.cuenta)).lunar } : {};
        return responder({ ...(await albumDe(yo)), ...lunares });
      }
    }
    const hecho = await reciclar(yo, cuerpo.reciclar === "todas" ? { clave: null } : { clave: String(cuerpo.reciclar ?? ""), copias });
    return hecho ? responder(await albumDe(yo)) : fallo(409, "no_se_puede", "No te sobra ninguna copia de esa carta.");
  });
}

/** Tu perfil, o el de otro jugador con `?de=<slug>`. Pide cuenta: así no es otra puerta para copiar el catálogo. */
export function verPerfil(request: Request): Promise<Response> {
  return atender(request, async () => {
    const yo = await quienEs(request);
    if (!yo) {
      return SIN_SESION();
    }
    const slug = new URL(request.url).searchParams.get("de") ?? yo.ficha.slug;
    if (slug === yo.ficha.slug) {
      return responder({ nombre: yo.ficha.name, slug, propio: true, perfil: await perfilDe(yo.cuenta, { propio: true }) });
    }
    const { cartas, claveDe } = await catalogo();
    const clave = claveDe.get(slug);
    const cuenta = clave ? ((await cuentaDeFicha(await ejecutorDeSolicitudes(), Number(clave.slice(2)))) as string | null) : null;
    if (!clave || !cuenta) {
      return fallo(404, "sin_perfil", "Ese VTuber todavía no juega.");
    }
    const propio = cuenta === yo.cuenta;
    return responder({ nombre: cartas.get(clave)?.def.nombre, slug, propio, perfil: await perfilDe(cuenta, { propio }) });
  });
}

/** La Copa: verla (también sin cuenta), apuntarse con un mazo, borrarse o entrar en el duelo que toca. */
export function usarCopa(request: Request): Promise<Response> {
  return atender(request, async (cuerpo) => {
    const yo = await quienEs(request);
    if (request.method === "GET") {
      return responder(await copaDeLaSemana(yo?.cuenta ?? null));
    }
    if (!yo) {
      return SIN_SESION();
    }
    try {
      return responder(await (cuerpo.entrar === true ? entrarEnDuelo(yo.cuenta) : cuerpo.borrarme === true ? borrarse(yo.cuenta) : apuntarse(yo, cuerpo.mazo)));
    } catch (error) {
      if (error instanceof ErrorDeSala) {
        return respuestaDeError(error);
      }
      throw error;
    }
  });
}

/** El draft de hoy: verlo, elegir una carta (`{ paso, codigo }`) o empezar un duelo de la serie (`{ jugar: true }`). */
export function jugarDraft(request: Request): Promise<Response> {
  return atender(request, async (cuerpo) => {
    const yo = await quienEs(request);
    if (!yo) {
      return SIN_SESION();
    }
    if (cuerpo.jugar !== true) {
      return responder(typeof cuerpo.codigo === "string" ? await elegirCarta(yo.cuenta, { paso: Number(cuerpo.paso), codigo: cuerpo.codigo }) : await draftDeHoy(yo.cuenta));
    }
    if (!puedeCrearSala(redDeLaPeticion(request.headers))) {
      return fallo(429, "demasiadas_salas", "Empezaste muchas partidas seguidas. Espera un rato.");
    }
    try {
      const entrada = await empezarDuelo(yo.cuenta);
      await podarSalas();
      await guardarSala(entrada.codigo);
      return responder(entrada);
    } catch (error) {
      return respuestaDeError(error);
    }
  });
}

/** `{ faccion }`: el bando para esta semana. No se cambia hasta el lunes. */
export function elegirFaccion(request: Request): Promise<Response> {
  return atender(request, async (cuerpo) => {
    const yo = await quienEs(request);
    if (!yo) {
      return SIN_SESION();
    }
    const guerra = await unirse(yo, String(cuerpo.faccion ?? ""));
    return guerra ? responder(guerra) : fallo(409, "otra_semana", "Esa facción no lucha esta semana. Recarga para ver las de ahora.");
  });
}

const ESE: Record<TipoDeCosmetico, string> = { titulo: "ese título", marco: "ese marco", reverso: "ese reverso", tablero: "ese tablero" };

/**
 * Lo que quiere llevar puesto: `{ titulo }` (el id de un logro), `{ marco }` (una facción), o el id de un cosmético suyo en
 * `titulo`, `marco`, `reverso` o `tablero`. `null` = ninguno.
 */
export function cambiarPerfil(request: Request): Promise<Response> {
  return atender(request, async (cuerpo) => {
    const yo = await quienEs(request);
    if (!yo) {
      return SIN_SESION();
    }
    const tipo = TIPOS_DE_COSMETICO.find((t) => t in cuerpo) ?? "titulo";
    const elegido = cuerpo[tipo];
    const id = typeof elegido === "string" ? elegido : null;
    if (await llevar(yo.cuenta, tipo, id)) {
      return responder({ [tipo]: id });
    }
    const retenido = id !== null && (await cosmeticosDeCuenta(yo.cuenta, { aunqueDeba: true })).includes(id);
    return fallo(403, "ajeno", retenido ? "No puedes usarlo hasta cubrir los fragmentos solares que debes." : `Todavía no tienes ${ESE[tipo]}.`);
  });
}

/** `{ codigo }`: canjea el código que dio un VTuber por sus sobres. */
export function canjear(request: Request): Promise<Response> {
  return atender(request, async (cuerpo) => {
    const yo = await quienEs(request);
    if (!yo) {
      return SIN_SESION();
    }
    if (canjesAgotados(ipDelCliente(request.headers))) {
      return DEMASIADOS();
    }
    const regalo = await regaloDe(yo.cuenta, cuerpo.codigo);
    if (typeof regalo === "string") {
      return fallo(409, "no_se_puede", regalo);
    }
    return responder({ regalo, sobres: await sobresDeCuenta(await ejecutorDeSolicitudes(), yo.cuenta) });
  });
}

/** `{ id }`: abre un sobre. Repetir la petición devuelve lo mismo que salió. */
export function abrirSobre(request: Request): Promise<Response> {
  return atender(request, async (cuerpo) => {
    const yo = await quienEs(request);
    if (!yo) {
      return SIN_SESION();
    }
    // Una pestaña abierta antes de que los sobres tuvieran clase manda el sobre entero en vez de su id.
    const id = String((cuerpo.id as { id?: unknown } | null | undefined)?.id ?? cuerpo.id ?? "");
    const cartas = await abrirSobreDe(yo.cuenta, id, `v:${(await destacadaDeHoy())?.id}`);
    if (!cartas) {
      return fallo(404, "sin_sobre", "Ese sobre no está en tu cuenta.");
    }
    if (!cartas.length) {
      const clase = (await sobresDeCuenta(await ejecutorDeSolicitudes(), yo.cuenta)).find((s: { id: string }) => s.id === id)?.clase;
      const cuales = clase === "epica" ? "las cartas Épicas y Legendarias" : clase === "legendaria" ? "las cartas Legendarias" : "las cartas del juego";
      return fallo(409, "coleccion_completa", `Ya tienes todas ${cuales} que te pueden salir. Guarda este sobre para las próximas.`);
    }
    return responder({ cartas, sobres: await sobresDeCuenta(await ejecutorDeSolicitudes(), yo.cuenta) });
  });
}

const NO_SE_COBRO: Record<NoCobrada, string> = {
  sin_aprobar: "Volviste sin terminar el pago. No se te cobró nada.",
  rechazada: "PayPal no aceptó el pago y no se te cobró nada. Prueba con otra forma de pago.",
  caducada: "Esa compra caducó antes de pagarse. No se te cobró nada: empieza otra.",
  cerrada: "La tienda está cerrada por ahora. No se te cobró nada.",
};

/**
 * La tienda. `GET` da los saldos, los sobres y los cosméticos. `{ canjear: "lunar", tenia }` cambia lunares por un sobre
 * (`tenia` es el saldo que ve quien lo pide) y `{ cosmetico, precio }` compra uno con solares, por el precio que ve.
 * `{ comprar, terminos }` abre una compra de solares por esos centavos y responde a qué página de PayPal ir; `{ cobrar }` la
 * termina al volver. Canjear, comprar un cosmético y el `GET` responden la tienda como queda.
 */
export function usarTienda(request: Request): Promise<Response> {
  return atender(request, async (cuerpo) => {
    const yo = await quienEs(request);
    if (!yo) {
      return SIN_SESION();
    }
    if ("canjear" in cuerpo) {
      // Una pestaña abierta antes del 2026-12-27 todavía ofrece cambiar solares.
      const hecho = cuerpo.canjear === "lunar" && (await canjearLunares(yo.cuenta, Number(cuerpo.tenia)));
      return hecho
        ? responder(await estadoDeTienda(yo.cuenta))
        : fallo(409, "no_se_puede", "Tus fragmentos cambiaron. Mira tu saldo y prueba otra vez.");
    }
    if ("cosmetico" in cuerpo) {
      const cosmetico = cosmeticoPorId(cuerpo.cosmetico);
      if (!cosmetico || cuerpo.precio !== cosmetico.precio) {
        return fallo(409, "otro_precio", "La tienda cambió. Recarga la página y prueba otra vez.");
      }
      return (await comprarCosmetico(yo.cuenta, cosmetico))
        ? responder(await estadoDeTienda(yo.cuenta))
        : fallo(409, "no_alcanza", "No te alcanzan los fragmentos solares. Mira tu saldo y prueba otra vez.");
    }
    if ("cobrar" in cuerpo) {
      if (consultasAgotadas(yo.cuenta)) {
        return fallo(429, "demasiados_intentos", "Preguntaste por este pago muchas veces seguidas. Espera unos minutos y vuelve a mirar: no pagues otra vez.");
      }
      const compra = await terminarCompra(yo.cuenta, String(cuerpo.cobrar)).catch((error: Error) => {
        console.warn(`[game] tienda: sin confirmar ${String(cuerpo.cobrar).slice(0, 40)}: ${error.message}`);
        return "sin_confirmar" as const;
      });
      if (!compra) {
        return fallo(404, "sin_compra", "Esa compra no es de esta cuenta.");
      }
      if (compra === "sin_confirmar") {
        return fallo(503, "sin_confirmar", "PayPal no nos confirmó el pago todavía. Si se cobró, tus fragmentos llegarán solos: no pagues otra vez.");
      }
      return typeof compra === "string" ? fallo(409, compra, NO_SE_COBRO[compra]) : responder({ compra, tienda: await estadoDeTienda(yo.cuenta) });
    }
    if ("comprar" in cuerpo) {
      if (venta() === "apagada") {
        return fallo(409, "sin_venta", "La tienda todavía no vende fragmentos.");
      }
      if (!esCompraValida(cuerpo.comprar)) {
        return fallo(400, "importe_invalido", "Elige uno de los importes de la tienda.");
      }
      if (cuerpo.terminos !== TERMINOS_VERSION) {
        return fallo(409, "terminos", "Los términos cambiaron. Recarga la página y vuelve a aceptarlos.");
      }
      if (comprasAgotadas(yo.cuenta)) {
        return fallo(429, "demasiados_intentos", "Empezaste muchas compras seguidas. Espera unos minutos.");
      }
      try {
        return responder(await empezarCompra(yo.cuenta, cuerpo.comprar, TERMINOS_VERSION));
      } catch (error) {
        console.error(`[game] tienda: no se pudo empezar una compra: ${(error as Error).message}`);
        return fallo(503, "paypal", "PayPal no responde ahora mismo. No se te cobró nada: prueba en un momento.");
      }
    }
    return responder(await estadoDeTienda(yo.cuenta, { revisar: !consultasAgotadas(yo.cuenta) }));
  });
}

const AVISO_MAXIMO = 200_000;

/** Aviso de PayPal (webhook). No trae sesión ni se le cree nada: ver `atenderAviso`. Con un 503, PayPal lo repite más tarde. */
export async function recibirAviso(request: Request): Promise<Response> {
  if (avisosAgotados(ipDelCliente(request.headers))) {
    return DEMASIADOS();
  }
  const texto = await request.text();
  if (texto.length > AVISO_MAXIMO) {
    return fallo(413, "aviso_grande", "Demasiado grande.");
  }
  try {
    await atenderAviso(texto);
    return responder({ ok: true });
  } catch (error) {
    console.warn(`[game] tienda: aviso de PayPal sin atender: ${(error as Error).message}`);
    return fallo(503, "no_disponible", "Prueba más tarde.");
  }
}
