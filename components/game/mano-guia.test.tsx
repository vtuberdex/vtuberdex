// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

import { caminoDe, ManoGuia } from "./mano-guia";

const mesa = {
  proyectar: (uid: string) => ({ a: { x: 100, y: 700 }, r: { x: 300, y: 200 } })[uid] ?? null,
  proyectarLado: (j: 0 | 1) => (j ? { x: 200, y: 50 } : { x: 200, y: 450 }),
};

beforeEach(() => void vi.useFakeTimers());
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

test("el camino va de la carta a tu mesa, a un VTuber rival o al fondo de su lado", () => {
  expect(caminoDe(mesa, { carta: "a" })).toMatch(/^M100 700Q.* 200 450$/);
  expect(caminoDe(mesa, { carta: "a", hasta: "r" })).toMatch(/300 200$/);
  expect(caminoDe(mesa, { carta: "a", hasta: null })).toMatch(/200 50$/);
  expect(caminoDe(mesa, { carta: "otra" })).toBeNull();
});

test("se aparta mientras el jugador arrastra y vuelve al soltar", () => {
  render(<ManoGuia mesa={{ current: mesa }} carta="a" />);
  const guia = () => document.querySelector(".guia");
  expect(guia()).toBeNull();
  act(() => vi.advanceTimersByTime(700));
  expect(guia()).not.toBeNull();
  fireEvent.pointerDown(window);
  expect(guia()).toBeNull();
  fireEvent.pointerUp(window);
  expect(guia()).not.toBeNull();
});
