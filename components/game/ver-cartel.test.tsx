// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

const h = vi.hoisted(() => ({ descargar: vi.fn(), dibujar: vi.fn() }));
vi.mock("./cartel", () => ({ ANCHO_CARTEL: 1080, ALTO_CARTEL: 1350, dibujarCartel: h.dibujar }));
vi.mock("./exportar-carta", () => ({ aBlob: async () => new Blob(["x"], { type: "image/png" }), descargar: h.descargar }));

import type { Cartel } from "./cartel";
import { BotonCartel } from "./ver-cartel";

const CARTEL = { titulo: "¡Victoria!", jugador: "Luna", detalle: "Duelo ganado en 9 turnos", cartas: [], colores: ["#fff", "#fff", "#fff"] } as Cartel;

beforeEach(() => {
  h.dibujar.mockReset().mockResolvedValue({});
  h.descargar.mockReset();
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
    this.open = true;
  };
  vi.stubGlobal("URL", Object.assign(URL, { createObjectURL: () => "blob:x", revokeObjectURL: () => undefined }));
});
afterEach(() => {
  cleanup();
  Reflect.deleteProperty(navigator, "share");
  Reflect.deleteProperty(navigator, "canShare");
  vi.unstubAllGlobals();
});

const abrir = async () => {
  render(<BotonCartel cartel={CARTEL} />);
  expect(h.dibujar).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText("Compartir"));
  await waitFor(() => expect(screen.getByAltText("¡Victoria!, Luna, Duelo ganado en 9 turnos")).toBeTruthy());
};

test("donde el navegador comparte archivos se manda la imagen", async () => {
  const share = vi.fn(async (_: ShareData) => undefined);
  Object.assign(navigator, { share, canShare: (d: ShareData) => d.files?.length === 1 });
  await abrir();
  fireEvent.click(screen.getAllByText("Compartir")[1]);
  expect(share.mock.calls[0][0].files?.[0]).toMatchObject({ name: "vtuberdex-tcg.png", type: "image/png" });
});

test("donde no, queda descargarla, y al cerrar no se vuelve a dibujar sola", async () => {
  await abrir();
  expect(screen.getAllByText("Compartir")).toHaveLength(1);
  fireEvent.click(screen.getByText("Descargar"));
  expect(h.descargar).toHaveBeenCalledWith(expect.any(File), "vtuberdex-tcg.png");
  fireEvent.click(screen.getByText("Cerrar"));
  expect(document.querySelector("dialog")).toBeNull();
  expect(h.dibujar).toHaveBeenCalledTimes(1);
});

test("si una imagen no se puede exportar, lo dice", async () => {
  h.dibujar.mockRejectedValue(new Error("Una imagen no deja exportarla."));
  render(<BotonCartel cartel={CARTEL} />);
  fireEvent.click(screen.getByText("Compartir"));
  expect((await screen.findByRole("alert")).textContent).toBe("Una imagen no deja exportarla.");
  expect(screen.getByText<HTMLButtonElement>("Descargar").disabled).toBe(true);
});
