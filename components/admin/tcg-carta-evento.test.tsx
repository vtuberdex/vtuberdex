// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
import { expect, test } from "vitest";

import { cartaDeBorrador, estadoDelEvento, paraGuardar, VACIA_POR_TIPO } from "./tcg-armas";

const evento = { desde: "2026-12-28", hasta: "2027-01-10" };

test("la lista dice si el evento empieza, sigue o terminó, con el último día incluido", () => {
  expect(estadoDelEvento(evento, "2026-12-27")).toBe("Evento: empieza el 28 de diciembre");
  expect(estadoDelEvento(evento, "2026-12-28")).toBe("Evento: se consigue hasta el 10 de enero");
  expect(estadoDelEvento(evento, "2027-01-10")).toBe("Evento: se consigue hasta el 10 de enero");
  expect(estadoDelEvento(evento, "2027-01-11")).toBe("Evento: terminó el 10 de enero");
});

test("las fechas se guardan y llegan a la vista previa, en cualquier tipo de carta", () => {
  for (const vacia of Object.values(VACIA_POR_TIPO)) {
    expect(paraGuardar(vacia).evento ?? null).toBeNull();
    expect(paraGuardar({ ...vacia, evento }).evento).toEqual(evento);
    expect(cartaDeBorrador({ ...vacia, evento }, [], "X-1", null)?.evento).toEqual(evento);
  }
});
