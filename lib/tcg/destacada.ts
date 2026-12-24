// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/**
 * La carta destacada de la semana: sale más en los sobres y va dibujada en su papel. La elige el mantenedor
 * (`server/src/tcg-destacada.mjs`); si no, sale una al azar con la semana, la misma para todos. Puro.
 */
import { jefeDe, porSorteo, type Candidata } from "./jefe";

/** `elegida`: el id de la ficha puesta en el mantenedor. Si ya no es una carta del juego, sale la del azar. */
export function destacadaDe(lunes: string, vtubers: Candidata[], elegida: number | null): Candidata | undefined {
  // Al azar nunca coincide con el jefe: esa semana ya es suya.
  const jefe = jefeDe(lunes, vtubers)?.id;
  return vtubers.find((v) => v.id === elegida) ?? vtubers.filter((v) => v.id !== jefe).sort(porSorteo(`destacada:${lunes}`))[0];
}
