// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/**
 * Temporadas del Duelo Aleatorio: cada mes se empieza de cero y se ganan fans jugando. Puro: se calcula de las partidas
 * anotadas (`tcg_partida`).
 *
 * Perder también suma y nunca resta: la mayoría juega contra la IA o contra pocos rivales, y con una puntuación que baja
 * convendría dejar de jugar. Contra una persona vale el doble. El tope diario está para que dos cómplices no se turnen
 * las victorias.
 */
/** Las victorias van por rival: una persona, la IA normal, la fácil y la difícil. */
export type DiaDeJuego = { dia: string; persona: number; ia: number; facil?: number; dificil?: number; empates: number; derrotas: number };

export const FANS = { persona: 30, dificil: 20, ia: 15, facil: 10, empate: 10, derrota: 5 } as const;
export const FANS_POR_DIA = 200;

/** `sobres`: lo que da al cerrar el mes. */
export const DIVISIONES = [
  { nombre: "Debut", desde: 0, sobres: 0, color: "#c9bdf5" },
  { nombre: "Indie", desde: 100, sobres: 1, color: "#4ff0c8" },
  { nombre: "Afiliado", desde: 400, sobres: 2, color: "#59b8ff" },
  { nombre: "Partner", desde: 1000, sobres: 3, color: "#ff5c8a" },
  { nombre: "Estrella", desde: 2000, sobres: 5, color: "#ffd27a" },
] as const;

export const nivelDeDivision = (fans: number) => DIVISIONES.filter((d) => fans >= d.desde).length - 1;

export const temporadaDe = (dia: string) => dia.slice(0, 7);

const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
/** «diciembre» y «diciembre de 2026». */
export const mesDe = (temporada: string) => MESES[Number(temporada.slice(5)) - 1];
export const nombreDeTemporada = (temporada: string) => `${mesDe(temporada)} de ${temporada.slice(0, 4)}`;

/** Días que quedan, contando hoy. */
export function diasDeTemporada(hoy: string): number {
  const [ano, mes, dia] = hoy.split("-").map(Number);
  return new Date(Date.UTC(ano, mes, 0)).getUTCDate() - dia + 1;
}

const fansDelDia = (d: DiaDeJuego) =>
  Math.min(
    FANS_POR_DIA,
    d.persona * FANS.persona +
      (d.dificil ?? 0) * FANS.dificil +
      d.ia * FANS.ia +
      (d.facil ?? 0) * FANS.facil +
      d.empates * FANS.empate +
      d.derrotas * FANS.derrota,
  );
const victorias = (d: DiaDeJuego) => d.persona + d.ia + (d.facil ?? 0) + (d.dificil ?? 0);

export type Marca = { fans: number; victorias: number };

export function marcaDe(dias: DiaDeJuego[]): Marca {
  return dias.reduce((m, d) => ({ fans: m.fans + fansDelDia(d), victorias: m.victorias + victorias(d) }), { fans: 0, victorias: 0 });
}

export type Puesto = Marca & { cuenta: string; puesto: number };

/** De más a menos fans; a igual número, más victorias. Quien empata en las dos cosas comparte puesto. */
export function clasificar(filas: (DiaDeJuego & { cuenta: string })[]): Puesto[] {
  const porCuenta = Map.groupBy(filas, (f) => f.cuenta);
  const orden = [...porCuenta].map(([cuenta, dias]) => ({ cuenta, ...marcaDe(dias), puesto: 0 })).sort((a, b) => b.fans - a.fans || b.victorias - a.victorias);
  orden.forEach((p, i) => {
    const antes = orden[i - 1];
    p.puesto = antes && antes.fans === p.fans && antes.victorias === p.victorias ? antes.puesto : i + 1;
  });
  return orden;
}

/** Los sobres de las temporadas ya cerradas, con el `origen` que impide darlos dos veces. */
export function premiosDeTemporadas(dias: DiaDeJuego[], hoy: string): string[] {
  const pasadas = Map.groupBy(
    dias.filter((d) => temporadaDe(d.dia) < temporadaDe(hoy)),
    (d) => temporadaDe(d.dia),
  );
  return [...pasadas].flatMap(([temporada, jugados]) =>
    Array.from({ length: DIVISIONES[nivelDeDivision(marcaDe(jugados).fans)].sobres }, (_, i) => `temporada:${temporada}:${i + 1}`),
  );
}
