// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";

vi.mock("./mini-carta", () => ({ MiniCarta: () => null }));

import type { DefCarta } from "@/lib/tcg/tipos";

import { EventosTcg } from "./eventos-tcg";

const carta = (codigo: string, hasta: string) => ({ codigo, nombre: `Carta ${codigo}`, evento: { desde: "2026-12-20", hasta } }) as DefCarta;
afterEach(cleanup);

test("dice hasta cuándo se consiguen y cuántas tiene", () => {
  const { rerender } = render(<EventosTcg cartas={[carta("A", "2027-01-09")]} tengo={{}} />);
  expect(screen.getByText("Carta de evento, solo hasta el 9 de enero. Todavía no la tienes.")).toBeTruthy();
  rerender(<EventosTcg cartas={[carta("A", "2027-01-09"), carta("B", "2027-01-09")]} tengo={{ A: 1 }} />);
  expect(screen.getByText("Solo hasta el 9 de enero. Tienes 1 de 2.")).toBeTruthy();
  rerender(<EventosTcg cartas={[carta("A", "2027-01-09"), carta("B", "2027-02-01")]} tengo={{ A: 1, B: 2 }} />);
  expect(screen.getByText("La primera se va el 9 de enero. Tienes 2 de 2.")).toBeTruthy();
});
