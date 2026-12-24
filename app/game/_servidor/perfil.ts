// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/** Perfil de un jugador del Duelo Aleatorio: su marca, sus cartas más jugadas y cómo le va a su propia carta. */
import { ejecutorDeSolicitudes } from "@/lib/solicitudes.mjs";
import type { Faccion } from "@/lib/tcg/guerra";
import type { AvanceDeLogro } from "@/lib/tcg/logros";
import { rachasDe, maestriaDe, type Maestria, type Resultado, type Uso } from "@/lib/tcg/maestria";
import type { DefCarta } from "@/lib/tcg/tipos";
import { fichasDeCuenta, mazosAjenosCon } from "@/server/src/tcg-cuentas.mjs";
import { cartasJugadas, resultadosDe, usoAjeno } from "@/server/src/tcg-partidas.mjs";
import { difusionDeCarta } from "@/server/src/tcg-sobres.mjs";

import { catalogo } from "./coleccion";
import { marcosParaPerfil } from "./guerra";
import { logrosParaPerfil } from "./logros";
import { enTemporada, historiaDe, medallasDe, type EnTemporada, type Medalla } from "./temporadas";

export type PerfilTcg = {
  victorias: number;
  derrotas: number;
  empates: number;
  rachas: { actual: number; mejor: number };
  temporada: EnTemporada;
  medallas: Medalla[];
  logros: AvanceDeLogro[];
  /** El logro cuyo título lleva puesto. */
  titulo: string | null;
  /** Los ganados en la guerra de facciones, y el que lleva puesto. */
  marcos: Faccion[];
  marco: Faccion | null;
  /** Las últimas partidas, de la más vieja a la más nueva. */
  ultimas: Resultado[];
  /** Sus VTubers con más maestría. */
  cartas: (Uso & Maestria & { carta: DefCarta })[];
  /** La carta de cada una de sus fichas, en manos de los demás. */
  propias: { carta: DefCarta; jugadores: number; sobres: number; mazos: number; partidas: number; victorias: number }[];
};

const ULTIMAS = 24;
const CARTAS = 6;

export async function perfilDe(cuenta: string): Promise<PerfilTcg> {
  const e = await ejecutorDeSolicitudes();
  const { cartas } = await catalogo();
  const resultados = (await resultadosDe(e, cuenta)) as Resultado[];
  const cuantas = (r: Resultado) => resultados.filter((x) => x === r).length;

  const jugadas = ((await cartasJugadas(e, cuenta)) as (Uso & { carta: string })[])
    .flatMap(({ carta: clave, ...uso }) => {
      const carta = cartas.get(clave)?.def;
      return carta ? [{ carta, ...uso, ...maestriaDe(uso) }] : [];
    })
    .sort((a, b) => b.puntos - a.puntos || b.victorias - a.victorias)
    .slice(0, CARTAS);

  const propias: PerfilTcg["propias"] = [];
  for (const id of ((await fichasDeCuenta(e, cuenta)) as number[]).slice(0, CARTAS)) {
    const clave = `v:${id}`;
    const { def: carta, ficha } = cartas.get(clave) ?? {};
    // Una ficha de grado 1 o Black Label no es una carta.
    if (carta && ficha) {
      propias.push({
        carta,
        ...((await difusionDeCarta(e, { carta: clave, cuenta })) as { sobres: number; jugadores: number }),
        mazos: await mazosAjenosCon(e, { slug: ficha.slug, cuenta }),
        ...((await usoAjeno(e, { carta: clave, cuenta })) as Uso),
      });
    }
  }
  const historia = await historiaDe(cuenta);
  return {
    temporada: await enTemporada(cuenta, historia),
    medallas: await medallasDe(cuenta, historia),
    ...(await logrosParaPerfil(cuenta)),
    ...(await marcosParaPerfil(cuenta)),
    victorias: cuantas("victoria"),
    derrotas: cuantas("derrota"),
    empates: cuantas("empate"),
    rachas: rachasDe(resultados),
    ultimas: resultados.slice(0, ULTIMAS).reverse(),
    cartas: jugadas,
    propias,
  };
}
