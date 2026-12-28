// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/** El draft de hoy de una cuenta: elegir cartas, empezar un duelo de la serie y su premio. */
import { ejecutorDeSolicitudes } from "@/lib/solicitudes.mjs";
import { cartasDeApoyo } from "@/lib/tcg/cartas";
import { mazoDeDraft, nivelDelDraft, opcionesDe, origenesDelDraft, PASOS_DEL_DRAFT, serieTerminada, type CartaDeDraft } from "@/lib/tcg/draft";
import type { Logro } from "@/lib/tcg/misiones";
import { crearDueloIa, dueloDeSala, ErrorDeSala } from "@/lib/tcg/salas";
import type { DefCarta } from "@/lib/tcg/tipos";
import { cerrarDueloDeDraft, draftDe, elegirEnDraft, empezarDueloDeDraft } from "@/server/src/tcg-draft.mjs";
import { darSobre, origenesPorDar } from "@/server/src/tcg-sobres.mjs";

import { catalogo } from "./coleccion";
import { mazoParaSala } from "./mazos";
import { hoyEnElJuego } from "./temporadas";

type Guardado = { cartas: string[]; victorias: number; derrotas: number };

async function vtubers(): Promise<CartaDeDraft[]> {
  return [...(await catalogo()).cartas].flatMap(([clave, { def, ficha }]) => (ficha ? [{ clave, def }] : []));
}

const semillaDe = (cuenta: string, dia: string) => `draft:${cuenta}:${dia}`;

async function leer(cuenta: string) {
  const dia = hoyEnElJuego();
  const guardado = (await draftDe(await ejecutorDeSolicitudes(), { cuenta, dia })) as Guardado;
  const todos = await vtubers();
  // Una carta que dejó el juego a media serie se pierde del mazo; el apoyo cubre su hueco.
  const elegidas = guardado.cartas.flatMap((clave) => todos.find((c) => c.clave === clave)?.def ?? []);
  return { dia, guardado, elegidas, opciones: opcionesDe(semillaDe(cuenta, dia), guardado.cartas, todos) };
}

export type DraftDeHoy = {
  dia: string;
  /** Cuántas lleva elegidas de `total`. Sirve para que un doble toque no elija dos veces. */
  paso: number;
  total: number;
  elegidas: DefCarta[];
  opciones: DefCarta[];
  victorias: number;
  derrotas: number;
  terminado: boolean;
};

export async function draftDeHoy(cuenta: string): Promise<DraftDeHoy> {
  const { dia, guardado, elegidas, opciones } = await leer(cuenta);
  const terminado = serieTerminada(guardado);
  if (terminado) {
    // Si dejó a medias el último duelo no hubo partida que lo cobrara.
    await cobrar(cuenta, dia, guardado.victorias);
  }
  return {
    dia,
    paso: guardado.cartas.length,
    total: PASOS_DEL_DRAFT.length,
    elegidas,
    opciones: opciones.map((c) => c.def),
    victorias: guardado.victorias,
    derrotas: guardado.derrotas,
    terminado,
  };
}

export type DraftEnMenu = Pick<DraftDeHoy, "paso" | "total" | "victorias" | "derrotas" | "terminado">;

/** Lo justo para el menú, sin repartir cartas. */
export async function draftParaMenu(cuenta: string): Promise<DraftEnMenu> {
  const g = (await draftDe(await ejecutorDeSolicitudes(), { cuenta, dia: hoyEnElJuego() })) as Guardado;
  return { paso: g.cartas.length, total: PASOS_DEL_DRAFT.length, victorias: g.victorias, derrotas: g.derrotas, terminado: serieTerminada(g) };
}

/** Elige una de las tres. Si ya no son esas (otro toque, otra pestaña) no hace nada: la respuesta trae las de ahora. */
export async function elegirCarta(cuenta: string, { paso, codigo }: { paso: number; codigo: string }): Promise<DraftDeHoy> {
  const { dia, guardado, opciones } = await leer(cuenta);
  const carta = guardado.cartas.length === paso ? opciones.find((c) => c.def.codigo === codigo) : undefined;
  if (carta) {
    await elegirEnDraft(await ejecutorDeSolicitudes(), { cuenta, dia, antes: guardado.cartas, carta: carta.clave });
  }
  return draftDeHoy(cuenta);
}

export async function empezarDuelo(cuenta: string): Promise<{ codigo: string; token: string }> {
  const { dia, guardado, elegidas } = await leer(cuenta);
  if (guardado.cartas.length < PASOS_DEL_DRAFT.length) {
    throw new ErrorDeSala("draft_incompleto", 409, "Primero elige todas tus cartas.");
  }
  if (serieTerminada(guardado)) {
    throw new ErrorDeSala("draft_terminado", 409, "Tu draft de hoy ya terminó. Mañana hay otro.");
  }
  const mazo = mazoDeDraft(semillaDe(cuenta, dia), elegidas, cartasDeApoyo((await catalogo()).apoyo));
  const entrada = crearDueloIa(mazo, await mazoParaSala(null, null, null), { cuenta, nivel: nivelDelDraft(guardado.victorias), draft: dia });
  await empezarDueloDeDraft(await ejecutorDeSolicitudes(), { cuenta, dia, duelo: dueloDeSala(entrada.codigo) });
  return entrada;
}

async function cobrar(cuenta: string, dia: string, victorias: number): Promise<number> {
  const e = await ejecutorDeSolicitudes();
  const nuevos = (await origenesPorDar(e, cuenta, origenesDelDraft(dia, victorias))) as string[];
  for (const origen of nuevos) {
    await darSobre(e, { cuenta, origen, tope: Number.MAX_SAFE_INTEGER });
  }
  return nuevos.length;
}

/** Anota cómo acabó un duelo de la serie y, si con él termina, da su premio. */
export async function cerrarDuelo({ cuenta, dia, duelo, resultado }: { cuenta: string; dia: string; duelo: string; resultado: string }): Promise<Logro[]> {
  const e = await ejecutorDeSolicitudes();
  await cerrarDueloDeDraft(e, { duelo, resultado });
  const serie = (await draftDe(e, { cuenta, dia })) as Guardado;
  const n = serieTerminada(serie) ? await cobrar(cuenta, dia, serie.victorias) : 0;
  return n ? [{ tipo: "sobre", texto: `Draft con ${serie.victorias} victorias${n > 1 ? ` (${n} sobres)` : ""}` }] : [];
}
