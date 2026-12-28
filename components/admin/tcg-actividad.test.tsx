// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";

import { sumarDias } from "@/shared/tcg-dias.mjs";

import { ActividadTcg } from "./tcg-actividad";

const HOY = "2026-12-24";
const DATOS = {
  hoy: HOY,
  dias: Array.from({ length: 30 }, (_, i) => ({ dia: sumarDias(HOY, i - 29), jugadores: i, nuevos: i === 29 ? 4 : 0, duelos: 2 * i, abiertos: i })),
  cuentas: 80,
  jugaron: 60,
  porAbrir: 1234,
  semana: { jugadores: 41, antes: 30 },
  vuelven: { de: 40, n: 26 },
  cohortes: [
    { lunes: "2026-12-14", entraron: 10, semanas: [4] },
    { lunes: "2026-12-07", entraron: 20, semanas: [10, 5] },
  ],
  jugadores: [{ nombre: "Nio", dias: 12, duelos: 40, ultimo: HOY }],
};
const servir = (datos: object) => vi.stubGlobal("fetch", async () => Response.json({ ...DATOS, ...datos }));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

test("dice cuánta gente juega, cuánta vuelve y lo que pasó el día señalado", async () => {
  servir({});
  render(<ActividadTcg token="t" />);
  expect(await screen.findByText("11 más que los 7 anteriores")).toBeTruthy();
  expect(screen.getByText("65 %")).toBeTruthy();
  expect(screen.getByText("26 de 40 jugadores")).toBeTruthy();
  const grafico = screen.getByRole("group", { name: /^Jugadores por día/ });
  fireEvent.keyDown(grafico, { key: "ArrowRight" });
  const figura = within(grafico.closest("figure") as HTMLElement);
  expect(figura.getByText(/24 dic/).textContent).toBe("24 dic. Ya habían jugado: 25. Nuevos: 4. Duelos: 58");
  expect(screen.getAllByText("50 %")).toHaveLength(1);
});

test("antes del primer duelo lo dice en vez de dibujar ceros", async () => {
  servir({ jugaron: 0, cuentas: 3 });
  render(<ActividadTcg token="t" />);
  expect(await screen.findByText("Entraron 3 VTubers, pero nadie terminó un duelo todavía.")).toBeTruthy();
});
