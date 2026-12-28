// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";

import type { CartaDeBalance } from "@/lib/api";
import { CARTAS_DE_APOYO } from "@/lib/tcg/cartas";

import { BalanceTcg } from "./tcg-balance";

const carta = (clave: string, nombre: string | null, partidas: number, victorias: number, duenos = 3): CartaDeBalance => ({ clave, nombre, partidas, victorias, jugadores: 2, duenos, mazos: 1 });
const DISENO = CARTAS_DE_APOYO[0];
const cartas = [
  ...Array.from({ length: 30 }, (_, i) => carta(`v:${i + 10}`, `Normal ${i}`, 200, 100)),
  carta("v:1", "Rota", 400, 330),
  carta("v:2", "Floja", 400, 70),
  carta("v:3", "Suerte", 4, 4),
  carta("v:4", "Olvidada", 0, 0, 9),
  carta(`a:${DISENO.codigo}`, null, 0, 0, 2),
];

const urls: string[] = [];
function servir(datos: object) {
  vi.stubGlobal("fetch", async (url: string) => {
    urls.push(String(url));
    return Response.json({ duelos: 120, contraIa: 90, turnos: 28, jugadores: 14, cartas, ...datos });
  });
}
const filas = () => within(screen.getByRole("table")).getAllByRole("rowheader").map((c) => c.firstChild?.textContent);

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  urls.length = 0;
});

test("abre en las que ganan de más y separa las flojas, las olvidadas y el resto", async () => {
  servir({});
  render(<BalanceTcg token="t" />);
  await screen.findByText(/120 Duelos Aleatorios de 14 jugadores con cuenta, 75 % contra la IA/);
  expect(filas()).toEqual(["Rota"]);
  fireEvent.click(screen.getByRole("button", { name: /Ganan de menos 1/ }));
  expect(filas()).toEqual(["Floja"]);
  // La de diseño no trae nombre del servidor: lo pone el código del juego.
  fireEvent.click(screen.getByRole("button", { name: /Nadie las juega 2/ }));
  expect(filas()).toEqual(["Olvidada", DISENO.nombre]);
});

test("la lista larga va por partes, se busca por nombre y cambia de fechas", async () => {
  servir({});
  render(<BalanceTcg token="t" />);
  fireEvent.click(await screen.findByRole("button", { name: /Todas 35/ }));
  expect(filas()).toHaveLength(25);
  fireEvent.click(screen.getByRole("button", { name: "Ver 10 más de 10" }));
  expect(filas()).toHaveLength(35);
  fireEvent.change(screen.getByLabelText("Buscar carta"), { target: { value: "suer" } });
  expect(filas()).toEqual(["Suerte"]);
  expect(document.querySelector('[data-estado="pocas"]')).not.toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Desde siempre" }));
  await vi.waitFor(() => expect(urls.at(-1)).toMatch(/balance\?dias=0$/));
});

test("sin duelos lo dice, sin dividir por cero", async () => {
  servir({ duelos: 0, contraIa: 0, turnos: null, jugadores: 0, cartas: [] });
  render(<BalanceTcg token="t" />);
  expect(await screen.findByText(/Todavía no hay Duelos Aleatorios/)).toBeTruthy();
  expect(screen.getByText("Ninguna, por ahora.")).toBeTruthy();
});
