// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/**
 * Lógica pura del mantenedor de habilidades TCG (sin React, probada en `tcg-formulario.test.ts`):
 * el borrador del formulario, qué efecto nace al cambiar de tipo y el texto que se imprimirá en la carta.
 * El texto sale de `textoDeHabilidad` de `lib/tcg/cartas.ts`: el MISMO que verá la partida.
 */
import { TIPOS_DE_EFECTO } from "@/shared/tcg-habilidades.mjs";
import type { HabilidadTcgAdmin } from "@/lib/api";
import { textoDeHabilidad } from "@/lib/tcg/cartas";
import type { Habilidad } from "@/lib/tcg/tipos";

export type EfectoBorrador = HabilidadTcgAdmin["efectos"][number];

export type Borrador = {
  nombre: string;
  activador: string;
  requisito: { tipo: "indie" } | { tipo: "faccion"; faccion: string; n: number };
  efectos: EfectoBorrador[];
};

export const BORRADOR_VACIO: Borrador = {
  nombre: "",
  activador: "al_entrar",
  requisito: { tipo: "indie" },
  efectos: [{ tipo: "robar", n: 1 }],
};

export function borradorDe(h: HabilidadTcgAdmin): Borrador {
  return { nombre: h.nombre, activador: h.activador, requisito: h.requisito, efectos: h.efectos };
}

/** Alcance con el que nace cada tipo: el que tiene sentido más a menudo (un aura sobre sí mismo apenas se usa). */
const ALCANCE_INICIAL: Record<string, string> = {
  danar: "rival_aleatorio",
  destruir: "rival_aleatorio",
  aura_ataque: "otros_propios_faccion",
};

/**
 * Efecto nuevo al cambiar de tipo: conserva el número y el alcance que ya tenía si el tipo nuevo los
 * pide (cambiar «+Ataque» por «+Defensa» no obliga a escribirlo todo otra vez).
 */
export function efectoDeTipo(tipo: string, previo?: EfectoBorrador): EfectoBorrador {
  const info = TIPOS_DE_EFECTO.find((t) => t.id === tipo);
  const efecto: EfectoBorrador = { tipo };
  for (const campo of info?.campos ?? []) {
    if (campo === "n") {
      efecto.n = previo?.n ?? previo?.maxAtaque ?? 1;
    } else if (campo === "maxAtaque") {
      efecto.maxAtaque = previo?.maxAtaque ?? previo?.n ?? 3;
    } else if (campo === "alcance") {
      efecto.alcance = previo?.alcance ?? ALCANCE_INICIAL[tipo] ?? "propio";
    }
  }
  return efecto;
}

/** El texto de la carta, o `null` si el borrador aún no se puede leer (efecto a medias). */
export function vistaPrevia(b: Borrador, etiquetaFaccion?: string): string | null {
  try {
    return textoDeHabilidad(b as unknown as Omit<Habilidad, "texto">, etiquetaFaccion);
  } catch {
    return null;
  }
}

/** Cuántas cartas llevan cada habilidad (para avisar antes de borrar). */
export function usosPorHabilidad(asignaciones: { habilidades: number[] | null }[]): Map<number, number> {
  const usos = new Map<number, number>();
  for (const a of asignaciones) {
    for (const id of a.habilidades ?? []) {
      usos.set(id, (usos.get(id) ?? 0) + 1);
    }
  }
  return usos;
}
