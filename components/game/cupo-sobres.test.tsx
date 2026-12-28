// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
import { act, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

import { recibirCupos } from "@/lib/tcg/cupo-sobres";

import { CupoSobres } from "./cupo-sobres";

const H = 3_600_000;
const texto = () => document.querySelector(".cupo")!.textContent;
beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

test("cuenta hacia atrás y suma el cupo cuando vuelve, sin recargar", () => {
  render(<CupoSobres {...recibirCupos([...Array<number>(8).fill(2000), 4 * H, 4 * H])} />);
  expect(texto()).toBe("Ya ganaste los 10 sobres de duelosEl próximo en 0:00:02 · los 10 en 4:00:00");
  act(() => vi.advanceTimersByTime(1000));
  expect(texto()).toContain("El próximo en 0:00:01");
  act(() => vi.advanceTimersByTime(1000));
  expect(texto()).toBe("Puedes ganar 8 de 10 sobres en duelosUno más en 3:59:58");
  act(() => vi.advanceTimersByTime(4 * H));
  expect(texto()).toBe("Puedes ganar 10 de 10 sobres en duelos");
  expect(vi.getTimerCount()).toBe(0);
});

test("con todos disponibles no hay cuenta regresiva", () => {
  render(<CupoSobres {...recibirCupos([])} />);
  expect(screen.queryByRole("timer")).toBeNull();
  expect(document.querySelectorAll("[data-libre=true]")).toHaveLength(10);
});
