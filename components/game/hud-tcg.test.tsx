// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
import { act, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { armarMazo, CARTAS_DE_APOYO, cartaDeFicha, type FichaTcg } from "@/lib/tcg/cartas";
import { crearPartida } from "@/lib/tcg/motor";
import type { Estado } from "@/lib/tcg/tipos";

import { BannerTurno, BotonTurno, PanelJugador } from "./hud-tcg";

function ficha(i: number): FichaTcg {
  return { slug: `v-${i}`, nombre: `V${i}`, dex: i, color: null, imagen: null, facciones: [], stats: null, powerScore: null, premium: null, habilidades: [] };
}

function partida(): Estado {
  const vt = Array.from({ length: 12 }, (_, i) => cartaDeFicha(ficha(i + 1)));
  let x = 7;
  const azar = () => ((x = (x * 16807) % 2147483647) / 2147483647);
  return crearPartida({
    defs: [...vt, ...CARTAS_DE_APOYO],
    mazos: [armarMazo(vt, CARTAS_DE_APOYO, azar), armarMazo(vt, CARTAS_DE_APOYO, azar)],
    semilla: 99,
    primero: 0,
  }).estado;
}

afterEach(() => vi.useRealTimers());

describe("HUD de la partida", () => {
  it("el banner anuncia cada cambio de turno y se va solo", () => {
    vi.useFakeTimers();
    const base = partida();
    const { rerender } = render(<BannerTurno estado={base} />);
    expect(screen.queryByText("Tu turno")).toBeNull(); // en el mulligan no hay banner
    rerender(<BannerTurno estado={{ ...base, fase: "juego", turno: 1, activo: 0 }} />);
    expect(screen.getByText("Tu turno")).toBeTruthy();
    rerender(<BannerTurno estado={{ ...base, fase: "juego", turno: 2, activo: 1 }} />);
    expect(screen.getByText("Turno del rival")).toBeTruthy();
    act(() => vi.advanceTimersByTime(2000));
    expect(screen.queryByText("Turno del rival")).toBeNull();
  });

  it("la placa lee PV y Viewers en palabras para lectores de pantalla", () => {
    const e = partida();
    render(<PanelJugador estado={e} j={0} golpe={null} nombre="Tú" />);
    const jug = e.jugadores[0];
    expect(screen.getByLabelText(`${jug.viewers} de ${jug.contadorViewers} viewers`)).toBeTruthy();
    expect(screen.getByLabelText(`Mazo: ${jug.mazo.length}`)).toBeTruthy();
  });

  it("el botón de turno solo se pulsa en tu turno", () => {
    const { rerender } = render(<BotonTurno miTurno={false} rivalJuega sinJugadas={false} alPulsar={() => {}} />);
    expect((screen.getByRole("button", { name: "Turno rival" }) as HTMLButtonElement).disabled).toBe(true);
    rerender(<BotonTurno miTurno rivalJuega={false} sinJugadas alPulsar={() => {}} />);
    expect((screen.getByRole("button", { name: "Terminar turno" }) as HTMLButtonElement).disabled).toBe(false);
  });
});
