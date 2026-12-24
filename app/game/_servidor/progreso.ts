// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/** Misiones, racha y evento de una cuenta: las reglas están en `lib/tcg/misiones.ts`, las partidas en `tcg_partida`. */
import { ejecutorDeSolicitudes } from "@/lib/solicitudes.mjs";
import { diaDe, lunesDe, premiosDe, progresoDe, type PartidaAnotada, type Progreso } from "@/lib/tcg/misiones";
import type { PartidaDeSala } from "@/lib/tcg/salas";
import { anotarPartida, diasJugados, partidasDesde } from "@/server/src/tcg-partidas.mjs";
import { darSobre, origenesPorDar } from "@/server/src/tcg-sobres.mjs";

import { clavesDe } from "./coleccion";

export async function progresoDeCuenta(cuenta: string, hoy = diaDe(Date.now())): Promise<Progreso> {
  const e = await ejecutorDeSolicitudes();
  const partidas = (await partidasDesde(e, cuenta, lunesDe(hoy))) as PartidaAnotada[];
  return progresoDe(partidas, await diasJugados(e, cuenta), hoy);
}

/** Anota la partida y da los sobres de las metas que cumplió. Devuelve esas metas. Repetirla no da nada dos veces. */
export async function anotarYPremiar({ cuenta, duelo, resultado, ia, turnos, conteo, slugs }: PartidaDeSala): Promise<string[]> {
  const e = await ejecutorDeSolicitudes();
  const dia = diaDe(Date.now());
  await anotarPartida(e, { duelo, cuenta, dia, resultado, ia, turnos, conteo, cartas: await clavesDe(slugs) });
  const premios = premiosDe(await progresoDeCuenta(cuenta, dia), dia);
  const nuevos = (await origenesPorDar(
    e,
    cuenta,
    premios.map((p) => p.origen),
  )) as string[];
  for (const origen of nuevos) {
    await darSobre(e, { cuenta, origen, tope: Number.MAX_SAFE_INTEGER });
  }
  // El evento da varios sobres por la misma meta: se cuenta una vez, con cuántos son.
  const textos = premios.filter((p) => nuevos.includes(p.origen)).map((p) => p.texto);
  return [...new Set(textos)].map((t) => {
    const n = textos.filter((x) => x === t).length;
    return n > 1 ? `${t} (${n} sobres)` : t;
  });
}
