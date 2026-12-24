#!/usr/bin/env node
// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/**
 * Cuánto esperan las visitas REALES hasta ver las cartas del catálogo y la mesa del juego, por mes y dispositivo
 * (`lib/esperas.mjs`). Es el dato que las mediciones en un celular simulado no dan. Solo lee.
 *
 *   npm run informe:velocidad           tabla
 *   npm run informe:velocidad -- --json
 */
import { historial } from "../lib/clientes-historial.mjs";

const NOMBRES = {
  "cartas-movil": "Cartas, celular",
  "cartas-escritorio": "Cartas, escritorio",
  "mesa-movil": "Mesa del juego, celular",
  "mesa-escritorio": "Mesa del juego, escritorio",
};

const filas = (await historial()).flatMap(({ mes, esperas }) =>
  Object.entries(esperas).map(([grupo, e]) => ({ mes, que: NOMBRES[grupo], visitas: e.visitas, mediana_s: e.mediana_s, p75_s: e.p75_s })),
);
if (process.argv.includes("--json")) {
  console.log(JSON.stringify(filas, null, 2));
} else if (filas.length) {
  console.table(filas);
  console.log("mediana_s: la mitad espera como mucho esto. p75_s: 3 de cada 4.");
} else {
  console.log("Todavía no hay visitas medidas.");
}
