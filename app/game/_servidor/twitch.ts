// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/**
 * Entrar al juego con Twitch, para las fichas que no tienen correo (las del catálogo original): se demuestra que el
 * canal es tuyo y se compara con el Twitch que sale en la ficha. Una ficha CON correo entra con su código y nada más.
 *
 * Es el «authorization code flow» de Twitch con la misma aplicación que consulta los directos (`lib/directos.mjs`). No
 * se pide ningún permiso (`scope` vacío) y el pase de Twitch no se guarda: se usa una vez para leer de quién es.
 *
 * El `state` va en una cookie: sin él, alguien podría mandarte un enlace que te dejara dentro de SU cuenta.
 */
import crypto from "node:crypto";

import { dbConDiario } from "@/lib/diario.mjs";
import { plataformaConfigurada } from "@/lib/directos.mjs";
import { ipDelCliente } from "@/lib/likes.mjs";
import { fichasDelCanalDeTwitch } from "@/lib/mi-ficha.mjs";
import { ejecutorDeSolicitudes } from "@/lib/solicitudes.mjs";
import type { MotivoTwitch } from "@/lib/tcg/motivos-twitch";
import { abrirSesionDeJuego } from "@/server/src/tcg-cuentas.mjs";

import { cookieDeSesion, entradasAgotadas } from "./cuenta";

const COOKIE = "vtd_tcg_twitch";
const RUTA = "/api/game/cuenta/twitch";
const TWITCH = "https://id.twitch.tv/oauth2";
const ESPERA_MS = 8_000;

/** De `SITE_URL` y no de la cabecera `Host`: Twitch la compara con la registrada. */
const sitio = () => (process.env.SITE_URL?.trim() || "http://localhost:3000").replace(/\/$/, "");
const vuelta = () => `${sitio()}${RUTA}/vuelta`;

const cookieDeEstado = (request: Request, valor: string, segundos: number) => {
  const seguro = request.headers.get("x-forwarded-proto") === "https";
  return `${COOKIE}=${valor}; Path=${RUTA}; Max-Age=${segundos}; HttpOnly; SameSite=Lax${seguro ? "; Secure" : ""}`;
};

function redirigir(url: string, cookies: string[] = []) {
  const headers = new Headers({ location: url, "cache-control": "no-store" });
  cookies.forEach((c) => headers.append("set-cookie", c));
  return new Response(null, { status: 302, headers });
}

const conMotivo = (motivo: MotivoTwitch, cookies?: string[]) => redirigir(`${sitio()}/game/entrar?twitch=${motivo}`, cookies);

export async function irATwitch(request: Request): Promise<Response> {
  if (!plataformaConfigurada("twitch")) {
    return conMotivo("fallo");
  }
  const state = crypto.randomBytes(24).toString("base64url");
  const consulta = new URLSearchParams({
    client_id: process.env.VTUBERDEX_TWITCH_ID_CLIENT!,
    redirect_uri: vuelta(),
    response_type: "code",
    scope: "",
    state,
    // Enseña siempre con qué cuenta se entra: quien tiene varias puede cambiarla ahí.
    force_verify: "true",
  });
  return redirigir(`${TWITCH}/authorize?${consulta}`, [cookieDeEstado(request, state, 600)]);
}

class RespuestaDeTwitch extends Error {
  constructor(public status: number) {
    super(`Twitch respondió ${status}`);
  }
}

async function pedirJson(url: string, opciones: RequestInit): Promise<Record<string, unknown>> {
  const r = await fetch(url, { ...opciones, signal: AbortSignal.timeout(ESPERA_MS) });
  if (!r.ok) {
    throw new RespuestaDeTwitch(r.status);
  }
  return (await r.json()) as Record<string, unknown>;
}

/** Canjea el código y devuelve de quién es: `{ id, login }`. */
async function duenoDelCodigo(code: string) {
  const id = process.env.VTUBERDEX_TWITCH_ID_CLIENT!;
  const { access_token: pase } = await pedirJson(`${TWITCH}/token`, {
    method: "POST",
    body: new URLSearchParams({
      client_id: id,
      client_secret: process.env.VTUBERDEX_TWITCH_SECRET!,
      code,
      grant_type: "authorization_code",
      redirect_uri: vuelta(),
    }),
  });
  const dueno = await pedirJson(`${TWITCH}/validate`, { headers: { authorization: `OAuth ${String(pase)}` } });
  if (dueno.client_id !== id || typeof dueno.login !== "string" || typeof dueno.user_id !== "string") {
    throw new Error("Twitch devolvió un pase que no es de esta aplicación");
  }
  return { id: dueno.user_id, login: dueno.login };
}

export async function volverDeTwitch(request: Request): Promise<Response> {
  const consulta = new URL(request.url).searchParams;
  const esperado = new RegExp(`(?:^|;\\s*)${COOKIE}=([\\w-]+)`).exec(request.headers.get("cookie") ?? "")?.[1];
  // Vale para una sola vuelta, acabe como acabe.
  const gastada = [cookieDeEstado(request, "", 0)];
  if (!esperado || consulta.get("state") !== esperado) {
    return conMotivo("caducado", gastada);
  }
  const code = consulta.get("code");
  if (!code) {
    return conMotivo("cancelado", gastada);
  }
  if (entradasAgotadas(ipDelCliente(request.headers))) {
    return conMotivo("demasiados", gastada);
  }
  try {
    const dueno = await duenoDelCodigo(code);
    const e = await ejecutorDeSolicitudes();
    const { sinCorreo, conCorreo } = await fichasDelCanalDeTwitch(e, await dbConDiario(), dueno.login);
    if (!sinCorreo.length) {
      return conMotivo(conCorreo.length ? "con_correo" : "sin_ficha", gastada);
    }
    // El id de Twitch ocupa el sitio del correo: si el canal pasa a otra persona o la ficha recibe un correo, la
    // primera entrada con lo nuevo cierra las sesiones de antes.
    const { token } = await abrirSesionDeJuego(e, { fichas: sinCorreo.map((f) => f.id), email: `twitch:${dueno.id}` });
    return redirigir(`${sitio()}/game`, [...gastada, cookieDeSesion(request, token)]);
  } catch (error) {
    // Un 400 es un código ya usado o vencido (recargar la página basta): se anota sin dar la alarma.
    const registrar = error instanceof RespuestaDeTwitch && error.status === 400 ? console.warn : console.error;
    registrar(`[game] entrar con Twitch: ${(error as Error).message}`);
    return conMotivo("fallo", gastada);
  }
}
