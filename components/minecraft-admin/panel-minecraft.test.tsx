import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import MinecraftAdminPage, { metadata } from "../../app/minecraft-admin/page";

type Llamada = { url: string; init?: RequestInit };

const llamadas: Llamada[] = [];

function respuesta(cuerpo: unknown, ok = true, status = ok ? 200 : 400) {
  return {
    ok,
    status,
    json: async () => cuerpo,
    text: async () =>
      typeof cuerpo === "string" ? cuerpo : JSON.stringify(cuerpo),
  } as unknown as Response;
}

function montarFetch(
  estado: unknown = { plugins: ["Vault.jar"], sesion: "dentro", rol: "admin" },
) {
  const mock = vi.fn(async (entrada: unknown, init?: RequestInit) => {
    const url = String(entrada);
    llamadas.push({ url, init });
    if (url.includes("/api/minecraft-admin/estado")) {
      return respuesta(estado);
    }
    if (url.includes("/api/minecraft-admin/enlace")) {
      return respuesta({ enviado: true });
    }
    if (url.includes("/api/minecraft-admin/sesion")) {
      return respuesta({ sesion: "dentro" });
    }
    if (url.includes("/api/minecraft-admin/plugins")) {
      return respuesta({ plugin: "Nuevo.jar" });
    }
    if (url.includes("/api/minecraft-admin/configuracion")) {
      if (init?.method === "PUT") {
        return respuesta({ guardado: true });
      }
      return respuesta({ contenido: "motd=Hola\n" });
    }
    return respuesta({});
  });
  vi.stubGlobal("fetch", mock);
  return mock;
}

/** Espera a que la sesión se confirme y abre una pestaña del panel. */
async function abrirPestana(nombre: string) {
  fireEvent.click(await screen.findByRole("tab", { name: nombre }));
}

/** Sin sesión: `estado` responde 401, como la API real sin el rol de mantenedor. */
function montarSinSesion(resto?: (url: string) => Response | undefined) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (entrada: unknown, init?: RequestInit) => {
      const url = String(entrada);
      llamadas.push({ url, init });
      if (url.includes("/estado")) {
        return respuesta({ error: "sin_sesion" }, false, 401);
      }
      const otra = resto?.(url);
      if (otra) {
        return otra;
      }
      return respuesta({ enviado: true });
    }),
  );
}

beforeEach(() => {
  llamadas.length = 0;
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("dashboard en vivo", () => {
  const PANORAMA = {
    hora: "2026-11-04T12:00:00.000Z",
    rcon: "ok",
    jugadores: { enLinea: 2, maximo: 20, nombres: ["Ana", "Beto_1"] },
    tps: [19.9, 20, 20],
    mspt: { promedio: 1.8, minimo: 0.9, maximo: 18.9 },
    sistema: {
      cargaPorNucleo: 0.4,
      nucleos: 4,
      memoriaUsadaMb: 2000,
      memoriaTotalMb: 8000,
      encendidoHoras: 12,
    },
  };

  it("pinta las tarjetas con el panorama y lista a quién está en línea", async () => {
    const mock = montarFetch();
    mock.mockImplementation(async (entrada: unknown) => {
      const url = String(entrada);
      llamadas.push({ url });
      if (url.includes("/panorama")) {
        return respuesta(PANORAMA);
      }
      return respuesta({ plugins: [], rol: "admin" });
    });
    render(<MinecraftAdminPage />);
    expect(await screen.findByText("2/20")).toBeTruthy();
    expect(screen.getByText("19.9")).toBeTruthy();
    expect(screen.getByText("1.8 ms")).toBeTruthy();
    expect(screen.getByText("25 %")).toBeTruthy();
    expect(screen.getByText("Servidor en línea")).toBeTruthy();
    expect(screen.getByText("Beto_1")).toBeTruthy();
  });

  it("expulsar desde la lista manda la acción fija con ese jugador", async () => {
    const mock = montarFetch();
    mock.mockImplementation(async (entrada: unknown, init?: RequestInit) => {
      const url = String(entrada);
      llamadas.push({ url, init });
      if (url.includes("/panorama")) {
        return respuesta(PANORAMA);
      }
      if (url.includes("/rcon")) {
        return respuesta({ ok: true, respuesta: "ok" });
      }
      return respuesta({ plugins: [], rol: "admin" });
    });
    render(<MinecraftAdminPage />);
    // El panel monta, pide el panorama y pinta la lista: suelto tarda ~650 ms y con la suite completa
    // en paralelo superaba el plazo por defecto de 1 s (falló así en varias pasadas). Se le da margen.
    fireEvent.click(
      await screen.findByRole(
        "button",
        { name: "Expulsar a Ana" },
        { timeout: 5000 },
      ),
    );
    await waitFor(() =>
      expect(llamadas.some((l) => l.url.includes("/rcon"))).toBe(true),
    );
    const cuerpo = String(
      llamadas.find((l) => l.url.includes("/rcon"))!.init?.body,
    );
    expect(cuerpo).toContain('"accion":"expulsar"');
    expect(cuerpo).toContain('"jugador":"Ana"');
  });

  it("con RCON caído lo dice y no inventa números", async () => {
    const mock = montarFetch();
    mock.mockImplementation(async (entrada: unknown) => {
      const url = String(entrada);
      if (url.includes("/panorama")) {
        return respuesta({
          ...PANORAMA,
          rcon: "caido",
          jugadores: null,
          tps: null,
          mspt: null,
        });
      }
      return respuesta({ plugins: [], rol: "admin" });
    });
    render(<MinecraftAdminPage />);
    expect(await screen.findByText("Servidor sin respuesta")).toBeTruthy();
    expect(screen.queryByText("2/20")).toBeNull();
  });
});

describe("experiencia manual", () => {
  const FICHA = {
    id: 7,
    slug: "ana",
    name: "Ana",
    dex: 7,
    level: 3,
    experience: { current: 20, max: 100, total: 220 },
    xpDeJuego: 50,
    likes: 4,
  };

  it("solo el admin ve la pestaña", async () => {
    montarFetch({ plugins: [], rol: "mantenedor" });
    const { unmount } = render(<MinecraftAdminPage />);
    await screen.findByRole("tab", { name: "Servidor" });
    expect(screen.queryByRole("tab", { name: "Experiencia" })).toBeNull();
    unmount();
    montarFetch({ plugins: [], rol: "admin" });
    render(<MinecraftAdminPage />);
    expect(
      await screen.findByRole("tab", { name: "Experiencia" }),
    ).toBeTruthy();
  });

  it("busca una ficha y manda el ajuste con cantidad y motivo", async () => {
    const mock = montarFetch({ plugins: [], rol: "admin" });
    mock.mockImplementation(async (entrada: unknown, init?: RequestInit) => {
      const url = String(entrada);
      llamadas.push({ url, init });
      if (url.includes("/experiencia?q=")) {
        return respuesta({
          fichas: [{ id: 7, slug: "ana", name: "Ana", dex: 7 }],
        });
      }
      if (url.includes("/experiencia?ficha=")) {
        return respuesta({ ficha: FICHA, historial: [], maximo: 10000 });
      }
      if (url.includes("/experiencia") && init?.method === "POST") {
        return respuesta({ ok: true }, true, 201);
      }
      return respuesta({ plugins: [], rol: "admin" });
    });
    render(<MinecraftAdminPage />);
    fireEvent.click(await screen.findByRole("tab", { name: "Experiencia" }));
    // La pestaña llega en su propio chunk (`next/dynamic`): se espera a que resuelva.
    fireEvent.change(await screen.findByLabelText("Buscar ficha"), {
      target: { value: "an" },
    });
    fireEvent.click(await screen.findByRole("button", { name: /Ana/ }));
    expect(await screen.findByText("Nivel 3")).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Cantidad de XP"), {
      target: { value: "150" },
    });
    fireEvent.change(screen.getByLabelText("Motivo del ajuste"), {
      target: { value: "Premio del evento" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Aplicar ajuste" }));
    await waitFor(() =>
      expect(
        llamadas.some(
          (l) => l.init?.method === "POST" && l.url.includes("/experiencia"),
        ),
      ).toBe(true),
    );
    const cuerpo = String(
      llamadas.find(
        (l) => l.init?.method === "POST" && l.url.includes("/experiencia"),
      )!.init?.body,
    );
    expect(JSON.parse(cuerpo)).toEqual({
      ficha: 7,
      cantidad: 150,
      motivo: "Premio del evento",
    });
  });

  it("rechaza en el cliente una cantidad vacía o fuera de rango", async () => {
    const mock = montarFetch({ plugins: [], rol: "admin" });
    mock.mockImplementation(async (entrada: unknown) => {
      const url = String(entrada);
      llamadas.push({ url });
      if (url.includes("/experiencia?q=")) {
        return respuesta({
          fichas: [{ id: 7, slug: "ana", name: "Ana", dex: 7 }],
        });
      }
      if (url.includes("/experiencia?ficha=")) {
        return respuesta({ ficha: FICHA, historial: [], maximo: 10000 });
      }
      return respuesta({ plugins: [], rol: "admin" });
    });
    render(<MinecraftAdminPage />);
    fireEvent.click(await screen.findByRole("tab", { name: "Experiencia" }));
    // La pestaña llega en su propio chunk (`next/dynamic`): se espera a que resuelva.
    fireEvent.change(await screen.findByLabelText("Buscar ficha"), {
      target: { value: "an" },
    });
    fireEvent.click(await screen.findByRole("button", { name: /Ana/ }));
    await screen.findByText("Nivel 3");
    fireEvent.change(screen.getByLabelText("Cantidad de XP"), {
      target: { value: "99999" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Aplicar ajuste" }));
    expect((await screen.findByRole("alert")).textContent).toMatch(
      /hasta 10000/,
    );
    expect(llamadas.some((l) => l.init?.method === "POST")).toBe(false);
  });
});

describe("/minecraft-admin", () => {
  it("plugins y archivos son una sola pestaña con el explorador del servidor", async () => {
    montarFetch();
    render(<MinecraftAdminPage />);
    await abrirPestana("Archivos y plugins");
    // Mismo motivo que en card-binder: con la VPS cargada el explorador tarda más de 1 s.
    expect(await screen.findByRole("tree", { name: "Archivos del servidor" }, { timeout: 4000 })).toBeTruthy();
    expect(screen.queryByRole("tab", { name: "Plugins" })).toBeNull();
    expect(screen.queryByRole("tab", { name: "Configuración" })).toBeNull();
    expect(screen.queryByRole("tab", { name: "Consola" })).toBeNull();
  });

  it("sin sesión solo muestra el formulario del enlace: nada del mantenedor", async () => {
    montarSinSesion();
    render(<MinecraftAdminPage />);
    expect(await screen.findByText("Entrar con enlace mágico")).toBeTruthy();
    expect(screen.queryByRole("tab")).toBeNull();
    expect(screen.queryByText(/Plugins instalados/)).toBeNull();
    expect(screen.queryByText("Subir plugin")).toBeNull();
    expect(screen.queryByLabelText("Contenido de la configuración")).toBeNull();
    expect(screen.queryByLabelText("Comando RCON")).toBeNull();
  });

  it("mientras comprueba la sesión no pinta nada del mantenedor", () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(() => new Promise(() => {})),
    );
    render(<MinecraftAdminPage />);
    expect(screen.getByText("Comprobando la sesión…")).toBeTruthy();
    expect(screen.queryByRole("tab")).toBeNull();
    expect(screen.queryByText("Entrar con enlace mágico")).toBeNull();
  });

  it("la única entrada libre es la consola: las acciones mandan su nombre", async () => {
    montarFetch();
    render(<MinecraftAdminPage />);
    await screen.findByRole("button", { name: "Quién juega" });
    // Desde la unificación la consola vive en «Servidor»: hay UN campo de texto y el servidor
    // decide qué comando acepta (lista blanca para el mantenedor).
    expect(screen.getByLabelText("Comando")).toBeTruthy();
    expect(screen.queryByLabelText("Comando RCON")).toBeNull();
  });

  it("un mantenedor que no es admin tiene la pestaña de archivos, pero no veta", async () => {
    montarFetch({ plugins: ["Vault.jar"], rol: "mantenedor" });
    render(<MinecraftAdminPage />);
    await screen.findByRole("button", { name: "Quién juega" });
    expect(screen.getByRole("tab", { name: "Archivos y plugins" })).toBeTruthy();
    expect(screen.queryByRole("tab", { name: "Experiencia" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Vetar" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Quitar veto" })).toBeNull();
    expect(screen.getByRole("button", { name: "Expulsar" })).toBeTruthy();
  });

  it("una acción rápida envía su comando fijo", async () => {
    const mock = montarFetch();
    mock.mockImplementation(async (entrada: unknown, init?: RequestInit) => {
      const url = String(entrada);
      llamadas.push({ url, init });
      if (url.includes("/rcon")) {
        return respuesta({ ok: true, respuesta: "Saved" });
      }
      return respuesta({ plugins: [], rol: "admin" });
    });
    render(<MinecraftAdminPage />);
    fireEvent.click(
      await screen.findByRole("button", { name: "Guardar mundo" }),
    );
    expect(await screen.findByText(/Saved/)).toBeTruthy();
    expect(
      String(llamadas.find((l) => l.url.includes("/rcon"))!.init?.body),
    ).toContain('"accion":"guardar"');
  });

  it("expulsar exige un nombre válido y lleva el motivo", async () => {
    const mock = montarFetch();
    mock.mockImplementation(async (entrada: unknown, init?: RequestInit) => {
      const url = String(entrada);
      llamadas.push({ url, init });
      if (url.includes("/rcon")) {
        return respuesta({ ok: true, respuesta: "Kicked" });
      }
      return respuesta({ plugins: [], rol: "admin" });
    });
    render(<MinecraftAdminPage />);
    const nombre = await screen.findByLabelText("Nombre del jugador");
    fireEvent.click(screen.getByRole("button", { name: "Expulsar" }));
    expect(await screen.findByRole("alert")).toBeTruthy();
    expect(llamadas.some((l) => l.url.includes("/rcon"))).toBe(false);
    fireEvent.change(nombre, { target: { value: "Steve" } });
    fireEvent.change(screen.getByLabelText("Motivo"), {
      target: { value: "spam" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Expulsar" }));
    expect(await screen.findByText(/Kicked/)).toBeTruthy();
    expect(
      String(llamadas.find((l) => l.url.includes("/rcon"))!.init?.body),
    ).toContain('"accion":"expulsar"');
  });

  it("no se indexa y la ruta pública es /minecraft-admin", () => {
    expect(metadata.robots).toMatchObject({ index: false, follow: false });
    expect(metadata.title).toContain("Minecraft");
  });

  it("pide el enlace mágico con el correo del mantenedor", async () => {
    montarSinSesion();
    render(<MinecraftAdminPage />);
    fireEvent.change(await screen.findByPlaceholderText("correo@example.com"), {
      target: { value: "mantenedor@example.com" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Enviarme el enlace" }));
    await waitFor(() => {
      const llamada = llamadas.find((l) =>
        l.url.includes("/api/minecraft-admin/enlace"),
      );
      expect(llamada).toBeTruthy();
    });
    const llamada = llamadas.find((l) =>
      l.url.includes("/api/minecraft-admin/enlace"),
    )!;
    if (typeof llamada.init?.body === "string") {
      expect(llamada.init.body).toContain("mantenedor@example.com");
    }
    expect(
      await screen.findByText(
        "Si el correo puede administrar el servidor, el enlace va en camino.",
      ),
    ).toBeTruthy();
  });

  it("avisa cuando el enlace del fragmento ya no se puede canjear", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (entrada: unknown) => {
        const url = String(entrada);
        llamadas.push({ url });
        if (url.includes("/sesion")) {
          return respuesta({ error: "enlace_invalido" }, false);
        }
        return respuesta({ plugins: [], rol: "admin" });
      }),
    );
    window.location.hash = "#t=token-caducado";
    render(<MinecraftAdminPage />);
    expect(
      await screen.findByText("el enlace caducó o ya se usó: pide otro"),
    ).toBeTruthy();
    expect(window.location.hash).toBe("");
  });

  it("muestra el mensaje del error cuando la petición del enlace revienta", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (entrada: unknown) => {
        const url = String(entrada);
        llamadas.push({ url });
        if (url.includes("/estado")) {
          return respuesta({ error: "sin_sesion" }, false, 401);
        }
        throw new Error("sin red");
      }),
    );
    render(<MinecraftAdminPage />);
    fireEvent.change(await screen.findByPlaceholderText("correo@example.com"), {
      target: { value: "mantenedor@example.com" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Enviarme el enlace" }));
    expect(await screen.findByText("sin red")).toBeTruthy();
  });

});
