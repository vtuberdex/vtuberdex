// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/** Calendario del TCG: el día es el de Chile y la semana empieza el lunes. JS puro: lo usan el juego, el servidor y el mantenedor. */
const DIA_MS = 24 * 60 * 60 * 1000;
const enChile = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Santiago", year: "numeric", month: "2-digit", day: "2-digit" });

/** `AAAA-MM-DD` en Chile. @param {number} ms */
export const diaDe = (ms) => enChile.format(ms);
/** Suma días a una fecha. En UTC a propósito: es aritmética de calendario, sin cambios de hora. @param {string} dia @param {number} n */
export const sumarDias = (dia, n) => new Date(Date.parse(`${dia}T00:00:00Z`) + n * DIA_MS).toISOString().slice(0, 10);
/** El lunes de la semana de ese día. @param {string} dia */
export const lunesDe = (dia) => sumarDias(dia, -((new Date(`${dia}T00:00:00Z`).getUTCDay() + 6) % 7));
const enLetras = new Intl.DateTimeFormat("es", { day: "numeric", month: "long", timeZone: "UTC" });
/** «9 de enero». @param {string} dia */
export const fechaLarga = (dia) => (esDia(dia) ? enLetras.format(Date.parse(`${dia}T00:00:00Z`)) : "…");
/** ¿Es una fecha `AAAA-MM-DD` que existe? @param {unknown} dia */
export const esDia = (dia) => typeof dia === "string" && /^\d{4}-\d{2}-\d{2}$/.test(dia) && !Number.isNaN(Date.parse(`${dia}T00:00:00Z`)) && sumarDias(dia, 0) === dia;
