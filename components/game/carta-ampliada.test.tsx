// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { cartaDeFicha, type FichaTcg } from "@/lib/tcg/cartas";
import { diaDe, fechaLarga, sumarDias } from "@/shared/tcg-dias.mjs";

import { CartaAmpliada } from "./carta-ampliada";
import { descargarCartaPng, nombreDeArchivo } from "./exportar-carta";

vi.mock("./exportar-carta", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./exportar-carta")>()),
  descargarCartaPng: vi.fn(() => Promise.resolve()),
}));

const ficha: FichaTcg = { slug: "luka", nombre: "Luka Lightwing", dex: 16, color: null, imagen: null, facciones: [], stats: null, powerScore: null, premium: null, habilidades: [] };

afterEach(() => vi.clearAllMocks());

describe("carta ampliada (selección fuera de partida)", () => {
  it("muestra la carta en grande con su texto, sus acciones y la descarga", async () => {
    const def = cartaDeFicha(ficha);
    const anadir = vi.fn();
    const cerrar = vi.fn();
    render(<CartaAmpliada def={def} cerrar={cerrar} acciones={[{ etiqueta: "Añadir al mazo", principal: true, alHacer: anadir }]} nota="En tu mazo: 0 de 3" />);

    expect(screen.getByRole("dialog", { name: "Luka Lightwing" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Luka Lightwing" })).toBeTruthy();
    expect(screen.getByText("En tu mazo: 0 de 3")).toBeTruthy();
    // El foco cae en la acción principal: se añade con Enter sin buscar el botón.
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Añadir al mazo" }));

    fireEvent.click(screen.getByRole("button", { name: "Añadir al mazo" }));
    expect(anadir).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole("button", { name: "Descargar PNG" }));
    expect(descargarCartaPng).toHaveBeenCalledWith(def);
    await waitFor(() => expect(screen.getByRole("button", { name: "Descargar PNG" })).toBeTruthy());
    expect(cerrar).not.toHaveBeenCalled();
  });

  it("una de evento dice sus fechas, en pasado cuando terminó", () => {
    const hoy = diaDe(Date.now());
    const evento = (desde: number, hasta: number) => ({ desde: sumarDias(hoy, desde), hasta: sumarDias(hoy, hasta) });
    const ver = (e: { desde: string; hasta: string }) => <CartaAmpliada def={{ ...cartaDeFicha(ficha), evento: e }} cerrar={() => undefined} />;
    const { rerender } = render(ver(evento(-3, 0)));
    expect(screen.getByText(/Carta de evento/).textContent).toBe(`Carta de evento: se consigue del ${fechaLarga(sumarDias(hoy, -3))} al ${fechaLarga(hoy)}`);
    rerender(ver(evento(-3, -1)));
    expect(screen.getByText(/Carta de evento: se consiguió del/)).toBeTruthy();
    rerender(ver(evento(300, 310)));
    expect(screen.getByText(/Carta de evento: se consigue del/)).toBeTruthy();
  });

  it("se cierra con Escape, con «Cerrar» y tocando fuera, pero no al tocar la carta", () => {
    const cerrar = vi.fn();
    render(<CartaAmpliada def={cartaDeFicha(ficha)} cerrar={cerrar} />);
    fireEvent.click(screen.getByRole("img"));
    expect(cerrar).not.toHaveBeenCalled();
    fireEvent.keyDown(window, { key: "Escape" });
    fireEvent.click(screen.getByRole("button", { name: "Cerrar" }));
    fireEvent.click(screen.getByRole("dialog"));
    expect(cerrar).toHaveBeenCalledTimes(3);
  });

  it("avisa si la descarga falla", async () => {
    vi.mocked(descargarCartaPng).mockRejectedValueOnce(new Error("Una imagen de la carta no deja exportarla."));
    render(<CartaAmpliada def={cartaDeFicha(ficha)} cerrar={() => undefined} />);
    fireEvent.click(screen.getByRole("button", { name: "Descargar PNG" }));
    expect(await screen.findByRole("alert")).toHaveProperty("textContent", "Una imagen de la carta no deja exportarla.");
  });
});

describe("nombre del PNG", () => {
  it("sin tildes, espacios ni símbolos", () => {
    expect(nombreDeArchivo({ codigo: "VTD-016", nombre: "Luka Lightwing" })).toBe("vtuberdex-vtd-016-luka-lightwing.png");
    expect(nombreDeArchivo({ codigo: "SUP-03", nombre: "¡Canje Épico! ★" })).toBe("vtuberdex-sup-03-canje-epico.png");
  });
});
