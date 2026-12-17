import { afterEach, describe, expect, it, vi } from "vitest";

import { fetchConSesion } from "./sesion-cliente";

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });

afterEach(() => vi.unstubAllGlobals());

/** `fetch` falso: la ruta del juego exige sesión hasta que se abre una; anota cada llamada. */
function servidor({ conSesion = false, sesionStatus = 204 } = {}) {
  const llamadas: string[] = [];
  let sesion = conSesion;
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      llamadas.push(`${init?.method ?? "GET"} ${url}`);
      if (url === "/api/sesion" && !init?.method) {
        return json(200, { reto: "1.a.b", bits: 1 });
      }
      if (url === "/api/sesion") {
        if (sesionStatus !== 204) {
          return json(sesionStatus, { error: "demasiadas_sesiones" });
        }
        sesion = true;
        return new Response(null, { status: 204 });
      }
      return sesion ? json(200, { fichas: [] }) : json(401, { error: "sesion_requerida" });
    }),
  );
  return llamadas;
}

describe("fetchConSesion", () => {
  it("con sesión vigente NO abre otra: una sola petición, sin /api/sesion", async () => {
    const llamadas = servidor({ conSesion: true });
    for (let i = 0; i < 40; i++) {
      const r = await fetchConSesion("/api/game/cartas?page=1");
      expect(r.status).toBe(200);
    }
    expect(llamadas.filter((l) => l.includes("/api/sesion"))).toHaveLength(0);
  });

  it("ante 401 sesion_requerida abre la sesión una vez y repite la petición", async () => {
    const llamadas = servidor();
    const r = await fetchConSesion("/api/game/salas", { method: "POST", body: "{}" });
    expect(r.status).toBe(200);
    expect(llamadas).toEqual(["POST /api/game/salas", "GET /api/sesion", "POST /api/sesion", "POST /api/game/salas"]);
    await fetchConSesion("/api/game/cartas?page=2");
    expect(llamadas.filter((l) => l === "POST /api/sesion")).toHaveLength(1);
  });

  it("un 401 que no es de sesión se devuelve tal cual", async () => {
    const llamadas: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        llamadas.push(url);
        return json(401, { error: "token_invalido" });
      }),
    );
    const r = await fetchConSesion("/api/game/salas/ABCD");
    expect(r.status).toBe(401);
    expect(llamadas).toEqual(["/api/game/salas/ABCD"]);
  });

  it("si el tope de sesiones de la red se agota, el error se explica en vez de «HTTP 429»", async () => {
    servidor({ sesionStatus: 429 });
    await expect(fetchConSesion("/api/game/cartas?page=1")).rejects.toThrow(/muchas sesiones/);
  });
});
