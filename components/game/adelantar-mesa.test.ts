import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { adelantarMesa } from "./adelantar-mesa";

describe("adelantarMesa", () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("baja la mesa 3D mientras se mira el menú", () => {
    const bajar = vi.fn(async () => undefined);
    adelantarMesa(bajar);
    expect(bajar).not.toHaveBeenCalled();
    vi.runAllTimers();
    expect(bajar).toHaveBeenCalledTimes(1);
  });

  it("no la baja si se sale del menú antes", () => {
    const bajar = vi.fn(async () => undefined);
    adelantarMesa(bajar)();
    vi.runAllTimers();
    expect(bajar).not.toHaveBeenCalled();
  });

  it("no gasta datos si el navegador pide ahorrar", () => {
    vi.stubGlobal("navigator", { connection: { saveData: true } });
    const bajar = vi.fn(async () => undefined);
    adelantarMesa(bajar);
    vi.runAllTimers();
    expect(bajar).not.toHaveBeenCalled();
  });

  it("un fallo de red al adelantar no rompe nada: se vuelve a pedir al empezar la partida", async () => {
    const bajar = vi.fn(() => Promise.reject(new Error("sin red")));
    adelantarMesa(bajar);
    await vi.runAllTimersAsync();
    expect(bajar).toHaveBeenCalled();
  });
});
