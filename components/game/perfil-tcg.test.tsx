// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

vi.mock("./mini-carta", () => ({ MiniCarta: () => null, Dorso: () => null, FondoDeTablero: () => null }));

import { PerfilTcg } from "./perfil-tcg";

let respuesta: Response;
const pedido = vi.fn();
beforeEach(() => {
  pedido.mockReset();
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    pedido(url, ...(init?.body ? [JSON.parse(String(init.body))] : []));
    return respuesta;
  });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const carta = { codigo: "luna", nombre: "Luna" };
const perfil = {
  victorias: 2,
  derrotas: 1,
  empates: 0,
  rachas: { actual: 2, mejor: 2 },
  temporada: { temporada: "2026-12", fans: 120, puesto: 4 },
  titulo: null,
  marcos: [],
  marco: null,
  logros: [
    { id: "clip", titulo: "Primer clip", texto: "Gana un duelo", meta: 1, hecho: 1, desde: 5 },
    { id: "habitual", titulo: "De la casa", texto: "Gana 25 duelos", meta: 25, hecho: 9, desde: null, sobre: true },
  ],
  medallas: [{ temporada: "2026-11", puesto: 1 }],
  ultimas: ["derrota", "victoria", "victoria"],
  cartas: [{ carta, partidas: 10, victorias: 6, puntos: 16, nivel: 2, siguiente: 40 }],
  propias: [{ carta, jugadores: 1, sobres: 4, mazos: 0, partidas: 3, victorias: 1 }],
};

test("enseña la marca, la carta propia con los demás y la maestría", async () => {
  respuesta = Response.json({ nombre: "Luna", slug: "luna", propio: true, perfil });
  render(<PerfilTcg />);
  expect(await screen.findByRole("heading", { name: "Luna" })).toBeTruthy();
  expect(screen.getByRole("link", { name: "Indie 4.º en diciembre, 120 fans" })).toBeTruthy();
  expect(screen.getByText("1.º de noviembre de 2026")).toBeTruthy();
  expect(screen.getByText(/victorias en 3 duelos/)).toBeTruthy();
  expect(screen.getByRole("list", { name: /Últimos 3 duelos/ }).children).toHaveLength(3);
  expect(screen.getByText(/jugador más la tiene/)).toBeTruthy();
  expect(screen.getByRole("img", { name: "Maestría 2 de 5" })).toBeTruthy();
  expect(screen.getByText("24 puntos para otra")).toBeTruthy();
});

test("tocar un logro conseguido pone su título; los que faltan solo enseñan cuánto llevan", async () => {
  respuesta = Response.json({ nombre: "Luna", slug: "luna", propio: true, perfil });
  render(<PerfilTcg />);
  const insignia = await screen.findByRole("button", { name: /Primer clip/ });
  expect(screen.queryByRole("button", { name: /De la casa/ })).toBeNull();
  expect(screen.getByText("9 de 25")).toBeTruthy();
  respuesta = Response.json({ titulo: "clip" });
  fireEvent.click(insignia);
  expect(insignia.getAttribute("aria-pressed")).toBe("true");
  expect(pedido).toHaveBeenLastCalledWith("/api/game/perfil", { titulo: "clip" });
  expect(screen.getAllByText("Primer clip")).toHaveLength(2);
});

test("lo comprado en la tienda se pone y se quita desde el perfil", async () => {
  const tienda = { cosmeticos: ["marco:luna", "tablero:luna", "titulo:luna"], reverso: null, tablero: null };
  respuesta = Response.json({ nombre: "Luna", slug: "luna", propio: true, perfil: { ...perfil, marco: "marco:luna", tienda } });
  render(<PerfilTcg />);
  const boton = await screen.findByRole("button", { name: "Tablero Luna llena" });
  expect(screen.getByRole("button", { name: "Marco Luna llena" }).getAttribute("aria-pressed")).toBe("true");
  respuesta = Response.json({});
  fireEvent.click(boton);
  expect(pedido).toHaveBeenLastCalledWith("/api/game/perfil", { tablero: "tablero:luna" });
  expect(boton.getAttribute("aria-pressed")).toBe("true");
  fireEvent.click(boton);
  expect(pedido).toHaveBeenLastCalledWith("/api/game/perfil", { tablero: null });
  fireEvent.click(screen.getByRole("button", { name: /Luz de medianoche/ }));
  expect(screen.getAllByText("Luz de medianoche")).toHaveLength(2);
  // El marco sigue puesto: cada cosa va por su lado.
  expect(document.querySelector(".prf-foco [data-marco=luna]")).toBeTruthy();
});

test("en el de otro se ve lo que lleva puesto, no lo que compró", async () => {
  respuesta = Response.json({ nombre: "Mar", slug: "mar", propio: false, perfil: { ...perfil, titulo: "titulo:cerezo", marco: "marco:cerezo" } });
  render(<PerfilTcg slug="mar" />);
  expect(await screen.findByText("Flor de madrugada")).toBeTruthy();
  expect(document.querySelector(".prf-foco [data-marco=cerezo]")).toBeTruthy();
  expect(screen.queryByRole("heading", { name: "De la tienda" })).toBeNull();
});

test("el de otro se pide por su slug; sin sesión invita a entrar", async () => {
  respuesta = Response.json({ detail: "Tu sesión terminó." }, { status: 401 });
  render(<PerfilTcg slug="mar" />);
  expect(await screen.findByRole("link", { name: "Entrar con mi ficha" })).toBeTruthy();
  expect(pedido).toHaveBeenCalledWith("/api/game/perfil?de=mar");
});

test("quien no ha jugado ve qué va a encontrar aquí", async () => {
  respuesta = Response.json({
    nombre: "Mar",
    slug: "mar",
    propio: true,
    perfil: { ...perfil, victorias: 0, derrotas: 0, ultimas: [], cartas: [], propias: [{ ...perfil.propias[0], jugadores: 0 }] },
  });
  render(<PerfilTcg />);
  expect(await screen.findByText(/Aún no termina ningún Duelo Aleatorio/)).toBeTruthy();
  expect(screen.getByText(/Todavía no la tiene nadie más/)).toBeTruthy();
});
