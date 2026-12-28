// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/**
 * Cuántos sobres de duelo se pueden ganar todavía y cuándo vuelven los demás (mad, 2026-12-28: «una cuenta regresiva para
 * saber cuándo hayan transcurrido las 24 horas»). El tope NO se reinicia de golpe: cada cupo vuelve a las 24 h de haber
 * ganado ese sobre, así que quien ganó 8 por la tarde y 2 por la noche recupera 8 y, horas después, los otros 2.
 */
import { SOBRES_POR_DIA } from "./coleccion";

/** Lo que dijo el servidor y a qué hora de este aparato llegó: se cuenta desde ahí, sin fiarse de que su reloj vaya bien. */
export type CuposRecibidos = { cupos: number[]; recibido: number };
export const recibirCupos = (cupos: number[]): CuposRecibidos => ({ cupos, recibido: Date.now() });

export type Cupo = {
  libres: number;
  /** Ms hasta el próximo que vuelve y hasta tenerlos todos; `null` = no falta ninguno. */
  proximo: number | null;
  todos: number | null;
};

/** `cupos`: lo que faltaba para cada uno, de menor a mayor, cuando lo dijo el servidor; `pasado`: los ms desde entonces. */
export function cupoTras(cupos: readonly number[], pasado: number, tope = SOBRES_POR_DIA): Cupo {
  const faltan = cupos.map((ms) => ms - pasado).filter((ms) => ms > 0);
  // Si el tope baja algún día, habrá más gastados que cupos: el primero que se nota es el que deja la cuenta por debajo.
  const sobran = Math.max(0, faltan.length - tope);
  return { libres: Math.max(0, tope - faltan.length), proximo: faltan[sobran] ?? null, todos: faltan.at(-1) ?? null };
}

/** `4:03:09`. Hacia arriba: en 0:00:00 el cupo ya está. */
export function reloj(ms: number): string {
  const s = Math.ceil(ms / 1000);
  const dos = (n: number) => String(n).padStart(2, "0");
  return `${Math.floor(s / 3600)}:${dos(Math.floor(s / 60) % 60)}:${dos(s % 60)}`;
}
