// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/** El catálogo y la ficha en un navegador que no puede crear un contexto WebGL (GPU apagada o bloqueada). */
import { fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { CardBinder } from "@/components/card-binder";
import { HoloCard } from "@/components/holo-card";
import { makeCard } from "@/test/fixtures";

// Lo que hace R3F cuando `new WebGLRenderer()` lanza: el error sube por React hasta la frontera.
vi.mock("@react-three/fiber", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@react-three/fiber")>()),
  Canvas: () => {
    throw new Error("THREE.WebGLRenderer: Error creating WebGL context.");
  },
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn(), prefetch: vi.fn() }) }));
const { marcarAbriendo } = vi.hoisted(() => ({ marcarAbriendo: vi.fn() }));
vi.mock("@/lib/abriendo-detalle", async (importOriginal) => ({ ...(await importOriginal<object>()), marcarAbriendo }));

beforeEach(() => {
  marcarAbriendo.mockClear();
  // React y la frontera anotan el error que se provoca aquí a propósito.
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
});

const cartas = Array.from({ length: 8 }, (_, i) => makeCard({ id: 100 + i, dexNumber: 100 + i, slug: `v-${i}`, name: `VTuber ${i}` }));

describe("sin WebGL", () => {
  it("el catálogo enseña las cartas en 2D, cada una con su enlace, y se sigue pasando de página", async () => {
    const onPage = vi.fn();
    render(<CardBinder items={cartas} page={2} pageCount={5} loading={false} onPage={onPage} />);
    const libro = await screen.findByTestId("libro-plano", {}, { timeout: 4000 });
    const enlaces = within(libro).getAllByRole("link");
    expect(enlaces.map((a) => a.getAttribute("href"))).toEqual(cartas.map((c) => `/v/${c.slug}`));
    // Los mismos enlaces no se anuncian dos veces.
    expect(screen.getAllByRole("link")).toHaveLength(8);
    fireEvent.click(screen.getByRole("button", { name: "Página siguiente" }));
    expect(onPage).toHaveBeenCalledWith(3);
    expect(screen.getByText(/aceleración por hardware/)).toBeInTheDocument();
  });

  it("arrastrar el libro pasa de página y no abre la carta que quedó debajo", async () => {
    const onPage = vi.fn();
    render(<CardBinder items={cartas} page={2} pageCount={5} loading={false} onPage={onPage} />);
    const carta = within(await screen.findByTestId("libro-plano", {}, { timeout: 4000 })).getAllByRole("link")[6];
    fireEvent.pointerDown(carta, { pointerId: 1, button: 0, clientX: 600, clientY: 200 });
    fireEvent.pointerUp(carta, { pointerId: 1, button: 0, clientX: 300, clientY: 205 });
    fireEvent.click(carta);
    expect(onPage).toHaveBeenCalledWith(3);
    expect(marcarAbriendo).not.toHaveBeenCalled();
    // Un toque sí la abre.
    fireEvent.pointerDown(carta, { pointerId: 1, button: 0, clientX: 600, clientY: 200 });
    fireEvent.pointerUp(carta, { pointerId: 1, button: 0, clientX: 601, clientY: 200 });
    fireEvent.click(carta);
    expect(marcarAbriendo).toHaveBeenCalledOnce();
  });

  it("la ficha enseña su carta en 2D en vez de un hueco vacío", async () => {
    render(<HoloCard card={cartas[0]} />);
    expect(await screen.findByRole("img", { name: /VTuber 0/ })).toBeInTheDocument();
  });
});
