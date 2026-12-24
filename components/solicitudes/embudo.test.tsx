// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/**
 * Los avisos anónimos del formulario de inscripción: cada paso, cada falta y cada fallo se cuenta UNA vez por pestaña, y
 * nunca viaja nada de lo escrito.
 */
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { codigoDeFallo } from "@/components/solicitudes/embudo";
import { InscripcionForm } from "@/components/solicitudes/inscripcion-form";
import { ApiError, api } from "@/lib/api";
import { ErrorDeImagen } from "@/lib/imagen-cliente";
import { limpiarEvento } from "@/server/src/embudo-inscripcion.mjs";

const RUTA = "/api/inscripciones/evento";
let avisos: Array<Record<string, unknown>>;

beforeEach(() => {
  avisos = [];
  vi.spyOn(api, "list").mockRejectedValue(new Error("sin red"));
  // jsdom no trae `sendBeacon`: el formulario cae a `fetch`, y el cuerpo es el mismo texto.
  vi.stubGlobal(
    "fetch",
    vi.fn(async (ruta: string, init: RequestInit) => {
      if (ruta === RUTA) {
        avisos.push(JSON.parse(init.body as string));
      }
      return new Response(null, { status: 204 });
    }),
  );
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  window.sessionStorage.clear();
  window.history.replaceState(null, "", "/inscripcion");
});

const llegadas = () => avisos.filter((a) => a.evento === "llega");
const pedir = () =>
  userEvent.click(screen.getByRole("button", { name: /enviarme el código/i }));
async function escribirPaso1() {
  await userEvent.type(screen.getByLabelText(/nombre artístico/i), "Luna");
  await userEvent.type(
    screen.getByLabelText(/correo electrónico/i),
    "luna@example.com",
  );
}

describe("avisos del formulario de inscripción", () => {
  it("cuenta cada paso al que se llega, sin nada de lo escrito", async () => {
    vi.spyOn(api, "pedirCodigoDeInscripcion").mockResolvedValue({ ok: true });
    render(<InscripcionForm />);
    await waitFor(() => expect(llegadas()).toHaveLength(1));
    await escribirPaso1();
    await pedir();
    await waitFor(() =>
      expect(llegadas()).toEqual([
        { evento: "llega", paso: 1 },
        { evento: "llega", paso: 2 },
      ]),
    );
    expect(JSON.stringify(avisos)).not.toMatch(/luna/i);
  });

  it("recargar la pestaña no cuenta otra vez", async () => {
    const { unmount } = render(<InscripcionForm />);
    await waitFor(() => expect(llegadas()).toHaveLength(1));
    unmount();
    render(<InscripcionForm />);
    await new Promise((r) => setTimeout(r, 600));
    expect(llegadas()).toHaveLength(1);
  });

  it("abrir el enlace del correo cuenta como «enlace» y no como alguien que empieza", async () => {
    window.history.replaceState(null, "", `/inscripcion#t=${"M".repeat(43)}`);
    render(<InscripcionForm />);
    await waitFor(() =>
      expect(avisos).toEqual([
        { evento: "llega", paso: 2, detalle: "enlace" },
      ]),
    );
  });

  it("avisa qué campos frenan el paso, una vez cada uno", async () => {
    render(<InscripcionForm />);
    await pedir();
    await pedir();
    await waitFor(() =>
      expect(avisos.filter((a) => a.evento === "falta")).toEqual([
        {
          evento: "falta",
          paso: 1,
          faltas: [
            { campo: "name", motivo: "vacio" },
            { campo: "email", motivo: "vacio" },
          ],
        },
      ]),
    );
  });

  it("avisa que se cortó la red al pedir el código", async () => {
    vi.spyOn(api, "pedirCodigoDeInscripcion").mockRejectedValue(
      new ApiError("sin conexión", 0),
    );
    render(<InscripcionForm />);
    await escribirPaso1();
    await pedir();
    await waitFor(() =>
      expect(avisos).toContainEqual({
        evento: "fallo",
        paso: 1,
        detalle: "red",
      }),
    );
  });

  it("avisa un error de JavaScript con su tipo y sin su mensaje", async () => {
    render(<InscripcionForm />);
    fireEvent(
      window,
      new ErrorEvent("error", { error: new TypeError("luna@example.com") }),
    );
    await waitFor(() =>
      expect(avisos).toContainEqual({
        evento: "fallo",
        paso: 1,
        detalle: "js_TypeError",
      }),
    );
    expect(JSON.stringify(avisos)).not.toMatch(/luna/);
  });

  it("respeta «No rastrear»", async () => {
    vi.stubGlobal(
      "navigator",
      Object.create(navigator, { doNotTrack: { value: "1" } }),
    );
    render(<InscripcionForm />);
    await new Promise((r) => setTimeout(r, 600));
    expect(avisos).toEqual([]);
  });
});

describe("codigoDeFallo", () => {
  it.each([
    [new ApiError("x", 0), "red"],
    [new ApiError("x", 502), "http_502"],
    [new TypeError("x"), "js_TypeError"],
    [Object.assign(new Error("x"), { name: "ChunkLoadError" }), "js_ChunkLoadError"],
    [Object.assign(new Error("x"), { name: "luna@x.com" }), "js_otro"],
    ["texto", "js_otro"],
  ])("%s → %s", (causa, codigo) => {
    expect(codigoDeFallo(causa)).toBe(codigo);
    // El servidor lo tiene que admitir, o el aviso se perdería sin que nadie lo notara.
    expect(
      limpiarEvento({ evento: "fallo", paso: 1, detalle: codigo }),
    ).toHaveLength(1);
  });

  it.each([
    [new ErrorDeImagen("navegador"), "imagen_navegador"],
    [new ApiError("x", 0), "imagen_red"],
    [new ApiError("x", 413), "imagen_http_413"],
    [new TypeError("x"), "imagen_otro"],
  ])("al subir una imagen, %s → %s", (causa, codigo) => {
    expect(codigoDeFallo(causa, true)).toBe(codigo);
    expect(
      limpiarEvento({ evento: "fallo", paso: 4, detalle: codigo }),
    ).toHaveLength(1);
  });
});
