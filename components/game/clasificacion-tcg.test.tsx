// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";

vi.mock("./mini-carta", () => ({ MiniCarta: () => null, Dorso: () => null }));

import type { Clasificacion, FilaDeTabla } from "@/app/game/_servidor/temporadas";

import { ClasificacionTcg } from "./clasificacion-tcg";

const fila = (puesto: number, fans: number, yo?: true): FilaDeTabla => ({ puesto, nombre: `Jugador ${puesto}`, slug: `jugador-${puesto}`, fans, victorias: 1, yo });

async function abrir(datos: Partial<Clasificacion>) {
  vi.stubGlobal("fetch", async () => Response.json({ temporada: "2026-12", diasRestantes: 8, tabla: [], yo: null, jugadores: 0, anterior: null, ...datos }));
  render(<ClasificacionTcg />);
  await screen.findByRole("heading", { name: "Temporada de diciembre" });
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

test("los tres primeros van al podio y el resto a la tabla, con mi fila al final si no quepo", async () => {
  const yo = fila(77, 410, true);
  await abrir({ tabla: [1, 2, 3, 4, 5].map((p) => fila(p, 1100 - p * 10)), yo, jugadores: 80 });
  expect(document.querySelectorAll(".cla-podio > li")).toHaveLength(3);
  const filas = within(screen.getByRole("table")).getAllByRole("rowheader").map((c) => c.textContent);
  expect(filas).toEqual(["Jugador 4", "Jugador 5", "Jugador 77"]);
  expect(screen.getByText(/Vas 77\.º con 410 fans/)).toBeTruthy();
  expect(screen.getByText(/Faltan 590 fans para Partner\. Si el mes cierra así, te llevas 2 sobres\./)).toBeTruthy();
  expect(screen.getByRole("progressbar").getAttribute("aria-valuenow")).toBe("2");
});

test("quien ya sale en la tabla no se repite, y en la división más alta no falta nada", async () => {
  const yo = fila(4, 2500, true);
  await abrir({ tabla: [fila(1, 2900), fila(2, 2800), fila(3, 2700), yo], yo, jugadores: 4 });
  expect(within(screen.getByRole("table")).getAllByRole("rowheader")).toHaveLength(1);
  expect(screen.getByText(/Es la división más alta\. Si el mes cierra así, te llevas 5 sobres\./)).toBeTruthy();
});

test("el marco puede ser de una facción o de la tienda, en el podio y en la tabla", async () => {
  const tabla = [1, 2, 3, 4].map((p) => ({ ...fila(p, 100 - p), marco: p % 2 ? "marco:eclipse" : { slug: "terran", nombre: "Terran", icono: null } }));
  await abrir({ tabla, jugadores: 4 });
  expect(document.querySelectorAll(".cla-podio [data-marco=eclipse]")).toHaveLength(2);
  expect(screen.getByTitle("Marco de Terran")).toBeTruthy();
  expect(within(screen.getByRole("table")).getByText("T").closest(".mar-emblema")).toBeTruthy();
});

test("un invitado ve el mes vacío y las reglas, sin puesto propio", async () => {
  await abrir({});
  expect(screen.getByText(/Nadie ha jugado todavía este mes/)).toBeTruthy();
  expect(screen.queryByLabelText("Tu temporada")).toBeNull();
  expect(screen.getByRole("heading", { name: "Al cerrar el mes" })).toBeTruthy();
});
