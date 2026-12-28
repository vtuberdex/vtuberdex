// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, test } from "vitest";

import type { Progreso } from "@/lib/tcg/misiones";

import { MetasTcg } from "./metas-tcg";

afterEach(cleanup);

const progreso = (p: Partial<Progreso> = {}): Progreso => ({
  primeraVictoria: false,
  misiones: [
    { id: "duelos", texto: "Juega 2 duelos", meta: 2, hecho: 1 },
    { id: "cartas", texto: "Juega 30 cartas", meta: 30, hecho: 30 },
    { id: "dano", texto: "Quita 25 PV a tus rivales", meta: 25, hecho: 0 },
  ],
  racha: { dias: 3, hoy: true },
  evento: { id: "raid", nombre: "Semana de raid", texto: "Quita 180 PV a tus rivales", meta: 180, hecho: 90, sobres: 2, diasRestantes: 4 },
  ...p,
});

test("enseña el avance de cada misión y del evento, y qué da cada uno", () => {
  render(<MetasTcg progreso={progreso()} />);
  const barra = (name: string) => screen.getByRole("progressbar", { name }).getAttribute("aria-valuenow");
  expect(["Juega 2 duelos", "Juega 30 cartas", "Quita 180 PV a tus rivales"].map(barra)).toEqual(["1", "30", "90"]);
  expect(screen.getByText("Hecha")).toBeTruthy();
  expect(screen.getAllByText("1 sobre")).toHaveLength(2);
  expect(screen.getByText("2 sobres")).toBeTruthy();
  expect(screen.getByText("Quedan 4 días")).toBeTruthy();
});

test.each([
  [0, false, 0, "Juega un duelo para empezar"],
  [3, false, 3, "Juega hoy para no perderla"],
  [7, true, 7, "Vuelve mañana para seguir"],
  [8, true, 1, "Vuelve mañana para seguir"],
])("racha de %i días: %i de 7 para el sobre", (dias, hoy, vuelta, texto) => {
  render(<MetasTcg progreso={progreso({ racha: { dias, hoy } })} />);
  expect(screen.getByRole("list", { name: `Racha: ${vuelta} de 7 días para un sobre` })).toBeTruthy();
  expect(screen.getByText(texto)).toBeTruthy();
});
