// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/** El constructor de mazos: filtros y orden junto a la búsqueda, las páginas y el modo Facción, y la carta que se asoma desde la lista. */
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

vi.mock("./mini-carta", () => ({ MiniCarta: ({ def }: { def: { nombre: string } }) => <i data-carta={def.nombre} /> }));

import { CARTAS_DE_APOYO, type FichaTcg } from "@/lib/tcg/cartas";
import type { MazoGuardado } from "@/lib/tcg/mazo-guardado";

import { ConstructorMazo } from "./constructor-mazo";
import { sitioDeVista } from "./vista-de-carta";

const glove = { slug: "glove", label: "Glovecaller", icono: null };
const elfs = { slug: "elfs", label: "Glovecaller (Elfs)", icono: null, madres: ["glove"], madreLabel: "Glovecaller" };
const nether = { slug: "nether", label: "Netherbane", icono: null };

/** 30 VTubers: dos páginas. El Ataque sube con el número; la 30 es de Elfs, las pares de Netherbane. */
const fichas = Array.from({ length: 30 }, (_, i): FichaTcg => {
  const n = i + 1;
  return {
    slug: `v-${n}`,
    nombre: `Vt ${String(n).padStart(2, "0")}`,
    dex: n,
    color: null,
    imagen: null,
    facciones: n === 30 ? [elfs] : n === 29 ? [glove] : n % 2 ? [] : [nether],
    stats: null,
    powerScore: null,
    premium: null,
    habilidades: [],
    tcg: {
      claves: n === 7 ? [{ id: "guardia" }] : [],
      habilidades: [{ nombre: "h", activador: "al_entrar", requisito: { tipo: "indie" }, efectos: [n <= 3 ? { tipo: "robar", n: 1 } : { tipo: "viewers", n: 1 }] }],
      stats: { coste: (n % 5) + 1, salud: 5, ataque: n, defensa: 1 },
    } as unknown as FichaTcg["tcg"],
  };
});
const apoyo = CARTAS_DE_APOYO.slice(0, 5);
const coleccion = { vtubers: Object.fromEntries(fichas.map((f) => [f.slug, 2])), apoyo: Object.fromEntries(apoyo.map((c) => [c.codigo, 1])) };
let mazo: MazoGuardado;

beforeEach(() => {
  mazo = { nombre: "Mío", modo: "indie", vtubers: { "v-1": 1, "v-30": 2 }, apoyo: {} };
  localStorage.clear();
  vi.stubGlobal("fetch", async (url: string) =>
    Response.json(url.endsWith("/coleccion") ? { fichas, apoyo: { asignaciones: {}, armas: [] }, coleccion } : { cuenta: { nombre: "Ana", slug: "ana" }, mazos: [{ id: "a", mazo }], coleccion }),
  );
});
afterEach(() => vi.unstubAllGlobals());

/** Los nombres de las cartas de la izquierda, en orden. */
const visibles = () => [...document.querySelectorAll("section [data-carta]")].map((c) => c.getAttribute("data-carta"));
const elegir = (menu: string, opcion: string) => fireEvent.change(screen.getByLabelText(menu), { target: { value: (screen.getByRole("option", { name: opcion }) as HTMLOptionElement).value } });
async function abrir() {
  render(<ConstructorMazo />);
  await screen.findByRole("heading", { name: "Armar mazo" });
}

describe("filtros", () => {
  test("ordenar mira todas las páginas, y se puede dar la vuelta", async () => {
    await abrir();
    expect(visibles()).toHaveLength(24);
    fireEvent.click(screen.getByRole("button", { name: "Siguiente" }));
    expect(visibles()).toHaveLength(6);
    elegir("Ordenar por", "Por Ataque");
    expect(visibles().slice(0, 2)).toEqual(["Vt 30", "Vt 29"]);
    expect(screen.getByText("1 / 2")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "↓ Mayor primero" }));
    expect(visibles()[0]).toBe("Vt 01");
    elegir("Ordenar por", "Por Coste de Viewers");
    expect(visibles().slice(0, 2)).toEqual(["Vt 05", "Vt 10"]);
  });

  test("facción, efecto y búsqueda se suman; al quitar los filtros queda la búsqueda", async () => {
    await abrir();
    elegir("Facción", "Glovecaller");
    expect(visibles()).toEqual(["Vt 29", "Vt 30"]);
    elegir("Facción", "Glovecaller › Elfs");
    expect(visibles()).toEqual(["Vt 30"]);
    elegir("Facción", "Todas las facciones");
    elegir("Tipo de efecto", "Robar cartas");
    expect(visibles()).toEqual(["Vt 01", "Vt 02", "Vt 03"]);
    fireEvent.change(screen.getByLabelText("Buscar VTuber"), { target: { value: "02" } });
    fireEvent.click(screen.getByRole("button", { name: "Buscar" }));
    expect(visibles()).toEqual(["Vt 02"]);
    elegir("Facción", "Glovecaller");
    expect(screen.getByText("Ninguna carta tuya cumple esos filtros.")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Quitar filtros" }));
    expect(visibles()).toEqual(["Vt 02"]);
  });

  test("en el modo Facción solo se ofrecen las facciones que deja ver", async () => {
    mazo = { ...mazo, modo: "faccion", insignia: "v-30" };
    await abrir();
    expect(visibles()).toEqual(["Vt 29", "Vt 30"]);
    const nombres = within(screen.getByLabelText("Facción")).getAllByRole("option").map((o) => o.textContent);
    expect(nombres).toEqual(["Todas las facciones", "Glovecaller", "Glovecaller › Elfs"]);
  });

  test("Apoyo no tiene facciones y no arrastra el efecto elegido en VTubers", async () => {
    await abrir();
    elegir("Tipo de efecto", "Guardia (Provocación)");
    expect(visibles()).toEqual(["Vt 07"]);
    fireEvent.click(screen.getByRole("tab", { name: "Apoyo" }));
    expect(screen.queryByLabelText("Facción")).toBeNull();
    expect(visibles()).toHaveLength(apoyo.length);
  });
});

describe("la lista del mazo", () => {
  const fila = (nombre: string) => within(screen.getByRole("complementary")).getByRole("button", { name: `Ver ${nombre} en grande` }).closest("li")!;
  const asomada = () => screen.queryByTestId("vista-de-carta")?.querySelector("[data-carta]")?.getAttribute("data-carta");

  test("cada fila lleva su dibujo, y con el ratón encima se ve la carta entera", async () => {
    await abrir();
    expect(fila("Vt 30").querySelector("[data-carta='Vt 30']")).toBeTruthy();
    fireEvent.pointerEnter(fila("Vt 30"), { pointerType: "mouse" });
    expect(asomada()).toBe("Vt 30");
    fireEvent.pointerLeave(fila("Vt 30"));
    expect(asomada()).toBeUndefined();
    // Con el dedo, tocarla la abre: asomarla además la taparía.
    fireEvent.pointerEnter(fila("Vt 30"), { pointerType: "touch" });
    expect(asomada()).toBeUndefined();
  });

  test("al quitar la última copia o abrirla en grande no se queda una carta flotando", async () => {
    await abrir();
    fireEvent.pointerEnter(fila("Vt 01"), { pointerType: "mouse" });
    fireEvent.click(within(fila("Vt 01")).getByRole("button", { name: "Quitar una copia de Vt 01" }));
    await waitFor(() => expect(asomada()).toBeUndefined());
    fireEvent.pointerEnter(fila("Vt 30"), { pointerType: "mouse" });
    fireEvent.click(screen.getAllByRole("button", { name: "Ver Vt 30 en grande" }).at(-1)!);
    expect(screen.getByRole("dialog", { name: "Vt 30" })).toBeTruthy();
    expect(asomada()).toBeUndefined();
  });

  test("la vista no tapa la fila ni se sale de la ventana", () => {
    const fila = { left: 950, top: 20, bottom: 64, height: 44 };
    expect(sitioDeVista(fila, { ancho: 1280, alto: 800 })).toEqual({ left: 678, top: 8 });
    expect(sitioDeVista({ ...fila, top: 740, bottom: 784 }, { ancho: 1280, alto: 800 })).toEqual({ left: 678, top: 428 });
    expect(sitioDeVista({ ...fila, left: 30 }, { ancho: 700, alto: 800 })).toEqual({ left: 220, top: 72 });
    expect(sitioDeVista({ left: 30, top: 700, bottom: 744, height: 44 }, { ancho: 700, alto: 800 })).toEqual({ left: 220, top: 328 });
  });
});
