// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/**
 * La Copa: un torneo por eliminación cada sábado a la misma hora, en directo y con partidas rápidas. Puro.
 *
 * Con día y hora fijos los jugadores coinciden: con uno abierto toda la semana, casi nunca habría dos a la vez. Los
 * puestos que faltan hasta una potencia de dos los ocupa la IA, así que hay copa aunque se apunte uno solo.
 */
import { diaDe, huella, lunesDe, sumarDias } from "./misiones";

/** Hora de Chile. */
export const HORA_DE_LA_COPA = 21;
export const JUGADORES_MINIMOS = 4;
export const JUGADORES_MAXIMOS = 32;
/** Lo que puede durar un duelo antes de que se decida por PV: si no, dos que se alargan paran a todos. */
export const RONDA_MS = 25 * 60_000;
/** Entre una ronda y la siguiente, para volver al cuadro y respirar. */
export const DESCANSO_MS = 60_000;

/** La de una fecha: el sábado de su semana. Hasta el domingo se ve cómo quedó y el lunes se abre la siguiente. */
export const copaDe = (dia: string) => sumarDias(lunesDe(dia), 5);

const reloj = new Intl.DateTimeFormat("en-GB", { timeZone: "America/Santiago", hour: "2-digit", hourCycle: "h23" });

/** Cuándo empieza (ms). Chile cambia de hora dos veces al año: se prueba con sus dos husos y vale el que da la hora. */
export function inicioDe(copa: string): number {
  const enUtc = Date.parse(`${copa}T00:00:00Z`) + HORA_DE_LA_COPA * 3_600_000;
  return [3, 4].map((huso) => enUtc + huso * 3_600_000).find((ms) => Number(reloj.format(ms)) === HORA_DE_LA_COPA && diaDe(ms) === copa) ?? enUtc + 3 * 3_600_000;
}

/** `cuenta: null` = la IA. */
export type JugadorDeCopa = { cuenta: string | null; nombre: string; slug: string | null };
/** `j`: sus puestos en `jugadores`. El primero siempre es una persona si hay alguna. */
export type Cruce = { j: [number, number]; ganador: number | null; sala: string | null; /** Cuándo se decide por PV. */ hasta: number };
export type Ronda = { abre: number; cruces: Cruce[] };
export type Cuadro = { jugadores: JugadorDeCopa[]; rondas: Ronda[] };

export const NOMBRES_DE_RONDA = ["Final", "Semifinales", "Cuartos", "Octavos", "Dieciseisavos"] as const;
/** `cruces`: cuántos tiene la ronda. */
export const nombreDeRonda = (cruces: number) => NOMBRES_DE_RONDA[Math.log2(cruces)] ?? "Ronda";

function ronda(jugadores: JugadorDeCopa[], puestos: number[], abre: number): Ronda {
  const cruces = Array.from({ length: puestos.length / 2 }, (_, i): Cruce => {
    const [a, b] = [puestos[2 * i], puestos[2 * i + 1]];
    return { j: jugadores[a].cuenta === null ? [b, a] : [a, b], ganador: null, sala: null, hasta: abre + RONDA_MS };
  });
  return { abre, cruces };
}

/** Sortea el cuadro. Las personas se reparten entre los cruces antes de juntarse: la IA solo juega sola si no hay con quién. */
export function armarCuadro(copa: string, inscritos: (JugadorDeCopa & { cuenta: string })[], abre: number): Cuadro {
  const personas = inscritos.slice(0, JUGADORES_MAXIMOS).sort((a, b) => huella(`${copa}:${a.cuenta}`) - huella(`${copa}:${b.cuenta}`));
  const total = 2 ** Math.ceil(Math.log2(Math.max(JUGADORES_MINIMOS, personas.length)));
  const jugadores: JugadorDeCopa[] = Array.from({ length: total }, (_, i) => ({ cuenta: null, nombre: `IA ${i + 1}`, slug: null }));
  personas.forEach((p, i) => {
    const puesto = i < total / 2 ? 2 * i : 2 * (i - total / 2) + 1;
    jugadores[puesto] = { cuenta: p.cuenta, nombre: p.nombre, slug: p.slug };
  });
  // Los nombres de la IA, seguidos.
  jugadores.filter((x) => x.cuenta === null).forEach((x, i) => (x.nombre = `IA ${i + 1}`));
  return { jugadores, rondas: [ronda(jugadores, [...jugadores.keys()], abre)] };
}

/** Si la última ronda ya se jugó entera, el cuadro con la siguiente. `null` si falta algún cruce o era la final. */
export function conSiguienteRonda(cuadro: Cuadro, ahora: number): Cuadro | null {
  const { cruces } = cuadro.rondas[cuadro.rondas.length - 1];
  const pasan = cruces.map((c) => c.ganador);
  if (cruces.length === 1 || pasan.includes(null)) {
    return null;
  }
  return { ...cuadro, rondas: [...cuadro.rondas, ronda(cuadro.jugadores, pasan as number[], ahora + DESCANSO_MS)] };
}

/** El campeón, o `null` si aún no hay. */
export function campeonDe({ rondas }: Cuadro): number | null {
  const { cruces } = rondas[rondas.length - 1];
  return cruces.length === 1 ? cruces[0].ganador : null;
}

/** El cruce que le toca jugar ahora, si sigue vivo. */
export const cruceDe = ({ rondas }: Cuadro, puesto: number): Cruce | undefined => rondas[rondas.length - 1].cruces.find((c) => c.ganador === null && c.j.includes(puesto));

/** Sobres del campeón, del finalista y de los dos semifinalistas. */
export const SOBRES_DE_LA_COPA = [5, 3, 1] as const;

/** Cuántos le tocan a un puesto al terminar. */
export function sobresDe(cuadro: Cuadro, puesto: number): number {
  const gano = cuadro.rondas.filter((r) => r.cruces.some((c) => c.ganador === puesto)).length;
  return SOBRES_DE_LA_COPA[cuadro.rondas.length - gano] ?? 0;
}

export const origenesDeLaCopa = (copa: string, sobres: number) => Array.from({ length: sobres }, (_, i) => `copa:${copa}:${i + 1}`);
