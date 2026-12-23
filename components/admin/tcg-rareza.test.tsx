// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/** Convertir la carta de un VTuber en Normal, Rara, Épica o Legendaria desde el mantenedor. */
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { SelectorRareza } from "@/components/admin/tcg-asignaciones";
import { cartaDeBorrador, rarezaDeBorrador, VACIA_POR_TIPO } from "@/components/admin/tcg-armas";
import { MARCOS } from "@/components/game/dibujar-carta";
import { RAREZAS } from "@/shared/tcg-habilidades.mjs";

describe("SelectorRareza", () => {
  it("es una lista desplegable: muestra la del Coste y cambia a la elegida (o vuelve al Coste)", () => {
    const onCambio = vi.fn();
    render(<SelectorRareza rareza={null} delCoste="rara" onCambio={onCambio} />);
    const lista = screen.getByRole("combobox", { name: "Rareza de la carta" });
    expect(screen.getByRole("option", { name: "Desde el Coste (Rara)" })).toHaveProperty("selected", true);
    expect(screen.getAllByRole("option").map((o) => o.textContent)).toEqual([
      "Desde el Coste (Rara)",
      "Común",
      "Rara",
      "Épica",
      "Legendaria",
    ]);
    fireEvent.change(lista, { target: { value: "legendaria" } });
    expect(onCambio).toHaveBeenLastCalledWith("legendaria");
    fireEvent.change(lista, { target: { value: "" } });
    expect(onCambio).toHaveBeenLastCalledWith(null);
  });

  it("avisa lo que arrastra la Legendaria", () => {
    render(<SelectorRareza rareza="legendaria" delCoste="normal" onCambio={() => {}} />);
    expect(screen.getByText(/Insignia/)).toBeInTheDocument();
  });
});

describe("la carta dice Común, Rara, Épica y Legendaria", () => {
  it("en el mantenedor y en el marco impreso", () => {
    expect(RAREZAS.map((r) => r.etiqueta)).toEqual(["Común", "Rara", "Épica", "Legendaria"]);
    expect(Object.values(MARCOS).map((m) => m.nombre)).toEqual(["Común", "Rara", "Épica", "Legendaria"]);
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
