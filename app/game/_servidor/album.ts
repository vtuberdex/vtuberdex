// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/** El álbum de una cuenta: un hueco por cada carta del juego, con la carta puesta si la tiene. */
import { ejecutorDeSolicitudes } from "@/lib/solicitudes.mjs";
import type { Hueco } from "@/lib/tcg/album";
import { maestriaDe, type Uso } from "@/lib/tcg/maestria";
import { cartasJugadas } from "@/server/src/tcg-partidas.mjs";

import { catalogo, coleccionDe, type Yo } from "./coleccion";

export async function albumDe(yo: Yo): Promise<Hueco[]> {
  const { vtubers, apoyo } = await coleccionDe(yo);
  const { cartas } = await catalogo();
  const usos = new Map(((await cartasJugadas(await ejecutorDeSolicitudes(), yo.cuenta)) as (Uso & { carta: string })[]).map((u) => [u.carta, u]));
  const huecos = [...cartas].map(([clave, { def, ficha }]): Hueco => {
    const copias = (ficha ? vtubers[ficha.slug] : apoyo[def.codigo]) ?? 0;
    const uso = usos.get(clave);
    return {
      numero: ficha?.dex ?? null,
      rareza: def.rareza,
      // De las que faltan no se manda qué carta es: descubrirla es la gracia, y así esto no reparte el catálogo.
      ...(copias ? { carta: def, copias, maestria: uso ? maestriaDe(uso).nivel : 0 } : {}),
    };
  });
  const orden = (h: Hueco) => h.numero ?? Infinity;
  return huecos.sort((a, b) => (orden(a) === orden(b) ? 0 : orden(a) - orden(b)));
}
