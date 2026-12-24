// @vitest-environment node
/** Copia de las salas en la base: qué versión gana y cuándo caducan (rehacer la partida se prueba en `salas.test.ts`). */
import { DatabaseSync } from "node:sqlite";

import { beforeEach, describe, expect, it } from "vitest";

import { ejecutorSqlite } from "@/server/src/solicitudes.mjs";
import { borrarSalaTcg, guardarSalaTcg, leerSalaTcg, podarSalasTcg, VIDA_SALA_MS } from "@/server/src/tcg-salas.mjs";

import { SALA_INACTIVA_MS } from "./salas";

let db: DatabaseSync;
let ejecutor: ReturnType<typeof ejecutorSqlite>;
beforeEach(() => {
  db = new DatabaseSync(":memory:");
  ejecutor = ejecutorSqlite(db);
});

describe("tcg_sala", () => {
  it("guarda, actualiza y borra", async () => {
    expect(await leerSalaTcg(ejecutor, "ABC")).toBeNull();
    await guardarSalaTcg(ejecutor, { codigo: "ABC", version: 1, datos: "uno" });
    await guardarSalaTcg(ejecutor, { codigo: "ABC", version: 2, datos: "dos" });
    expect(await leerSalaTcg(ejecutor, "ABC")).toBe("dos");
    await borrarSalaTcg(ejecutor, "ABC");
    expect(await leerSalaTcg(ejecutor, "ABC")).toBeNull();
  });

  it("una escritura que llega tarde no pisa a una versión más nueva", async () => {
    await guardarSalaTcg(ejecutor, { codigo: "ABC", version: 5, datos: "nueva" });
    await guardarSalaTcg(ejecutor, { codigo: "ABC", version: 4, datos: "vieja" });
    expect(await leerSalaTcg(ejecutor, "ABC")).toBe("nueva");
  });

  it("caduca con el mismo plazo que en memoria y la poda solo borra las caducadas", async () => {
    expect(VIDA_SALA_MS).toBe(SALA_INACTIVA_MS);
    const ahora = 10 * VIDA_SALA_MS;
    await guardarSalaTcg(ejecutor, { codigo: "VIEJA", version: 1, datos: "x" }, ahora - VIDA_SALA_MS - 1);
    await guardarSalaTcg(ejecutor, { codigo: "VIVA", version: 1, datos: "y" }, ahora - 1000);
    expect(await leerSalaTcg(ejecutor, "VIEJA", ahora)).toBeNull();
    await podarSalasTcg(ejecutor, ahora);
    expect(db.prepare("SELECT codigo FROM tcg_sala").all()).toEqual([{ codigo: "VIVA" }]);
  });
});
