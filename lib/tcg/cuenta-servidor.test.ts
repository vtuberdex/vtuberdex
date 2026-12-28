// @vitest-environment node
/** Cuenta del juego de punta a punta por sus rutas: código al correo, sesión, mazos y quién NO entra. */
import { DatabaseSync } from "node:sqlite";

import { beforeEach, describe, expect, test, vi } from "vitest";

const h = vi.hoisted(() => ({ e: null as unknown, fichas: {} as Record<string, { id: number; slug: string; name: string; premium: { grade: string } | null }> }));

vi.mock("@/server/src/search.mjs", () => ({ getVtuberBySlug: (_db: unknown, slug: string) => h.fichas[slug] ?? null }));
vi.mock("@/lib/diario.mjs", () => ({
  dbConDiario: async () => ({ prepare: () => ({ get: (id: number) => Object.values(h.fichas).find((f) => f.id === id) }) }),
}));
// Los sobres y la colección se prueban en `sobres-servidor.test.ts`.
vi.mock("@/app/game/_servidor/coleccion", () => ({
  coleccionDe: async () => ({ vtubers: {}, apoyo: {} }),
  cartasDeLaColeccion: async () => ({}),
  abrirSobreDe: async () => null,
  catalogo: async () => ({ cartas: new Map() }),
  eventosDeHoy: async () => [],
}));
vi.mock("@/lib/solicitudes.mjs", () => ({ ejecutorDeSolicitudes: async () => h.e }));

import { DELETE as salir, GET as ver, POST as entrar } from "@/app/api/game/cuenta/route";
import { POST as pedir } from "@/app/api/game/cuenta/codigo/route";
import { DELETE as borrar, POST as guardar } from "@/app/api/game/mazos/route";
import * as correo from "@/lib/correo.mjs";
import { conTablas, ejecutorSqlite, fijarCorreoDeFicha } from "@/server/src/solicitudes.mjs";
import { MAZOS_MAXIMOS } from "@/server/src/tcg-cuentas.mjs";

let db: DatabaseSync;
const enviados: { to: string; text: string }[] = [];

const peticion = (method: string, cuerpo?: unknown, cookie = "", cabeceras = {}) =>
  new Request("http://localhost/api/game/cuenta", {
    method,
    headers: { "content-type": "application/json", host: "localhost", ...(cookie ? { cookie } : {}), ...cabeceras },
    ...(method === "GET" ? {} : { body: JSON.stringify(cuerpo ?? {}) }),
  });

async function codigoPara(email: string) {
  const antes = enviados.length;
  expect((await pedir(peticion("POST", { email }))).status).toBe(200);
  await vi.waitFor(() => expect(enviados.length).toBe(antes + 1));
  return enviados[antes].text.match(/#t=([\w-]+)/)![1];
}

async function sesion(email: string) {
  const r = await entrar(peticion("POST", { codigo: await codigoPara(email) }));
  expect(r.status).toBe(200);
  return r.headers.get("set-cookie")!.split(";")[0];
}

const mazo = (nombre: string) => ({ nombre, vtubers: { luna: 1 }, apoyo: {} });

beforeEach(async () => {
  db = new DatabaseSync(":memory:");
  const e = ejecutorSqlite(db);
  h.e = e;
  h.fichas = {
    luna: { id: 7, slug: "luna", name: "Luna", premium: null },
    sol: { id: 8, slug: "sol", name: "Sol", premium: null },
    mar: { id: 9, slug: "mar", name: "Mar", premium: null },
  };
  enviados.length = 0;
  const g = globalThis as unknown as { __vtdTcgPedir?: Map<string, unknown>; __vtdTcgEntrar?: Map<string, unknown> };
  g.__vtdTcgPedir?.clear();
  g.__vtdTcgEntrar?.clear();
  correo.__usarTransporte({
    sendMail: async (m: { to: string; text: string }) => {
      enviados.push(m);
      return { messageId: "x" };
    },
  });
  await conTablas(e);
  await fijarCorreoDeFicha(e, 7, "luna@example.com");
  await fijarCorreoDeFicha(e, 9, "mar@example.com");
});

describe("entrar", () => {
  test("con el código del correo se abre sesión y la cookie no la lee la página", async () => {
    const r = await entrar(peticion("POST", { codigo: (await codigoPara("luna@example.com")).toLowerCase() }));
    const cookie = r.headers.get("set-cookie")!;
    expect(cookie).toMatch(/HttpOnly; SameSite=Lax/);
    expect(await (await ver(peticion("GET", undefined, cookie.split(";")[0]))).json()).toEqual({
      cuenta: { nombre: "Luna", slug: "luna" },
      mazos: [],
      cupos: [],
      coleccion: { vtubers: {}, apoyo: {} },
      sobres: [],
      fragmentos: { lunar: 0, solar: 0, venta: false },
      mesa: { reverso: null, tablero: null },
      progreso: expect.objectContaining({ primeraVictoria: false, racha: { dias: 0, hoy: false } }),
      temporada: { temporada: expect.stringMatching(/^\d{4}-\d\d$/), fans: 0, puesto: null },
      tutorial: true,
      // El catálogo de esta prueba está vacío: no hay a quién poner ni facciones que luchen.
      jefe: null,
      destacada: null,
      eventos: [],
      guerra: null,
      draft: { paso: 0, total: 12, victorias: 0, derrotas: 0, terminado: false },
      copa: expect.objectContaining({ apuntado: false, cuantos: 0, tuTurno: false }),
    });
  });

  test("detrás de HTTPS la cookie es Secure", async () => {
    const r = await entrar(peticion("POST", { codigo: await codigoPara("luna@example.com") }, "", { "x-forwarded-proto": "https" }));
    expect(r.headers.get("set-cookie")).toMatch(/; Secure/);
  });

  test("el código se usa una sola vez y uno inventado no entra", async () => {
    const codigo = await codigoPara("luna@example.com");
    expect((await entrar(peticion("POST", { codigo }))).status).toBe(200);
    expect((await entrar(peticion("POST", { codigo }))).status).toBe(410);
    expect((await entrar(peticion("POST", { codigo: "AAAA-BBBB-CCCC" }))).status).toBe(410);
  });

  test("un correo sin ficha recibe la misma respuesta y ningún correo", async () => {
    const r = await pedir(peticion("POST", { email: "nadie@example.com" }));
    expect([r.status, await r.json()]).toEqual([200, { ok: true }]);
    await new Promise((ok) => setTimeout(ok, 20));
    expect(enviados).toHaveLength(0);
  });

  test("otra web no puede pedir en nombre de nadie, y probar códigos tiene tope", async () => {
    expect((await entrar(peticion("POST", { codigo: "x" }, "", { origin: "https://otra.example" }))).status).toBe(403);
    const estados = [];
    for (let i = 0; i < 11; i += 1) {
      estados.push((await entrar(peticion("POST", { codigo: "AAAA-BBBB-CCCC" }))).status);
    }
    expect(estados.at(-1)).toBe(429);
  });

  test("no se guarda ni el correo ni el token en claro", async () => {
    const token = (await sesion("luna@example.com")).split("=")[1];
    const tablas = JSON.stringify(["tcg_sesion", "tcg_cuenta_ficha"].map((t) => db.prepare(`SELECT * FROM ${t}`).all()));
    expect(tablas).not.toContain(token);
    expect(tablas).not.toContain("luna@");
  });
});

describe("la cuenta cuelga de la ficha", () => {
  test("con varias fichas es una sola cuenta, también si la segunda llega después", async () => {
    const c1 = await sesion("luna@example.com");
    await guardar(peticion("POST", { mazo: mazo("uno") }, c1));
    await fijarCorreoDeFicha(h.e, 8, "luna@example.com");
    // Solo sale un correo por minuto: el primero se hace pasar por más antiguo.
    db.exec("UPDATE token_correo SET creado = creado - 120000");
    const c2 = await sesion("luna@example.com");
    expect((await (await ver(peticion("GET", undefined, c2))).json()).mazos).toHaveLength(1);
  });

  test("al corregir el correo, los mazos siguen y la sesión del correo anterior se cierra", async () => {
    const viejo = await sesion("luna@example.com");
    await guardar(peticion("POST", { mazo: mazo("uno") }, viejo));
    await fijarCorreoDeFicha(h.e, 7, "luna.nueva@example.com");
    const nuevo = await sesion("luna.nueva@example.com");
    expect((await (await ver(peticion("GET", undefined, nuevo))).json()).mazos).toHaveLength(1);
    expect((await (await ver(peticion("GET", undefined, viejo))).json()).cuenta).toBeNull();
  });

  test("una ficha dada de baja deja de dar acceso", async () => {
    const c = await sesion("luna@example.com");
    h.fichas.luna.premium = { grade: "1" };
    expect((await (await ver(peticion("GET", undefined, c))).json()).cuenta).toBeNull();
  });

  test("salir cierra la sesión en el servidor", async () => {
    const c = await sesion("luna@example.com");
    expect((await salir(peticion("DELETE", {}, c))).headers.get("set-cookie")).toMatch(/Max-Age=0/);
    expect((await (await ver(peticion("GET", undefined, c))).json()).cuenta).toBeNull();
  });
});

describe("mazos", () => {
  test("crear, cambiar y borrar; repetir la creación no duplica", async () => {
    const c = await sesion("luna@example.com");
    const { id } = await (await guardar(peticion("POST", { mazo: mazo("uno") }, c))).json();
    expect((await (await guardar(peticion("POST", { mazo: mazo("uno") }, c))).json()).id).toBe(id);
    await guardar(peticion("POST", { id, mazo: mazo("dos") }, c));
    expect((await (await ver(peticion("GET", undefined, c))).json()).mazos).toEqual([{ id, mazo: mazo("dos") }]);
    await borrar(peticion("DELETE", { id }, c));
    expect((await (await ver(peticion("GET", undefined, c))).json()).mazos).toEqual([]);
  });

  test("nadie toca los mazos de otra cuenta, y un invitado no guarda", async () => {
    const luna = await sesion("luna@example.com");
    const mar = await sesion("mar@example.com");
    const { id } = await (await guardar(peticion("POST", { mazo: mazo("de Luna") }, luna))).json();
    expect((await guardar(peticion("POST", { id, mazo: mazo("pisado") }, mar))).status).toBe(404);
    await borrar(peticion("DELETE", { id }, mar));
    expect((await (await ver(peticion("GET", undefined, luna))).json()).mazos).toEqual([{ id, mazo: mazo("de Luna") }]);
    expect((await (await ver(peticion("GET", undefined, mar))).json()).mazos).toEqual([]);
    expect((await guardar(peticion("POST", { mazo: mazo("x") }))).status).toBe(401);
  });

  test("hay un tope de mazos y uno ilegible se rechaza", async () => {
    const c = await sesion("luna@example.com");
    for (let i = 0; i < MAZOS_MAXIMOS; i += 1) {
      expect((await guardar(peticion("POST", { mazo: mazo(`m${i}`) }, c))).status).toBe(200);
    }
    expect((await guardar(peticion("POST", { mazo: mazo("sobra") }, c))).status).toBe(409);
    expect((await guardar(peticion("POST", {}, c))).status).toBe(400);
  });
});
