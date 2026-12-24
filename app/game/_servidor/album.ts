// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/** El álbum de una cuenta: un hueco por cada carta del juego, con la carta puesta si la tiene, y su taller (reciclar y fabricar). */
import { ejecutorDeSolicitudes } from "@/lib/solicitudes.mjs";
import type { Hueco } from "@/lib/tcg/album";
import type { DefCarta } from "@/lib/tcg/tipos";
import { maestriaDe, type Uso } from "@/lib/tcg/maestria";
import { leerMazo } from "@/lib/tcg/mazo-guardado";
import { cabeOtra, FABRICAR, RECICLAR, sobrantes, usoEnMazos } from "@/lib/tcg/taller";
import { mazosDeCuenta } from "@/server/src/tcg-cuentas.mjs";
import { cartasJugadas } from "@/server/src/tcg-partidas.mjs";
import { brillosDe, moverEnTaller } from "@/server/src/tcg-sobres.mjs";

import { catalogo, coleccionDe, type Yo } from "./coleccion";

export type Album = { huecos: Hueco[]; brillos: number };

export async function albumDe(yo: Yo): Promise<Album> {
  const { vtubers, apoyo } = await coleccionDe(yo);
  const { cartas, claveDe } = await catalogo();
  const enMazos = await usoDeSusMazos(yo.cuenta);
  const usos = new Map(((await cartasJugadas(await ejecutorDeSolicitudes(), yo.cuenta)) as (Uso & { carta: string })[]).map((u) => [u.carta, u]));
  const huecos = [...cartas].map(([clave, { def, ficha }]): Hueco => {
    const copias = (ficha ? vtubers[ficha.slug] : apoyo[def.codigo]) ?? 0;
    const uso = usos.get(clave);
    const sobran = sobrantes(copias, enMazos[ficha?.slug ?? def.codigo] ?? 0);
    // Un Arma con portador no se puede jugar sin él: antes hay que tenerlo.
    const portador = def.portador && !vtubers[def.portador] ? (cartas.get(claveDe.get(def.portador) ?? "")?.ficha?.dex ?? 0) : null;
    return {
      clave,
      numero: ficha?.dex ?? null,
      rareza: def.rareza,
      // De las que faltan no se manda qué carta es: descubrirla es la gracia, y así esto no reparte el catálogo.
      ...(copias ? { carta: def, copias, maestria: uso ? maestriaDe(uso).nivel : 0 } : {}),
      ...(sobran ? { sobran } : {}),
      ...(portador === null ? {} : { falta: portador ? `Antes tienes que tener a quien la usa: la carta ${portador}.` : "Quien la usa ya no está en el juego." }),
    };
  });
  const orden = (h: Hueco) => h.numero ?? Infinity;
  return { huecos: huecos.sort((a, b) => (orden(a) === orden(b) ? 0 : orden(a) - orden(b))), brillos: await brillosDe(await ejecutorDeSolicitudes(), yo.cuenta) };
}

async function usoDeSusMazos(cuenta: string) {
  const mazos = await mazosDeCuenta(await ejecutorDeSolicitudes(), cuenta);
  return usoEnMazos(mazos.flatMap(({ datos }: { datos: string }) => leerMazo(datos) ?? []));
}

/** Recicla una copia de esa carta, o todas las que sobran del álbum. `false` si no sobra o el álbum había cambiado. */
export async function reciclar(yo: Yo, { clave, copias }: { clave: string; copias: number } | { clave: null; copias?: undefined }): Promise<boolean> {
  const e = await ejecutorDeSolicitudes();
  const { huecos } = await albumDe(yo);
  const lista = huecos.filter((h) => h.sobran && (clave === null || (h.clave === clave && h.copias === copias)));
  let alguna = false;
  for (const h of lista) {
    const n = clave === null ? (h.sobran as number) : 1;
    alguna = (await moverEnTaller(e, { cuenta: yo.cuenta, carta: h.clave, copias: -n, brillos: n * RECICLAR[h.rareza], tenia: h.copias })) || alguna;
  }
  return alguna;
}

/** Fabrica una copia de esa carta. Devuelve cuál era, o por qué no se pudo. */
export async function fabricar(yo: Yo, { clave, copias }: { clave: string; copias: number }): Promise<DefCarta | string> {
  const { huecos, brillos } = await albumDe(yo);
  const h = huecos.find((x) => x.clave === clave);
  const def = (await catalogo()).cartas.get(clave)?.def;
  if (!h || !def || (h.copias ?? 0) !== copias) {
    return "Tu álbum cambió. Míralo otra vez.";
  }
  if (h.falta) {
    return h.falta;
  }
  if (!cabeOtra(copias, h.rareza)) {
    return "Ya tienes todas las copias que caben en un mazo.";
  }
  const coste = FABRICAR[h.rareza];
  if (brillos < coste || !(await moverEnTaller(await ejecutorDeSolicitudes(), { cuenta: yo.cuenta, carta: clave, copias: 1, brillos: -coste, tenia: copias }))) {
    return `Te faltan ${Math.max(1, coste - brillos)} brillos. Salen de reciclar repetidas.`;
  }
  return def;
}
