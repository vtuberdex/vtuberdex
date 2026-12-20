// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/** Deslizadores del encuadre del dibujo: mandan el valor movido y `null` al volver al de siempre. */
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { ControlesDeEncuadre } from "@/components/admin/encuadre-dibujo";

describe("ControlesDeEncuadre", () => {
  it("mover un deslizador manda el encuadre; Restablecer manda null", () => {
    const onCambio = vi.fn();
    const { rerender } = render(<ControlesDeEncuadre valor={null} onCambio={onCambio} />);
    expect(screen.getByRole("button", { name: "Restablecer" })).toBeDisabled();

    fireEvent.change(screen.getByLabelText("Vertical"), { target: { value: "-0.1" } });
    expect(onCambio).toHaveBeenLastCalledWith({ x: 0, y: -0.1, zoom: 1 });

    rerender(<ControlesDeEncuadre valor={{ x: 0, y: -0.1, zoom: 1.5 }} onCambio={onCambio} />);
    expect(screen.getByTestId("encuadre-y-valor")).toHaveTextContent("-10 %");
    expect(screen.getByTestId("encuadre-zoom-valor")).toHaveTextContent("×1.50");
    fireEvent.click(screen.getByRole("button", { name: "Restablecer" }));
    expect(onCambio).toHaveBeenLastCalledWith(null);
  });

  it("volver a mano al neutro también es null (no queda un cambio fantasma)", () => {
    const onCambio = vi.fn();
    render(<ControlesDeEncuadre valor={{ x: 0.2, y: 0, zoom: 1 }} onCambio={onCambio} />);
    fireEvent.change(screen.getByLabelText("Horizontal"), { target: { value: "0" } });
    expect(onCambio).toHaveBeenLastCalledWith(null);
  });
});
