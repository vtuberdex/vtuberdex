// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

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
let inicial: Hueco[];
beforeEach(() => {
  enviado.mockReset();
  inicial = huecos;
  respuesta = () => Response.json({ huecos, brillos: 45 });
  vi.stubGlobal("fetch", async (_url: string, init?: RequestInit) => {
    if (init?.method === "POST") {
      enviado(JSON.parse(String(init.body)));
      return respuesta();
    }
    return Response.json({ huecos: inicial, brillos: 45 });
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

describe("copias extra", () => {
  const con = (cambios: object) => huecos.map((h) => (h.clave === "v:5" ? { ...h, copias: 4, sobran: 3, extra: true, ...cambios } : h)) as Hueco[];
  const carta = (extra = {}) => ({ codigo: "c5", nombre: "Carta 6", ...extra });

  test("mejora la carta y después cambia las que sobren por lunares, que llevan a la tienda al llegar a cien", async () => {
    inicial = con({ copias: 5 });
    await abrir();
    // La que se puede mejorar no entra en «Reciclar repetidas»: quedan 19 de las 20.
    expect(screen.getByRole("button", { name: "Reciclar 19 repetidas" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Con copia extra" }));
    fireEvent.click(screen.getByRole("button", { name: "Ver Carta 6, 5 copias, se puede mejorar" }));
    expect(screen.getByText("Tienes 5 copias y en un mazo caben 3.")).toBeTruthy();

    respuesta = () => Response.json({ huecos: con({ carta: carta({ mejorada: true }) }), brillos: 45 });
    fireEvent.click(screen.getByRole("button", { name: "Mejorarla con la copia extra" }));
    await waitFor(() => expect(enviado).toHaveBeenLastCalledWith({ mejorar: "v:5", copias: 5 }));
    expect(await screen.findByText("Tienes 4 copias y en un mazo caben 3.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Mejorarla con la copia extra" })).toBeNull();

    respuesta = () => Response.json({ huecos: con({ carta: carta({ mejorada: true }), copias: 3, sobran: 2, extra: undefined }), brillos: 45, lunares: 101 });
    fireEvent.click(screen.getByRole("button", { name: "Cambiar una por 2 fragmentos lunares" }));
    await waitFor(() => expect(enviado).toHaveBeenLastCalledWith({ cambiar: "v:5", copias: 4 }));
    expect((await screen.findByText("Canjéalos por un sobre")).getAttribute("href")).toBe("/game/tienda");
    expect(screen.queryByRole("button", { name: /Cambiar una por/ })).toBeNull();
    expect(screen.getByText("No tienes copia extra de ninguna de estas. Son las que ya no caben en un mazo.")).toBeTruthy();
  });

  test("al gastar la única extra de la última página se vuelve a la anterior", async () => {
    // 19 con extra: dos páginas y una carta sola en el segundo pliego.
    const extras = (n: number) => Array.from({ length: n }, (_, i) => ({ clave: `v:${i}`, numero: i + 1, rareza: "normal", carta: { codigo: `c${i}`, nombre: `Carta ${i + 1}` }, copias: 4, sobran: 3, extra: true })) as Hueco[];
    inicial = extras(19);
    render(<AlbumTcg />);
    fireEvent.click(await screen.findByRole("button", { name: "Con copia extra" }));
    await waitFor(() => expect(visibles().sort()).toEqual(["Página 1 completa", "Página 2 completa"]), { timeout: 2000 });
    fireEvent.click(screen.getByRole("button", { name: "Página siguiente" }));
    fireEvent.click(screen.getByRole("button", { name: /Ver Carta 19,/ }));
    respuesta = () => Response.json({ huecos: extras(18), brillos: 45, lunares: 2 });
    fireEvent.click(screen.getByRole("button", { name: "Cambiar una por 2 fragmentos lunares" }));
    await waitFor(() => expect(visibles().sort()).toEqual(["Página 1 completa", "Página 2 completa"]));
  });

  test("lo que dio una carta no se anuncia en otra que se abrió mientras tanto", async () => {
    inicial = con({});
    await abrir();
    let responder = (_: Response) => undefined as void;
    const espera = new Promise<Response>((r) => (responder = r));
    respuesta = () => espera as unknown as Response;
    fireEvent.click(screen.getByRole("button", { name: /Ver Carta 6,/ }));
    fireEvent.click(screen.getByRole("button", { name: "Cambiar una por 2 fragmentos lunares" }));
    fireEvent.click(screen.getByRole("button", { name: /Ver Carta 8,/ }));
    responder(Response.json({ huecos: con({ copias: 3, sobran: 2, extra: undefined }), brillos: 45, lunares: 2 }));
    await waitFor(() => expect(screen.queryByRole("button", { name: "Con copia extra" })).toBeNull());
    expect(screen.getByText("Tienes 2 copias")).toBeTruthy();
    expect(screen.queryByText(/Te llevas/)).toBeNull();
  });

  test("sin ninguna no hay filtro, y con las justas dice que falta una", async () => {
    inicial = con({ copias: 3, sobran: 2, extra: undefined });
    await abrir();
    expect(screen.queryByRole("button", { name: "Con copia extra" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Ver Carta 6, 3 copias" }));
    expect(screen.getByText("Tienes 3 copias. Con una más puedes mejorarla.")).toBeTruthy();
    // Fabricar una común cuesta 30 y hay 45.
    expect(screen.getByRole("button", { name: "Fabricar la que falta para mejorarla por 30 brillos" })).toBeTruthy();
  });

  test("si ya no se puede conseguir otra no promete que se pueda mejorar", async () => {
    inicial = con({ copias: 3, sobran: 2, extra: undefined, falta: "Su evento ya terminó." });
    await abrir();
    fireEvent.click(screen.getByRole("button", { name: "Ver Carta 6, 3 copias" }));
    expect(screen.getByText("Tienes 3 copias")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Fabricar la que falta/ })).toBeNull();
  });

  test("una carta de evento que falta dice hasta cuándo se consigue", async () => {
    inicial = [{ clave: "a:CNJ-9", numero: null, rareza: "normal", hasta: "2027-01-09" }, ...huecos.slice(1)];
    await abrir();
    fireEvent.click(screen.getByRole("button", { name: "De evento" }));
    expect(document.querySelectorAll(".alb-hueco")).toHaveLength(1);
    fireEvent.click(screen.getByRole("button", { name: "Fabricar una carta de evento, Común, hasta el 9 de enero" }));
    expect(screen.getByRole("heading", { name: "Carta de evento común", hidden: true })).toBeTruthy();
    expect(screen.getByText("Solo se consigue hasta el 9 de enero, aquí o en los sobres.")).toBeTruthy();
  });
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
