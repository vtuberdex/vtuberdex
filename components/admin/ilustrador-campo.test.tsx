// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/** El ilustrador se elige entre las fichas de la dex o se escribe a mano, y una cosa reemplaza a la otra. */
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { IlustradorForm } from "@/components/admin/form-model";
import { IlustradorCampo } from "@/components/admin/ilustrador-campo";
import { makeCard } from "@/test/fixtures";

const mocks = vi.hoisted(() => ({ adminList: vi.fn() }));
vi.mock("@/lib/api", () => ({ api: mocks }));

const NADIE: IlustradorForm = { ficha: null, texto: "" };
const respuesta = (...items: ReturnType<typeof makeCard>[]) => ({
  items,
  total: items.length,
  page: 1,
  perPage: 8,
  pageCount: 1,
});

/** El campo con su estado, como lo tiene el asistente; `visto` recibe cada cambio. */
function montar(inicial: IlustradorForm = NADIE) {
  const visto = vi.fn();
  function Padre() {
    const [valor, setValor] = useState(inicial);
    return (
      <IlustradorCampo
        token="t"
        valor={valor}
        onCambio={(nuevo) => {
          visto(nuevo);
          setValor(nuevo);
        }}
      />
    );
  }
  render(<Padre />);
  return { visto, user: userEvent.setup() };
}

const buscador = () => screen.getByLabelText(/VTuber de la dex/);
const textoLibre = () => screen.getByLabelText(/O texto libre/);

describe("IlustradorCampo", () => {
  // Con llaves: vitest ejecuta como limpieza la función que devuelva `beforeEach`, y el mock lo es.
  beforeEach(() => {
    mocks.adminList.mockReset();
  });

  it("elegir una ficha reemplaza al texto y lo bloquea; quitarla lo devuelve", async () => {
    mocks.adminList.mockResolvedValue(
      respuesta(makeCard({ id: 30, dexNumber: 30, name: "Drawchii" })),
    );
    const { visto, user } = montar({ ficha: null, texto: "Alguien" });
    await user.type(buscador(), "draw");
    await user.click(await screen.findByRole("button", { name: /#030 Drawchii/ }));
    expect(mocks.adminList).toHaveBeenLastCalledWith(
      "t",
      { q: "draw", perPage: 8 },
      expect.anything(),
    );
    expect(visto).toHaveBeenLastCalledWith({
      ficha: { vtuberId: 30, name: "Drawchii", dexNumber: 30, visible: true },
      texto: "",
    });
    expect(textoLibre()).toBeDisabled();
    expect(textoLibre()).toHaveValue("");
    expect(screen.queryByTestId("reason")).toBeNull();

    await user.click(screen.getByRole("button", { name: /Quitar a Drawchii/ }));
    expect(visto).toHaveBeenLastCalledWith(NADIE);
    expect(textoLibre()).toBeEnabled();
  });

  it("sin coincidencias ofrece usar lo escrito como texto libre", async () => {
    mocks.adminList.mockResolvedValue(respuesta());
    const { visto, user } = montar();
    await user.type(buscador(), "Pintora X");
    await user.click(
      await screen.findByRole("button", { name: "Usar «Pintora X» como texto libre" }),
    );
    expect(visto).toHaveBeenLastCalledWith({ ficha: null, texto: "Pintora X" });
    expect(textoLibre()).toHaveValue("Pintora X");
    expect(buscador()).toHaveValue("");
  });

  it("avisa si la ficha elegida no es pública (borrador, oculta o de baja)", async () => {
    const baja = { grade: "1", since: "2026-01-01", gradedAt: "2026-01-01", cert: "VTD-3" } as const;
    mocks.adminList.mockResolvedValue(
      respuesta(
        makeCard({ id: 1, dexNumber: 1, name: "Uno", status: "draft" }),
        makeCard({ id: 3, dexNumber: 3, name: "Tres", premium: baja }),
      ),
    );
    const { user } = montar();
    for (const nombre of ["Uno", "Tres"]) {
      await user.type(buscador(), "xx");
      const lista = await screen.findByRole("list", { name: "Fichas que coinciden" });
      expect(within(lista).getByText(/borrador/)).toBeInTheDocument();
      await user.click(within(lista).getByRole("button", { name: new RegExp(nombre) }));
      expect(screen.getByTestId("reason")).toHaveTextContent("no es pública");
      await user.click(screen.getByRole("button", { name: /Quitar a/ }));
    }
  });

  it("si la búsqueda falla lo dice, y el texto libre sigue sirviendo", async () => {
    mocks.adminList.mockRejectedValue(new Error("sin red"));
    const { visto, user } = montar();
    await user.type(buscador(), "draw");
    expect(await screen.findByText(/No se pudo buscar/)).toBeInTheDocument();
    await user.type(textoLibre(), "A");
    expect(visto).toHaveBeenLastCalledWith({ ficha: null, texto: "A" });
  });
});
