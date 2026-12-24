// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

import { DestacadasTcg } from "./tcg-destacadas";

let conCarta: boolean;
const puestos: { url: string; cuerpo: unknown }[] = [];
const notify = vi.fn();
const NIO = { semana: "2026-12-21", slug: "nio", nombre: "Nio" };

beforeEach(() => {
  conCarta = true;
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    if (init?.method === "PUT") {
      puestos.push({ url: String(url), cuerpo: JSON.parse(String(init.body)) });
      return Response.json({ hoy: "2026-12-24", destacadas: [NIO, { semana: "2026-12-28", slug: "luna", nombre: "Luna" }] });
    }
    if (String(url).includes("/tcg/ficha/")) {
      return Response.json({ ficha: conCarta ? { slug: "luna" } : null });
    }
    return Response.json(String(url).includes("destacadas") ? { hoy: "2026-12-24", destacadas: [NIO] } : { items: [{ slug: "luna", name: "Luna", dexNumber: 5 }], total: 1 });
  });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  puestos.length = 0;
  notify.mockClear();
});
const fila = (semana: string) => within(document.querySelector(`[data-semana="${semana}"]`) as HTMLElement);
const elegirALuna = async () => {
  await screen.findByText("Nio");
  fireEvent.click(fila("2026-12-28").getByRole("button", { name: /^Elegir/ }));
  fireEvent.change(screen.getByLabelText("VTuber destacado"), { target: { value: "luna" } });
  fireEvent.click(await screen.findByRole("button", { name: /Luna/ }));
};

test("se elige para una semana; las demás quedan al azar", async () => {
  render(<DestacadasTcg token="t" notify={notify} />);
  await elegirALuna();
  await waitFor(() => expect(fila("2026-12-28").getByText("Luna")).toBeTruthy());
  expect(puestos).toEqual([{ url: "/api/admin/tcg/destacadas/2026-12-28", cuerpo: { slug: "luna" } }]);
  expect(fila("2027-01-04").getByText("Al azar")).toBeTruthy();
});

test("una ficha sin carta en el juego no se guarda", async () => {
  conCarta = false;
  render(<DestacadasTcg token="t" notify={notify} />);
  await elegirALuna();
  await waitFor(() => expect(notify).toHaveBeenCalledWith("error", "Luna no tiene carta en el juego."));
  expect(puestos).toEqual([]);
});
