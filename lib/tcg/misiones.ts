// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/**
 * Metas del Duelo Aleatorio que dan sobres: la primera victoria del día, tres misiones diarias, la racha de días
 * jugando y el evento de la semana. Puro: todo se CALCULA de las partidas anotadas (`server/src/tcg-partidas.mjs`),
 * no hay contadores guardados que se puedan desajustar. Entregar cada sobre una sola vez lo asegura su `origen`.
 *
 * El día es el de Chile, como los likes. Ninguna meta depende de tener una carta concreta: quien empieza con el
 * mazo inicial puede cumplirlas todas.
 */
import { diaDe, lunesDe, sumarDias } from "@/shared/tcg-dias.mjs";
import { MISIONES_POR_DIA, textoDeMeta, type MetricaDeMeta } from "@/shared/tcg-metas.mjs";

import type { Conteo } from "./conteo";

export { diaDe, lunesDe, MISIONES_POR_DIA, sumarDias };

export type PartidaAnotada = { dia: string; resultado: "victoria" | "derrota" | "empate"; conteo: Conteo };

/** Algo que se consigue al terminar una partida: una meta que dio sobre, un nivel de maestría, los fans de la temporada, fragmentos lunares o un título. */
export type Logro = { tipo: "sobre" | "maestria" | "fans" | "lunar" | "titulo"; texto: string };

export type Meta = { metrica: MetricaDeMeta; meta: number };
export type EventoSemanal = Meta & { nombre: string; sobres: number };
/** Lo puesto en el mantenedor para ese día (`server/src/tcg-metas.mjs`); `null` = lo de siempre. */
export type MetasPropias = { evento: EventoSemanal | null; misiones: Meta[] | null };
const LAS_DE_SIEMPRE: MetasPropias = { evento: null, misiones: null };

export type Avance = { id: string; texto: string; meta: number; hecho: number };

/** Lo que pide cada misión: entre una y dos partidas normales (medido: 26 cartas, 21 ataques y 21 PV por partida). */
export const DIARIAS: readonly Meta[] = [
  { metrica: "duelos", meta: 2 },
  { metrica: "cartas", meta: 30 },
  { metrica: "vtubers", meta: 20 },
  { metrica: "apoyo", meta: 12 },
  { metrica: "ataques", meta: 25 },
  { metrica: "dano", meta: 25 },
  { metrica: "hiatus", meta: 15 },
];

/** Eventos por turnos, para las semanas en que nadie preparó uno en el mantenedor: unas diez partidas. */
const EVENTOS: readonly EventoSemanal[] = [
  { nombre: "Semana de debuts", metrica: "vtubers", meta: 120, sobres: 2 },
  { nombre: "Semana de raid", metrica: "dano", meta: 180, sobres: 2 },
  { nombre: "Semana del Hiatus", metrica: "hiatus", meta: 90, sobres: 2 },
  { nombre: "Semana de utilería", metrica: "apoyo", meta: 80, sobres: 2 },
  { nombre: "Semana de campeones", metrica: "victorias", meta: 5, sobres: 2 },
];
const DIA_MS = 24 * 60 * 60 * 1000;
/** Cada cuántos días seguidos jugando la racha da un sobre. */
export const DIAS_DE_RACHA = 7;

/** Número estable a partir de un texto (FNV-1a): las misiones de un día son las mismas en cada petición. */
export function huella(texto: string): number {
  let h = 0x811c9dc5;
  for (const c of texto) {
    h = Math.imul(h ^ (c.codePointAt(0) as number), 0x01000193) >>> 0;
  }
  return h;
}

/** Las tres del día, iguales para todos: así se pueden comentar. */
export function misionesDe(dia: string, lista: readonly Meta[] = DIARIAS): Meta[] {
  return [...lista].sort((a, b) => huella(`${dia}:${a.metrica}`) - huella(`${dia}:${b.metrica}`)).slice(0, MISIONES_POR_DIA);
}

/** El evento que le toca por turno a esa semana. */
export function eventoDe(lunes: string): EventoSemanal {
  const semana = Math.floor(Date.parse(`${lunes}T00:00:00Z`) / (7 * DIA_MS));
  return EVENTOS[semana % EVENTOS.length];
}

const avance = ({ metrica, meta }: Meta, partidas: PartidaAnotada[]): Avance => {
  const vale = (p: PartidaAnotada) => (metrica === "duelos" ? 1 : metrica === "victorias" ? Number(p.resultado === "victoria") : p.conteo[metrica]);
  return { id: metrica, texto: textoDeMeta(metrica, meta), meta, hecho: Math.min(meta, partidas.reduce((a, p) => a + vale(p), 0)) };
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
  evento: Avance & { nombre: string; sobres: number; diasRestantes: number };
};

/** `partidas`: al menos las de esta semana. `dias`: los días en que se jugó, para la racha. */
export function progresoDe(partidas: PartidaAnotada[], dias: string[], hoy: string, propias: MetasPropias = LAS_DE_SIEMPRE): Progreso {
  const lunes = lunesDe(hoy);
  const deHoy = partidas.filter((p) => p.dia === hoy);
  const semanales = partidas.filter((p) => p.dia >= lunes && p.dia <= hoy);
  const evento = propias.evento ?? eventoDe(lunes);
  return {
    primeraVictoria: deHoy.some((p) => p.resultado === "victoria"),
    misiones: misionesDe(hoy, propias.misiones ?? DIARIAS).map((m) => avance(m, deHoy)),
    racha: { dias: rachaDe(dias, hoy), hoy: dias.includes(hoy) },
    evento: {
      ...avance(evento, semanales),
      nombre: evento.nombre,
      sobres: evento.sobres,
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
    for (let i = 1; i <= p.evento.sobres; i++) {
      premios.push({ origen: `evento:${lunesDe(hoy)}:${i}`, texto: p.evento.nombre });
    }
  }
  return premios;
}
