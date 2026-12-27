// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/** Temporadas del Duelo Aleatorio: la tabla de cada mes, el puesto de una cuenta y los sobres de los meses cerrados. */
import { dbConDiario } from "@/lib/diario.mjs";
import { fichaActivaPorId } from "@/lib/mi-ficha.mjs";
import { ejecutorDeSolicitudes } from "@/lib/solicitudes.mjs";
import type { MarcoPuesto } from "@/lib/tcg/guerra";
import { tituloDe } from "@/lib/tcg/logros";
import { diaDe } from "@/lib/tcg/misiones";
import { clasificar, diasDeTemporada, DIVISIONES, marcaDe, nivelDeDivision, premiosDeTemporadas, temporadaDe, type DiaDeJuego, type Puesto } from "@/lib/tcg/temporadas";
import type { DefCarta } from "@/lib/tcg/tipos";
import { adornos } from "@/server/src/tcg-adornos.mjs";
import { fichasPorCuenta } from "@/server/src/tcg-cuentas.mjs";
import { historiaPorDias, mesPorDias } from "@/server/src/tcg-partidas.mjs";
import { darSobre, origenesPorDar } from "@/server/src/tcg-sobres.mjs";

import { catalogo } from "./coleccion";
import { faccionesPorSlug, marcoPuesto } from "./guerra";

type Fila = Puesto & { id: number; nombre: string; slug: string };

/** La del mes en curso se rehace cada poco; una cerrada ya no cambia, salvo que se dé de baja una ficha. */
const EN_CURSO_MS = 30_000;
const CERRADA_MS = 60 * 60_000;
const memoria = globalThis as unknown as { __vtdTcgTablas?: Map<string, { hasta: number; tabla: Fila[] }> };

export const hoyEnElJuego = () => diaDe(Date.now());

export async function tablaDe(temporada: string): Promise<Fila[]> {
  const tablas = (memoria.__vtdTcgTablas ??= new Map());
  const previa = tablas.get(temporada);
  if (previa && Date.now() < previa.hasta) {
    return previa.tabla;
  }
  const e = await ejecutorDeSolicitudes();
  const db = await dbConDiario();
  const fichas = (await fichasPorCuenta(e)) as Map<string, number[]>;
  const activa = new Map<string, { id: number; name: string; slug: string } | null>();
  const fichaDe = (cuenta: string) => {
    if (!activa.has(cuenta)) {
      const id = fichas.get(cuenta)?.find((x) => fichaActivaPorId(db, x));
      activa.set(cuenta, id ? (fichaActivaPorId(db, id) as { id: number; name: string; slug: string }) : null);
    }
    return activa.get(cuenta);
  };
  // Se quitan antes de numerar: quien ya no tiene ficha no deja un hueco en la tabla.
  const filas = ((await mesPorDias(e, temporada)) as (DiaDeJuego & { cuenta: string })[]).filter((f) => fichaDe(f.cuenta));
  const tabla = clasificar(filas).map((p) => {
    const f = fichaDe(p.cuenta) as { id: number; name: string; slug: string };
    return { ...p, id: f.id, nombre: f.name, slug: f.slug };
  });
  tablas.set(temporada, { hasta: Date.now() + (temporada === temporadaDe(hoyEnElJuego()) ? EN_CURSO_MS : CERRADA_MS), tabla });
  return tabla;
}

export const historiaDe = async (cuenta: string) => (await historiaPorDias(await ejecutorDeSolicitudes(), cuenta)) as DiaDeJuego[];

const delMes = (dias: DiaDeJuego[], temporada: string) => dias.filter((d) => temporadaDe(d.dia) === temporada);

export type EnTemporada = { temporada: string; fans: number; puesto: number | null };

/** Cómo va una cuenta este mes. Los fans son los de ahora mismo; el puesto puede ir unos segundos por detrás. */
export async function enTemporada(cuenta: string, dias?: DiaDeJuego[]): Promise<EnTemporada> {
  const temporada = temporadaDe(hoyEnElJuego());
  const { fans } = marcaDe(delMes(dias ?? (await historiaDe(cuenta)), temporada));
  return { temporada, fans, puesto: (await tablaDe(temporada)).find((p) => p.cuenta === cuenta)?.puesto ?? null };
}

export type Medalla = { temporada: string; puesto: number };

/** Los podios de temporadas cerradas. */
export async function medallasDe(cuenta: string, dias: DiaDeJuego[]): Promise<Medalla[]> {
  const actual = temporadaDe(hoyEnElJuego());
  const medallas: Medalla[] = [];
  for (const temporada of new Set(dias.map((d) => temporadaDe(d.dia)))) {
    const puesto = temporada < actual ? (await tablaDe(temporada)).find((p) => p.cuenta === cuenta)?.puesto : undefined;
    if (puesto && puesto <= 3) {
      medallas.push({ temporada, puesto });
    }
  }
  return medallas.reverse();
}

export type Cierre = { temporada: string; division: string; sobres: number };

/** Da los sobres de las temporadas cerradas que falten. Devuelve la última que acaba de cobrar, para contárselo. */
export async function cerrarTemporadas(cuenta: string, dias: DiaDeJuego[]): Promise<Cierre | null> {
  const e = await ejecutorDeSolicitudes();
  const nuevos = (await origenesPorDar(e, cuenta, premiosDeTemporadas(dias, hoyEnElJuego()))) as string[];
  for (const origen of nuevos) {
    await darSobre(e, { cuenta, origen, tope: Number.MAX_SAFE_INTEGER });
  }
  const temporada = nuevos.at(-1)?.split(":")[1];
  return temporada
    ? {
        temporada,
        division: DIVISIONES[nivelDeDivision(marcaDe(delMes(dias, temporada)).fans)].nombre,
        sobres: nuevos.filter((o) => o.startsWith(`temporada:${temporada}:`)).length,
      }
    : null;
}

export type FilaDeTabla = { puesto: number; nombre: string; slug: string; /** El título que lleva puesto. */ titulo?: string; /** Y el marco. */ marco?: MarcoPuesto; fans: number; victorias: number; yo?: true; carta?: DefCarta };
export type Clasificacion = { temporada: string; diasRestantes: number; tabla: FilaDeTabla[]; yo: FilaDeTabla | null; jugadores: number; anterior: { temporada: string; podio: FilaDeTabla[] } | null };

const VISIBLES = 50;

/** `cuenta` es la de quien mira (`null` = invitado): su fila va marcada, y aparte si no cabe entre las primeras. */
export async function clasificacionPara(cuenta: string | null): Promise<Clasificacion> {
  const hoy = hoyEnElJuego();
  const temporada = temporadaDe(hoy);
  const { cartas } = await catalogo();
  const puestos = (await adornos(await ejecutorDeSolicitudes())) as Map<string, { titulo: string | null; marco: string | null }>;
  const facciones = await faccionesPorSlug();
  const publica = (p: Fila): FilaDeTabla => {
    const titulo = tituloDe(puestos.get(p.cuenta)?.titulo);
    const marco = marcoPuesto(puestos.get(p.cuenta)?.marco, facciones);
    const carta = p.puesto <= 3 ? cartas.get(`v:${p.id}`)?.def : undefined;
    return { puesto: p.puesto, nombre: p.nombre, slug: p.slug, fans: p.fans, victorias: p.victorias, ...(titulo ? { titulo } : {}), ...(marco ? { marco } : {}), ...(p.cuenta === cuenta ? { yo: true as const } : {}), ...(carta ? { carta } : {}) };
  };
  const tabla = await tablaDe(temporada);
  const mia = tabla.find((p) => p.cuenta === cuenta);
  const [ano, mes] = temporada.split("-").map(Number);
  const pasada = mes === 1 ? `${ano - 1}-12` : `${ano}-${String(mes - 1).padStart(2, "0")}`;
  const podio = (await tablaDe(pasada)).filter((p) => p.puesto <= 3).slice(0, 3);
  return {
    temporada,
    diasRestantes: diasDeTemporada(hoy),
    tabla: tabla.slice(0, VISIBLES).map(publica),
    yo: mia ? publica(mia) : null,
    jugadores: tabla.length,
    anterior: podio.length ? { temporada: pasada, podio: podio.map(publica) } : null,
  };
}
