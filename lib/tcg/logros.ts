// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/**
 * Logros: metas para siempre, a diferencia de las misiones. Cada uno da un título que se enseña en el perfil y en la
 * clasificación; los que cuestan, además, un sobre. Puro: qué lleva hecho cada cuenta se calcula de lo que ya está
 * anotado, y la fecha en que lo consiguió se guarda en `server/src/tcg-adornos.mjs` (un logro no se pierde).
 *
 * Los títulos no llevan género: los usa cualquiera.
 */
import { cosmeticoPorId } from "@/shared/tcg-cosmeticos.mjs";

export type Totales = {
  duelos: number;
  victorias: number;
  /** Victorias contra otra persona y contra la IA difícil. */
  aPersonas: number;
  aDificil: number;
  /** Sus mejores marcas de victorias y de días seguidos. */
  seguidas: number;
  dias: number;
  /** PV quitados y VTubers mandados al Hiatus. */
  dano: number;
  hiatus: number;
  /** Cartas distintas, y cuántas son Legendarias. */
  cartas: number;
  legendarias: number;
  /** Cartas con la maestría completa. */
  maestrias: number;
  /** La división más alta a la que ha llegado, y podios de temporadas cerradas. */
  division: number;
  podios: number;
  /** Jefes de la semana vencidos. */
  jefes: number;
  /** Copas del sábado ganadas. */
  copas: number;
};

export type Logro = { id: string; titulo: string; texto: string; mide: keyof Totales; meta: number; sobre?: true };

export const LOGROS: readonly Logro[] = [
  { id: "debut", titulo: "Recién debutado", texto: "Termina tu primer duelo", mide: "duelos", meta: 1 },
  { id: "clip", titulo: "Primer clip", texto: "Gana un duelo", mide: "victorias", meta: 1 },
  { id: "habitual", titulo: "De la casa", texto: "Gana 25 duelos", mide: "victorias", meta: 25, sobre: true },
  { id: "veterano", titulo: "Mil horas de directo", texto: "Gana 100 duelos", mide: "victorias", meta: 100, sobre: true },
  { id: "colaboracion", titulo: "Alma de collab", texto: "Gana 10 duelos a otras personas", mide: "aPersonas", meta: 10, sobre: true },
  { id: "circuitos", titulo: "Rompecircuitos", texto: "Gana 10 veces a la IA difícil", mide: "aDificil", meta: 10, sobre: true },
  { id: "jefes", titulo: "Cazajefes", texto: "Vence a 4 jefes de la semana", mide: "jefes", meta: 4, sobre: true },
  { id: "copa", titulo: "Corona de la Copa", texto: "Gana la Copa del sábado", mide: "copas", meta: 1 },
  { id: "racha5", titulo: "En racha", texto: "Gana 5 duelos seguidos", mide: "seguidas", meta: 5 },
  { id: "racha10", titulo: "Imparable", texto: "Gana 10 duelos seguidos", mide: "seguidas", meta: 10, sobre: true },
  { id: "semana", titulo: "Horario fijo", texto: "Juega 7 días seguidos", mide: "dias", meta: 7 },
  { id: "mes", titulo: "Siempre en directo", texto: "Juega 30 días seguidos", mide: "dias", meta: 30, sobre: true },
  { id: "raid", titulo: "Líder de raid", texto: "Quita 1000 PV a tus rivales", mide: "dano", meta: 1000, sobre: true },
  { id: "hiatus", titulo: "Fin del directo", texto: "Manda 500 VTubers rivales al Hiatus", mide: "hiatus", meta: 500, sobre: true },
  { id: "coleccion", titulo: "Coleccionista", texto: "Reúne 100 cartas distintas", mide: "cartas", meta: 100 },
  { id: "archivo", titulo: "Archivo viviente", texto: "Reúne 300 cartas distintas", mide: "cartas", meta: 300, sobre: true },
  { id: "leyendas", titulo: "Cazaleyendas", texto: "Reúne 5 Legendarias distintas", mide: "legendarias", meta: 5 },
  { id: "oshi", titulo: "Oshi de por vida", texto: "Completa la maestría de una carta", mide: "maestrias", meta: 1, sobre: true },
  { id: "partner", titulo: "Partner", texto: "Llega a la división Partner", mide: "division", meta: 3 },
  { id: "estrella", titulo: "Estrella del mes", texto: "Llega a la división Estrella", mide: "division", meta: 4, sobre: true },
  { id: "podio", titulo: "Sangre de podio", texto: "Cierra una temporada entre los tres primeros", mide: "podios", meta: 1, sobre: true },
];

const porId = new Map(LOGROS.map((l) => [l.id, l]));
export const logroPorId = (id: string) => porId.get(id);
/** El título que lleva alguien: el de un logro o uno de la tienda. */
export const tituloDe = (id: string | null | undefined) => porId.get(id ?? "")?.titulo ?? cosmeticoPorId(id)?.nombre;

export const cumplidos = (t: Totales): Logro[] => LOGROS.filter((l) => t[l.mide] >= l.meta);

/** Uno del perfil: `desde` es cuándo lo consiguió (ms), o `null` si aún no. */
export type AvanceDeLogro = Omit<Logro, "mide"> & { hecho: number; desde: number | null };

/** Primero los conseguidos, del más nuevo al más viejo; después los que faltan, del más cercano al más lejano. */
export function avancesDe(t: Totales, conseguidos: Record<string, number>): AvanceDeLogro[] {
  const falta = (a: AvanceDeLogro) => a.hecho / a.meta;
  return LOGROS.map(({ mide, ...l }): AvanceDeLogro => {
    const desde = conseguidos[l.id] ?? null;
    return { ...l, desde, hecho: desde === null ? Math.min(l.meta, t[mide]) : l.meta };
  }).sort((a, b) => (b.desde ?? 0) - (a.desde ?? 0) || (a.desde === null ? falta(b) - falta(a) : 0));
}
