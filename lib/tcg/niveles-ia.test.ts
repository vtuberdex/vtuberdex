// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/** Niveles de la IA: se comprueban jugando partidas enteras contra la normal. */
import { expect, test } from "vitest";

import { armarMazo, CARTAS_DE_APOYO, cartaDeFicha, type FichaTcg } from "./cartas";
import { aplicarAccion, crearPartida, hayElecciones } from "./motor";
import { decidirConNivel, type NivelIa } from "./niveles-ia";
import type { Estado, JugadorId } from "./tipos";

const ficha = (i: number): FichaTcg => ({
  slug: `v-${i}`,
  nombre: `V${i}`,
  dex: i,
  color: null,
  imagen: null,
  facciones: [],
  stats: null,
  powerScore: null,
  premium: null,
  habilidades: [],
});

function generador(semilla: number) {
  let x = semilla;
  return () => (x = (x * 16807) % 2147483647) / 2147483647;
}

function partida(semilla: number): Estado {
  const azar = generador(semilla);
  const mitad = (desde: number) => Array.from({ length: 12 }, (_, i) => cartaDeFicha(ficha(desde + i)));
  const [a, b] = [mitad(semilla), mitad(semilla + 100)];
  return crearPartida({
    defs: [...a, ...b, ...CARTAS_DE_APOYO],
    mazos: [armarMazo(a, CARTAS_DE_APOYO, azar), armarMazo(b, CARTAS_DE_APOYO, azar)],
    semilla,
    primero: (semilla & 1) as JugadorId,
  }).estado;
}

const quienDecide = (e: Estado): JugadorId =>
  e.fase === "mulligan"
    ? e.jugadores[0].manoAceptada
      ? 1
      : 0
    : hayElecciones(e)
      ? (e.elecciones?.[0].jugador as JugadorId)
      : e.pendiente?.tipo === "respuesta"
        ? e.pendiente.defensor
        : e.activo;

/** Sin límite de tiempo: con él, lo que alcanza a mirar la difícil dependería de lo rápida que sea la máquina. */
const SIN_PRISA = Number.POSITIVE_INFINITY;

/** Partidas que gana `nivel` contra la normal. */
function victorias(nivel: NivelIa, partidas: number): number {
  let ganadas = 0;
  for (let p = 1; p <= partidas; p++) {
    const azar = generador(p * 97);
    let e = partida(p * 31);
    for (let i = 0; i < 3000 && e.fase !== "fin"; i++) {
      const j = quienDecide(e);
      const accion = decidirConNivel(e, j, j === 0 ? nivel : "normal", azar, SIN_PRISA);
      const r = accion && aplicarAccion(e, accion);
      // Todo lo que decide tiene que ser legal.
      expect(r && !r.error).toBe(true);
      e = (r as NonNullable<typeof r>).estado;
    }
    ganadas += Number(e.ganador === 0);
  }
  return ganadas;
}

test("la fácil pierde casi siempre contra la normal", () => {
  expect(victorias("facil", 30)).toBeLessThan(13);
}, 30_000);

test("la difícil juega partidas enteras con jugadas legales y le gana a la normal más de la mitad", () => {
  expect(victorias("dificil", 12)).toBeGreaterThan(6);
}, 120_000);

test("pensar no toca la partida de verdad", () => {
  let e = partida(5);
  while (e.fase === "mulligan") {
    e = aplicarAccion(e, { tipo: "aceptar_mano", jugador: quienDecide(e) }).estado;
  }
  const antes = JSON.stringify(e);
  decidirConNivel(e, e.activo, "dificil", generador(3));
  expect(JSON.stringify(e)).toBe(antes);
});
