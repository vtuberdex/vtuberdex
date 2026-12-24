// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
// @vitest-environment node
/** Entrar al juego con Twitch, de punta a punta por sus rutas y con un Twitch de mentira: quién entra y quién no. */
import { DatabaseSync } from "node:sqlite";

import { afterEach, beforeEach, expect, test, vi } from "vitest";

const h = vi.hoisted(() => ({ e: null as unknown, db: null as unknown }));

vi.mock("@/lib/diario.mjs", () => ({ dbConDiario: async () => h.db }));
vi.mock("@/lib/solicitudes.mjs", () => ({ ejecutorDeSolicitudes: async () => h.e }));
vi.mock("@/server/src/search.mjs", () => ({
  getVtuberBySlug: (db: DatabaseSync, slug: string) => {
    const f = db.prepare("SELECT id, slug, name, grado FROM vtuber WHERE slug = ?").get(slug) as { grado: string } | undefined;
    return f ? { ...f, premium: f.grado ? { grade: f.grado } : null } : null;
  },
}));

import { quienEs } from "@/app/game/_servidor/cuenta";
import { GET as ir } from "@/app/api/game/cuenta/twitch/route";
import { GET as volver } from "@/app/api/game/cuenta/twitch/vuelta/route";
import { ejecutorSqlite, fijarCorreoDeFicha } from "@/server/src/solicitudes.mjs";
import { abrirSesionDeJuego } from "@/server/src/tcg-cuentas.mjs";

const VUELTA = "https://dex.example/api/game/cuenta/twitch/vuelta";
let twitch: { login: string; id: string; client?: string; canje?: number };
let pedidos: { url: string; cuerpo: string }[];

beforeEach(async () => {
  const db = new DatabaseSync(":memory:");
  db.exec(`CREATE TABLE vtuber (id INTEGER PRIMARY KEY, slug TEXT, name TEXT, grado TEXT);
    CREATE TABLE social (id INTEGER PRIMARY KEY, vtuber_id INTEGER, url TEXT);
    INSERT INTO vtuber VALUES (1,'luna','Luna',NULL),(2,'sol','Sol',NULL),(3,'baja','Baja','1'),(4,'mar','Mar',NULL);
    INSERT INTO social (vtuber_id, url) VALUES (1,'https://www.twitch.tv/LunaVT'),(1,'https://x.com/robado'),(2,'https://twitch.tv/solvt'),
      (3,'https://twitch.tv/bajavt'),(4,'https://twitch.tv/lunavt_2')`);
  h.db = db;
  h.e = ejecutorSqlite(new DatabaseSync(":memory:"));
  await fijarCorreoDeFicha(h.e, 2, "sol@example.com");
  (globalThis as unknown as { __vtdTcgEntrar?: Map<string, unknown> }).__vtdTcgEntrar?.clear();
  vi.stubEnv("SITE_URL", "https://dex.example");
  vi.stubEnv("VTUBERDEX_TWITCH_ID_CLIENT", "app");
  vi.stubEnv("VTUBERDEX_TWITCH_SECRET", "secreto");
  twitch = { login: "lunavt", id: "99" };
  pedidos = [];
  vi.stubGlobal("fetch", async (url: string, opciones: RequestInit = {}) => {
    pedidos.push({ url: String(url), cuerpo: String(opciones.body ?? "") });
    if (String(url).endsWith("/token")) {
      return Response.json({ access_token: "tok" }, { status: twitch.canje ?? 200 });
    }
    expect(new Headers(opciones.headers).get("authorization")).toBe("OAuth tok");
    return Response.json({ client_id: twitch.client ?? "app", login: twitch.login, user_id: twitch.id });
  });
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

const pedir = (url: string, cookie = "") => new Request(url, { headers: { host: "dex.example", "x-forwarded-proto": "https", ...(cookie ? { cookie } : {}) } });
const cookies = (r: Response) => r.headers.getSetCookie();
const destino = (r: Response) => r.headers.get("location");

async function entrar({ estado = "" } = {}) {
  const ida = await ir(pedir("https://dex.example/api/game/cuenta/twitch"));
  const pase = new URL(destino(ida)!);
  return volver(pedir(`${VUELTA}?code=abc&state=${estado || pase.searchParams.get("state")}`, cookies(ida)[0].split(";")[0]));
}
const quien = async (r: Response) => quienEs(pedir("https://dex.example/", cookies(r).find((c) => c.startsWith("vtd_tcg="))!.split(";")[0]));

test("manda a Twitch sin pedir ningún permiso y con un estado que no lee la página", async () => {
  const r = await ir(pedir("https://dex.example/api/game/cuenta/twitch"));
  const url = new URL(destino(r)!);
  expect(url.origin + url.pathname).toBe("https://id.twitch.tv/oauth2/authorize");
  expect(Object.fromEntries(url.searchParams)).toMatchObject({ client_id: "app", redirect_uri: VUELTA, response_type: "code", scope: "" });
  expect(url.search).not.toContain("secreto");
  expect(cookies(r)[0]).toContain(url.searchParams.get("state"));
  expect(cookies(r)[0]).toMatch(/HttpOnly; SameSite=Lax; Secure/);
});

test("el dueño del canal de una ficha sin correo entra a la cuenta de esa ficha", async () => {
  const r = await entrar();
  expect(destino(r)).toBe("https://dex.example/game");
  expect(await quien(r)).toMatchObject({ ficha: { slug: "luna" }, fichas: [1] });
  expect(pedidos[0].cuerpo).toContain("grant_type=authorization_code");
  // Vuelve a entrar desde otro equipo: es la misma cuenta y las dos sesiones valen.
  const otra = await entrar();
  expect((await quien(otra))!.cuenta).toBe((await quien(r))!.cuenta);
});

test("no entra quien no tiene el canal exacto de una ficha activa, ni quien ya tiene correo", async () => {
  for (const [login, motivo] of [["robado", "sin_ficha"], ["lunavt_", "sin_ficha"], ["bajavt", "sin_ficha"], ["solvt", "con_correo"]]) {
    twitch.login = login;
    const r = await entrar();
    expect(destino(r)).toBe(`https://dex.example/game/entrar?twitch=${motivo}`);
    expect(cookies(r).some((c) => c.startsWith("vtd_tcg="))).toBe(false);
  }
});

test("sin el estado de este navegador no se canjea nada", async () => {
  expect(destino(await entrar({ estado: "de-otro" }))).toMatch(/twitch=caducado$/);
  expect(destino(await volver(pedir(`${VUELTA}?code=abc&state=`)))).toMatch(/twitch=caducado$/);
  expect(pedidos).toEqual([]);
});

test("cancelar, un fallo de Twitch o un pase de otra aplicación vuelven con su motivo", async () => {
  const ida = await ir(pedir("https://dex.example/api/game/cuenta/twitch"));
  const estado = new URL(destino(ida)!).searchParams.get("state");
  expect(destino(await volver(pedir(`${VUELTA}?error=access_denied&state=${estado}`, cookies(ida)[0].split(";")[0])))).toMatch(/twitch=cancelado$/);
  const alarma = vi.spyOn(console, "error").mockImplementation(() => {});
  vi.spyOn(console, "warn").mockImplementation(() => {});
  twitch.canje = 400;
  expect(destino(await entrar())).toMatch(/twitch=fallo$/);
  // Un código vencido es cosa de cada día; unas credenciales malas, no.
  expect(alarma).not.toHaveBeenCalled();
  twitch.canje = 403;
  expect(destino(await entrar())).toMatch(/twitch=fallo$/);
  expect(alarma).toHaveBeenCalledOnce();
  twitch = { login: "lunavt", id: "99", client: "otra-app" };
  expect(destino(await entrar())).toMatch(/twitch=fallo$/);
});

test("cuando la ficha recibe un correo, entrar con él conserva la cuenta y cierra lo de Twitch", async () => {
  const r = await entrar();
  const { cuenta } = (await quien(r))!;
  expect((await abrirSesionDeJuego(h.e, { fichas: [1], email: "luna@example.com" })).cuenta).toBe(cuenta);
  expect(await quien(r)).toBeNull();
});

test("sin credenciales no hay acceso con Twitch", async () => {
  vi.stubEnv("VTUBERDEX_TWITCH_SECRET", "");
  expect(destino(await ir(pedir("https://dex.example/api/game/cuenta/twitch")))).toMatch(/twitch=fallo$/);
});
