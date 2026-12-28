// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
import { expect, test } from "vitest";

import { jefeDe, mazoDeJefe, PV_DEL_JEFE, type Candidata } from "./jefe";
import { aplicarAccion, crearPartida } from "./motor";
import { pvMaximo } from "./reglas";
import type { DefCarta, Rareza } from "./tipos";

const carta = (id: number, rareza: Rareza, facciones: string[] = []): Candidata => ({
  id,
  def: { codigo: `V${id}`, slug: `v-${id}`, nombre: `V${id}`, tipo: "vtuber", coste: 1, rareza, facciones, salud: 1, ataque: 1, defensa: 1, texto: "" } as unknown as DefCarta,
});
const RAREZAS: Rareza[] = ["normal", "rara", "epica", "legendaria"];
const vtubers = Array.from({ length: 80 }, (_, i) => carta(i + 1, RAREZAS[i % 4], i % 8 < 4 ? ["lunares"] : []));
const apoyos = Array.from({ length: 20 }, (_, i) => ({ codigo: `S${i}`, nombre: `S${i}`, tipo: "hechizo", coste: 1, rareza: "normal", texto: "", facciones: [] }) as unknown as DefCarta);

test("el jefe es una Legendaria, el mismo toda la semana y otro a la siguiente", () => {
  const semanas = ["2026-12-21", "2026-12-28", "2027-01-04", "2027-01-11", "2027-01-18"].map((l) => jefeDe(l, vtubers) as Candidata);
  expect(semanas.every((j) => j.def.rareza === "legendaria")).toBe(true);
  expect(new Set(semanas.map((j) => j.id)).size).toBeGreaterThan(2);
  expect(jefeDe("2026-12-21", [...vtubers].reverse())).toBe(semanas[0]);
  // Una ficha que se va no cambia al jefe, salvo que sea él.
  const otra = vtubers.find((v) => v.def.rareza === "legendaria" && v.id !== semanas[0].id) as Candidata;
  expect(jefeDe("2026-12-21", vtubers.filter((v) => v !== otra))).toBe(semanas[0]);
  expect(jefeDe("2026-12-21", vtubers.filter((v) => v.def.rareza !== "legendaria"))).toBeUndefined();
});

test("su mazo es de 40, fijo toda la semana, y lo acompaña primero la gente de su facción", () => {
  const jefe = vtubers.find((v) => v.def.rareza === "legendaria" && v.def.facciones?.length) as Candidata;
  const mazo = mazoDeJefe(jefe, vtubers, apoyos, "2026-12-21");
  expect(mazo.codigos).toHaveLength(40);
  expect(mazo.codigos).toContain(jefe.def.codigo);
  expect(mazoDeJefe(jefe, vtubers, apoyos, "2026-12-21").codigos).toEqual(mazo.codigos);
  const suyos = mazo.defs.filter((d) => d.tipo === "vtuber");
  expect(suyos.every((d) => d.facciones?.includes("lunares"))).toBe(true);
});

test("empieza con más PV que tú", () => {
  const { codigos, defs } = mazoDeJefe(vtubers[3], vtubers, apoyos, "2026-12-21");
  const { estado } = crearPartida({ defs, mazos: [codigos, codigos], semilla: 1, reglas: { pvJefe: PV_DEL_JEFE } });
  expect(estado.jugadores.map((j) => j.pv)).toEqual([30, PV_DEL_JEFE]);
  expect([pvMaximo(estado.reglas, 0), pvMaximo(estado.reglas, 1)]).toEqual([30, PV_DEL_JEFE]);
  expect(aplicarAccion(estado, { tipo: "aceptar_mano", jugador: 0 }).error).toBeUndefined();
});
