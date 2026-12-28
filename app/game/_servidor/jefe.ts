// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/** El jefe de esta semana: quién es, su mazo y si la cuenta ya lo venció. */
import { ejecutorDeSolicitudes } from "@/lib/solicitudes.mjs";
import { cartasDeApoyo } from "@/lib/tcg/cartas";
import { jefeDe, mazoDeJefe, origenesDelJefe, PV_DEL_JEFE, SOBRES_DEL_JEFE, type Candidata, type Jefe } from "@/lib/tcg/jefe";
import { lunesDe } from "@/lib/tcg/misiones";
import { ErrorDeSala, type MazoDeSala } from "@/lib/tcg/salas";
import type { DefCarta } from "@/lib/tcg/tipos";
import { origenesPorDar } from "@/server/src/tcg-sobres.mjs";

import { catalogo } from "./coleccion";
import { hoyEnElJuego } from "./temporadas";

async function deEstaSemana() {
  const { cartas, apoyo } = await catalogo();
  const vtubers = [...cartas].flatMap(([clave, { def, ficha }]): Candidata[] => (ficha ? [{ id: Number(clave.slice(2)), def }] : []));
  const lunes = lunesDe(hoyEnElJuego());
  return { lunes, vtubers, apoyo, jefe: jefeDe(lunes, vtubers) };
}

export type JefeDeLaSemana = { carta: DefCarta; pv: number; sobres: number; vencido: boolean };

export async function jefeParaMenu(cuenta: string): Promise<JefeDeLaSemana | null> {
  const { lunes, jefe } = await deEstaSemana();
  const faltan = (await origenesPorDar(await ejecutorDeSolicitudes(), cuenta, origenesDelJefe(lunes))) as string[];
  return jefe ? { carta: jefe.def, pv: PV_DEL_JEFE, sobres: SOBRES_DEL_JEFE, vencido: faltan.length === 0 } : null;
}

export async function dueloDelJefe(): Promise<{ jefe: Jefe; mazo: MazoDeSala }> {
  const { lunes, vtubers, apoyo, jefe } = await deEstaSemana();
  if (!jefe) {
    throw new ErrorDeSala("sin_jefe", 409, "Esta semana no hay jefe.");
  }
  return { jefe: { lunes, nombre: jefe.def.nombre }, mazo: mazoDeJefe(jefe, vtubers, cartasDeApoyo(apoyo), lunes) };
}
