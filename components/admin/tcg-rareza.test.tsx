// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/** Convertir la carta de un VTuber en Normal, Rara, Épica o Legendaria desde el mantenedor. */
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { SelectorRareza } from "@/components/admin/tcg-asignaciones";
import { cartaDeBorrador, rarezaDeBorrador, VACIA_POR_TIPO } from "@/components/admin/tcg-armas";

describe("SelectorRareza", () => {
  it("muestra la del Coste y cambia a la elegida (o vuelve al Coste)", () => {
    const onCambio = vi.fn();
    render(<SelectorRareza rareza={null} delCoste="rara" onCambio={onCambio} />);
    expect(screen.getByRole("button", { name: "Desde el Coste (Rara)" })).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(screen.getByRole("button", { name: "Legendaria" }));
    expect(onCambio).toHaveBeenLastCalledWith("legendaria");
    fireEvent.click(screen.getByRole("button", { name: "Desde el Coste (Rara)" }));
    expect(onCambio).toHaveBeenLastCalledWith(null);
  });

  it("avisa lo que arrastra la Legendaria", () => {
    render(<SelectorRareza rareza="legendaria" delCoste="normal" onCambio={() => {}} />);
    expect(screen.getByText(/Insignia/)).toBeInTheDocument();
  });
});

describe("rareza de un VTuber creado", () => {
  it("vacía = la del Coste; fijada a mano manda", () => {
    const vtuber = VACIA_POR_TIPO.vtuber;
    expect(cartaDeBorrador({ ...vtuber, coste: 6 }, [], "VTC-1", null)?.rareza).toBe("epica");
    expect(cartaDeBorrador({ ...vtuber, coste: 6, rareza: "normal" }, [], "VTC-1", null)?.rareza).toBe("normal");
  });

  it("al editar, la que coincide con su Coste se muestra como «Desde el Coste»", () => {
    expect(rarezaDeBorrador({ tipo: "vtuber", rareza: "epica", coste: 6 })).toBe("");
    expect(rarezaDeBorrador({ tipo: "vtuber", rareza: "legendaria", coste: 2 })).toBe("legendaria");
    expect(rarezaDeBorrador({ tipo: "arma", rareza: "rara", coste: 4 })).toBe("rara");
  });
});
