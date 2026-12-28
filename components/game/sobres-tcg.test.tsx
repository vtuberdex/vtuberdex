// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/** Pantalla de sobres: qué se pide al servidor y qué ve quien abre; el sorteo está en `lib/tcg/coleccion.test.ts`. */
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

import type { SobreCerrado } from "@/app/game/_servidor/tienda";
import { CARTAS_DE_APOYO } from "@/lib/tcg/cartas";

vi.mock("./mini-carta", () => ({ MiniCarta: () => null, Dorso: () => null }));

import { SobresTcg } from "./sobres-tcg";

let sobres: SobreCerrado[];
const sobre = (id: string, clase: SobreCerrado["clase"] = "estandar"): SobreCerrado => ({ id, clase });
let conCuenta: boolean;
let falla: boolean;
const pedidos: string[] = [];
const salen = CARTAS_DE_APOYO.slice(0, 5).map((carta, i) => ({ carta, copias: i === 0 ? 1 : 2, nueva: i === 0 }));

beforeEach(() => {
  sobres = [sobre("uno"), sobre("dos")];
  conCuenta = true;
  falla = false;
  pedidos.length = 0;
  // Sin animaciones: se prueba el recorrido, no la coreografía.
  vi.stubGlobal("matchMedia", (q: string) => ({ matches: q.includes("reduce"), addEventListener() {}, removeEventListener() {} }));
  vi.stubGlobal("fetch", async (_ruta: string, init: RequestInit) => {
    if (init.method === "GET") {
      return Response.json(conCuenta ? { cuenta: { nombre: "Luna", slug: "luna" }, mazos: [], coleccion: { vtubers: {}, apoyo: {} }, sobres } : { cuenta: null, mazos: [] });
    }
    const { id, codigo } = JSON.parse(String(init.body));
    if (codigo) {
      pedidos.push(codigo);
      if (codigo === "MALO") {
        return Response.json({ detail: "Ese código ya cerró." }, { status: 409 });
      }
      sobres = [...sobres, sobre("regalo")];
      return Response.json({ regalo: { nombre: "Nio Nilak", sobres: 1, carta: null }, sobres });
    }
    pedidos.push(id);
    if (falla) {
      return Response.json({ detail: "No se pudo abrir." }, { status: 503 });
    }
    sobres = sobres.filter((s) => s.id !== id);
    return Response.json({ cartas: salen, sobres });
  });
});
afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.unstubAllGlobals();
});

const abrir = async () => fireEvent.click(await screen.findByRole("button", { name: "Abrir sobre" }));

test("abre el sobre más antiguo, se descubren las 5 cartas y se puede abrir el siguiente", async () => {
  render(<SobresTcg />);
  await abrir();
  const tapadas = await screen.findAllByRole("button", { name: /^Descubrir la carta/ });
  expect(tapadas).toHaveLength(5);
  expect(screen.queryByText("Nueva")).toBeNull();
  fireEvent.click(tapadas[0]);
  expect(await screen.findByRole("button", { name: new RegExp(`Ver ${salen[0].carta.nombre}`) })).toBeTruthy();
  expect(screen.getByText("Nueva")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Descubrir todas" }));
  await waitFor(() => expect(screen.getAllByText("Tienes 2")).toHaveLength(4));
  fireEvent.click(screen.getByRole("button", { name: "Abrir otro sobre" }));
  await abrir();
  await screen.findAllByRole("button", { name: /^Descubrir la carta/ });
  expect(pedidos).toEqual(["uno", "dos"]);
});

const pasar = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

test("con animaciones, dos toques seguidos no repiten el descubrimiento y la Legendaria devuelve la mesa", async () => {
  vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
  const legendaria = { ...salen[4], carta: { ...salen[4].carta, rareza: "legendaria" as const } };
  salen.splice(4, 1, legendaria);
  vi.useFakeTimers({ shouldAdvanceTime: true });
  try {
    const { container } = render(<SobresTcg />);
    await abrir();
    await pasar(5000);
    const ultima = await screen.findByRole("button", { name: "Descubrir la carta 5" });
    fireEvent.click(ultima);
    fireEvent.click(ultima);
    await pasar(500);
    expect(container.querySelector("main")?.dataset.estelar).toBe("true");
    await pasar(5500);
    expect(container.querySelector("main")?.dataset.estelar).toBe("false");
    expect(screen.getByRole("button", { name: new RegExp(`Ver ${legendaria.carta.nombre} .Legendaria`) })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Descubrir todas" }));
    await pasar(5000);
    expect(screen.getByRole("button", { name: "Abrir otro sobre" })).toBeTruthy();
  } finally {
    vi.useRealTimers();
  }
});

test("si falla, el sobre sigue cerrado y se puede reintentar", async () => {
  falla = true;
  render(<SobresTcg />);
  await abrir();
  expect((await screen.findByRole("alert")).textContent).toBe("No se pudo abrir.");
  falla = false;
  await abrir();
  await screen.findAllByRole("button", { name: /^Descubrir la carta/ });
  expect(pedidos).toEqual(["uno", "uno"]);
});

test("sin sobres dice cómo ganarlos, y a un invitado le ofrece entrar", async () => {
  sobres = [];
  render(<SobresTcg />);
  expect(await screen.findByRole("link", { name: "Buscar un Duelo Aleatorio" })).toBeTruthy();
  cleanup();
  conCuenta = false;
  render(<SobresTcg />);
  expect(await screen.findByRole("link", { name: "Entrar con mi ficha" })).toBeTruthy();
});

test("un código del enlace llega escrito, avisa si no vale y, si vale, deja el sobre listo para abrir", async () => {
  sobres = [];
  window.history.replaceState(null, "", "/game/sobres?codigo=MALO");
  render(<SobresTcg />);
  const campo = await screen.findByLabelText("Escribe tu código");
  expect(campo).toHaveProperty("value", "MALO");
  fireEvent.click(screen.getByRole("button", { name: "Canjear" }));
  expect(await screen.findByText("Ese código ya cerró.")).toBeTruthy();
  fireEvent.change(campo, { target: { value: "nio-7kq4x" } });
  fireEvent.click(screen.getByRole("button", { name: "Canjear" }));
  expect(await screen.findByRole("heading", { name: "Nio Nilak te regala un sobre" })).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Abrir el sobre" }));
  expect(await screen.findByRole("button", { name: "Abrir sobre" })).toBeTruthy();
  expect(window.location.search).toBe("");
  expect(localStorage.getItem("vtd-tcg-codigo")).toBeNull();
  expect(pedidos).toEqual(["MALO", "nio-7kq4x"]);
});

test("sin haber entrado, el código se recuerda para después de entrar", async () => {
  conCuenta = false;
  window.history.replaceState(null, "", "/game/sobres?codigo=NIO-7KQ4X");
  render(<SobresTcg />);
  expect(await screen.findByRole("heading", { name: "Entra para canjear tu código" })).toBeTruthy();
  cleanup();
  conCuenta = true;
  window.history.replaceState(null, "", "/game/sobres");
  render(<SobresTcg />);
  expect(await screen.findByLabelText("Escribe tu código")).toHaveProperty("value", "NIO-7KQ4X");
});
