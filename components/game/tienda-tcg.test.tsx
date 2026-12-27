// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/** La tienda: qué se pide al servidor al canjear, al pagar y al volver de PayPal, y qué se lee en cada caso. */
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

import type { CompraVisible, EstadoDeTienda } from "@/app/game/_servidor/tienda";
import { TERMINOS_VERSION } from "@/shared/terminos-version.mjs";

vi.mock("./mini-carta", () => ({ MiniCarta: () => null, Dorso: () => null, FondoDeTablero: () => null }));

import { AccesoTienda, TiendaTcg } from "./tienda-tcg";

const compra = (cambios: Partial<CompraVisible> = {}): CompraVisible => ({ orden: "ORDEN-1", centavos: 1000, fragmentos: 1000, estado: "pagada", ...cambios });
const NADA = { titulo: null, marco: null, reverso: null, tablero: null };
let tienda: EstadoDeTienda;
let respuestas: ((cuerpo: Record<string, unknown>) => Response)[];
const pedidos: unknown[] = [];

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  // jsdom no se desplaza.
  Element.prototype.scrollIntoView = () => {};
  tienda = { saldo: { lunar: 130, solar: 0 }, lunaresDeHoy: 40, sobres: [], cosmeticos: [], puesto: NADA, venta: "real", enElAire: [] };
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
  vi.useRealTimers();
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
  // Los solares no dan sobres.
  expect(screen.queryByRole("button", { name: /sobre solar/ })).toBeNull();
});

/** Contesta a «Gastar»: antes de medio segundo sería un doble clic. */
const contestar = (boton: HTMLElement) => {
  vi.setSystemTime(Date.now() + 500);
  fireEvent.click(boton);
};

/** El renglón de una pieza en la lista de su colección. */
const pieza = async (nombre: string) => within((await screen.findByRole("heading", { name: nombre })).closest("li")!);

test("un cosmético se compra confirmando lo que se gasta, queda puesto y se puede quitar", async () => {
  tienda = { ...tienda, saldo: { lunar: 0, solar: 750 } };
  respuestas = [
    () => {
      tienda = { ...tienda, saldo: { lunar: 0, solar: 250 }, cosmeticos: ["reverso:luna"], puesto: { ...NADA, reverso: "reverso:luna" } };
      return Response.json(tienda);
    },
    () => Response.json({ reverso: null }),
  ];
  render(<TiendaTcg />);
  const reverso = await pieza("Reverso Luna llena");
  expect(reverso.getByText("500 solares")).toBeTruthy();
  fireEvent.click(reverso.getByRole("button", { name: "Comprar Reverso Luna llena" }));
  expect(reverso.getByText("Te quedarán 250")).toBeTruthy();
  contestar(reverso.getByRole("button", { name: "No" }));
  expect(pedidos).toEqual([]);
  fireEvent.click(reverso.getByRole("button", { name: "Comprar Reverso Luna llena" }));
  contestar(reverso.getByRole("button", { name: "Gastar 500 solares en Reverso Luna llena" }));
  expect(await reverso.findByText("Lo llevas puesto")).toBeTruthy();
  expect(screen.getByText("Compraste Reverso Luna llena y ya lo llevas puesto.")).toBeTruthy();
  const quitar = reverso.getByRole("button", { name: "Quitármelo" });
  // El foco llega un instante después del texto: mirarlo sin esperar fallaba a veces en el CI.
  await waitFor(() => expect(document.activeElement).toBe(quitar));
  fireEvent.click(quitar);
  expect(await reverso.findByRole("button", { name: "Ponérmelo" })).toBe(document.activeElement);
  expect(screen.getByText("Te quitaste Reverso Luna llena.")).toBeTruthy();
  expect(pedidos).toEqual([{ cosmetico: "reverso:luna", precio: 500 }, { reverso: null }]);
  // Con 250 alcanza para un título, no para otro reverso.
  expect((await pieza("Título «Modo eclipse»")).getByRole("button", { name: /^Comprar/ })).toBeTruthy();
  expect((await pieza("Reverso Eclipse")).getByText("Faltan 250")).toBeTruthy();
});

test("lo ya comprado no se vuelve a pagar: con una deuda, se recupera pagando solo la deuda", async () => {
  tienda = { ...tienda, saldo: { lunar: 0, solar: -500 }, cosmeticos: ["marco:eclipse"] };
  const { unmount } = render(<TiendaTcg />);
  const marco = await pieza("Marco Eclipse");
  expect(marco.getByText("Es tuyo: vuelve cuando cubras lo que debes")).toBeTruthy();
  fireEvent.click(marco.getByRole("button", { name: "Conseguir los 500 solares que faltan para recuperar Marco Eclipse" }));
  const cuanto = screen.getByRole("slider");
  expect(cuanto.getAttribute("aria-valuetext")).toBe("5 USD, 500 fragmentos solares");
  expect(screen.getByText("Primero cubren los 500 que debes.")).toBeTruthy();
  expect(screen.queryByText(/faltarán/)).toBeNull();
  fireEvent.change(cuanto, { target: { value: "1500" } });
  expect(screen.getByText("Primero cubren los 500 que debes. Te quedarán 1.000.")).toBeTruthy();
  unmount();
  tienda = { ...tienda, venta: "apagada" };
  render(<TiendaTcg />);
  expect(((await pieza("Marco Eclipse")).getByRole("button", { name: "Ponérmelo" }) as HTMLButtonElement).disabled).toBe(true);
  cleanup();
  // Con el importe de siempre (10 USD) una deuda más grande no se cubre entera.
  tienda = { ...tienda, venta: "real", saldo: { lunar: 0, solar: -1500 } };
  render(<TiendaTcg />);
  expect(await screen.findByText("Cubren 1.000 de los 1.500 que debes. Para recuperar tus cosméticos faltarán 500.")).toBeTruthy();
});

test("una pregunta abierta se cierra si otra compra deja el saldo corto, y no se queda con el foco", async () => {
  tienda = { ...tienda, saldo: { lunar: 0, solar: 500 } };
  respuestas = [() => Response.json({ ...tienda, saldo: { lunar: 0, solar: 0 }, cosmeticos: ["tablero:luna"], puesto: { ...NADA, tablero: "tablero:luna" } })];
  render(<TiendaTcg />);
  const [marco, tablero] = [await pieza("Marco Luna llena"), await pieza("Tablero Luna llena")];
  fireEvent.click(marco.getByRole("button", { name: /^Comprar/ }));
  fireEvent.click(tablero.getByRole("button", { name: /^Comprar/ }));
  contestar(tablero.getByRole("button", { name: /^Gastar/ }));
  const quitar = await tablero.findByRole("button", { name: "Quitármelo" });
  await waitFor(() => expect(document.activeElement).toBe(quitar));
  expect(marco.getByText("Faltan 500")).toBeTruthy();
  expect(marco.queryByText(/Te quedarán/)).toBeNull();
});

test("un doble clic en Comprar no gasta nada", async () => {
  tienda = { ...tienda, saldo: { lunar: 0, solar: 500 } };
  render(<TiendaTcg />);
  const marco = await pieza("Marco Eclipse");
  fireEvent.click(marco.getByRole("button", { name: /^Comprar/ }));
  // Gasta justo lo que hay.
  expect(marco.getByText("Te quedarán 0")).toBeTruthy();
  fireEvent.click(marco.getByRole("button", { name: /^Gastar/ }));
  fireEvent.click(marco.getByRole("button", { name: "No" }));
  expect(marco.getByRole("button", { name: /^Gastar/ })).toBe(document.activeElement);
  expect(pedidos).toEqual([]);
  // Enter apretado repite la tecla: no llega a ser un toque.
  expect(fireEvent.keyDown(document.activeElement!, { key: "Enter", repeat: true })).toBe(false);
  expect(fireEvent.keyDown(document.activeElement!, { key: "Enter" })).toBe(true);
});

test("si ya era suyo no dice que lo lleva puesto", async () => {
  tienda = { ...tienda, saldo: { lunar: 0, solar: 500 } };
  respuestas = [() => Response.json({ ...tienda, cosmeticos: ["reverso:luna"] })];
  render(<TiendaTcg />);
  const reverso = await pieza("Reverso Luna llena");
  fireEvent.click(reverso.getByRole("button", { name: /^Comprar/ }));
  contestar(reverso.getByRole("button", { name: /^Gastar/ }));
  expect(await screen.findByText("Reverso Luna llena ya es tuyo.")).toBeTruthy();
  expect(await reverso.findByRole("button", { name: "Ponérmelo" })).toBeTruthy();
});

test("lo que no alcanza lleva a comprar justo lo que falta; con la venta cerrada solo se ve el precio", async () => {
  tienda = { ...tienda, saldo: { lunar: 0, solar: -300 } };
  const { unmount } = render(<TiendaTcg />);
  expect(await screen.findByText(/Debes 300 porque se devolvió el dinero/)).toBeTruthy();
  fireEvent.click((await pieza("Marco Cerezos")).getByRole("button", { name: "Conseguir los 800 solares que faltan para Marco Cerezos" }));
  expect(screen.getByRole("slider").getAttribute("aria-valuetext")).toBe("10 USD, 1000 fragmentos solares");
  expect(document.activeElement).toBe(screen.getByRole("heading", { name: "Comprar fragmentos solares" }));
  unmount();
  tienda = { ...tienda, venta: "apagada" };
  render(<TiendaTcg />);
  const boton = (await pieza("Marco Cerezos")).getByRole("button", { name: "Comprar Marco Cerezos" });
  expect((boton as HTMLButtonElement).disabled).toBe(true);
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

test("elegir cuánto comprar dice cuántos son, y sin aceptar los términos no se paga", async () => {
  const ir = vi.fn();
  vi.stubGlobal("location", { ...window.location, pathname: "/game/tienda", search: "", assign: ir });
  respuestas = [() => Response.json({ orden: "ORDEN-1", ir: "https://www.paypal.com/checkoutnow?token=ORDEN-1" })];
  render(<TiendaTcg />);
  const cuanto = await screen.findByRole("slider", { name: "Cuánto quieres comprar" });
  fireEvent.change(cuanto, { target: { value: "500" } });
  expect(cuanto.getAttribute("aria-valuetext")).toBe("5 USD, 500 fragmentos solares");
  expect(screen.getByText("Un marco, un reverso o un tablero cuesta 500, y un título, 250.")).toBeTruthy();
  fireEvent.change(cuanto, { target: { value: "2500" } });
  expect(screen.getByText("2.500 fragmentos solares")).toBeTruthy();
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
  expect(screen.getByText("Pagaste 10 USD.")).toBeTruthy();
  expect(pedidos).toEqual([{ cobrar: "ORDEN-1" }]);
  await waitFor(() => expect(window.location.search).toBe(""));
  fireEvent.click(screen.getByRole("button", { name: "Elegir cosméticos" }));
  expect((await pieza("Marco Eclipse")).getByRole("button", { name: "Comprar Marco Eclipse" })).toBeTruthy();
  expect(document.activeElement).toBe(screen.getByRole("heading", { name: "Cosméticos" }));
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
  expect(screen.getByText("Tienes 40 de 100 fragmentos lunares y 500 solares")).toBeTruthy();
  rerender(<AccesoTienda fragmentos={{ lunar: 100, solar: 0, venta: true }} />);
  expect(screen.getByText("Tus lunares ya alcanzan para un sobre")).toBeTruthy();
});
