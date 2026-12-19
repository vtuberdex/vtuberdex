// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/** Editar las cartas de diseño en el mantenedor y subir el VTuber y el fondo propios de la carta del juego. */
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/api", async (original) => {
  const real = await original<typeof import("@/lib/api")>();
  return {
    ...real,
    api: { ...real.api, subirArteTcg: vi.fn(), quitarArteTcg: vi.fn(), subirFondoTcg: vi.fn(), quitarFondoTcg: vi.fn() },
  };
});
vi.mock("@/lib/imagen-cliente", async (original) => {
  const real = await original<typeof import("@/lib/imagen-cliente")>();
  return { ...real, normalizarImagenDeSolicitud: vi.fn() };
});

import { ArteTcgDeFicha, FondoTcgDeFicha } from "@/components/admin/encuadre-dibujo";
import { edicionDeDiseno } from "@/components/admin/tcg-armas";
import { api, type HabilidadTcgAdmin } from "@/lib/api";
import { ErrorDeImagen, normalizarImagenDeSolicitud } from "@/lib/imagen-cliente";
import { borradorDeDiseno, cartasDeApoyo } from "@/lib/tcg/cartas";

const disenoDe = (codigo: string) => borradorDeDiseno(cartasDeApoyo().find((c) => c.codigo === codigo)!)!;

describe("edicionDeDiseno", () => {
  it("las habilidades de la carta que no están en el catálogo quedan pendientes (ids negativos)", () => {
    const d = disenoDe("SUP-E1");
    expect(d.habilidades.length).toBeGreaterThan(0);
    const { codigo, borrador, pendientes } = edicionDeDiseno(d, []);
    expect(codigo).toBe("SUP-E1");
    expect(borrador.reemplaza).toBe("SUP-E1");
    expect(borrador.tipo).toBe("escenario");
    expect(borrador.habilidades).toEqual(pendientes.map((p) => p.id));
    expect(pendientes.every((p) => p.id < 0)).toBe(true);
  });

  it("una habilidad igual a una del catálogo usa la del catálogo", () => {
    const d = disenoDe("SUP-E1");
    const enCatalogo = { ...d.habilidades[0], id: 42, actualizado: "2026-12-18" } as unknown as HabilidadTcgAdmin;
    const { borrador, pendientes } = edicionDeDiseno(d, [enCatalogo]);
    expect(borrador.habilidades[0]).toBe(42);
    expect(pendientes).toHaveLength(d.habilidades.length - 1);
  });
});

describe("ArteTcgDeFicha", () => {
  beforeEach(() => vi.clearAllMocks());
  const subir = () =>
    fireEvent.change(screen.getByLabelText("Arte propio para la carta del juego"), {
      target: { files: [new File(["x"], "arte.png", { type: "image/png" })] },
    });

  it("sube el PNG convertido y avisa; sin arte no ofrece quitarlo", async () => {
    const blob = new Blob(["webp"], { type: "image/webp" });
    vi.mocked(normalizarImagenDeSolicitud).mockResolvedValue(blob);
    vi.mocked(api.subirArteTcg).mockResolvedValue({ slug: "luna", imagen: "/api/game/arte/luna?v=1" });
    const onCambio = vi.fn();
    render(<ArteTcgDeFicha token="t" slug="luna" actual={null} onCambio={onCambio} />);
    expect(screen.queryByRole("button", { name: "Quitar arte del juego" })).toBeNull();
    subir();
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("Arte del juego guardado."));
    expect(api.subirArteTcg).toHaveBeenCalledWith("t", "luna", blob);
    expect(onCambio).toHaveBeenCalled();
  });

  it("una imagen chica muestra el motivo y no sube nada", async () => {
    vi.mocked(normalizarImagenDeSolicitud).mockRejectedValue(new ErrorDeImagen("chica"));
    const onCambio = vi.fn();
    render(<ArteTcgDeFicha token="t" slug="luna" actual={null} onCambio={onCambio} />);
    subir();
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("al menos 300 px"));
    expect(api.subirArteTcg).not.toHaveBeenCalled();
    expect(onCambio).not.toHaveBeenCalled();
  });

  it("quitar el arte vuelve a la imagen del catálogo", async () => {
    vi.mocked(api.quitarArteTcg).mockResolvedValue({ slug: "luna", imagen: null });
    render(<ArteTcgDeFicha token="t" slug="luna" actual="/api/game/arte/luna?v=1" onCambio={vi.fn()} />);
    expect(screen.getByText("Cambiar arte del juego")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Quitar arte del juego" }));
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("imagen del catálogo"));
    expect(api.quitarArteTcg).toHaveBeenCalledWith("t", "luna");
  });
});

describe("FondoTcgDeFicha", () => {
  beforeEach(() => vi.clearAllMocks());

  it("sube el fondo convertido y luego deja quitarlo", async () => {
    const blob = new Blob(["webp"], { type: "image/webp" });
    vi.mocked(normalizarImagenDeSolicitud).mockResolvedValue(blob);
    vi.mocked(api.subirFondoTcg).mockResolvedValue({ slug: "luna", imagen: "/api/game/fondo/luna?v=1" });
    const onCambio = vi.fn();
    render(<FondoTcgDeFicha token="t" slug="luna" actual={null} onCambio={onCambio} />);
    expect(screen.queryByRole("button", { name: "Quitar fondo del juego" })).toBeNull();
    fireEvent.change(screen.getByLabelText("Fondo propio para la carta del juego"), {
      target: { files: [new File(["x"], "fondo.png", { type: "image/png" })] },
    });
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("Fondo del juego guardado."));
    expect(api.subirFondoTcg).toHaveBeenCalledWith("t", "luna", blob);
    expect(onCambio).toHaveBeenCalled();
  });

  it("quitar el fondo vuelve al del catálogo", async () => {
    vi.mocked(api.quitarFondoTcg).mockResolvedValue({ slug: "luna", imagen: null });
    render(<FondoTcgDeFicha token="t" slug="luna" actual="/api/game/fondo/luna?v=1" onCambio={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "Quitar fondo del juego" }));
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("fondo del catálogo"));
    expect(api.quitarFondoTcg).toHaveBeenCalledWith("t", "luna");
  });
});
