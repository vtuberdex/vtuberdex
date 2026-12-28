// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

import type { CodigoTcgAdmin } from "@/lib/api";

import { CodigosTcg } from "./tcg-codigos";

const codigo = (c: Partial<CodigoTcgAdmin>): CodigoTcgAdmin => ({ codigo: "NIO7KQ4X", nombre: "Nio", sobres: 2, personas: 50, canjes: 12, creado: 0, vence: Date.now() + 30 * 60_000, ...c });
let codigos: CodigoTcgAdmin[];
const pedidos: { url: string; metodo: string; cuerpo: unknown }[] = [];
const notify = vi.fn();

beforeEach(() => {
  codigos = [codigo({}), codigo({ codigo: "LUNAAAAAA", nombre: "Luna", canjes: 50 }), codigo({ codigo: "SOLBCDEF", nombre: "Sol", vence: 1000 })];
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    const metodo = init?.method ?? "GET";
    pedidos.push({ url: String(url), metodo, cuerpo: init?.body ? JSON.parse(String(init.body)) : null });
    return Response.json({ codigos, ...(metodo === "POST" ? { nuevo: "NIO7KQ4X" } : {}) });
  });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  pedidos.length = 0;
  notify.mockClear();
});

test("cada código dice cuántos lo canjearon y si sigue abierto; solo esos se pueden cerrar", async () => {
  render(<CodigosTcg token="t" notify={notify} />);
  await screen.findByText("NIO-7KQ4X");
  expect(screen.getByText(/Cierra en 30 min/)).toBeTruthy();
  expect(screen.getByText("Lo canjearon todos")).toBeTruthy();
  expect(screen.getByText(/^Cerró el/)).toBeTruthy();
  expect(screen.getAllByRole("button", { name: /^Cerrar/ })).toHaveLength(1);
  fireEvent.click(screen.getByRole("button", { name: "Cerrar NIO-7KQ4X" }));
  await waitFor(() => expect(pedidos.at(-1)).toMatchObject({ url: "/api/admin/tcg/codigos/NIO7KQ4X", metodo: "DELETE" }));
});

test("crear uno lo deja a la vista para copiarlo; con un cupo imposible no se puede", async () => {
  codigos = [];
  render(<CodigosTcg token="t" notify={notify} />);
  await screen.findByText(/Todavía no hay códigos/);
  const crear = screen.getByRole("button", { name: "Crear código" });
  fireEvent.change(screen.getByLabelText("Para cuántas personas"), { target: { value: "900" } });
  expect(crear).toHaveProperty("disabled", true);
  fireEvent.change(screen.getByLabelText("Para cuántas personas"), { target: { value: "80" } });
  codigos = [codigo({ personas: 80, canjes: 0 })];
  fireEvent.click(crear);
  await screen.findByRole("button", { name: "Copiar enlace" });
  expect(pedidos.at(-1)).toEqual({ url: "/api/admin/tcg/codigos", metodo: "POST", cuerpo: { sobres: 1, personas: 80, horas: 3 } });
});
