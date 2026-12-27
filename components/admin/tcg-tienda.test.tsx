// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

import type { CompraTcgAdmin, TiendaTcgAdmin } from "@/lib/api";

vi.mock("./tcg-asignaciones", () => ({
  BuscadorDeFicha: ({ onElegir }: { onElegir: (f: { slug: string; nombre: string }) => void }) => (
    <button type="button" onClick={() => onElegir({ slug: "nio", nombre: "Nio" })}>
      Elegir a Nio
    </button>
  ),
}));

import { TiendaTcgAdministrada } from "./tcg-tienda";

const compra = (c: Partial<CompraTcgAdmin>): CompraTcgAdmin => ({
  orden: "ORDEN1",
  nombre: "Luna",
  centavos: 1000,
  fragmentos: 1000,
  carta: null,
  sobres: 0,
  estado: "pagada",
  captura: "COBRO1",
  creada: 1000,
  pagada: 2000,
  autor: null,
  ...c,
});
let datos: TiendaTcgAdmin;
let falla: boolean;
const pedidos: { url: string; metodo: string; cuerpo: { id?: string } | null }[] = [];
const notify = vi.fn();

beforeEach(() => {
  falla = false;
  datos = {
    venta: "real",
    cerrada: false,
    pagadas: 1,
    centavos: 1000,
    centavosDelMes: 1000,
    compras: [compra({ carta: "epica", sobres: 2 }), compra({ orden: "ORDEN2", nombre: "Mar", estado: "cobrando", captura: null, pagada: null }), compra({ orden: "MANUAL-1", nombre: "Sol", estado: "revertida", autor: "mad" })],
  };
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    pedidos.push({ url: String(url), metodo: init?.method ?? "GET", cuerpo: init?.body ? JSON.parse(String(init.body)) : null });
    return falla ? Response.json({ error: "x", detail: "Se cortó." }, { status: 503 }) : Response.json(datos);
  });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  pedidos.length = 0;
  notify.mockClear();
});

test("cada compra dice cómo acabó, y solo se puede hacer lo que tiene sentido", async () => {
  render(<TiendaTcgAdministrada token="t" notify={notify} />);
  await screen.findByText(/Van 10 USD en 1 compra, 10 USD en los últimos 30 días/);
  // Las de antes del 2026-12-27 siguen diciendo qué regalo llevaban.
  expect(screen.getAllByText(/1\.000 fragmentos solares/).map((n) => n.textContent)).toEqual([
    "1.000 fragmentos solares, una carta Épica y 2 sobres",
    "1.000 fragmentos solares",
    "1.000 fragmentos solares",
  ]);
  expect(screen.getByText("Sin confirmar")).toBeTruthy();
  expect(screen.getByText("Deshecha")).toBeTruthy();
  expect(screen.getAllByRole("button", { name: /^Deshacer/ })).toHaveLength(1);
  expect(screen.queryByRole("button", { name: /la compra de Sol/ })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Revisar en PayPal la compra de Mar" }));
  await waitFor(() => expect(pedidos.at(-1)).toMatchObject({ url: "/api/admin/tcg/tienda/ORDEN2/revisar", metodo: "POST" }));
});

test("deshacer pide confirmación y avisa de que el dinero se devuelve aparte", async () => {
  render(<TiendaTcgAdministrada token="t" notify={notify} />);
  fireEvent.click(await screen.findByRole("button", { name: "Deshacer la compra de Luna" }));
  expect(pedidos).toHaveLength(1);
  expect(screen.getByText(/Esto no le devuelve el dinero/)).toBeTruthy();
  expect(screen.getByText(/no puede usar sus cosméticos hasta cubrirlos\. También se retiran los sobres de regalo/)).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Deshacer la compra" }));
  await waitFor(() => expect(pedidos.at(-1)).toMatchObject({ url: "/api/admin/tcg/tienda/ORDEN1", metodo: "DELETE" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
});

test("registrar un pago dice qué entrega; si se corta, el reintento lleva el mismo número", async () => {
  render(<TiendaTcgAdministrada token="t" notify={notify} />);
  const entregar = screen.getByRole("button", { name: "Entregar" });
  expect(entregar).toHaveProperty("disabled", true);
  fireEvent.click(screen.getByRole("button", { name: "Elegir a Nio" }));
  fireEvent.change(screen.getByLabelText("Cuánto pagó, en USD"), { target: { value: "0" } });
  expect(entregar).toHaveProperty("disabled", true);
  fireEvent.change(screen.getByLabelText("Cuánto pagó, en USD"), { target: { value: "12,50" } });
  expect(screen.getByText("Recibe 1.250 fragmentos solares.")).toBeTruthy();
  falla = true;
  fireEvent.click(entregar);
  await waitFor(() => expect(notify).toHaveBeenCalledWith("error", "Se cortó."));
  falla = false;
  fireEvent.click(entregar);
  await waitFor(() => expect(notify).toHaveBeenCalledWith("ok", expect.stringContaining("Entregado a Nio")));
  const [uno, dos] = pedidos.filter((p) => p.metodo === "POST").map((p) => p.cuerpo);
  expect(uno).toMatchObject({ slug: "nio", centavos: 1250 });
  expect(dos).toEqual(uno);
});
