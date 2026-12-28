// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));
vi.mock("./mini-carta", () => ({ MiniCarta: () => null, Dorso: () => null }));
vi.mock("./menu-tcg", () => ({
  postJson: async (url: string, cuerpo: unknown) => {
    aceptado(url, cuerpo);
    return { codigo: "ABC234", token: "t" };
  },
}));

import type { Reto } from "@/lib/tcg/salas";

import { RetoTcg } from "./reto-tcg";

const aceptado = vi.fn();
const reto: Reto = { codigo: "ABC234", retador: { nombre: "Ana", slug: "ana" }, reverso: null, rapida: false, presente: true };
let actual: Reto | null;

beforeEach(() => {
  actual = reto;
  push.mockReset();
  aceptado.mockReset();
  sessionStorage.clear();
  vi.stubGlobal("fetch", async (url: string) => Response.json(url.includes("/reto/") ? { reto: actual } : { cuenta: null, mazos: [] }));
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

test("aceptar guarda la sala y entra a la mesa; un invitado va con mazo prestado", async () => {
  render(<RetoTcg codigo="ABC234" inicial={reto} carta={null} />);
  expect(screen.getByRole("heading", { name: "Ana te reta" })).toBeTruthy();
  const boton = screen.getByRole<HTMLButtonElement>("button", { name: "Aceptar el reto" });
  await waitFor(() => expect(boton.disabled).toBe(false));
  fireEvent.click(boton);
  await waitFor(() => expect(push).toHaveBeenCalledWith("/game"));
  expect(aceptado).toHaveBeenCalledWith("/api/game/salas/ABC234", { mazo: null });
  expect(JSON.parse(sessionStorage.getItem("vtd-tcg-sala")!)).toEqual({ codigo: "ABC234", token: "t" });
});

test("espera a que vuelva quien reta, y avisa si el reto ya no está", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  actual = { ...reto, presente: false };
  render(<RetoTcg codigo="ABC234" inicial={actual} carta={null} />);
  expect(screen.getByText(/Ana salió un momento/)).toBeTruthy();
  expect(screen.getByRole<HTMLButtonElement>("button", { name: "Aceptar el reto" }).disabled).toBe(true);
  actual = reto;
  await act(() => vi.advanceTimersByTimeAsync(2600));
  expect(screen.getByRole<HTMLButtonElement>("button", { name: "Aceptar el reto" }).disabled).toBe(false);
  actual = null;
  await act(() => vi.advanceTimersByTimeAsync(2600));
  expect(screen.getByRole("heading", { name: "Este reto ya no está" })).toBeTruthy();
});
