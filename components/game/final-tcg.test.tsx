// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FinalTcg } from "./final-tcg";
import { partitura } from "./sonidos";

describe("cierre del directo", () => {
  const prototipo = HTMLDialogElement.prototype;
  const originales = Object.getOwnPropertyDescriptors(prototipo);

  beforeEach(() => {
    Object.defineProperty(prototipo, "showModal", { configurable: true, value() { this.open = true; } });
    Object.defineProperty(prototipo, "close", { configurable: true, value() { this.open = false; } });
  });

  afterEach(() => {
    cleanup();
    for (const metodo of ["showModal", "close"] as const) {
      if (originales[metodo]) {
        Object.defineProperty(prototipo, metodo, originales[metodo]);
      } else {
        Reflect.deleteProperty(prototipo, metodo);
      }
    }
  });

  it.each([[0, "victoria"], [1, "derrota"], [null, "empate"]] as const)("muestra el resultado con ganador %s y permite repetir", (ganador, nombre) => {
    const revancha = vi.fn();
    render(<FinalTcg ganador={ganador} turno={14} motivo="Fin de la partida" salir={vi.fn()} revancha={revancha}/>);
    expect(screen.getByRole("dialog", { name: nombre }).getAttribute("data-resultado")).toBe(nombre);
    expect(screen.getByText("Fin de la partida")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Revancha" }));
    expect(revancha).toHaveBeenCalledOnce();
  });

  it("tras ganarle a la IA ofrece el siguiente nivel", () => {
    const hacer = vi.fn();
    render(<FinalTcg ganador={0} turno={9} motivo={null} salir={vi.fn()} subir={{ texto: "Probar en Difícil", hacer }}/>);
    fireEvent.click(screen.getByRole("button", { name: "Probar en Difícil" }));
    expect(hacer).toHaveBeenCalledOnce();
  });

  it("en sala solo ofrece volver al menú", () => {
    const salir = vi.fn();
    render(<FinalTcg ganador={1} turno={4} motivo={null} salir={salir}/>);
    expect(screen.queryByText("Revancha")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Volver al menú" }));
    expect(salir).toHaveBeenCalledOnce();
  });

  it("las metas cumplidas se enseñan y llevan a los sobres, también al perder", () => {
    render(<FinalTcg ganador={1} turno={14} motivo={null} salir={vi.fn()} logros={[{ tipo: "sobre", texto: "Misiones de hoy completas" }]}/>);
    expect(screen.getByText("Misiones de hoy completas")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Abrir sobres" })).toBeTruthy();
  });

  it("subir de maestría se celebra, pero no ofrece abrir sobres", () => {
    render(<FinalTcg ganador={1} turno={14} motivo={null} salir={vi.fn()} logros={[{ tipo: "maestria", texto: "Luna, maestría 2" }]}/>);
    expect(screen.getByText("Luna, maestría 2")).toBeTruthy();
    expect(screen.queryByRole("link")).toBeNull();
  });

  it.each([
    ["dado", "Ganaste un sobre", "Abrir sobre"],
    ["invitado", /Con tu ficha/, "Entrar con mi ficha"],
    ["tope", /10 sobres/, null],
    ["corta", /demasiado pronto/, null],
    ["pendiente", /Guardando/, null],
  ] as const)("premio %s: lo explica y ofrece el paso siguiente", (premio, texto, enlace) => {
    const salir = vi.fn();
    render(<FinalTcg ganador={0} turno={14} motivo={null} salir={salir} premio={premio}/>);
    expect(screen.getByText(texto)).toBeTruthy();
    const enlaces = screen.queryAllByRole("link");
    expect(enlaces.map((l) => l.textContent)).toEqual(enlace ? [enlace] : []);
    // Irse por el enlace también suelta la sala: si no, al volver a /game saldría otra vez este cierre.
    enlaces.forEach((l) => fireEvent.click(l));
    expect(salir).toHaveBeenCalledTimes(enlaces.length);
  });

  it("al llegar al tope dice cuánto falta para el próximo sobre; si no se puede saber, queda la explicación", async () => {
    const pedir = vi.fn(async () => Response.json({ cupos: Array(10).fill(3_600_000) }));
    vi.stubGlobal("fetch", pedir);
    const { unmount } = render(<FinalTcg ganador={0} turno={14} motivo={null} salir={vi.fn()} premio="tope"/>);
    expect((await screen.findByRole("timer")).textContent).toMatch(/^(1:00:00|0:59:59)$/);
    expect(pedir).toHaveBeenCalledWith("/api/game/sobres", expect.objectContaining({ method: "GET" }));
    unmount();
    pedir.mockRejectedValue(new Error("sin red"));
    render(<FinalTcg ganador={0} turno={14} motivo={null} salir={vi.fn()} premio="tope"/>);
    await waitFor(() => expect(pedir).toHaveBeenCalledTimes(2));
    expect(screen.getByText(/10 sobres/)).toBeTruthy();
    expect(screen.queryByRole("timer")).toBeNull();
    vi.unstubAllGlobals();
  });

  it("sincroniza el cierre aunque el mismo lote traiga daños", () => {
    for (const ganador of [0, 1] as const) {
      expect(partitura([
        { tipo: "dano_jugador", jugador: ganador === 0 ? 1 : 0, n: 4 },
        { tipo: "fin", ganador, motivo: "" },
      ], 0)).toContainEqual({ tipo: ganador === 0 ? "victoria" : "derrota", demora: 0 });
    }
  });
});
