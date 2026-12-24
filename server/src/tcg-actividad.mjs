// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/**
 * Actividad del juego para el mantenedor: cuánta gente juega cada día, cuánta vuelve y cuántos sobres se abren. Todo se
 * calcula de `tcg_partida` y `tcg_sobre`; no se registra nada nuevo de nadie.
 *
 * Solo hay gente con cuenta: los invitados no dejan partidas anotadas. «Volver» es jugar otro día.
 */
import { diaDe, lunesDe, sumarDias } from "../../shared/tcg-dias.mjs";

import { fichasPorCuenta } from "./tcg-cuentas.mjs";
import { diasDeTodos, duelosPorDia } from "./tcg-partidas.mjs";
import { aperturasPorHora, sobresPorAbrir } from "./tcg-sobres.mjs";

const RANGOS = [30, 90];
/** Las semanas de entrada que se siguen en «Quién vuelve», y cuántas después de cada una. */
const SEMANAS = 8;
const EN_LA_LISTA = 20;

/** `dias`: 30 o 90, contando hoy. `db` es el catálogo, para los nombres. */
export async function actividadTcg(ejecutor, db, { dias = 30, ahora = Date.now() } = {}) {
  const n = RANGOS.includes(Number(dias)) ? Number(dias) : RANGOS[0];
  const hoy = diaDe(ahora);
  const desde = sumarDias(hoy, 1 - n);
  const jugadas = await diasDeTodos(ejecutor);
  const duelos = await duelosPorDia(ejecutor, desde);
  const abiertos = {};
  // Un día de más hacia atrás: el corte va por la hora de Chile, no por la del servidor.
  for (const { hora, abiertos: cuantos } of await aperturasPorHora(ejecutor, Date.parse(`${sumarDias(desde, -1)}T00:00:00Z`))) {
    abiertos[diaDe(hora)] = (abiertos[diaDe(hora)] ?? 0) + cuantos;
  }

  /** Cuenta → sus días, en orden. */
  const suyos = new Map();
  for (const j of jugadas) {
    suyos.set(j.cuenta, [...(suyos.get(j.cuenta) ?? []), j]);
  }
  const cuentas = [...suyos].map(([cuenta, js]) => ({ cuenta, js, primero: js[0].dia, ultimo: js.at(-1).dia }));
  const entre = (js, a, b) => js.some((j) => j.dia >= a && j.dia <= b);
  const activas = (a, b) => cuentas.filter((c) => entre(c.js, a, b)).length;
  // Solo quien ya tuvo una semana entera para volver.
  const conTiempo = cuentas.filter((c) => sumarDias(c.primero, 7) < hoy);

  const fichas = await fichasPorCuenta(ejecutor);
  const nombre = db.prepare("SELECT name FROM vtuber WHERE id = ?");
  const nombreDe = (cuenta) => (fichas.get(cuenta) ?? []).map((id) => nombre.get(id)?.name).find(Boolean) ?? null;
  return {
    hoy,
    dias: Array.from({ length: n }, (_, i) => sumarDias(desde, i)).map((dia) => {
      const juegan = cuentas.filter((c) => entre(c.js, dia, dia));
      return { dia, jugadores: juegan.length, nuevos: juegan.filter((c) => c.primero === dia).length, duelos: duelos[dia] ?? 0, abiertos: abiertos[dia] ?? 0 };
    }),
    cuentas: fichas.size,
    jugaron: cuentas.length,
    porAbrir: await sobresPorAbrir(ejecutor),
    semana: { jugadores: activas(sumarDias(hoy, -6), hoy), antes: activas(sumarDias(hoy, -13), sumarDias(hoy, -7)) },
    vuelven: { de: conTiempo.length, n: conTiempo.filter((c) => entre(c.js, sumarDias(c.primero, 1), sumarDias(c.primero, 7))).length },
    cohortes: Array.from({ length: SEMANAS }, (_, i) => sumarDias(lunesDe(hoy), -7 * i)).flatMap((lunes) => {
      const entraron = cuentas.filter((c) => lunesDe(c.primero) === lunes);
      const semanas = [];
      for (let s = sumarDias(lunes, 7); s <= hoy; s = sumarDias(s, 7)) {
        semanas.push(entraron.filter((c) => entre(c.js, s, sumarDias(s, 6))).length);
      }
      return entraron.length ? [{ lunes, entraron: entraron.length, semanas }] : [];
    }),
    jugadores: cuentas
      .map((c) => {
        const js = c.js.filter((j) => j.dia >= desde);
        return { nombre: nombreDe(c.cuenta), dias: js.length, duelos: js.reduce((t, j) => t + j.duelos, 0), ultimo: c.ultimo };
      })
      .filter((j) => j.dias && j.nombre)
      .sort((a, b) => b.dias - a.dias || b.duelos - a.duelos)
      .slice(0, EN_LA_LISTA),
  };
}
