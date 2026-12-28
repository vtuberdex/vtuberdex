// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/** Logros y títulos de una cuenta: qué lleva hecho, cobrar los que cumplió y qué título enseña. */
import { ejecutorDeSolicitudes } from "@/lib/solicitudes.mjs";
import { SOBRES_DE_LA_COPA } from "@/lib/tcg/copa";
import { avancesDe, cumplidos, logroPorId, type AvanceDeLogro, type Logro, type Totales } from "@/lib/tcg/logros";
import { maestriaDe, rachasDe, type Resultado, type Uso } from "@/lib/tcg/maestria";
import { mejorRachaDe } from "@/lib/tcg/misiones";
import { marcaDe, nivelDeDivision, temporadaDe, type DiaDeJuego } from "@/lib/tcg/temporadas";
import { adornoDe, anotarLogro, logrosDe, ponerAdorno } from "@/server/src/tcg-adornos.mjs";
import { cartasJugadas, resultadosDe, sumaDeConteos } from "@/server/src/tcg-partidas.mjs";
import { coleccionDeCuenta, contarOrigenes, darSobre } from "@/server/src/tcg-sobres.mjs";

import { catalogo } from "./coleccion";
import { historiaDe, medallasDe } from "./temporadas";

const suma = (dias: DiaDeJuego[], de: (d: DiaDeJuego) => number) => dias.reduce((a, d) => a + de(d), 0);

async function totalesDe(cuenta: string): Promise<Totales> {
  const e = await ejecutorDeSolicitudes();
  const dias = await historiaDe(cuenta);
  const resultados = (await resultadosDe(e, cuenta)) as Resultado[];
  const { cartas } = await catalogo();
  const suyas = Object.keys(await coleccionDeCuenta(e, cuenta)).flatMap((clave) => cartas.get(clave)?.def ?? []);
  const meses = Map.groupBy(dias, (d) => temporadaDe(d.dia));
  return {
    duelos: resultados.length,
    victorias: marcaDe(dias).victorias,
    aPersonas: suma(dias, (d) => d.persona),
    aDificil: suma(dias, (d) => d.dificil ?? 0),
    seguidas: rachasDe(resultados).mejor,
    dias: mejorRachaDe(dias.map((d) => d.dia)),
    ...((await sumaDeConteos(e, cuenta)) as { dano: number; hiatus: number }),
    cartas: suyas.length,
    legendarias: suyas.filter((c) => c.rareza === "legendaria").length,
    maestrias: ((await cartasJugadas(e, cuenta)) as Uso[]).filter((u) => maestriaDe(u).siguiente === null).length,
    division: Math.max(0, ...[...meses.values()].map((d) => nivelDeDivision(marcaDe(d).fans))),
    podios: (await medallasDe(cuenta, dias)).length,
    // El primero de los sobres de cada jefe vencido.
    jefes: await contarOrigenes(e, { cuenta, como: "jefe:%:1" }),
    // El quinto sobre solo lo recibe quien gana.
    copas: await contarOrigenes(e, { cuenta, como: `copa:%:${SOBRES_DE_LA_COPA[0]}` }),
  };
}

/** Anota los logros que ya cumple y da su sobre a los que lo llevan. Devuelve solo los nuevos. */
export async function cobrarLogros(cuenta: string): Promise<Logro[]> {
  const e = await ejecutorDeSolicitudes();
  const tiene = (await logrosDe(e, cuenta)) as Record<string, number>;
  const nuevos: Logro[] = [];
  for (const l of cumplidos(await totalesDe(cuenta)).filter((x) => !(x.id in tiene))) {
    // Primero el sobre: si algo falla en medio, el logro sigue pendiente y repetirlo no da otro.
    if (l.sobre) {
      await darSobre(e, { cuenta, origen: `logro:${l.id}`, tope: Number.MAX_SAFE_INTEGER });
    }
    if (await anotarLogro(e, { cuenta, logro: l.id })) {
      nuevos.push(l);
    }
  }
  return nuevos;
}

export async function logrosParaPerfil(cuenta: string): Promise<{ logros: AvanceDeLogro[]; titulo: string | null }> {
  const e = await ejecutorDeSolicitudes();
  const conseguidos = (await logrosDe(e, cuenta)) as Record<string, number>;
  const { titulo } = (await adornoDe(e, cuenta)) as { titulo: string | null };
  return { logros: avancesDe(await totalesDe(cuenta), conseguidos), titulo };
}

/** Se pone el título de un logro suyo, o ninguno (`null`). `false` si no lo ha conseguido. */
export async function llevarTitulo(cuenta: string, id: string | null): Promise<boolean> {
  const e = await ejecutorDeSolicitudes();
  if (id !== null && (!logroPorId(id) || !(id in (await logrosDe(e, cuenta))))) {
    return false;
  }
  await ponerAdorno(e, { cuenta, titulo: id });
  return true;
}
