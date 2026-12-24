// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/**
 * Metas del Duelo Aleatorio que dan sobres: la primera victoria del día, tres misiones diarias, la racha de días
 * jugando y el evento de la semana. Puro: todo se CALCULA de las partidas anotadas (`server/src/tcg-partidas.mjs`),
 * no hay contadores guardados que se puedan desajustar. Entregar cada sobre una sola vez lo asegura su `origen`.
 *
 * El día es el de Chile, como los likes. Ninguna meta depende de tener una carta concreta: quien empieza con el
 * mazo inicial puede cumplirlas todas.
 */
import type { Conteo, Metrica } from "./conteo";

export type PartidaAnotada = { dia: string; resultado: "victoria" | "derrota" | "empate"; conteo: Conteo };

/** Algo que se consigue al terminar una partida: una meta que dio sobre, un nivel de maestría, los fans de la temporada o un título. */
export type Logro = { tipo: "sobre" | "maestria" | "fans" | "titulo"; texto: string };

type Meta = { id: string; texto: string; metrica: Metrica | "duelos" | "victorias"; meta: number };
export type Avance = { id: string; texto: string; meta: number; hecho: number };

/** Lo que pide cada misión: entre una y dos partidas normales (medido: 26 cartas, 21 ataques y 21 PV por partida). */
const DIARIAS: readonly Meta[] = [
  { id: "duelos", texto: "Juega 2 duelos", metrica: "duelos", meta: 2 },
  { id: "cartas", texto: "Juega 30 cartas", metrica: "cartas", meta: 30 },
  { id: "vtubers", texto: "Baja 20 VTubers a la mesa", metrica: "vtubers", meta: 20 },
  { id: "apoyo", texto: "Juega 12 Armas, Escenarios o Canjes", metrica: "apoyo", meta: 12 },
  { id: "ataques", texto: "Ataca 25 veces", metrica: "ataques", meta: 25 },
  { id: "dano", texto: "Quita 25 PV a tus rivales", metrica: "dano", meta: 25 },
  { id: "hiatus", texto: "Manda 15 VTubers rivales al Hiatus", metrica: "hiatus", meta: 15 },
];
export const MISIONES_POR_DIA = 3;

/** Evento de cada semana, por turnos: unas diez partidas. */
const EVENTOS: readonly (Meta & { nombre: string })[] = [
  { id: "debuts", nombre: "Semana de debuts", texto: "Baja 120 VTubers a la mesa", metrica: "vtubers", meta: 120 },
  { id: "raid", nombre: "Semana de raid", texto: "Quita 180 PV a tus rivales", metrica: "dano", meta: 180 },
  { id: "hiatus", nombre: "Semana del Hiatus", texto: "Manda 90 VTubers rivales al Hiatus", metrica: "hiatus", meta: 90 },
  { id: "utileria", nombre: "Semana de utilería", texto: "Juega 80 Armas, Escenarios o Canjes", metrica: "apoyo", meta: 80 },
  { id: "campeones", nombre: "Semana de campeones", texto: "Gana 5 duelos", metrica: "victorias", meta: 5 },
];
export const SOBRES_POR_EVENTO = 2;
/** Cada cuántos días seguidos jugando la racha da un sobre. */
export const DIAS_DE_RACHA = 7;

const DIA_MS = 24 * 60 * 60 * 1000;
const enChile = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Santiago", year: "numeric", month: "2-digit", day: "2-digit" });

/** `AAAA-MM-DD` en Chile. */
export const diaDe = (ms: number) => enChile.format(ms);
/** Suma días a una fecha. En UTC a propósito: es aritmética de calendario, sin cambios de hora. */
export const sumarDias = (dia: string, n: number) => new Date(Date.parse(`${dia}T00:00:00Z`) + n * DIA_MS).toISOString().slice(0, 10);
/** El lunes de la semana de ese día. */
export const lunesDe = (dia: string) => sumarDias(dia, -((new Date(`${dia}T00:00:00Z`).getUTCDay() + 6) % 7));

/** Número estable a partir de un texto (FNV-1a): las misiones de un día son las mismas en cada petición. */
export function huella(texto: string): number {
  let h = 0x811c9dc5;
  for (const c of texto) {
    h = Math.imul(h ^ (c.codePointAt(0) as number), 0x01000193) >>> 0;
  }
  return h;
}

/** Las tres del día, iguales para todos: así se pueden comentar. */
export function misionesDe(dia: string): Meta[] {
  return [...DIARIAS].sort((a, b) => huella(`${dia}:${a.id}`) - huella(`${dia}:${b.id}`)).slice(0, MISIONES_POR_DIA);
}

export function eventoDe(lunes: string) {
  const semana = Math.floor(Date.parse(`${lunes}T00:00:00Z`) / (7 * DIA_MS));
  return EVENTOS[semana % EVENTOS.length];
}

const avance = ({ id, texto, metrica, meta }: Meta, partidas: PartidaAnotada[]): Avance => {
  const vale = (p: PartidaAnotada) => (metrica === "duelos" ? 1 : metrica === "victorias" ? Number(p.resultado === "victoria") : p.conteo[metrica]);
  return { id, texto, meta, hecho: Math.min(meta, partidas.reduce((a, p) => a + vale(p), 0)) };
};
const cumplida = (a: Avance) => a.hecho >= a.meta;

/** Días seguidos jugando hasta hoy. Si hoy aún no se juega, sigue viva la de ayer. `dias` va del más nuevo al más viejo. */
export function rachaDe(dias: string[], hoy: string): number {
  const jugados = new Set(dias);
  let dia = jugados.has(hoy) ? hoy : sumarDias(hoy, -1);
  let n = 0;
  while (jugados.has(dia)) {
    n += 1;
    dia = sumarDias(dia, -1);
  }
  return n;
}

/** Su mejor marca de días seguidos. `dias` puede venir en cualquier orden. */
export function mejorRachaDe(dias: string[]): number {
  const jugados = new Set(dias);
  let mejor = 0;
  for (const dia of jugados) {
    // Solo se cuenta desde el primer día de cada racha.
    if (!jugados.has(sumarDias(dia, -1))) {
      let n = 1;
      while (jugados.has(sumarDias(dia, n))) {
        n += 1;
      }
      mejor = Math.max(mejor, n);
    }
  }
  return mejor;
}

export type Progreso = {
  primeraVictoria: boolean;
  misiones: Avance[];
  racha: { dias: number; hoy: boolean };
  evento: Avance & { nombre: string; diasRestantes: number };
};

/** `partidas`: al menos las de esta semana. `dias`: los días en que se jugó, para la racha. */
export function progresoDe(partidas: PartidaAnotada[], dias: string[], hoy: string): Progreso {
  const lunes = lunesDe(hoy);
  const deHoy = partidas.filter((p) => p.dia === hoy);
  const semanales = partidas.filter((p) => p.dia >= lunes && p.dia <= hoy);
  const evento = eventoDe(lunes);
  return {
    primeraVictoria: deHoy.some((p) => p.resultado === "victoria"),
    misiones: misionesDe(hoy).map((m) => avance(m, deHoy)),
    racha: { dias: rachaDe(dias, hoy), hoy: dias.includes(hoy) },
    evento: {
      ...avance(evento, semanales),
      nombre: evento.nombre,
      diasRestantes: Math.round((Date.parse(`${sumarDias(lunes, 7)}T00:00:00Z`) - Date.parse(`${hoy}T00:00:00Z`)) / DIA_MS),
    },
  };
}

/** Los sobres que ya se ganaron con ese progreso: `origen` (no se repite nunca) y cómo se le cuenta al jugador. */
export function premiosDe(p: Progreso, hoy: string): { origen: string; texto: string }[] {
  const premios: { origen: string; texto: string }[] = [];
  if (p.primeraVictoria) {
    premios.push({ origen: `primera:${hoy}`, texto: "Primera victoria del día" });
  }
  if (p.misiones.every(cumplida)) {
    premios.push({ origen: `diaria:${hoy}`, texto: "Misiones de hoy completas" });
  }
  if (p.racha.hoy && p.racha.dias % DIAS_DE_RACHA === 0) {
    premios.push({ origen: `racha:${hoy}`, texto: `${p.racha.dias} días seguidos jugando` });
  }
  if (cumplida(p.evento)) {
    for (let i = 1; i <= SOBRES_POR_EVENTO; i++) {
      premios.push({ origen: `evento:${lunesDe(hoy)}:${i}`, texto: p.evento.nombre });
    }
  }
  return premios;
}
