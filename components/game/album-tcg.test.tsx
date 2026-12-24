// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

vi.mock("./mini-carta", () => ({ MiniCarta: () => null }));
vi.mock("./carta-ampliada", () => ({ CartaAmpliada: ({ nota }: { nota: string }) => <p>{nota}</p> }));
vi.mock("./sonidos", () => ({ conectarSonido: () => () => undefined, sonar: () => undefined }));

import type { Hueco } from "@/lib/tcg/album";

import { AlbumTcg } from "./album-tcg";

// 40 huecos: se tienen los pares.
const huecos = Array.from({ length: 40 }, (_, i) => ({
  numero: i + 1,
  rareza: i < 3 ? "epica" : "normal",
  ...(i % 2 ? { carta: { codigo: `c${i}`, nombre: `Carta ${i + 1}` }, copias: 2, maestria: 0 } : {}),
})) as Hueco[];

const visibles = () => [...document.querySelectorAll(".alb-cara:not([inert]) .alb-pagina > p")].map((p) => p.textContent);

beforeEach(() => {
  vi.stubGlobal("fetch", async () => Response.json({ huecos }));
  vi.stubGlobal("matchMedia", () => ({ matches: true, addEventListener: () => undefined, removeEventListener: () => undefined }));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

async function abrir() {
  render(<AlbumTcg />);
  await waitFor(() => expect(visibles().sort()).toEqual(["1", "2"]), { timeout: 2000 });
}

test("se abre en el primer pliego y se pasa de dos en dos páginas hasta el final", async () => {
  await abrir();
  const siguiente = screen.getByRole<HTMLButtonElement>("button", { name: "Página siguiente" });
  fireEvent.click(siguiente);
  expect(visibles().sort()).toEqual(["3", "4"]);
  fireEvent.keyDown(window, { key: "ArrowRight" });
  expect(visibles()).toEqual(["5"]);
  expect(siguiente.disabled).toBe(true);
  fireEvent.keyDown(window, { key: "ArrowLeft" });
  expect(visibles().sort()).toEqual(["3", "4"]);
});

test("filtra por rareza y por lo que falta, y vuelve al principio", async () => {
  await abrir();
  fireEvent.click(screen.getByRole("button", { name: "Página siguiente" }));
  fireEvent.click(screen.getByRole("button", { name: /Épicas\s*1 de 3/ }));
  expect(visibles()).toEqual(["1"]);
  expect(document.querySelectorAll(".alb-hueco")).toHaveLength(2);
  fireEvent.click(screen.getByRole("button", { name: "Las que tengo" }));
  expect(document.querySelectorAll(".alb-hueco")).toHaveLength(0);
  fireEvent.click(screen.getByRole("button", { name: /Ver Carta 2,/ }));
  expect(screen.getByText("Tienes 2 copias")).toBeTruthy();
});
