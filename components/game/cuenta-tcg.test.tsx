/** El mazo abierto y la cuenta: qué se sube, cuándo, y que un fallo no mezcle dos mazos. */
import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

import { CLAVE_MAZO, type MazoGuardado } from "@/lib/tcg/mazo-guardado";
import { CLAVE_VINCULO } from "@/lib/tcg/mazos-cuenta";

import { useCuentaTcg } from "./cuenta-tcg";

const m = (nombre: string): MazoGuardado => ({ nombre, vtubers: { luna: 1 }, apoyo: {} });
let cuenta: { nombre: string; slug: string } | null;
let remotos: { id: string; mazo: MazoGuardado }[];
let caido: boolean;
let sobres: string[];
const subidas: { id: string | null; mazo: MazoGuardado }[] = [];

beforeEach(() => {
  localStorage.clear();
  cuenta = { nombre: "Luna", slug: "luna" };
  remotos = [];
  caido = false;
  sobres = [];
  subidas.length = 0;
  vi.stubGlobal("fetch", async (ruta: string, init: RequestInit) => {
    if (init.method === "GET") {
      return Response.json(cuenta ? { cuenta, mazos: remotos, coleccion: { vtubers: { luna: 3 }, apoyo: {} }, sobres } : { cuenta, mazos: [] });
    }
    if (caido) {
      return Response.json({ detail: "sin base" }, { status: 503 });
    }
    const cuerpo = JSON.parse(String(init.body));
    if (ruta.endsWith("/mazos") && init.method === "POST") {
      subidas.push(cuerpo);
      return Response.json({ id: cuerpo.id ?? "nuevo" });
    }
    return Response.json({ ok: true });
  });
});
afterEach(() => vi.unstubAllGlobals());

const vinculo = () => JSON.parse(localStorage.getItem(CLAVE_VINCULO)!);

test("al entrar, el mazo de invitado se sube a la cuenta", async () => {
  localStorage.setItem(CLAVE_MAZO, JSON.stringify(m("mío")));
  const { result } = renderHook(() => useCuentaTcg());
  await waitFor(() => expect(result.current.activo).toBe("nuevo"));
  expect(subidas).toEqual([{ id: null, mazo: m("mío") }]);
  expect(vinculo()).toEqual({ id: "nuevo", pendiente: false });
});

test("un invitado guarda solo en el navegador", async () => {
  cuenta = null;
  const { result } = renderHook(() => useCuentaTcg());
  await waitFor(() => expect(result.current.abierto).not.toBeNull());
  act(() => result.current.guardar(m("local")));
  expect(JSON.parse(localStorage.getItem(CLAVE_MAZO)!)).toEqual(m("local"));
  expect(subidas).toHaveLength(0);
});

test("si lo último no se pudo subir, no se cambia de mazo ni se pierde", async () => {
  remotos = [
    { id: "a", mazo: m("a") },
    { id: "b", mazo: m("b") },
  ];
  const { result } = renderHook(() => useCuentaTcg());
  await waitFor(() => expect(result.current.activo).toBe("a"));
  caido = true;
  act(() => result.current.guardar(m("a editado")));
  await act(() => result.current.elegir("b"));
  expect(result.current).toMatchObject({ activo: "a", guardado: "error" });
  expect(vinculo()).toEqual({ id: "a", pendiente: true });
  caido = false;
  await act(() => result.current.elegir("b"));
  expect(result.current.activo).toBe("b");
  expect(subidas).toEqual([{ id: "a", mazo: m("a editado") }]);
});

test("al salir de la página se sube lo que faltaba, y al cerrar sesión se quita la copia", async () => {
  remotos = [{ id: "a", mazo: m("a") }];
  const uno = renderHook(() => useCuentaTcg());
  await waitFor(() => expect(uno.result.current.activo).toBe("a"));
  act(() => uno.result.current.guardar(m("prisa")));
  uno.unmount();
  await waitFor(() => expect(subidas).toEqual([{ id: "a", mazo: m("prisa") }]));

  const dos = renderHook(() => useCuentaTcg());
  await waitFor(() => expect(dos.result.current.cuenta).not.toBeNull());
  await act(() => dos.result.current.salir());
  expect(dos.result.current.cuenta).toBeNull();
  expect(localStorage.getItem(CLAVE_MAZO)).toBeNull();
});

test("la colección y los sobres llegan con la cuenta y se vuelven a pedir al terminar un duelo", async () => {
  sobres = ["s1"];
  const { result } = renderHook(() => useCuentaTcg());
  await waitFor(() => expect(result.current.sobres).toEqual(["s1"]));
  expect(result.current.coleccion).toEqual({ vtubers: { luna: 3 }, apoyo: {} });
  sobres = ["s1", "s2"];
  await act(() => result.current.refrescar());
  expect(result.current.sobres).toEqual(["s1", "s2"]);
  await act(() => result.current.salir());
  expect(result.current).toMatchObject({ coleccion: null, sobres: [] });
});
