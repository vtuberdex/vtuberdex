// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/** Metas del Duelo Aleatorio: días de Chile, misiones, racha, evento y qué sobres se ganan. */
import { describe, expect, test } from "vitest";

import { actuacionVacia, type Conteo } from "./conteo";
import { diaDe, eventoDe, lunesDe, MISIONES_POR_DIA, mejorRachaDe, misionesDe, premiosDe, progresoDe, rachaDe, sumarDias, type PartidaAnotada } from "./misiones";

const HOY = "2026-12-24"; // jueves
const partida = (dia: string, resultado: PartidaAnotada["resultado"] = "derrota", conteo: Partial<Conteo> = {}): PartidaAnotada => ({
  dia,
  resultado,
  conteo: { ...actuacionVacia().conteo, ...conteo },
});
const TODO = { cartas: 999, vtubers: 999, apoyo: 999, ataques: 999, dano: 999, hiatus: 999 };
const origenes = (partidas: PartidaAnotada[], dias = [HOY]) => premiosDe(progresoDe(partidas, dias, HOY), HOY).map((p) => p.origen);

describe("calendario", () => {
  test("el día es el de Chile, no el del servidor", () => {
    expect(diaDe(Date.parse("2026-12-24T02:30:00Z"))).toBe("2026-12-23");
    expect(diaDe(Date.parse("2026-12-24T03:30:00Z"))).toBe("2026-12-24");
  });
  test("la semana empieza el lunes, también en domingo y al cambiar de año", () => {
    expect(["2026-12-21", HOY, "2026-12-27", "2027-01-01"].map(lunesDe)).toEqual(["2026-12-21", "2026-12-21", "2026-12-21", "2026-12-28"]);
  });
});

describe("misiones y evento", () => {
  test("son tres distintas, estables en el día y todas acaban saliendo", () => {
    const vistas = new Set<string>();
    for (let i = 0; i < 60; i++) {
      const dia = sumarDias(HOY, i);
      const ids = misionesDe(dia).map((m) => m.metrica);
      expect(new Set(ids).size).toBe(MISIONES_POR_DIA);
      expect(misionesDe(dia).map((m) => m.metrica)).toEqual(ids);
      ids.forEach((id) => vistas.add(id));
    }
    expect(vistas.size).toBe(7);
  });
  test("el evento cambia cada semana", () => {
    expect(eventoDe("2026-12-21").metrica).not.toBe(eventoDe("2026-12-28").metrica);
  });
  test("solo cuentan las partidas de hoy para el día y las de la semana para el evento", () => {
    const p = progresoDe([partida("2026-12-20", "victoria", TODO), partida("2026-12-23", "victoria", { ...TODO, dano: 5 })], [], HOY);
    expect(p.primeraVictoria).toBe(false);
    expect(p.misiones.every((m) => m.hecho === 0)).toBe(true);
    const evento = eventoDe("2026-12-21");
    expect(p.evento.hecho).toBe(evento.metrica === "victorias" ? 1 : evento.metrica === "dano" ? 5 : evento.meta);
    expect(p.evento.diasRestantes).toBe(4);
  });
});

describe("lo puesto en el mantenedor", () => {
  const evento = { nombre: "Semana de Nio", metrica: "dano", meta: 40, sobres: 3 } as const;
  test("manda sobre lo de siempre, y el texto sale de la meta", () => {
    const misiones = [{ metrica: "victorias", meta: 1 }, { metrica: "dano", meta: 10 }, { metrica: "cartas", meta: 5 }] as const;
    const p = progresoDe([partida(HOY, "victoria", { dano: 45, cartas: 5 })], [HOY], HOY, { evento, misiones: [...misiones] });
    expect(p.misiones.map((m) => m.texto).sort()).toEqual(["Gana 1 duelo", "Juega 5 cartas", "Quita 10 PV a tus rivales"]);
    expect(p.evento).toMatchObject({ nombre: "Semana de Nio", texto: "Quita 40 PV a tus rivales", hecho: 40, sobres: 3 });
    expect(premiosDe(p, HOY).filter((x) => x.origen.startsWith("evento:"))).toHaveLength(3);
  });
  test("solo cambia lo que se puso", () => {
    const p = progresoDe([], [], HOY, { evento, misiones: null });
    expect(p.misiones).toEqual(progresoDe([], [], HOY).misiones);
  });
});

describe("racha", () => {
  test("sigue viva si hoy todavía no se juega y se corta al faltar un día", () => {
    expect(rachaDe(["2026-12-24", "2026-12-23", "2026-12-22"], HOY)).toBe(3);
    expect(rachaDe(["2026-12-23", "2026-12-22"], HOY)).toBe(2);
    expect(rachaDe(["2026-12-22", "2026-12-21"], HOY)).toBe(0);
  });
});

describe("premios", () => {
  test("perder sin cumplir nada no da sobres", () => {
    expect(origenes([partida(HOY)])).toEqual([]);
  });
  test("primera victoria, misiones y evento dan los suyos, con un origen por día o semana", () => {
    expect(origenes([partida(HOY, "victoria")])).toEqual([`primera:${HOY}`]);
    const muchas = Array.from({ length: 5 }, () => partida(HOY, "victoria", TODO));
    expect(origenes(muchas)).toEqual([`primera:${HOY}`, `diaria:${HOY}`, "evento:2026-12-21:1", "evento:2026-12-21:2"]);
  });
  test("la racha premia cada 7 días, y solo el día en que se juega", () => {
    const dias = (n: number, desde = HOY) => Array.from({ length: n }, (_, i) => sumarDias(desde, -i));
    expect(origenes([partida(HOY)], dias(7))).toEqual([`racha:${HOY}`]);
    expect(origenes([partida(HOY)], dias(8))).toEqual([]);
    expect(origenes([], dias(7, "2026-12-23"))).toEqual([]);
  });
});

test("la mejor racha de días no es la de ahora, sino la más larga", () => {
  expect(mejorRachaDe([])).toBe(0);
  expect(mejorRachaDe(["2026-12-24", "2026-12-03", "2026-12-01", "2026-12-02", "2026-11-30"])).toBe(4);
});
