// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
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

  it("en sala solo ofrece volver al menú", () => {
    const salir = vi.fn();
    render(<FinalTcg ganador={1} turno={4} motivo={null} salir={salir}/>);
    expect(screen.queryByText("Revancha")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Volver al menú" }));
    expect(salir).toHaveBeenCalledOnce();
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
