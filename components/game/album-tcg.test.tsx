// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

vi.mock("./mini-carta", () => ({ MiniCarta: () => null }));
vi.mock("./carta-ampliada", () => ({
  CartaAmpliada: ({ nota, acciones }: { nota: string; acciones: { etiqueta: string; alHacer: () => void }[] }) => (
    <div>
      <p>{nota}</p>
      {acciones.map((a) => (
        <button key={a.etiqueta} onClick={a.alHacer}>
          {a.etiqueta}
        </button>
      ))}
    </div>
  ),
}));
vi.mock("./sonidos", () => ({ conectarSonido: () => () => undefined, sonar: () => undefined }));

import type { Hueco } from "@/lib/tcg/album";

import { AlbumTcg } from "./album-tcg";

// 40 huecos: se tienen los pares.
const huecos = Array.from({ length: 40 }, (_, i) => ({
  clave: `v:${i}`,
  numero: i + 1,
  rareza: i < 3 ? "epica" : "normal",
  ...(i % 2 ? { carta: { codigo: `c${i}`, nombre: `Carta ${i + 1}` }, copias: 2, maestria: 0, sobran: 1 } : {}),
})) as Hueco[];

const visibles = () => [...document.querySelectorAll(".alb-cara:not([inert]) .alb-pagina > p")].map((p) => p.textContent);

const enviado = vi.fn();
let respuesta: () => Response;
beforeEach(() => {
  enviado.mockReset();
  respuesta = () => Response.json({ huecos, brillos: 45 });
  vi.stubGlobal("fetch", async (_url: string, init?: RequestInit) => {
    if (init?.method === "POST") {
      enviado(JSON.parse(String(init.body)));
      return respuesta();
    }
    return Response.json({ huecos, brillos: 45 });
  });
  HTMLDialogElement.prototype.showModal = vi.fn();
  HTMLDialogElement.prototype.close = vi.fn();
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

test("reciclar una repetida manda las copias que se ven; todas, solo tras confirmarlo", async () => {
  await abrir();
  fireEvent.click(screen.getByRole("button", { name: /Ver Carta 6,/ }));
  fireEvent.click(screen.getByRole("button", { name: "Reciclar una por 5 brillos" }));
  await waitFor(() => expect(enviado).toHaveBeenCalledWith({ reciclar: "v:5", copias: 2 }));
  fireEvent.click(screen.getByRole("button", { name: "Reciclar 20 repetidas" }));
  expect(enviado).toHaveBeenCalledTimes(1);
  // 19 comunes a 5 y una épica a 75.
  expect(screen.getByText(/Te dan 170 brillos/)).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Reciclar" }));
  await waitFor(() => expect(enviado).toHaveBeenLastCalledWith({ reciclar: "todas" }));
});

test("una carta que falta se fabrica desde su bolsillo si alcanzan los brillos", async () => {
  await abrir();
  // Épica: cuesta 400 y hay 45.
  fireEvent.click(screen.getByRole("button", { name: "Fabricar la carta 1, Épica" }));
  expect(screen.getByText(/juntar los 355 que faltan/)).toBeTruthy();
  fireEvent.click(screen.getByText("Volver al álbum"));

  respuesta = () => Response.json({ huecos, brillos: 15, carta: { codigo: "c4", nombre: "Luna Nueva" } });
  fireEvent.click(screen.getByRole("button", { name: "Fabricar la carta 5, Común" }));
  fireEvent.click(screen.getByText("Fabricar por 30 brillos"));
  expect(await screen.findByText("Luna Nueva", {}, { timeout: 3000 })).toBeTruthy();
  expect(enviado).toHaveBeenLastCalledWith({ fabricar: "v:4", copias: 0 });
});
