// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/**
 * Lo que pasa ANTES de que cargue el JavaScript de la página (un teléfono con mala señal tarda segundos): el formulario
 * ya se ve y se puede escribir, o el navegador autocompleta el correo. Nada de eso se puede perder.
 */
import { act } from "react";
import { hydrateRoot, type Root } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { InscripcionForm } from "@/components/solicitudes/inscripcion-form";
import { api } from "@/lib/api";

let contenedor: HTMLDivElement;
let raiz: Root | undefined;

beforeEach(() => {
  vi.spyOn(api, "list").mockRejectedValue(new Error("sin red"));
  contenedor = document.createElement("div");
  contenedor.innerHTML = renderToString(<InscripcionForm />);
  document.body.append(contenedor);
});
afterEach(() => {
  act(() => raiz?.unmount());
  contenedor.remove();
  vi.restoreAllMocks();
  window.sessionStorage.clear();
});

const campo = (nombre: string) =>
  contenedor.querySelector<HTMLInputElement>(`[data-campo=${nombre}]`)!;
const enviar = () =>
  contenedor.querySelector<HTMLButtonElement>("button[type=submit]")!;
const cargar = () =>
  act(async () => {
    raiz = hydrateRoot(contenedor, <InscripcionForm />);
  });

describe("el formulario antes de que cargue la página", () => {
  it("conserva y envía lo que se escribió antes de cargar", async () => {
    const pedir = vi
      .spyOn(api, "pedirCodigoDeInscripcion")
      .mockResolvedValue({ ok: true });
    campo("name").value = "Luna";
    campo("email").value = "luna@example.com";
    await cargar();
    expect(campo("name").value).toBe("Luna");
    await act(async () => enviar().click());
    expect(pedir).toHaveBeenCalledWith("luna@example.com", "");
  });

  it("no deja pulsar el botón hasta que funciona: antes recargaba la página y borraba todo", async () => {
    expect(enviar().disabled).toBe(true);
    await cargar();
    expect(enviar().disabled).toBe(false);
  });
});
