// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/** La tienda: qué se pide al servidor al canjear, al pagar y al volver de PayPal, y qué se lee en cada caso. */
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

import type { CompraVisible, EstadoDeTienda } from "@/app/game/_servidor/tienda";
import { TERMINOS_VERSION } from "@/shared/terminos-version.mjs";

vi.mock("./mini-carta", () => ({ MiniCarta: () => null, Dorso: () => null }));

import { AccesoTienda, TiendaTcg } from "./tienda-tcg";

const compra = (cambios: Partial<CompraVisible> = {}): CompraVisible => ({ orden: "ORDEN-1", centavos: 1000, fragmentos: 1000, carta: "epica", sobres: 2, estado: "pagada", ...cambios });
let tienda: EstadoDeTienda;
let respuestas: ((cuerpo: Record<string, unknown>) => Response)[];
const pedidos: unknown[] = [];

beforeEach(() => {
  tienda = { saldo: { lunar: 130, solar: 0 }, lunaresDeHoy: 40, sobres: [], venta: "real", enElAire: [] };
  respuestas = [];
  pedidos.length = 0;
  sessionStorage.clear();
  localStorage.clear();
  window.history.replaceState(null, "", "/game/tienda");
  vi.stubGlobal("matchMedia", (q: string) => ({ matches: q.includes("reduce"), addEventListener() {}, removeEventListener() {} }));
  vi.stubGlobal("fetch", async (_ruta: string, init: RequestInit) => {
    if (init.method === "GET") {
      return Response.json(tienda);
    }
    const cuerpo = JSON.parse(String(init.body));
    pedidos.push(cuerpo);
    return respuestas.shift()!(cuerpo);
  });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

test("cambia los lunares diciendo cuántos veía, y ofrece abrir el sobre", async () => {
  respuestas = [
    () => {
      tienda = { ...tienda, saldo: { lunar: 30, solar: 0 }, sobres: [{ id: "uno", clase: "estandar" }] };
      return Response.json(tienda);
    },
  ];
  render(<TiendaTcg />);
  fireEvent.click(await screen.findByRole("button", { name: "Cambiar 100 por un sobre" }));
  expect((await screen.findByRole("link", { name: "Abrir mis sobres" })).getAttribute("href")).toBe("/game/sobres");
  expect(pedidos).toEqual([{ canjear: "lunar", tenia: 130 }]);
  fireEvent.click(screen.getByRole("button", { name: "Seguir aquí" }));
  expect((screen.getByRole("button", { name: "Cambiar 100 por un sobre" }) as HTMLButtonElement).disabled).toBe(true);
  expect((screen.getByRole("button", { name: "Cambiar 500 por un sobre solar" }) as HTMLButtonElement).disabled).toBe(true);
});

test("si el saldo cambió en otra pestaña, lo dice y vuelve a leerlo", async () => {
  respuestas = [() => Response.json({ detail: "Tus fragmentos cambiaron.", code: "saldo" }, { status: 409 })];
  render(<TiendaTcg />);
  const boton = await screen.findByRole("button", { name: "Cambiar 100 por un sobre" });
  tienda = { ...tienda, saldo: { lunar: 30, solar: 0 } };
  fireEvent.click(boton);
  expect((await screen.findByRole("alert")).textContent).toBe("Tus fragmentos cambiaron.");
  await waitFor(() => expect((boton as HTMLButtonElement).disabled).toBe(true));
});

test("elegir cuánto comprar cambia el regalo, y sin aceptar los términos no se paga", async () => {
  const ir = vi.fn();
  vi.stubGlobal("location", { ...window.location, pathname: "/game/tienda", search: "", assign: ir });
  respuestas = [() => Response.json({ orden: "ORDEN-1", ir: "https://www.paypal.com/checkoutnow?token=ORDEN-1" })];
  render(<TiendaTcg />);
  const cuanto = await screen.findByRole("slider", { name: "Cuánto quieres comprar" });
  fireEvent.change(cuanto, { target: { value: "500" } });
  expect(cuanto.getAttribute("aria-valuetext")).toBe("5 USD, 500 fragmentos solares");
  expect(screen.queryByText(/De regalo,/)).toBeNull();
  expect(screen.getByText(/Desde 10 USD, una carta Épica y 2 sobres estándar de regalo/)).toBeTruthy();
  fireEvent.change(cuanto, { target: { value: "2500" } });
  expect(screen.getByText("una carta Legendaria")).toBeTruthy();
  const pagar = screen.getByRole("button", { name: "Pagar 25 USD con PayPal" }) as HTMLButtonElement;
  expect(pagar.disabled).toBe(true);
  fireEvent.click(screen.getByRole("checkbox"));
  fireEvent.click(pagar);
  await waitFor(() => expect(ir).toHaveBeenCalledWith("https://www.paypal.com/checkoutnow?token=ORDEN-1"));
  expect(pedidos).toEqual([{ comprar: 2500, terminos: TERMINOS_VERSION }]);
  expect(sessionStorage.getItem("vtd-tcg-compra")).toBe("ORDEN-1");
});

test("al volver de PayPal termina la compra una vez, enseña lo recibido y limpia la dirección", async () => {
  window.history.replaceState(null, "", "/game/tienda?pago=vuelta&token=ORDEN-1&PayerID=X");
  respuestas = [() => Response.json({ compra: compra(), tienda: { ...tienda, saldo: { lunar: 130, solar: 1000 }, enElAire: [compra()] } })];
  render(<TiendaTcg />);
  expect(await screen.findByText("Recibiste 1.000 fragmentos solares")).toBeTruthy();
  expect(screen.getByText(/una carta Épica y 2 sobres estándar/)).toBeTruthy();
  expect(pedidos).toEqual([{ cobrar: "ORDEN-1" }]);
  await waitFor(() => expect(window.location.search).toBe(""));
  fireEvent.click(screen.getByRole("button", { name: "Ver mis fragmentos" }));
  expect((screen.getByRole("button", { name: "Cambiar 500 por un sobre solar" }) as HTMLButtonElement).disabled).toBe(false);
});

test("un pago sin confirmar se puede volver a comprobar; uno cancelado dice que no se cobró", async () => {
  tienda = { ...tienda, enElAire: [compra({ estado: "cobrando" })] };
  window.history.replaceState(null, "", "/game/tienda?pago=cancelado&token=ORDEN-2");
  render(<TiendaTcg />);
  expect(await screen.findByText("Saliste de PayPal sin pagar. No se te cobró nada.")).toBeTruthy();
  tienda = { ...tienda, enElAire: [compra({ estado: "pendiente" })] };
  await act(async () => {
    fireEvent.click(await screen.findByRole("button", { name: "Comprobar otra vez" }));
  });
  expect(await screen.findByText(/PayPal tiene en revisión tu pago de 10 USD/)).toBeTruthy();
  // Mirar cómo va no pide el dinero.
  expect(pedidos).toEqual([]);
});

test("un pago aprobado y sin cobrar solo se cobra con el botón que dice cuánto es", async () => {
  tienda = { ...tienda, enElAire: [compra({ estado: "sin_cobrar" })] };
  respuestas = [() => Response.json({ compra: compra(), tienda: { ...tienda, enElAire: [] } })];
  render(<TiendaTcg />);
  const boton = await screen.findByRole("button", { name: "Pagar 10 USD ahora" });
  expect(pedidos).toEqual([]);
  fireEvent.click(boton);
  expect(await screen.findByText("Recibiste 1.000 fragmentos solares")).toBeTruthy();
  expect(pedidos).toEqual([{ cobrar: "ORDEN-1" }]);
});

test("un pago que no llegó se cuenta una vez: al cerrarlo no vuelve a salir", async () => {
  tienda = { ...tienda, enElAire: [compra({ estado: "revertida" })] };
  const { unmount } = render(<TiendaTcg />);
  fireEvent.click(await screen.findByRole("button", { name: "Entendido" }));
  expect(screen.queryByText(/no llegaron fragmentos/)).toBeNull();
  unmount();
  render(<TiendaTcg />);
  await screen.findByRole("button", { name: "Cambiar 100 por un sobre" });
  expect(screen.queryByText(/no llegaron fragmentos/)).toBeNull();
});

test("al volver de PayPal sin sesión o sin red, la compra no se pierde", async () => {
  const vuelta = "?pago=vuelta&token=ORDEN-1";
  window.history.replaceState(null, "", `/game/tienda${vuelta}`);
  respuestas = [() => Response.json({ detail: "Entra con tu ficha." }, { status: 401 })];
  const { unmount } = render(<TiendaTcg />);
  expect(await screen.findByText("Entra para terminar tu compra")).toBeTruthy();
  expect(window.location.search).toBe(vuelta);
  unmount();
  respuestas = [
    () => {
      throw new TypeError("Failed to fetch");
    },
  ];
  render(<TiendaTcg />);
  expect((await screen.findByRole("alert")).textContent).toContain("Recarga esta página para terminarlo");
  expect(window.location.search).toBe(vuelta);
});

test("con la venta cerrada los lunares siguen sirviendo y no se enseña la compra", async () => {
  tienda = { ...tienda, venta: "apagada" };
  render(<TiendaTcg />);
  expect(await screen.findByText("La venta no está abierta por ahora.")).toBeTruthy();
  expect(screen.queryByRole("slider")).toBeNull();
  expect((screen.getByRole("button", { name: "Cambiar 100 por un sobre" }) as HTMLButtonElement).disabled).toBe(false);
});

test("desde el menú se ve lo que falta, y avisa cuando ya alcanza", () => {
  const { rerender } = render(<AccesoTienda fragmentos={{ lunar: 40, solar: 0, venta: false }} />);
  expect(screen.getByText("Tienes 40 de 100 fragmentos lunares")).toBeTruthy();
  rerender(<AccesoTienda fragmentos={{ lunar: 40, solar: 500, venta: true }} />);
  expect(screen.getByText("Tus fragmentos ya alcanzan para un sobre solar")).toBeTruthy();
});
