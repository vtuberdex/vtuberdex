// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/** La guerra de facciones de la semana: quiénes luchan, cómo va, elegir bando y el marco de la que ganó. */
import { ejecutorDeSolicitudes } from "@/lib/solicitudes.mjs";
import { nombreDeFaccion, raizDe } from "@/lib/tcg/facciones";
import { domingoDe, FANS_PARA_EL_MARCO, ganadorasDe, marcadorDe, rivalesDe, type Bando, type Eleccion, type Faccion, type MarcoPuesto } from "@/lib/tcg/guerra";
import { diaDe, lunesDe } from "@/lib/tcg/misiones";
import type { DiaDeJuego } from "@/lib/tcg/temporadas";
import { adornoDe, anotarLogro, logrosDe, ponerAdorno } from "@/server/src/tcg-adornos.mjs";
import { bandosDeSemana, elegirBando, guerrasDeCuenta } from "@/server/src/tcg-guerra.mjs";
import { rangoPorDias } from "@/server/src/tcg-partidas.mjs";
import { cosmeticoPorId } from "@/shared/tcg-cosmeticos.mjs";

import { catalogo, type Yo } from "./coleccion";

/** La semana en curso, por su lunes, y el día de hoy. */
const ahora = () => {
  const dia = diaDe(Date.now());
  return { dia, lunes: lunesDe(dia) };
};

/** Las facciones madre con sus VTubers: una subfacción lucha con su madre. */
async function facciones(): Promise<Map<string, Faccion & { vtubers: Set<number> }>> {
  const { cartas } = await catalogo();
  const todas = new Map<string, Faccion & { vtubers: Set<number> }>();
  for (const [clave, { ficha }] of cartas) {
    for (const f of ficha?.facciones ?? []) {
      const slug = raizDe(f);
      const esMadre = slug === f.slug;
      const previa = todas.get(slug) ?? { slug, nombre: esMadre ? nombreDeFaccion(f) : (f.madreLabel ?? slug), icono: null, vtubers: new Set<number>() };
      previa.vtubers.add(Number(clave.slice(2)));
      // El emblema de la madre si alguien lo lleva; si no, el de una hija.
      if (esMadre || !previa.icono) {
        previa.icono = f.icono ?? previa.icono;
      }
      todas.set(slug, previa);
    }
  }
  return todas;
}

export async function faccionesPorSlug(): Promise<Map<string, Faccion>> {
  return new Map([...(await facciones())].map(([slug, { nombre, icono }]) => [slug, { slug, nombre, icono }]));
}

async function marcadorDeSemana(lunes: string) {
  const e = await ejecutorDeSolicitudes();
  const elecciones = (await bandosDeSemana(e, lunes)) as Eleccion[];
  return marcadorDe(elecciones, (await rangoPorDias(e, lunes, domingoDe(lunes))) as (DiaDeJuego & { cuenta: string })[]);
}

export type GuerraDeLaSemana = {
  bandos: [Faccion & Bando & { /** Una de sus fichas es de aquí. */ tuya: boolean }, Faccion & Bando & { tuya: boolean }];
  /** El que eligió y lo que lleva aportado. */
  mio: { faccion: string; fans: number } | null;
  fansParaElMarco: number;
};

export async function guerraParaMenu(yo: Yo): Promise<GuerraDeLaSemana | null> {
  const { lunes } = ahora();
  const todas = await facciones();
  const rivales = rivalesDe(
    lunes,
    [...todas.values()].map((f) => ({ ...f, vtubers: f.vtubers.size })),
  );
  if (!rivales) {
    return null;
  }
  const { bandos, aportes } = await marcadorDeSemana(lunes);
  const ultima = ((await guerrasDeCuenta(await ejecutorDeSolicitudes(), yo.cuenta)) as { semana: string; faccion: string }[]).at(-1);
  const con = (f: Faccion) => ({ ...f, ...(bandos.get(f.slug) ?? { puntos: 0, jugadores: 0 }), tuya: yo.fichas.some((id) => todas.get(f.slug)?.vtubers.has(id)) });
  return {
    bandos: [con(rivales[0]), con(rivales[1])],
    mio: ultima?.semana === lunes ? { faccion: ultima.faccion, fans: aportes.get(yo.cuenta) ?? 0 } : null,
    fansParaElMarco: FANS_PARA_EL_MARCO,
  };
}

/** `null` si esa facción no lucha esta semana. Si ya tenía bando, se queda con el primero. */
export async function unirse(yo: Yo, faccion: string): Promise<GuerraDeLaSemana | null> {
  const guerra = await guerraParaMenu(yo);
  if (!guerra?.bandos.some((b) => b.slug === faccion)) {
    return null;
  }
  const { dia, lunes } = ahora();
  await elegirBando(await ejecutorDeSolicitudes(), { semana: lunes, cuenta: yo.cuenta, faccion, dia });
  return guerraParaMenu(yo);
}

export type FinDeGuerra = { faccion: Faccion; gano: boolean; /** Aportó lo suficiente para el marco. */ marco: boolean };

const idMarco = (faccion: string) => `marco:${faccion}`;

/** Cierra las guerras pasadas de la cuenta y le da los marcos que ganó. Devuelve la última que acaba de cerrar, para contárselo. */
export async function cerrarGuerras(cuenta: string): Promise<FinDeGuerra | null> {
  const e = await ejecutorDeSolicitudes();
  const { lunes } = ahora();
  const cerradas = (await logrosDe(e, cuenta)) as Record<string, number>;
  let fin: FinDeGuerra | null = null;
  for (const g of (await guerrasDeCuenta(e, cuenta)) as { semana: string; faccion: string }[]) {
    if (g.semana >= lunes || `guerra:${g.semana}` in cerradas) {
      continue;
    }
    const marcador = await marcadorDeSemana(g.semana);
    const gano = ganadorasDe(marcador).includes(g.faccion);
    const marco = gano && (marcador.aportes.get(cuenta) ?? 0) >= FANS_PARA_EL_MARCO;
    if (marco) {
      await anotarLogro(e, { cuenta, logro: idMarco(g.faccion) });
      // Si no lleva ninguno se pone solo: así lo ve sin tener que buscarlo.
      if (!((await adornoDe(e, cuenta)) as { marco: string | null }).marco) {
        await ponerAdorno(e, { cuenta, marco: g.faccion });
      }
    }
    // Al final: si algo falla antes, la próxima visita la cierra otra vez.
    if (await anotarLogro(e, { cuenta, logro: `guerra:${g.semana}` })) {
      const faccion = (await faccionesPorSlug()).get(g.faccion) ?? { slug: g.faccion, nombre: g.faccion, icono: null };
      fin = { faccion, gano, marco };
    }
  }
  return fin;
}

/** `id`: lo guardado en `tcg_adorno`. Una facción que ya no existe no deja marco. */
export const marcoPuesto = (id: string | null | undefined, facciones: Map<string, Faccion>): MarcoPuesto | null => facciones.get(id ?? "") ?? cosmeticoPorId(id)?.id ?? null;

export async function marcosParaPerfil(cuenta: string): Promise<{ marcos: Faccion[]; marco: MarcoPuesto | null }> {
  const e = await ejecutorDeSolicitudes();
  const todas = await faccionesPorSlug();
  const suyos = (await logrosDe(e, cuenta)) as Record<string, number>;
  const { marco } = (await adornoDe(e, cuenta)) as { marco: string | null };
  return { marcos: [...todas.values()].filter((f) => idMarco(f.slug) in suyos), marco: marcoPuesto(marco, todas) };
}

/** Se pone un marco ganado, o ninguno (`null`). `false` si no es suyo. */
export async function llevarMarco(cuenta: string, faccion: string | null): Promise<boolean> {
  const e = await ejecutorDeSolicitudes();
  if (faccion !== null && !(idMarco(faccion) in (await logrosDe(e, cuenta)))) {
    return false;
  }
  await ponerAdorno(e, { cuenta, marco: faccion });
  return true;
}
