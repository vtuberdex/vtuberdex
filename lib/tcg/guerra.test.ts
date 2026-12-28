// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
import { expect, test } from "vitest";

import { ganadorasDe, marcadorDe, MEJORES_POR_BANDO, rivalesDe, type Eleccion } from "./guerra";
import { FANS, FANS_POR_DIA } from "./temporadas";

const facciones = ["alba", "bruma", "coral", "duna", "eco"].map((slug) => ({ slug, nombre: slug, icono: null, vtubers: 12 }));
const LUNES = "2026-12-21";
const dia = (cuenta: string, d: string, persona: number) => ({ cuenta, dia: d, persona, ia: 0, empates: 0, derrotas: 0 });
const de = (cuenta: string, faccion: string, d = LUNES): Eleccion => ({ cuenta, faccion, dia: d });

test("cada semana luchan dos distintas, las mismas para todos, y las muy chicas no salen", () => {
  const semana = rivalesDe(LUNES, facciones)!;
  expect(semana[0].slug).not.toBe(semana[1].slug);
  expect(rivalesDe(LUNES, [...facciones].reverse())).toEqual(semana);
  const pares = ["2026-12-28", "2027-01-04", "2027-01-11", "2027-01-18"].map((l) => rivalesDe(l, facciones)!.map((f) => f.slug).join());
  expect(new Set(pares).size).toBeGreaterThan(1);
  expect(rivalesDe(LUNES, facciones.map((f, i) => ({ ...f, vtubers: i ? 3 : 12 })))).toBeNull();
});

test("los fans cuentan desde el día en que eligió, con el tope de cada día", () => {
  const { bandos, aportes } = marcadorDe(
    [de("ana", "alba", "2026-12-23"), de("beto", "bruma")],
    [dia("ana", "2026-12-21", 5), dia("ana", "2026-12-23", 1), dia("beto", "2026-12-22", 50), dia("sinbando", "2026-12-22", 5)],
  );
  expect(aportes).toEqual(new Map([["ana", FANS.persona], ["beto", FANS_POR_DIA]]));
  expect(bandos.get("alba")).toEqual({ puntos: FANS.persona, jugadores: 1 });
});

test("suman los mejores de cada bando: ser más no basta para ganar", () => {
  const muchos = Array.from({ length: 12 }, (_, i) => `m${i}`);
  const pocos = Array.from({ length: MEJORES_POR_BANDO }, (_, i) => `p${i}`);
  const m = marcadorDe(
    [...muchos.map((c) => de(c, "alba")), ...pocos.map((c) => de(c, "bruma"))],
    [...muchos.map((c) => dia(c, LUNES, 1)), ...pocos.map((c) => dia(c, LUNES, 2))],
  );
  expect(ganadorasDe(m)).toEqual(["bruma"]);
  expect(m.bandos.get("alba")).toEqual({ puntos: MEJORES_POR_BANDO * FANS.persona, jugadores: 12 });
});

test("con empate ganan las dos; sin partidas, ninguna", () => {
  const elecciones = [de("ana", "alba"), de("beto", "bruma")];
  expect(ganadorasDe(marcadorDe(elecciones, [dia("ana", LUNES, 1), dia("beto", LUNES, 1)]))).toEqual(["alba", "bruma"]);
  expect(ganadorasDe(marcadorDe(elecciones, []))).toEqual([]);
});
