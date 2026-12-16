// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/**
 * Mazo armado en el constructor (`/game/mazo`). Se guarda en el navegador por SLUG de VTuber y
 * CÓDIGO de carta de apoyo, nunca la carta calculada: si cambian las perillas de `cartas.ts` el
 * mazo guardado sigue valiendo y se recalcula igual en el cliente y en el servidor.
 *
 * El servidor de salas vuelve a validar todo (`mazoDesdeGuardado`): lo que manda un navegador no
 * se cree, se recalcula desde el catálogo.
 */
import { CARTAS_DE_APOYO, cartaDeFicha, type FichaTcg } from "./cartas";
import { REGLAS_POR_DEFECTO, type Reglas } from "./reglas";
import type { DefCarta } from "./tipos";

export type MazoGuardado = {
  nombre: string;
  /** slug → copias */
  vtubers: Record<string, number>;
  /** código de apoyo (`SUP-A1`) → copias */
  apoyo: Record<string, number>;
};

export const CLAVE_MAZO = "vtd-tcg-mazo";

export const mazoVacio = (): MazoGuardado => ({ nombre: "Mi mazo", vtubers: {}, apoyo: {} });

export function totalDe(m: MazoGuardado): number {
  return [...Object.values(m.vtubers), ...Object.values(m.apoyo)].reduce((a, n) => a + n, 0);
}

/**
 * Motivos por los que el mazo no sirve para jugar (lista vacía = listo). `apoyos` = las cartas de apoyo
 * vigentes (con las Armas creadas en el mantenedor, `cartasDeApoyo`).
 */
export function problemasDelMazo(
  m: MazoGuardado,
  reglas: Reglas = REGLAS_POR_DEFECTO,
  apoyos: DefCarta[] = CARTAS_DE_APOYO,
): string[] {
  const problemas: string[] = [];
  const total = totalDe(m);
  if (total < reglas.mazoMinimo) {
    problemas.push(`Faltan ${reglas.mazoMinimo - total} cartas (mínimo ${reglas.mazoMinimo}).`);
  }
  if (total > reglas.mazoMaximo) {
    problemas.push(`Sobran ${total - reglas.mazoMaximo} cartas (máximo ${reglas.mazoMaximo}).`);
  }
  const vtubers = Object.values(m.vtubers).reduce((a, n) => a + n, 0);
  if (vtubers < 8) {
    problemas.push("Pon al menos 8 VTubers: sin ellas no hay con qué atacar.");
  }
  for (const [clave, n] of [...Object.entries(m.vtubers), ...Object.entries(m.apoyo)]) {
    if (n > reglas.copiasMaximas) {
      problemas.push(`${clave}: ${n} copias (máximo ${reglas.copiasMaximas}).`);
    }
  }
  const apoyoConocido = new Map(apoyos.map((c) => [c.codigo, c]));
  for (const codigo of Object.keys(m.apoyo)) {
    const def = apoyoConocido.get(codigo);
    if (!def) {
      problemas.push(`La carta ${codigo} ya no existe.`);
    } else if (def.portador && !m.vtubers[def.portador]) {
      problemas.push(`${def.nombre} solo la porta ${def.portadorNombre ?? "su VTuber"}: añádelo al mazo o quítala.`);
    }
  }
  return problemas;
}

/** Lee lo guardado sin fiarse de la forma (puede venir de otra versión o editado a mano). */
export function leerMazo(texto: string | null): MazoGuardado | null {
  if (!texto) {
    return null;
  }
  try {
    const crudo = JSON.parse(texto) as Partial<MazoGuardado>;
    const limpiar = (o: unknown) =>
      Object.fromEntries(
        Object.entries(typeof o === "object" && o ? o : {})
          .filter(([k, v]) => typeof k === "string" && k.length <= 120 && Number.isInteger(v) && (v as number) > 0)
          .slice(0, 60)
          .map(([k, v]) => [k, Math.min(9, v as number)]),
      ) as Record<string, number>;
    return {
      nombre: typeof crudo.nombre === "string" ? crudo.nombre.slice(0, 40) : "Mi mazo",
      vtubers: limpiar(crudo.vtubers),
      apoyo: limpiar(crudo.apoyo),
    };
  } catch {
    return null;
  }
}

/**
 * Del mazo guardado a cartas de partida, con las fichas que trajo el servidor. Las VTubers que ya
 * no están en el catálogo (baja, slug cambiado) se omiten y se cuentan en `faltan`.
 */
export function mazoDesdeGuardado(
  m: MazoGuardado,
  fichas: FichaTcg[],
  apoyos: DefCarta[] = CARTAS_DE_APOYO,
): { defs: DefCarta[]; codigos: string[]; faltan: number } {
  const porSlug = new Map(fichas.map((f) => [f.slug, cartaDeFicha(f)]));
  const apoyo = new Map(apoyos.map((c) => [c.codigo, c]));
  const defs = new Map<string, DefCarta>();
  const codigos: string[] = [];
  let faltan = 0;
  for (const [slug, n] of Object.entries(m.vtubers)) {
    const def = porSlug.get(slug);
    if (!def) {
      faltan += n;
      continue;
    }
    defs.set(def.codigo, def);
    codigos.push(...Array<string>(n).fill(def.codigo));
  }
  for (const [codigo, n] of Object.entries(m.apoyo)) {
    const def = apoyo.get(codigo);
    if (!def) {
      faltan += n;
      continue;
    }
    defs.set(def.codigo, def);
    codigos.push(...Array<string>(n).fill(def.codigo));
  }
  return { defs: [...defs.values()], codigos, faltan };
}
