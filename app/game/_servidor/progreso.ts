// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/** Misiones, racha y evento de una cuenta: las reglas están en `lib/tcg/misiones.ts`, las partidas en `tcg_partida`. */
import { ejecutorDeSolicitudes } from "@/lib/solicitudes.mjs";
import { origenesDelJefe } from "@/lib/tcg/jefe";
import { nivelRecien, type Uso } from "@/lib/tcg/maestria";
import { lunesDe, premiosDe, progresoDe, type Logro, type MetasPropias, type PartidaAnotada, type Progreso } from "@/lib/tcg/misiones";
import { DIVISIONES, marcaDe, nivelDeDivision, temporadaDe, type DiaDeJuego } from "@/lib/tcg/temporadas";
import type { PartidaDeSala } from "@/lib/tcg/salas";
import { ganarLunares, saldoDe } from "@/server/src/tcg-fragmentos.mjs";
import { metasDelDia } from "@/server/src/tcg-metas.mjs";
import { anotarPartida, cartasJugadas, diasJugados, partidasDesde } from "@/server/src/tcg-partidas.mjs";
import { darSobre, origenesPorDar } from "@/server/src/tcg-sobres.mjs";
import { FRAGMENTOS_POR_SOBRE, LUNARES_POR_VICTORIA } from "@/shared/tcg-fragmentos.mjs";

import { catalogo, clavesDe } from "./coleccion";
import { cerrarDuelo } from "./draft";
import { cobrarLogros } from "./logros";
import { hoyEnElJuego, historiaDe } from "./temporadas";

const MAESTRIAS_A_LA_VEZ = 3;
/** Los lunares de ganarle a cada `ia` de `PartidaDeSala`: 0 es una persona. */
const LUNARES = [LUNARES_POR_VICTORIA.persona, LUNARES_POR_VICTORIA.ia, LUNARES_POR_VICTORIA.facil, LUNARES_POR_VICTORIA.dificil] as const;

export async function progresoDeCuenta(cuenta: string, hoy = hoyEnElJuego()): Promise<Progreso> {
  const e = await ejecutorDeSolicitudes();
  const partidas = (await partidasDesde(e, cuenta, lunesDe(hoy))) as PartidaAnotada[];
  return progresoDe(partidas, await diasJugados(e, cuenta), hoy, (await metasDelDia(e, hoy)) as MetasPropias);
}

/** Anota la partida y da los sobres de las metas que cumplió. Devuelve lo que consiguió. Repetirla no da nada dos veces. */
export async function anotarYPremiar({ cuenta, duelo, resultado, ia, turnos, conteo, slugs, apoyos, jefe, draft }: PartidaDeSala): Promise<Logro[]> {
  const e = await ejecutorDeSolicitudes();
  const dia = hoyEnElJuego();
  const claves = await clavesDe(slugs);
  const antes = await historiaDe(cuenta);
  await anotarPartida(e, { duelo, cuenta, dia, resultado, ia, turnos, conteo, cartas: [...claves, ...apoyos.map((codigo) => `a:${codigo}`)] });
  const premios = premiosDe(await progresoDeCuenta(cuenta, dia), dia);
  if (jefe && resultado === "victoria") {
    premios.unshift(...origenesDelJefe(jefe.lunes).map((origen) => ({ origen, texto: `Venciste a ${jefe.nombre}` })));
  }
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
  const sobres = [...new Set(textos)].map((t): Logro => {
    const n = textos.filter((x) => x === t).length;
    return { tipo: "sobre", texto: n > 1 ? `${t} (${n} sobres)` : t };
  });
  const titulos = (await cobrarLogros(cuenta)).map((l): Logro => ({ tipo: "titulo", texto: `Título «${l.titulo}»${l.sobre ? " y un sobre" : ""}` }));
  return [
    ...fansGanados(antes, await historiaDe(cuenta), temporadaDe(dia)),
    ...(resultado === "victoria" ? await lunaresGanados(cuenta, duelo, LUNARES[ia]) : []),
    ...sobres,
    ...(draft ? await cerrarDuelo({ cuenta, dia: draft, duelo, resultado }) : []),
    ...titulos,
    ...(await maestriasRecien(cuenta, claves, resultado === "victoria")),
  ];
}

/** Los lunares que sumó, y si ya le alcanzan para un sobre. Nada si llegó al tope del día. */
async function lunaresGanados(cuenta: string, duelo: string, cantidad: number): Promise<Logro[]> {
  const e = await ejecutorDeSolicitudes();
  const n = await ganarLunares(e, { cuenta, duelo, cantidad });
  if (!n) {
    return [];
  }
  const alcanza = (await saldoDe(e, cuenta)).lunar >= FRAGMENTOS_POR_SOBRE.lunar;
  return [{ tipo: "lunar", texto: `+${n} fragmentos lunares${alcanza ? ". Ya puedes cambiarlos por un sobre" : ""}` }];
}

/** Los fans que sumó, y la división si acaba de entrar en ella. Nada si ya llegó al tope de hoy. */
function fansGanados(antes: DiaDeJuego[], ahora: DiaDeJuego[], temporada: string): Logro[] {
  const fans = (dias: DiaDeJuego[]) => marcaDe(dias.filter((d) => temporadaDe(d.dia) === temporada)).fans;
  const [viejos, nuevos] = [fans(antes), fans(ahora)];
  if (nuevos <= viejos) {
    return [];
  }
  const nivel = nivelDeDivision(nuevos);
  const sube = nivel > nivelDeDivision(viejos) ? `. Subes a ${DIVISIONES[nivel].nombre}` : "";
  return [{ tipo: "fans", texto: `+${nuevos - viejos} fans${sube}` }];
}

/** Los niveles de maestría que subió con esta partida, los más altos primero. Con unos pocos basta para celebrarlo. */
async function maestriasRecien(cuenta: string, claves: string[], gano: boolean): Promise<Logro[]> {
  const usos = (await cartasJugadas(await ejecutorDeSolicitudes(), cuenta)) as (Uso & { carta: string })[];
  const { cartas } = await catalogo();
  return usos
    .flatMap((u) => {
      const nivel = claves.includes(u.carta) ? nivelRecien(u, gano) : null;
      const nombre = cartas.get(u.carta)?.def.nombre;
      return nivel && nombre ? [{ nivel, nombre }] : [];
    })
    .sort((a, b) => b.nivel - a.nivel)
    .slice(0, MAESTRIAS_A_LA_VEZ)
    .map(({ nivel, nombre }) => ({ tipo: "maestria", texto: `${nombre}, maestría ${nivel}` }));
}
