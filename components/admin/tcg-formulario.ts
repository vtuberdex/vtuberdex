// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/**
 * Lógica pura del mantenedor de habilidades TCG (sin React, probada en `tcg-formulario.test.ts`):
 * el borrador del formulario, qué efecto nace al cambiar de tipo y el texto que se imprimirá en la carta.
 * El texto sale de `textoDeHabilidad` de `lib/tcg/cartas.ts`: el MISMO que verá la partida.
 */
import { ALCANCES_DE_REDIRECCION, OPCIONES_DE_CAMPO, TIPOS_DE_EFECTO } from "@/shared/tcg-habilidades.mjs";
import type { HabilidadTcgAdmin } from "@/lib/api";
import { textoDeHabilidad, type AsignacionTcg, type StatsManuales } from "@/lib/tcg/cartas";
import {
  GLOSARIO,
  combinacionDe,
  entradaGlosario,
  habilidadDeGlosario,
  habilidadesDeCombinacion,
  type HabilidadDeGlosario,
} from "@/lib/tcg/glosario";
import { entradaCatalogo, plantillaDeCatalogo } from "@/lib/tcg/catalogo";
import type { Habilidad } from "@/lib/tcg/tipos";

export type EfectoBorrador = HabilidadTcgAdmin["efectos"][number];

export type Borrador = {
  nombre: string;
  activador: string;
  requisito: { tipo: "indie" } | { tipo: "faccion" };
  efectos: EfectoBorrador[];
  /** Redacción propia del efecto en la carta (vacío = la generada). */
  textoPropio: string;
};

export const BORRADOR_VACIO: Borrador = {
  nombre: "",
  activador: "al_entrar",
  requisito: { tipo: "indie" },
  efectos: [{ tipo: "robar", n: 1 }],
  textoPropio: "",
};

export function borradorDe(h: HabilidadTcgAdmin): Borrador {
  return {
    nombre: h.nombre,
    activador: h.activador,
    requisito: h.requisito,
    efectos: h.efectos,
    textoPropio: h.textoPropio ?? "",
  };
}

/** Alcance con el que nace cada tipo: el que tiene sentido más a menudo (un aura sobre sí mismo apenas se usa). */
const ALCANCE_INICIAL: Record<string, string> = {
  danar: "rival_aleatorio",
  destruir: "rival_aleatorio",
  aura_ataque: "otros_propios_faccion",
  redirigir_ataque: "propio_elegido",
  aura_defensa: "todos_propios",
  aura_salud: "todos_propios",
  enviar_al_hiatus: "rival_aleatorio",
  devolver: "rival_mas_fuerte",
  girar: "rival_mas_fuerte",
  desterrar: "rival_aleatorio",
  bajar_ataque: "rival_mas_fuerte",
  bajar_ataque_faccion: "rival_mas_fuerte",
  bajar_defensa: "rival_mas_fuerte",
  sellar: "rival_mas_fuerte",
  paralizar: "rival_mas_fuerte",
  inmunidad: "propio",
};

/** Valor con el que nace cada menú del catálogo ampliado (el primero, salvo donde se dice). */
const OPCION_INICIAL: Record<string, string> = { destino: "mano", origen: "mazo", lado: "rival" };

/** Etiqueta del número según el efecto: no es lo mismo «Cantidad» que «Turnos» o «Coste ≤». */
export function etiquetaDelNumero(tipo: string): string {
  if (tipo === "destruir") {
    return "Ataque ≤";
  }
  if (["sellar", "paralizar", "cegar"].includes(tipo)) {
    return "Turnos";
  }
  if (["invocar", "tomar_prestado", "robar_control"].includes(tipo)) {
    return "Coste ≤";
  }
  if (tipo === "transformar") {
    return "Coste +";
  }
  return "Cantidad";
}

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
      if (tipo === "redirigir_ataque" && !ALCANCES_DE_REDIRECCION.includes(efecto.alcance)) {
        // Un ataque se desvía a un VTuber de a uno.
        efecto.alcance = "propio_elegido";
      }
    } else if (campo in OPCIONES_DE_CAMPO) {
      const info = OPCIONES_DE_CAMPO[campo as keyof typeof OPCIONES_DE_CAMPO];
      const clave = (campo === "origenCopia" ? "origen" : campo) as keyof EfectoBorrador;
      const valido = (v: unknown) => info.opciones.some((o) => o.id === v);
      const previoValor = previo?.[clave];
      // Mirar u ordenar el tope empieza en el mazo propio (Moler, en el rival).
      const inicial = campo === "lado" && (tipo === "mirar_tope" || tipo === "reordenar_tope") ? "propio" : OPCION_INICIAL[campo];
      (efecto as Record<string, unknown>)[clave] = valido(previoValor)
        ? previoValor
        : valido(inicial)
          ? inicial
          : info.opciones[0].id;
    }
  }
  return efecto;
}

/** El texto de la carta, o `null` si el borrador aún no se puede leer (efecto a medias). */
export function vistaPrevia(b: Borrador): string | null {
  try {
    return textoDeHabilidad(b as unknown as Omit<Habilidad, "texto">);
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

/**
 * Las habilidades marcadas (ids), las claves y los stats elegidos, como los recibe `cartaDeFicha` /
 * `cartasDeApoyo`. Un stat a medio escribir (vacío o fuera de rango) no entra en la vista previa.
 */
export function asignacionResuelta(
  ids: number[] | null,
  claves: { id: string; n?: number }[] | null,
  habilidades: HabilidadTcgAdmin[],
  stats: StatsManuales | null = null,
): AsignacionTcg {
  const porId = new Map(habilidades.map((h) => [h.id, h]));
  return {
    habilidades:
      ids === null
        ? null
        : ids
            .map((id) => porId.get(id))
            .filter((h): h is HabilidadTcgAdmin => Boolean(h))
            .map((h) => borradorDe(h) as unknown as Omit<Habilidad, "texto">),
    claves: claves as AsignacionTcg["claves"],
    stats: stats ? statsValidos(stats) : null,
  };
}

/** Solo los stats enteros de 0 a 9, para no dibujar una carta imposible. */
function statsValidos(s: StatsManuales): StatsManuales {
  return Object.fromEntries(
    Object.entries(s).filter(([, v]) => Number.isInteger(v) && (v as number) >= 0 && (v as number) <= 9),
  ) as StatsManuales;
}

/**
 * Habilidad de Facción en un VTuber sin facciones: nunca se activaría (pide otro VTuber que
 * comparta alguna de SUS facciones). Casi siempre es una equivocación al asignar, así que se avisa.
 */
export function faccionAjena(h: Pick<HabilidadTcgAdmin, "requisito">, faccionesDeLaFicha: string[]): boolean {
  return h.requisito.tipo === "faccion" && faccionesDeLaFicha.length === 0;
}

/**
 * Borrador que nace del glosario de la planilla (mad, 2026-12-19): una habilidad (`idA`) o la
 * combinación de dos (`idA` + `idB`, la P-xxxx de la planilla). Si la combinación no cabe en UNA
 * habilidad (una es continua, o tienen momentos distintos), llena la primera y `aviso` dice cuál falta
 * crear aparte. `null` si alguna no tiene soporte en el motor.
 */
export function borradorDesdeGlosario(
  idA: string,
  idB?: string,
): { borrador: Borrador; combinacion?: string; aviso?: string; aproximada?: string[] } | null {
  const a = entradaGlosario(idA);
  if (!a) {
    return null;
  }
  const b = idB ? entradaGlosario(idB) : undefined;
  const c = b ? combinacionDe(a.id, b.id) : undefined;
  const habilidades = c ? habilidadesDeCombinacion(c) : (() => {
    const h = habilidadDeGlosario(a);
    return h ? [h] : null;
  })();
  if (!habilidades?.length) {
    return null;
  }
  const [h, otra] = habilidades;
  const aproximada = [a, b].filter((g) => g?.aproximada).map((g) => `${g?.nombre}: ${g?.aproximada}`);
  return {
    borrador: { ...BORRADOR_VACIO, nombre: h.nombre, activador: h.activador, efectos: h.efectos as EfectoBorrador[] },
    ...(c ? { combinacion: c.id } : {}),
    ...(otra ? { aviso: `Esta combinación va en dos habilidades: crea aparte «${otra.nombre}» desde el glosario.` } : {}),
    ...(aproximada.length ? { aproximada } : {}),
  };
}

/**
 * Habilidades que se pueden CREAR de un clic desde el glosario (Ritcher, 2026-12-20: «esperaba que en
 * base a esas combinaciones creara las habilidades»): la de una entrada o las de una combinación,
 * listas para `api.guardarHabilidadTcg`. `pideFaccion`: alguna necesita que se elija una facción
 * (inmunidad a una facción), así que esa va por el formulario.
 */
export function habilidadesParaCrear(
  idA: string,
  idB?: string,
): { habilidades: HabilidadDeGlosario[]; combinacion?: string; pideFaccion: boolean } | null {
  const a = entradaGlosario(idA);
  if (!a) {
    return null;
  }
  const c = idB ? combinacionDe(a.id, idB) : undefined;
  if (idB && !c) {
    return null;
  }
  const sola = habilidadDeGlosario(a);
  const habilidades = c ? habilidadesDeCombinacion(c) : sola ? [sola] : null;
  if (!habilidades) {
    return null;
  }
  return { habilidades, ...(c ? { combinacion: c.id } : {}), pideFaccion: habilidades.some(pideFaccion) };
}

/** Inmunidad «a una facción» sin la facción elegida: no se puede guardar tal cual. */
const pideFaccion = (h: HabilidadDeGlosario) =>
  h.efectos.some((e) => e.tipo === "inmunidad" && e.contra === "faccion" && !e.faccion);

/**
 * Las habilidades base del glosario (una por entrada con soporte) que todavía no están en el catálogo,
 * por nombre. Deja fuera las que piden elegir una facción: esas se crean desde el formulario.
 */
export function habilidadesBaseQueFaltan(existentes: { nombre: string }[]): HabilidadDeGlosario[] {
  const nombres = new Set(existentes.map((h) => h.nombre.trim().toLowerCase()));
  return GLOSARIO.map(habilidadDeGlosario)
    .filter((h): h is HabilidadDeGlosario => h !== null && !pideFaccion(h))
    .filter((h) => !nombres.has(h.nombre.toLowerCase()));
}

/**
 * Filtra una lista de habilidades por lo escrito (nombre o texto de la carta, sin tildes ni
 * mayúsculas). Las ya marcadas se quedan siempre, para no perderlas de vista al buscar.
 */
export function filtrarHabilidades<T extends { id: number; nombre: string }>(
  lista: T[],
  texto: string,
  marcadas: number[] = [],
  textoDe: (h: T) => string = () => "",
): T[] {
  const limpio = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const q = limpio(texto.trim());
  if (!q) {
    return lista;
  }
  return lista.filter((h) => marcadas.includes(h.id) || limpio(`${h.nombre} ${textoDe(h)}`).includes(q));
}

/**
 * «Partir del catálogo v19» (mad, 2026-12-21): la plantilla de una entrada del catálogo en el
 * formulario, con la nota de lo que cambia si no es exacta. null = no es un efecto que el motor haga
 * (palabra clave, regla de mazo, excepción o roster).
 */
export function borradorDesdeCatalogo(id: string): { borrador: Borrador; aproximada?: string } | null {
  const c = entradaCatalogo(id);
  const h = c ? plantillaDeCatalogo(c) : null;
  if (!c || !h) {
    return null;
  }
  const aproximada = c.resultado.estado === "existe" ? c.resultado.aproximada : undefined;
  return {
    borrador: { ...BORRADOR_VACIO, nombre: h.nombre, activador: h.activador, requisito: h.requisito, efectos: h.efectos as EfectoBorrador[] },
    ...(aproximada ? { aproximada } : {}),
  };
}
