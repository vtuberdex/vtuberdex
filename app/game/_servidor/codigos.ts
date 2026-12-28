// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/** Canjear un código: las reglas están en `server/src/tcg-codigos.mjs`; aquí se le pone la carta de quien regala. */
import { ejecutorDeSolicitudes } from "@/lib/solicitudes.mjs";
import type { DefCarta } from "@/lib/tcg/tipos";
import { CANJES_POR_DIA } from "@/shared/tcg-codigos.mjs";
import { canjearCodigo } from "@/server/src/tcg-codigos.mjs";

import { catalogo } from "./coleccion";

/** `carta`: la de quien regala; `null` si es el VTuberDex o su carta no está en el juego. */
export type Regalo = { nombre: string; sobres: number; carta: DefCarta | null };

const PROBLEMA: Record<string, string> = {
  no_existe: "Ese código no existe. Revisa que esté bien escrito.",
  vencido: "Ese código ya cerró.",
  agotado: "Ya lo canjearon todas las personas que podían.",
  repetido: "Ya canjeaste ese código.",
  muchos_hoy: `Ya canjeaste ${CANJES_POR_DIA} códigos hoy. Prueba mañana.`,
};

/** Lo que regala, o por qué no se puede. */
export async function regaloDe(cuenta: string, codigo: unknown): Promise<Regalo | string> {
  const r = await canjearCodigo(await ejecutorDeSolicitudes(), { cuenta, codigo });
  if (r.problema !== undefined) {
    return PROBLEMA[r.problema];
  }
  return { nombre: r.nombre, sobres: r.sobres, carta: (r.vtuber && (await catalogo()).cartas.get(`v:${r.vtuber}`)?.def) || null };
}
