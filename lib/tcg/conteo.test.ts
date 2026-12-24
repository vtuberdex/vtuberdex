// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
import { expect, test } from "vitest";

import { actuacionVacia, contar, type Actuacion } from "./conteo";
import type { Estado, Evento } from "./tipos";

test("cada evento suma a quien le toca: el daño y los Hiatus, a quien los causó", () => {
  const carta = (uid: string, def: string) => ({ uid, def });
  const zonas = { mesa: [], hiatus: [], mano: [], mazo: [], escenario: null };
  const estado = {
    jugadores: [
      { ...zonas, mesa: [carta("a1", "luna")], hiatus: [carta("a2", "espada")] },
      { ...zonas, hiatus: [carta("b1", "sol"), carta("b2", "espada")] },
    ],
    defs: { luna: { tipo: "vtuber", slug: "luna" }, sol: { tipo: "vtuber", slug: "sol" }, espada: { tipo: "arma" } },
  } as unknown as Estado;
  const eventos = [
    { tipo: "jugar", jugador: 0, uid: "a1" },
    { tipo: "jugar", jugador: 0, uid: "a1" },
    { tipo: "jugar", jugador: 0, uid: "a2" },
    { tipo: "ataque", jugador: 0 },
    { tipo: "dano_jugador", jugador: 1, n: 4 },
    { tipo: "hiatus", jugador: 1, uid: "b1" },
    { tipo: "hiatus", jugador: 1, uid: "b2" },
  ] as unknown as Evento[];
  const cuentas: [Actuacion, Actuacion] = [actuacionVacia(), actuacionVacia()];
  contar(cuentas, estado, eventos);
  expect(cuentas[0]).toEqual({ conteo: { cartas: 3, vtubers: 2, apoyo: 1, ataques: 1, dano: 4, hiatus: 1 }, slugs: ["luna"] });
  expect(cuentas[1]).toEqual(actuacionVacia());
});
