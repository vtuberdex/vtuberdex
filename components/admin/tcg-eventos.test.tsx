// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

import { EventosTcg } from "./tcg-eventos";

const DATOS = {
  hoy: "2026-12-24",
  eventos: [{ semana: "2026-12-28", nombre: "Semana de Nio", metrica: "dano", meta: 210, sobres: 3 }],
  misionesHoy: null,
  misiones: null,
};
const pedidos: { url: string; metodo: string; cuerpo: unknown }[] = [];
const notify = vi.fn();

beforeEach(() => {
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    pedidos.push({ url: String(url), metodo: init?.method ?? "GET", cuerpo: init?.body ? JSON.parse(String(init.body)) : null });
    return Response.json(DATOS);
  });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  pedidos.length = 0;
  notify.mockClear();
});
const fila = (semana: string) => within(document.querySelector(`[data-semana="${semana}"]`) as HTMLElement);

test("la semana en curso no se edita; las demás enseñan el evento puesto o el de turno", async () => {
  render(<EventosTcg token="t" notify={notify} />);
  await screen.findByText("Semana de Nio");
  expect(fila("2026-12-21").queryByRole("button")).toBeNull();
  expect(fila("2026-12-28").getByText(/Quita 210 PV a tus rivales, 3 sobres/)).toBeTruthy();
  expect(fila("2027-01-04").getByRole("button")).toBeTruthy();
});

test("cambiar un evento enseña lo que leerá el jugador y no deja guardar una meta imposible", async () => {
  render(<EventosTcg token="t" notify={notify} />);
  await screen.findByText("Semana de Nio");
  fireEvent.click(fila("2026-12-28").getByRole("button"));
  fireEvent.change(screen.getByLabelText("Cuánto"), { target: { value: "99999" } });
  expect(screen.getByRole("button", { name: "Guardar evento" })).toHaveProperty("disabled", true);
  fireEvent.change(screen.getByLabelText("Cuánto"), { target: { value: "105" } });
  expect(screen.getByText("Quita 105 PV a tus rivales. Unas 5 partidas.")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Guardar evento" }));
  await waitFor(() => expect(notify).toHaveBeenCalledWith("ok", "Evento guardado."));
  expect(pedidos.at(-1)).toEqual({ url: "/api/admin/tcg/metas/evento/2026-12-28", metodo: "PUT", cuerpo: { nombre: "Semana de Nio", metrica: "dano", meta: 105, sobres: 3 } });
});

test("con menos de tres misiones no se guarda; con cambios válidos, sí", async () => {
  render(<EventosTcg token="t" notify={notify} />);
  const guardar = await screen.findByRole("button", { name: "Guardar misiones" });
  expect(guardar).toHaveProperty("disabled", true);
  for (const nombre of [/Jugar duelos/, /Jugar cartas de apoyo/, /Bajar VTubers/, /Atacar/, /Quitar PV/]) {
    fireEvent.click(screen.getByRole("checkbox", { name: nombre }));
  }
  expect(screen.getByText(/Deja al menos 3 misiones/)).toBeTruthy();
  fireEvent.click(screen.getByRole("checkbox", { name: /Ganar duelos/ }));
  fireEvent.click(guardar);
  await waitFor(() => expect(notify).toHaveBeenCalled());
  expect(pedidos.at(-1)).toMatchObject({ url: "/api/admin/tcg/metas/misiones", metodo: "PUT", cuerpo: { misiones: [{ metrica: "victorias", meta: 1 }, { metrica: "cartas", meta: 30 }, { metrica: "hiatus", meta: 15 }] } });
});
