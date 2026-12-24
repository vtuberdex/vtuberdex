// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/** La carta destacada de esta semana: la del mantenedor o, si no hay, la del sorteo. */
import { ejecutorDeSolicitudes } from "@/lib/solicitudes.mjs";
import { destacadaDe } from "@/lib/tcg/destacada";
import type { Candidata } from "@/lib/tcg/jefe";
import { lunesDe } from "@/lib/tcg/misiones";
import { destacadaElegida } from "@/server/src/tcg-destacada.mjs";

import { catalogo } from "./coleccion";
import { hoyEnElJuego } from "./temporadas";

export async function destacadaDeHoy(): Promise<Candidata | null> {
  const lunes = lunesDe(hoyEnElJuego());
  const { cartas } = await catalogo();
  const vtubers = [...cartas].flatMap(([clave, { def, ficha }]): Candidata[] => (ficha ? [{ id: Number(clave.slice(2)), def }] : []));
  return destacadaDe(lunes, vtubers, await destacadaElegida(await ejecutorDeSolicitudes(), lunes)) ?? null;
}
