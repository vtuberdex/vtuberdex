// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/**
 * Balance del juego para el mantenedor: cuánto se juega y cuánto gana cada carta en el Duelo Aleatorio, quién la tiene
 * y quién la lleva en un mazo. Solo cuenta; qué es «ganar de más» lo decide `lib/tcg/balance.ts`.
 *
 * Junta tres tablas (`tcg_partida`, `tcg_sobre`, `tcg_mazo`) y las une por la clave de la carta: `v:<id de ficha>` o
 * `a:<código>`. Las cuentas y sus nombres no salen de aquí: el panel es sobre cartas, no sobre personas.
 */
import { cartasDeMazos } from "./tcg-cuentas.mjs";
import { listarTcg } from "./tcg-habilidades.mjs";
import { duelosDesde, usoDeCartas } from "./tcg-partidas.mjs";
import { duenosDeCartas } from "./tcg-sobres.mjs";

const DIA_MS = 24 * 60 * 60 * 1000;

/** `dias`: cuántos hacia atrás; 0 = desde siempre. `db` es el catálogo, para los nombres. */
export async function balanceTcg(ejecutor, db, { dias = 30, ahora = Date.now() } = {}) {
  const n = Number(dias);
  const desde = Number.isInteger(n) && n > 0 && n <= 3650 ? ahora - n * DIA_MS : 0;
  const fichas = db.prepare("SELECT id, slug, name, dex_number AS dex FROM vtuber").all();
  const nombres = new Map(fichas.map((f) => [`v:${f.id}`, String(f.name)]));
  for (const f of fichas) {
    // La Insignia de cada Legendaria no se crea en el mantenedor: se deduce de su VTuber (`armaLegendariaDe`).
    nombres.set(`a:INS-${String(f.dex).padStart(3, "0")}`, `Insignia de ${f.name}`);
  }
  const claveDeSlug = new Map(fichas.map((f) => [String(f.slug), `v:${f.id}`]));
  for (const a of (await listarTcg(ejecutor)).armas) {
    nombres.set(`a:${a.codigo}`, a.nombre);
  }
  const cartas = new Map();
  const carta = (clave) => {
    if (!cartas.has(clave)) {
      cartas.set(clave, { clave, nombre: nombres.get(clave) ?? null, partidas: 0, victorias: 0, jugadores: 0, duenos: 0, mazos: 0 });
    }
    return cartas.get(clave);
  };
  for (const { carta: clave, ...uso } of await usoDeCartas(ejecutor, desde)) {
    Object.assign(carta(clave), uso);
  }
  for (const { carta: clave, duenos } of await duenosDeCartas(ejecutor)) {
    carta(clave).duenos = duenos;
  }
  // Los mazos guardan el slug o el código de la carta. Un slug que ya no existe es de una ficha dada de baja.
  for (const { vtuber, carta: id, mazos } of await cartasDeMazos(ejecutor)) {
    const clave = vtuber ? claveDeSlug.get(id) : `a:${id}`;
    if (clave) {
      carta(clave).mazos = mazos;
    }
  }
  // Una ficha dada de baja ya no se puede ajustar: fuera de la lista.
  return { ...(await duelosDesde(ejecutor, desde)), cartas: [...cartas.values()].filter((c) => c.nombre || c.clave.startsWith("a:")) };
}
