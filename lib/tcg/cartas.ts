// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/**
 * De ficha del catálogo a carta del TCG, y el catálogo de cartas de apoyo (Arma, Escenario, Hechizo).
 *
 * Puro y DETERMINISTA: el mismo slug da siempre la misma carta (Coste, stats, habilidad), así que
 * una VTuber «es» la misma carta en cada partida. Sigue la «Asignación de stats» del reglamento:
 *
 *  - Coste 1–8: fichas con stats RPG por percentil de `power_score`; el resto por hash del slug.
 *    Ambos siguen la curva objetivo 10/18/20/18/14/10/6/4 %.
 *  - Presupuesto = ⌊1,5 × Coste⌋ + 4 puntos para Salud + Ataque + Defensa, con topes por Coste
 *    (`topesDeStats`). Antes era 2 × Coste + 5 y solo con el tope de 9: ver `presupuestoBase`.
 *  - Reparto por CASCADA de fuentes: ajuste manual > stats RPG > bonos de facción > arquetipo por
 *    hash del slug (5 perfiles). Todo esto sigue SIN confirmar en el reglamento: las tablas están
 *    aquí arriba para ajustarlas sin tocar la lógica.
 */
import { BONOS_DE_FACCION } from "@/shared/atributos.mjs";
import { GRADO_DE_BAJA, GRADO_MAXIMO } from "@/shared/premium.mjs";

import { linajeDeFicha, nombreDeFaccion, raizDe } from "./facciones";
import { PALABRAS_CLAVE } from "./palabras-clave";
import { copiasPermitidas } from "./reglas";
import type { Encuadre } from "@/lib/types";
import type { Alcance, DefCarta, Efecto, Habilidad, PalabraClave, Rareza, Requisito } from "./tipos";

/** Grados que no son cartas del juego: el 1 (bajas) y la Black Label (mad, 2026-12-15 y 2026-12-24). Los demás degradados sí juegan. */
export const GRADOS_FUERA_DEL_JUEGO: readonly string[] = [GRADO_DE_BAJA, GRADO_MAXIMO as string];

/**
 * Si una ficha del catálogo puede ser carta del juego. Quedan fuera:
 *  - las que no tienen arte de personaje;
 *  - las de baja (grado 1 o slug `deteriorada-*`);
 *  - las Black Label: es el grado de los VTubers fallecidos y mad pidió sacarlas del juego (2026-12-15).
 * Se aplica en el servidor al cargar fichas, así que no llegan a la IA, al constructor ni a las salas.
 */
export function fichaJugable(f: { slug: string; grado: string | null; conImagen: boolean }): boolean {
  return f.conImagen && !f.slug.startsWith("deteriorada-") && !(f.grado && GRADOS_FUERA_DEL_JUEGO.includes(f.grado));
}

/** Lo que `filasJugables` necesita de una fila del catálogo (`searchVtubers`). */
type FilaDelCatalogo = { slug: string; premium: { grade: string } | null; images: { character: string | null } };

/**
 * Las filas del catálogo que entran al juego (`fichaJugable`), con el arte del mantenedor ya puesto.
 * El arte de una ficha creada o editada en el mantenedor vive fuera de la base (`superponerArte` =
 * `aplicarReemplazosALista`): si se mira «¿tiene arte?» antes de superponerlo, las fichas nuevas del
 * admin quedan fuera del juego por «sin arte» aunque en el catálogo se vean con su imagen.
 */
export async function filasJugables<T extends FilaDelCatalogo>(
  filas: T[],
  superponerArte: (lista: T[]) => Promise<T[]>,
): Promise<T[]> {
  const porGrado = filas.filter((c) => fichaJugable({ slug: c.slug, grado: c.premium?.grade ?? null, conImagen: true }));
  const conArte = porGrado.length ? await superponerArte(porGrado) : porGrado;
  return conArte.filter((c) => Boolean(c.images.character));
}

/** Lo que el servidor manda de cada ficha (nada de datos personales ni texto largo). */
export type FichaTcg = {
  slug: string;
  nombre: string;
  dex: number;
  color: string | null;
  /** Color secundario de la ficha (hex o nombre, como en el catálogo). */
  colorSecundario?: string | null;
  imagen: string | null;
  /**
   * Arte propio de la carta del TCG (subido en el mantenedor, `tcg_arte`); cuando está, `imagen` ya es
   * esta URL. `null` o ausente = la carta usa la imagen del catálogo.
   */
  arteTcg?: string | null;
  /** Encuadre del dibujo (`art_frame` de la ficha); `null` o ausente = el de siempre. */
  encuadre?: Encuadre | null;
  /** Imagen de fondo asignada a la ficha (casi ninguna la tiene: se usa el degradado de sus colores). */
  fondo?: string | null;
  /**
   * Fondo propio de la carta del TCG (subido en el mantenedor, `tcg_fondo`); cuando está, `fondo` ya es
   * esta URL. `null` o ausente = la carta usa el fondo del catálogo.
   */
  fondoTcg?: string | null;
  /**
   * Facciones de la ficha (0 o 2). `madres`: si es una SUBFACCIÓN, la cadena de facciones madre (de la
   * más cercana a la más lejana, `faction.parent_id`). Una subfacción cuenta como su madre: ver
   * `lib/tcg/facciones.ts`. `madreLabel`: nombre visible de la madre más cercana (la carta escribe
   * «Madre › Hija»).
   */
  facciones: { slug: string; label: string; icono: string | null; madres?: string[]; madreLabel?: string }[];
  /** HP, Ataque y Defensa RPG (solo las ~211 fichas con detalle). */
  stats: { hp: number; attack: number; defense: number } | null;
  powerScore: number | null;
  premium: string | null;
  /** Nombres de las habilidades RPG: la carta reutiliza el nombre (no la mecánica). */
  habilidades: string[];
  /**
   * Lo que el mantenedor asignó a esta carta (pestaña «Habilidades TCG»). Cada parte en `null` (o sin
   * `tcg`) sale generada como siempre; con valor, MANDA sobre la generada.
   */
  tcg?: AsignacionTcg | null;
};

/** Coste y stats fijados a mano en el mantenedor: solo los campos presentes mandan sobre los generados. */
export type StatsManuales = Partial<Record<"coste" | "salud" | "ataque" | "defensa", number>>;

/** Habilidades (ya resueltas, sin texto), palabras clave y stats asignados desde el mantenedor. */
export type AsignacionTcg = {
  habilidades: Omit<Habilidad, "texto">[] | null;
  claves: { id: PalabraClave; n?: number }[] | null;
  /** `null` o ausente = Coste y stats generados. */
  stats?: StatsManuales | null;
  /**
   * Rareza fijada a mano en una carta de VTuber (mad, 2026-12-23); `null` o ausente = la que sale del
   * Coste (`rarezaDe`). Las cartas de apoyo la ignoran.
   */
  rareza?: Rareza | null;
};

/**
 * Carta creada en el mantenedor (`tcg_arma`), como la manda el servidor al juego: habilidades ya
 * resueltas y la URL de su arte. Nació para las Armas (de ahí el nombre); desde 2026-12-17 `tipo` dice
 * si es un Arma, un VTuber, un Escenario o un Canje. Entra como carta de apoyo `ARM-<id>`, `VTC-<id>`,
 * `ESC-<id>` o `CNJ-<id>` (`cartasDeApoyo` → `cartaDeCartaCreada`). Lo que no aplica a su tipo llega en
 * 0 o vacío (`validarCartaCreada` de `shared/tcg-habilidades.mjs`).
 */
export type ArmaCreada = {
  id: number;
  /** Sin tipo = Arma (lo que mandaba el servidor antes de los demás tipos). */
  tipo?: "arma" | "vtuber" | "escenario" | "hechizo";
  codigo: string;
  nombre: string;
  rareza: Rareza;
  coste: number;
  salud: number;
  ataque: number;
  defensa: number;
  /** Se resuelven al equiparla («Este VTuber» = quien la porta). */
  efectos: Efecto[];
  /** Las usa quien la porta, como si fueran suyas (`habilidadesDe` del motor). */
  habilidades: Omit<Habilidad, "texto">[];
  claves: { id: PalabraClave; n?: number }[];
  /** Slug de la única ficha que la puede equipar; `null` = cualquiera. */
  portador: string | null;
  portadorNombre: string | null;
  imagen: string | null;
  /** Encuadre del dibujo fijado en el mantenedor; `null` o ausente = el de siempre. */
  encuadre?: Encuadre | null;
  /**
   * Código de la carta de DISEÑO que esta carta reemplaza (`SUP-H1`); entonces `codigo` es ese mismo y
   * `cartasDeApoyo` la pone en lugar de la original. `null` o ausente = carta nueva.
   */
  reemplaza?: string | null;
  /**
   * VTuber: sus facciones como las de una ficha (nombre, emblema y madres: el servidor del juego las
   * completa en `cargarApoyoTcg` y el mantenedor con su lista de facciones). Escenario: 0 o 1, la
   * facción a la que se asocia (sin ella, para todas).
   */
  facciones?: FichaTcg["facciones"];
};

/** Cualquier carta creada en el mantenedor (mismo tipo que `ArmaCreada`, con nombre de lo que es hoy). */
export type CartaCreada = ArmaCreada;

/**
 * Lo del mantenedor que cambia las cartas de apoyo: asignaciones (por `claveDeApoyo`) y cartas creadas.
 * `armas` lleva TODAS las creadas (VTubers, Escenarios y Canjes también): el nombre se quedó de cuando
 * solo había Armas y lo comparten el servidor, la API del constructor y la página del juego.
 */
export type ApoyoTcg = {
  asignaciones: Record<string, AsignacionTcg>;
  armas: CartaCreada[];
};

// --- perillas (sin confirmar en el reglamento) --------------------------------------------

/** Ajustes manuales del mantenedor: mandan sobre todo lo demás. Vacío hoy. */
export const AJUSTES_MANUALES: Record<string, { coste: number; salud: number; ataque: number; defensa: number }> = {};

/** Medianas del catálogo (base empaquetada, 211 fichas con stats; medido 2026-12-15). */
export const MEDIANAS_RPG = { hp: 1590, attack: 205, defense: 131 };

/** Cortes de `power_score` para los Costes 2…8 (percentiles 10/28/48/66/80/90/96 de las 211). */
export const CORTES_PODER = [1734, 1778, 1808, 1844, 1874, 1913, 1951];

/** Curva de Costes acumulada (en %) para las fichas sin stats. */
export const CURVA_COSTE = [10, 28, 48, 66, 80, 90, 96, 100];

export const ARQUETIPOS = [
  { id: "equilibrado", nombre: "Equilibrado", pesos: [1, 1, 1] },
  { id: "agresivo", nombre: "Agresivo", pesos: [1, 1.6, 0.6] },
  { id: "tanque", nombre: "Tanque", pesos: [1.6, 0.6, 1.1] },
  { id: "muralla", nombre: "Muralla", pesos: [1, 0.6, 1.6] },
  { id: "canon", nombre: "Cañón de cristal", pesos: [0.7, 1.8, 0.5] },
] as const;

/**
 * Rareza = solo estética (propuesta): sale del Coste; una premium nunca baja de Épica. La fijada a mano
 * en el mantenedor (`AsignacionTcg.rareza`) manda sobre esta.
 */
export function rarezaDe(coste: number, premium: string | null): Rareza {
  const base: Rareza = coste >= 8 ? "legendaria" : coste >= 6 ? "epica" : coste >= 4 ? "rara" : "normal";
  if (premium && !/^[1-5]$/.test(premium) && (base === "normal" || base === "rara")) {
    return "epica";
  }
  return base;
}

// --- utilidades ---------------------------------------------------------------------------

/** FNV-1a de 32 bits: estable entre servidor y navegador. */
export function hashTexto(texto: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < texto.length; i++) {
    h ^= texto.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

export function costeDe(ficha: FichaTcg): number {
  const manual = AJUSTES_MANUALES[ficha.slug];
  if (manual) {
    return manual.coste;
  }
  if (ficha.stats && ficha.powerScore) {
    return 1 + CORTES_PODER.filter((c) => ficha.powerScore! >= c).length;
  }
  const p = hashTexto(`coste:${ficha.slug}`) % 100;
  return 1 + CURVA_COSTE.findIndex((corte) => p < corte);
}

/**
 * Puntos de stats de un VTuber según su Coste. Ritcher Code (2026-12-16) vio cartas «muy altas en
 * ataque, vida y defensa»: con 2 × Coste + 5 un Coste 1 traía 7 puntos (3/2/2 contra los 30 PV) y
 * 65 cartas llegaban a Ataque 9, algunas ya con Coste 5. Ahora crece 1,5 por Coste:
 * C1 5 · C2 7 · C3 8 · C4 10 · C5 11 · C6 13 · C7 14 · C8 16 (−20 % a −24 % arriba).
 */
export function presupuestoBase(coste: number): number {
  return Math.floor(1.5 * coste) + 4;
}

/**
 * Tope de cada stat [Salud, Ataque, Defensa] según el Coste: nada de Ataque 9 en un Coste 5. El
 * Ataque va un punto por debajo porque es lo que acaba partidas (la Defensa ya hace de escudo).
 * C1 3/2/3 · C3 5/4/5 · C5 7/6/7 · C7+ 9/8-9/9.
 */
export function topesDeStats(coste: number): [number, number, number] {
  const t = Math.min(9, coste + 2);
  return [t, Math.min(9, coste + 1), t];
}

/**
 * Reparte `total` puntos según `pesos` con cada stat entre 1 y su tope (9 por defecto); el exceso pasa
 * al siguiente. Si todos tocan techo, lo que sobra se pierde (con los topes de `topesDeStats` no pasa:
 * suman 3 × Coste + 5, siempre más que el presupuesto).
 */
export function repartir(
  total: number,
  pesos: readonly number[],
  topes: readonly number[] = [9, 9, 9],
): [number, number, number] {
  const suma = pesos.reduce((a, b) => a + b, 0) || 1;
  const crudos = pesos.map((p) => (total * p) / suma);
  const valores = crudos.map((c, i) => Math.max(1, Math.min(topes[i], Math.floor(c))));
  let resto = total - valores.reduce((a, b) => a + b, 0);
  const orden = [0, 1, 2].sort((a, b) => crudos[b] - Math.floor(crudos[b]) - (crudos[a] - Math.floor(crudos[a])));
  let vueltas = 0;
  while (resto !== 0 && vueltas < 50) {
    for (const i of orden) {
      if (resto > 0 && valores[i] < topes[i]) {
        valores[i] += 1;
        resto -= 1;
      } else if (resto < 0 && valores[i] > 1) {
        valores[i] -= 1;
        resto += 1;
      }
    }
    vueltas += 1;
  }
  return valores as [number, number, number];
}

export function pesosDe(ficha: FichaTcg): { pesos: number[]; origen: string; arquetipo?: string } {
  if (ficha.stats && ficha.stats.hp && ficha.stats.attack && ficha.stats.defense) {
    return {
      pesos: [
        ficha.stats.hp / MEDIANAS_RPG.hp,
        ficha.stats.attack / MEDIANAS_RPG.attack,
        ficha.stats.defense / MEDIANAS_RPG.defense,
      ],
      origen: "rpg",
    };
  }
  if (ficha.facciones.length) {
    const tabla = BONOS_DE_FACCION as Record<string, Record<string, number>>;
    const a = { str: 40, dex: 40, con: 40, wis: 40 };
    for (const f of ficha.facciones) {
      // Una subfacción sin bono propio usa el de su madre más cercana que lo tenga.
      const bonos =
        [f.slug, ...(f.madres ?? [])]
          .map((slug) => tabla[slug] ?? tabla[slug.replace("duelist", "dualist")])
          .find(Boolean) ?? {};
      for (const k of Object.keys(a) as (keyof typeof a)[]) {
        a[k] += bonos[k] ?? 0;
      }
    }
    return { pesos: [a.con, a.str, (a.dex + a.wis) / 2], origen: "atributos" };
  }
  const arq = ARQUETIPOS[hashTexto(`arquetipo:${ficha.slug}`) % ARQUETIPOS.length];
  return { pesos: [...arq.pesos], origen: "arquetipo", arquetipo: arq.id };
}

// --- texto de efectos ---------------------------------------------------------------------

/**
 * Cómo se nombra a quién afecta un efecto. Redacción revisada tras las pruebas de Ritcher Code
 * (2026-12-16: «hay muchas cartas mal redactadas»): antes salían frases de ficha técnica como
 * «Este VTuber: +2 Defensa.» u «Otro VTuber propio al azar: +1 Ataque este turno.». Ahora cada
 * efecto es una oración con verbo, y el alcance sabe si es uno o varios (gana/ganan).
 */
const ALCANCE_TEXTO: Record<string, { texto: string; plural: boolean }> = {
  propio: { texto: "este VTuber", plural: false },
  otro_propio_aleatorio: { texto: "otro de tus VTubers al azar", plural: false },
  propio_aleatorio: { texto: "uno de tus VTubers al azar", plural: false },
  todos_propios: { texto: "tus VTubers", plural: true },
  otros_propios_faccion: { texto: "tus otros VTubers que comparten su facción", plural: true },
  rival_aleatorio: { texto: "un VTuber rival al azar", plural: false },
  todos_rivales: { texto: "todos los VTubers rivales", plural: true },
  rival_mas_fuerte: { texto: "el VTuber rival de más Ataque", plural: false },
  propio_elegido: { texto: "uno de tus VTubers a tu elección", plural: false },
  rival_elegido: { texto: "un VTuber rival a tu elección", plural: false },
  atacante: { texto: "el VTuber que lo ataca", plural: false },
  objetivo: { texto: "el VTuber elegido", plural: false },
};

const NOMBRE_TIPO_PLURAL: Record<string, string> = {
  vtuber: "VTubers",
  arma: "Armas",
  escenario: "Escenarios",
  hechizo: "Canjes",
};
const NOMBRE_TIPO_SINGULAR: Record<string, string> = {
  vtuber: "un VTuber",
  arma: "un Arma",
  escenario: "un Escenario",
  hechizo: "un Canje",
};
const ORIGEN_TEXTO: Record<string, string> = { mano: "tu mano", mazo: "tu mazo", hiatus: "tu Hiatus" };
/** Cola de los efectos con duración: «… este turno», «… hasta tu próximo turno» o nada (dura en mesa). */
const DURACION_TEXTO: Record<string, string> = { turno: " este turno", hasta_tu_turno: " hasta tu próximo turno", permanente: "" };
const DESTINO_TEXTO: Record<string, string> = {
  mano: "a la mano de su dueño",
  arriba: "arriba del mazo de su dueño",
  fondo: "al fondo del mazo de su dueño",
  barajar: "al mazo de su dueño, barajándolo",
};
const RESTRICCION_TEXTO: Record<string, string> = {
  atacar: "atacar",
  habilidades: "activar habilidades",
  invocar: "invocar VTubers",
  robar: "robar cartas",
};
const turnos = (n: number) => (n === 1 ? "hasta el final de su próximo turno" : `durante ${n} de sus turnos`);
const COMPARADOR_TEXTO: Record<string, string> = { menor_igual: "o menos", mayor_igual: "o más", igual: "exacto" };
/** «Coste 3 o menos», «Coste 5 o más», «Coste 2 exacto». */
const coste = (f: { comparador: string; n: number }) => `Coste ${f.n} ${COMPARADOR_TEXTO[f.comparador]}`;
/** «del VTuber elegido», «de este VTuber». */
const deAlcance = (a: string) => {
  const t = alcanceDe(a).texto;
  return t.startsWith("el ") ? `del ${t.slice(3)}` : `de ${t}`;
};
const cartas = (n: number) => (n === 1 ? "1 carta" : `${n} cartas`);

const alcanceDe = (a: string) => ALCANCE_TEXTO[a] ?? { texto: "este VTuber", plural: false };

/** «a» + alcance, con la contracción del español («a el VTuber» → «al VTuber»). */
const aAlcance = (a: string) => {
  const t = alcanceDe(a).texto;
  return t.startsWith("el ") ? `al ${t.slice(3)}` : `a ${t}`;
};

/** «Este VTuber gana +2 de Defensa.» / «Tus VTubers ganan +1 de Ataque este turno.» */
const gana = (alcance: string, mejora: string) => {
  const a = alcanceDe(alcance);
  return `${mayus(a.texto)} ${a.plural ? "ganan" : "gana"} ${mejora}.`;
};

export function textoDeEfecto(ef: Efecto): string {
  switch (ef.tipo) {
    case "robar":
      return ef.n === 1 ? "Roba 1 carta." : `Roba ${ef.n} cartas.`;
    case "danar_jugador":
      return `El rival pierde ${ef.n} PV.`;
    case "curar_jugador":
      return `Recuperas ${ef.n} PV.`;
    case "danar":
      return `Haz ${ef.n} de daño ${aAlcance(ef.alcance)}.`;
    case "ataque_temporal":
      return gana(ef.alcance, `+${ef.n} de Ataque este turno`);
    case "ataque":
      return gana(ef.alcance, `+${ef.n} de Ataque`);
    case "defensa":
      return gana(ef.alcance, `+${ef.n} de Defensa`);
    case "salud":
      return gana(ef.alcance, `+${ef.n} de Salud`);
    case "viewers":
      return `Ganas ${ef.n} Viewers extra este turno.`;
    case "destruir":
      return `Manda al Hiatus ${aAlcance(ef.alcance)} si su Ataque es ${ef.maxAtaque} o menos.`;
    case "recuperar_del_hiatus":
      return `Elige un VTuber${ef.faccion ? " de su facción" : ""} de tu Hiatus y devuélvelo a tu mano.`;
    case "aura_ataque":
    case "aura_defensa":
    case "aura_salud": {
      const a = alcanceDe(ef.alcance);
      const stat = { aura_ataque: "Ataque", aura_defensa: "Defensa", aura_salud: "Salud" }[ef.tipo];
      // Con facción: «Tus VTubers de la facción hololive tienen +1 de Defensa.»
      const quien = ef.faccion ? `${a.texto} de la facción ${ef.faccion}` : a.texto;
      return `${mayus(quien)} ${a.plural ? "tienen" : "tiene"} +${ef.n} de ${stat}.`;
    }
    // --- mano y mazo ---
    case "descartar":
      return `Elige ${cartas(ef.n)} de tu mano y descártalas.`;
    case "descartar_rival":
      return `El rival descarta ${cartas(ef.n)} al azar.`;
    case "buscar":
      return `Busca en tu mazo ${NOMBRE_TIPO_SINGULAR[ef.tipoCarta] ?? "una carta"}${ef.faccion ? " de su facción" : ""} a tu elección, añádelo a tu mano y baraja.`;
    case "mirar_tope":
      return `Mira las ${ef.n} primeras cartas ${ef.lado === "rival" ? "del mazo rival" : "de tu mazo"} y déjalas arriba en el orden que quieras o mándalas al fondo.`;
    case "reordenar_tope":
      return `Mira las ${ef.n} primeras cartas ${ef.lado === "rival" ? "del mazo rival" : "de tu mazo"} y déjalas arriba en el orden que quieras.`;
    case "filtrar":
      return `Roba ${cartas(ef.n)} y luego elige ${cartas(ef.n)} de tu mano para descartar.`;
    case "moler":
      return `Manda ${ef.n === 1 ? "la primera carta" : `las ${ef.n} primeras cartas`} ${ef.lado === "rival" ? "del mazo rival" : "de tu mazo"} al Hiatus.`;
    case "reciclar":
      return ef.destino === "mano"
        ? `Elige ${cartas(ef.n)} de tu Hiatus y ${ef.n === 1 ? "devuélvela" : "devuélvelas"} a tu mano.`
        : `Elige ${cartas(ef.n)} de tu Hiatus y ${ef.n === 1 ? "devuélvela" : "devuélvelas"} a tu mazo (${{ arriba: "arriba", fondo: "al fondo", barajar: "barajando" }[ef.destino]}).`;
    case "mirar_mano":
      return "Mira la mano del rival.";
    // --- mesa y zonas ---
    case "invocar":
      return `Elige un VTuber de Coste ${ef.n} o menos de ${ORIGEN_TEXTO[ef.origen]} y ponlo en juego gratis.`;
    case "token":
      return ef.n === 1 ? "Crea un token Mod del chat (1/1/1)." : `Crea ${ef.n} tokens Mod del chat (1/1/1).`;
    case "enviar_al_hiatus":
      return `Manda al Hiatus ${aAlcance(ef.alcance)}.`;
    case "devolver":
      return `Devuelve ${aAlcance(ef.alcance)} ${DESTINO_TEXTO[ef.destino]}.`;
    case "girar":
      return `Gira ${aAlcance(ef.alcance)}: queda agotado y no bloquea.`;
    case "preparar":
      return `Prepara ${aAlcance(ef.alcance)}: puede volver a atacar este turno.`;
    case "tomar_prestado":
      return `Elige un VTuber rival de Coste ${ef.n} o menos y tómalo prestado hasta el final del turno; puede atacar.`;
    case "robar_control":
      return `Elige un VTuber rival de Coste ${ef.n} o menos y roba su control: pasa a tu mesa.`;
    case "desterrar":
      return `Destierra ${aAlcance(ef.alcance)}: sale del juego para siempre.`;
    case "desterrar_hiatus":
      return `Elige ${cartas(ef.n)} del Hiatus rival y ${ef.n === 1 ? "destiérrala" : "destiérralas"}.`;
    case "transformar":
      return `Transforma a este VTuber en otro de ${ORIGEN_TEXTO[ef.origen]} a tu elección, de Coste hasta ${ef.n} más.`;
    // --- stats y daño ---
    case "bajar_ataque":
      return `${mayus(alcanceDe(ef.alcance).texto)} ${alcanceDe(ef.alcance).plural ? "pierden" : "pierde"} ${ef.n} de Ataque; con 0, va al Hiatus.`;
    case "bajar_ataque_faccion":
      return `${mayus(alcanceDe(ef.alcance).texto)} ${alcanceDe(ef.alcance).plural ? "pierden" : "pierde"} 1 de Ataque por cada VTuber de su facción en tu mesa (este incluido); con 0, va al Hiatus.`;
    case "bajar_defensa":
      return `${mayus(alcanceDe(ef.alcance).texto)} ${alcanceDe(ef.alcance).plural ? "pierden" : "pierde"} ${ef.n} de Defensa.`;
    case "curar":
      return `Cura ${ef.n} de Salud ${aAlcance(ef.alcance)} (sin pasar de su máximo).`;
    case "inmunidad": {
      const a = alcanceDe(ef.alcance);
      const contra = ef.contra === "faccion" ? `VTubers de ${ef.faccion ?? "una facción"}` : NOMBRE_TIPO_PLURAL[ef.contra];
      return `${mayus(a.texto)} no ${a.plural ? "pueden" : "puede"} ser afectado${a.plural ? "s" : ""} por efectos de ${contra}.`;
    }
    // --- recursos ---
    case "viewers_permanentes":
      return `Tu contador de Viewers sube ${ef.n} para siempre.`;
    case "descuento":
      return `Tu próxima carta de este turno cuesta ${ef.n} Viewer${ef.n === 1 ? "" : "s"} menos.`;
    case "impuesto":
      return `En su próximo turno, las cartas del rival cuestan ${ef.n} Viewer${ef.n === 1 ? "" : "s"} más.`;
    case "drenar":
      return `Ganas ${ef.n} Viewer${ef.n === 1 ? "" : "s"} y el rival empieza su próximo turno con ${ef.n} menos.`;
    // --- control y turno ---
    case "anular":
      return "Anula el próximo Canje o habilidad que active el rival antes del final de su próximo turno.";
    case "restringir":
      return `El rival no puede ${RESTRICCION_TEXTO[ef.que]} en su próximo turno.`;
    case "sellar":
      return `Sella ${aAlcance(ef.alcance)} ${turnos(ef.n)}: no ataca, no bloquea ni usa habilidades.`;
    case "paralizar":
      return `Paraliza ${aAlcance(ef.alcance)} ${turnos(ef.n)}: no ataca ni bloquea.`;
    case "cegar":
      return `Ceguera: el rival juega con la mano a oscuras ${turnos(ef.n)}.`;
    case "sacrificar":
      return "Como coste, elige otro de tus VTubers y mándalo al Hiatus; sin él, no pasa nada más.";
    case "pagar_viewers":
      return `Como coste, paga ${ef.n} Viewer${ef.n === 1 ? "" : "s"}; si no te alcanzan, no pasa nada más.`;
    case "copiar":
      return ef.origen === "mesa"
        ? "Elige un VTuber en mesa y copia sus stats impresos y sus habilidades."
        : "Elige un VTuber de tu Hiatus y copia sus stats impresos y sus habilidades.";
    case "tope_rival_boca_abajo":
      return "Pon boca abajo en tu mesa la primera carta del mazo rival: cuenta como un VTuber 1/1/1 y, al salir de la mesa, va al Hiatus de su dueño.";
    case "otorgar_clave": {
      if (ef.clave === "debut") {
        // Debut solo importa el turno en que entra: la duración no se lee.
        return gana(ef.alcance, "Debut: puede atacar este turno");
      }
      const nombre = ef.clave === "ataque_multiple" ? "Ataque doble (ataca 2 veces por turno)" : PALABRAS_CLAVE[ef.clave].nombre;
      return gana(ef.alcance, `${nombre}${DURACION_TEXTO[ef.duracion]}`);
    }
    case "defensa_temporal":
      return gana(ef.alcance, `+${ef.n} de Defensa${DURACION_TEXTO[ef.hasta]}`);
    case "invocar_de_mano_rival":
      return `Mira la mano del rival, elige un VTuber de Coste ${ef.n} o menos y ponlo gratis en tu mesa (al salir, vuelve al Hiatus de su dueño).`;
    case "robar_mano_rival":
      return `Mira la mano del rival y llévate ${ef.n === 1 ? "1 carta a tu elección" : `${ef.n} cartas a tu elección`} a tu mano.`;
    case "contra_efecto":
      return "Anula el efecto que el rival está activando.";
    // --- catálogo v19 de mad (2026-12-21) ---
    case "bloquear_por_coste":
      return `${ef.lado === "rival" ? "El rival no puede" : "No puedes"} jugar cartas ni activar habilidades de cartas de ${coste(ef)} hasta el final de ${ef.lado === "rival" ? "su" : "tu"} turno.`;
    case "destruir_por_coste":
      return `Manda al Hiatus ${aAlcance(ef.alcance)} si es de ${coste(ef)}.`;
    case "desterrar_por_coste":
      return `Destierra ${aAlcance(ef.alcance)} si es de ${coste(ef)}.`;
    case "negar_por_coste":
      return `Anula el próximo efecto que active el rival con una carta de ${coste(ef)}.`;
    case "aura_rival":
      return `Los VTubers rivales tienen −${ef.n} de ${{ ataque: "Ataque", defensa: "Defensa", salud: "Salud" }[ef.stat]}.`;
    case "danar_dividido":
      return `Reparte ${ef.n} de daño, de a 1, entre VTubers rivales al azar.`;
    case "reflejar_dano":
      return "El rival pierde los PV que perdiste este turno.";
    case "escudo":
      return `${mayus(alcanceDe(ef.alcance).texto)} no recibe el próximo daño.`;
    case "primer_golpe":
      return gana(ef.alcance, "Golpe preventivo este turno (pega primero en los choques)");
    case "transferir_stats":
      return `Lo que tenía de más en Ataque y Defensa pasa ${aAlcance(ef.alcance)}.`;
    case "contador_hype":
      return `Pon ${ef.n} contador${ef.n === 1 ? "" : "es"} de Hype en este VTuber (+1 de Ataque cada uno).`;
    case "ajustar_viewers": {
      const quien = { propio: "Tú", rival: "El rival", ambos: "Los dos" }[ef.quien];
      const verbo = ef.sentido === "sube" ? "gana" : "pierde";
      const plural = ef.quien === "ambos" ? (ef.sentido === "sube" ? "ganan" : "pierden") : ef.quien === "propio" ? (ef.sentido === "sube" ? "ganas" : "pierdes") : verbo;
      return ef.modoViewers === "permanente"
        ? `${quien} ${plural} ${ef.n} de tope de Viewers para siempre.`
        : `${quien} ${plural} ${ef.n} Viewers este turno.`;
    }
    case "reembolso":
      return `Recuperas hasta ${ef.n} de los Viewers que gastaste este turno.`;
    case "pv_a_viewers":
      return `Paga ${ef.n} PV y gana ${ef.n} Viewers.`;
    case "quitar_arma":
      return ef.destino === "mano"
        ? `El Arma ${deAlcance(ef.alcance)} vuelve a la mano de su dueño.`
        : `El Arma ${deAlcance(ef.alcance)} se va al Hiatus.`;
    case "devolver_escenario":
      return `${ef.lado === "rival" ? "El Escenario rival" : "Tu Escenario"} vuelve a la mano de su dueño.`;
    case "destruir_escenario":
      return `Manda ${ef.lado === "rival" ? "el Escenario rival" : "tu Escenario"} al Hiatus.`;
    case "invocar_token": {
      const t = { suscriptor: "Suscriptor (1/1/1)", donador: "Máximo Donador (2/2/2)", moderador: "Moderador (3/3/3)" }[ef.token];
      return ef.n === 1 ? `Invoca un token ${t}.` : `Invoca ${ef.n} tokens ${t}.`;
    }
    case "revivir_portador":
      return "Si se va al Hiatus con su portador, el portador vuelve a la mesa.";
    case "recuperar_arma":
      return "Devuelve a tu mano el último Arma de tu Hiatus.";
    case "sellar_hiatus":
      return `El rival no puede sacar cartas de su Hiatus ${turnos(ef.n)}.`;
    case "barajar_mano":
      return `Baraja en el mazo de su dueño ${cartas(ef.n)} al azar de ${ef.lado === "rival" ? "la mano rival" : "tu mano"}.`;
    case "buscar_y_enviar":
      return `Elige ${cartas(ef.n)} ${ef.lado === "rival" ? "del mazo rival" : "de tu mazo"} y ${ef.zona === "hiatus" ? "mándalas al Hiatus" : "destiérralas"}; luego se baraja.`;
    case "adivinar_tope":
      return `Mira la primera carta ${ef.lado === "rival" ? "del mazo rival" : "de tu mazo"}: si es ${NOMBRE_TIPO_SINGULAR[ef.tipoCarta] ?? "de ese tipo"}, la tomas (un VTuber va a tu mesa).`;
    case "ampliar_mano":
      return `Tu tope de mano sube ${ef.n}.`;
    case "modo_lento":
      return `En su próximo turno el rival juega como mucho ${cartas(ef.n)}.`;
    case "extender_estados":
      return `Las Selladas y Parálisis de los VTubers rivales duran ${ef.n === 1 ? "1 turno" : `${ef.n} turnos`} más.`;
    case "reiniciar_opt":
      return `${mayus(alcanceDe(ef.alcance).texto)} puede volver a usar sus habilidades «Una vez por turno».`;
    case "redirigir_efecto": {
      const que = { todos: "efecto", hechizo: "Canje", campo: "efecto de VTuber, Arma o Escenario" }[ef.origen];
      return `El próximo ${que} rival que toque a uno de tus VTubers va ${aAlcance(ef.alcance)} en su lugar.`;
    }
    case "sin_negacion":
      return "Este turno el rival no puede anular tus efectos ni responder con Contra-efecto.";
    case "bono_faccion": {
      const stats = {
        todos: "Ataque, Defensa y Salud",
        ataque: "Ataque",
        defensa: "Defensa",
        salud: "Salud",
        ataque_defensa: "Ataque y Defensa",
        ataque_salud: "Ataque y Salud",
        defensa_salud: "Defensa y Salud",
      }[ef.stats];
      return `Tus VTubers de la facción ${ef.faccion} tienen +${ef.n} de ${stats}.`;
    }
    case "repetir_canje":
      return ef.luego === "desterrar"
        ? "Repite el último Canje de tu Hiatus y luego destiérralo."
        : "Repite el último Canje de tu Hiatus.";
    case "redirigir_ataque":
      return `Si el rival te está atacando, el ataque va ${aAlcance(ef.alcance)} en su lugar.`;
    case "rescatar_desterrada": {
      const cuales = ef.n === 1 ? "1 carta tuya desterrada" : `${ef.n} cartas tuyas desterradas`;
      const vuelve = ef.n === 1 ? "devuélvela" : "devuélvelas";
      return ef.destino === "mano"
        ? `Elige ${cuales} y ${vuelve} a tu mano.`
        : `Elige ${cuales} y ${vuelve} a tu mazo (${{ arriba: "arriba", fondo: "al fondo", barajar: "barajando" }[ef.destino]}).`;
    }
  }
}

const mayus = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

const NOMBRE_REQUISITO: Record<Requisito["tipo"], string> = { indie: "Indie", faccion: "Facción", insignia: "Insignia" };

const ACTIVADOR_TEXTO: Record<Habilidad["activador"], string> = {
  al_entrar: "Al entrar",
  una_vez_por_turno: "Una vez por turno",
  continua: "Siempre",
  al_hiatus: "Al ir al Hiatus",
  inicio_turno: "Al inicio de tu turno",
  al_atacar: "Al atacar",
  al_recibir_dano: "Al recibir daño",
  al_ser_atacado: "Al ser atacado",
  al_final_turno: "Al final del turno",
  al_robar: "Al robar carta",
  al_descartar: "Al descartar carta",
  al_recibir_dano_directo: "Al recibir daño directo (PV)",
  al_curar_pv: "Al curar PV",
  al_ganar_viewers: "Al ganar Viewers",
  al_anular: "Al anular un efecto rival",
  al_equipar_arma: "Al equipar un Arma",
  al_activar_escenario: "Al activar un Escenario",
  al_invocar_token: "Al invocar un Token",
  al_graduar: "Al ser desterrado (Graduados)",
  al_finalizar_cadena: "Al finalizar cadena",
};

/** Largo máximo del texto escrito a mano en el mantenedor (cabe en la caja de la carta). */
export const MAX_TEXTO_PROPIO = 160;

/**
 * Texto impreso de una habilidad: «Al entrar · Facción: Roba 2 cartas.». «Facción» = se activa con
 * otro VTuber propio que comparta alguna de sus facciones. Las cartas de apoyo (escenarios) no
 * llevan requisito: «Indie» ahí no significa nada, así que se omite (`sinRequisito`).
 *
 * `textoPropio` (escrito en el mantenedor) reemplaza SOLO la descripción del efecto: el «cuándo» y
 * el requisito siguen saliendo de los menús, porque son lo que el motor ejecuta y no pueden mentir.
 */
export function textoDeHabilidad(
  h: Omit<Habilidad, "texto"> & { textoPropio?: string },
  opciones: { sinRequisito?: boolean } = {},
): string {
  const cuando = ACTIVADOR_TEXTO[h.activador];
  const cabecera = opciones.sinRequisito ? cuando : `${cuando} · ${NOMBRE_REQUISITO[h.requisito.tipo]}`;
  const propio = h.textoPropio?.trim();
  return `${cabecera}: ${propio || h.efectos.map(textoDeEfecto).join(" ")}`;
}

// --- habilidades generadas ----------------------------------------------------------------

type Plantilla = { nombre: string; activador: Habilidad["activador"]; efectos: Efecto[] };

/** Indie: efecto moderado y fiable (escala de poder 1×). */
const PLANTILLAS_INDIE: Plantilla[] = [
  { nombre: "Saludo al chat", activador: "al_entrar", efectos: [{ tipo: "robar", n: 1 }] },
  { nombre: "Pose de guardia", activador: "al_entrar", efectos: [{ tipo: "defensa", n: 2, alcance: "propio" }] },
  { nombre: "Racha de hype", activador: "una_vez_por_turno", efectos: [{ tipo: "ataque_temporal", n: 1, alcance: "propio" }] },
  { nombre: "Clip de despedida", activador: "al_hiatus", efectos: [{ tipo: "robar", n: 1 }] },
  { nombre: "Comentario picante", activador: "al_entrar", efectos: [{ tipo: "danar", n: 1, alcance: "rival_aleatorio" }] },
  { nombre: "Momento wholesome", activador: "al_entrar", efectos: [{ tipo: "curar_jugador", n: 3 }] },
];

/**
 * Facción: más potente que Indie porque pide un aliado que comparta facción. El nivel (1, 2, 3)
 * sale del Coste: las cartas caras traen efectos más fuertes (1,25×, 1,5×, 2×).
 */
const PLANTILLAS_FACCION: Record<1 | 2 | 3, Plantilla[]> = {
  1: [
    {
      nombre: "Llamada al grupo",
      activador: "al_entrar",
      efectos: [{ tipo: "robar", n: 1 }, { tipo: "ataque_temporal", n: 1, alcance: "otro_propio_aleatorio" }],
    },
    {
      nombre: "Escudo compartido",
      activador: "al_entrar",
      efectos: [{ tipo: "defensa", n: 2, alcance: "propio" }, { tipo: "defensa", n: 1, alcance: "otro_propio_aleatorio" }],
    },
  ],
  2: [
    { nombre: "Colab improvisada", activador: "al_entrar", efectos: [{ tipo: "robar", n: 2 }] },
    { nombre: "Estandarte", activador: "continua", efectos: [{ tipo: "aura_ataque", n: 1, alcance: "otros_propios_faccion" }] },
    { nombre: "Emboscada", activador: "al_entrar", efectos: [{ tipo: "danar", n: 3, alcance: "rival_aleatorio" }] },
  ],
  3: [
    {
      nombre: "Reunión de la facción",
      activador: "al_entrar",
      efectos: [{ tipo: "robar", n: 2 }, { tipo: "recuperar_del_hiatus" }],
    },
    { nombre: "Ofensiva total", activador: "al_entrar", efectos: [{ tipo: "danar", n: 2, alcance: "todos_rivales" }] },
  ],
};

function habilidadDe(ficha: FichaTcg, coste: number): { h: Habilidad | null; fuerte: boolean } {
  const h = hashTexto(`habilidad:${ficha.slug}`);
  const nombreRpg = ficha.habilidades.length ? ficha.habilidades[h % ficha.habilidades.length] : null;
  if (h % 7 === 0) {
    return { h: null, fuerte: false }; // algunas cartas solo llevan stats (y quizá palabra clave)
  }
  let plantilla: Plantilla;
  let requisito: Requisito = { tipo: "indie" };
  let nivel = 0;
  if (ficha.facciones.length && h % 3 !== 0) {
    const f = ficha.facciones[0];
    const n: 1 | 2 | 3 = coste <= 3 ? 1 : coste <= 6 ? 2 : 3;
    const lista = PLANTILLAS_FACCION[n];
    plantilla = lista[(h >>> 4) % lista.length];
    requisito = { tipo: "faccion" };
    nivel = n;
    if (plantilla.efectos.some((e) => e.tipo === "recuperar_del_hiatus")) {
      plantilla = {
        ...plantilla,
        // La RAÍZ de la familia: así recupera también a las subfacciones (y a la madre, si es una hija).
        efectos: plantilla.efectos.map((e) => (e.tipo === "recuperar_del_hiatus" ? { ...e, faccion: raizDe(f) } : e)),
      };
    }
  } else {
    plantilla = PLANTILLAS_INDIE[(h >>> 4) % PLANTILLAS_INDIE.length];
  }
  const base = {
    nombre: nombreRpg ?? plantilla.nombre,
    activador: plantilla.activador,
    requisito,
    efectos: plantilla.efectos,
  };
  return {
    h: { ...base, texto: textoDeHabilidad(base) },
    fuerte: nivel === 3,
  };
}

/** Palabras clave que valen un punto de stats (cambian el combate o dan una carta gratis). */
const CLAVES_FUERTES = new Set<PalabraClave>(["debut", "shadowban", "raid", "callout"]);

/**
 * Una palabra clave como mucho por VTuber, por hash del slug (~55 % llevan una) y acorde a su perfil:
 * Debut/Callout a los de ataque, Mod Shield a los de defensa, Raid solo con Coste 4+ (trae a uno
 * de Coste ≤ Coste − 3). Clipped no va en VTubers: es para hechizos de respuesta.
 */
function claveDe(ficha: FichaTcg, coste: number, pesos: readonly number[]): { p: PalabraClave; n?: number } | null {
  const k = hashTexto(`clave:${ficha.slug}`) % 100;
  const [, pAtaque, pDefensa] = pesos;
  const ofensivo = pAtaque >= Math.max(...pesos);
  const defensivo = pDefensa >= Math.max(...pesos);
  if (k < 10) {return ofensivo ? { p: "debut" } : { p: "hype_train" };}
  if (k < 17) {return { p: "shadowban" };}
  if (k < 25) {return defensivo ? { p: "mod_shield" } : { p: "callout" };}
  if (k < 31) {return { p: "callout" };}
  if (k < 38) {return { p: "hype_train" };}
  if (k < 44) {return coste >= 4 ? { p: "raid", n: Math.max(1, Math.min(3, coste - 3)) } : { p: "debut" };}
  if (k < 49) {return { p: "vod" };}
  if (k < 52) {return { p: "donacion", n: 2 + (coste >> 2) };}
  if (k < 55) {return { p: "resub", n: 2 };}
  return null;
}

/** Las habilidades del mantenedor con su texto impreso, o `null` si la carta usa la generada. */
function habilidadesAsignadas(ficha: FichaTcg): Habilidad[] | null {
  const lista = ficha.tcg?.habilidades;
  if (!lista) {
    return null;
  }
  return lista.map((base) => ({ ...base, texto: textoDeHabilidad(base) }));
}

export function codigoDeFicha(dex: number): string {
  return `VTD-${String(dex).padStart(3, "0")}`;
}

/** Carta de VTuber a partir de una ficha. */
export function cartaDeFicha(ficha: FichaTcg): DefCarta {
  const costeGenerado = costeDe(ficha);
  const generada = habilidadDe(ficha, costeGenerado);
  const manual = AJUSTES_MANUALES[ficha.slug];
  const ajuste = ficha.tcg?.stats ?? null;
  // El Coste fijado a mano manda (y con él la rareza); los stats que no se fijaron salen como siempre,
  // con el presupuesto del Coste GENERADO: cambiar solo el Coste no reparte otra vez la carta.
  const coste = ajuste?.coste ?? costeGenerado;
  const fuente = pesosDe(ficha);
  const asignadas = habilidadesAsignadas(ficha);
  const claves = ficha.tcg?.claves
    ? ficha.tcg.claves.map((c) => ({ p: c.id, n: c.n }))
    : [claveDe(ficha, costeGenerado, fuente.pesos)].filter((c): c is { p: PalabraClave; n?: number } => c !== null);
  const habilidades = asignadas ?? (generada.h ? [generada.h] : []);
  // Las asignadas a mano no llevan nivel: solo cuenta la generada de nivel 3.
  const fuerte = !asignadas && generada.fuerte;
  // Las habilidades de Facción fuertes (3+) y las palabras clave fuertes restan 1 punto cada una.
  const presupuesto = Math.max(
    3,
    presupuestoBase(costeGenerado) - (fuerte ? 1 : 0) - claves.filter((c) => CLAVES_FUERTES.has(c.p)).length,
  );
  const [saludBase, ataqueBase, defensaBase] = manual
    ? [manual.salud, manual.ataque, manual.defensa]
    : repartir(presupuesto, fuente.pesos, topesDeStats(costeGenerado));
  const salud = Math.max(1, ajuste?.salud ?? saludBase);
  const ataque = ajuste?.ataque ?? ataqueBase;
  const defensa = ajuste?.defensa ?? defensaBase;
  const ajustada = Boolean(ajuste && Object.keys(ajuste).length);
  const palabrasClave: DefCarta["palabrasClave"] = claves.map((c) => c.p);
  const conNumero = claves.filter((c) => c.n);
  const valoresClave = conNumero.length ? Object.fromEntries(conNumero.map((c) => [c.p, c.n])) : undefined;
  // El texto de la carta es solo la habilidad: la palabra clave se pinta aparte, en negrita, encima.
  const lineas = habilidades.map((x) => x.texto);
  return {
    codigo: codigoDeFicha(ficha.dex),
    tipo: "vtuber",
    nombre: ficha.nombre,
    coste,
    rareza: ficha.tcg?.rareza ?? rarezaDe(coste, ficha.premium),
    salud,
    ataque,
    defensa,
    // Con sus madres (linaje): una subfacción comparte facción con su madre y con sus hermanas.
    facciones: linajeDeFicha(ficha),
    habilidades,
    palabrasClave,
    valoresClave,
    objetivo: "ninguno",
    efectos: [],
    texto: lineas.join("\n"),
    slug: ficha.slug,
    imagen: ficha.imagen ?? undefined,
    ...(ficha.encuadre ? { encuadre: ficha.encuadre } : {}),
    color: ficha.color ?? undefined,
    colorSecundario: ficha.colorSecundario ?? undefined,
    fondo: ficha.fondo ?? undefined,
    nombresFaccion: ficha.facciones.map(nombreDeFaccion),
    emblemas: ficha.facciones
      .filter((f) => f.icono)
      .map((f) => ({ faccion: f.label, icono: f.icono as string })),
    dex: ficha.dex,
    origenStats: manual || ajustada ? "manual" : fuente.origen,
  };
}

// --- balance ------------------------------------------------------------------------------

/**
 * Avisos de balance de una carta con stats fijados a mano (el mantenedor los muestra; no bloquean:
 * decide quien diseña). VTuber: suma frente al presupuesto de su Coste (`presupuestoBase`) y cada stat
 * frente a su tope (`topesDeStats`). Arma: el bonus frente a la regla de las de diseño (Coste + 1
 * puntos; Coste + 2 si solo la porta un VTuber), sin contar efectos ni habilidades.
 */
export function avisosDeBalance(def: Pick<DefCarta, "tipo" | "coste" | "salud" | "ataque" | "defensa" | "portador">): string[] {
  const avisos: string[] = [];
  const suma = def.salud + def.ataque + def.defensa;
  if (def.tipo === "vtuber") {
    const tope = presupuestoBase(def.coste);
    if (suma > tope) {
      avisos.push(`Suma ${suma} puntos y el presupuesto de Coste ${def.coste} es ${tope} (+${suma - tope}).`);
    }
    const topes = topesDeStats(def.coste);
    (["Salud", "Ataque", "Defensa"] as const).forEach((nombre, i) => {
      const v = [def.salud, def.ataque, def.defensa][i];
      if (v > topes[i]) {
        avisos.push(`${nombre} ${v} pasa el tope de Coste ${def.coste} (${topes[i]}).`);
      }
    });
  } else if (def.tipo === "arma") {
    const tope = def.coste + (def.portador ? 2 : 1);
    if (suma > tope) {
      avisos.push(
        `Da ${suma} puntos de bonus y un Arma de Coste ${def.coste} da hasta ${tope}${def.portador ? " (con portador)" : ""} (+${suma - tope}).`,
      );
    }
  }
  return avisos;
}

// --- cartas de apoyo (nombres y efectos originales) ---------------------------------------

function apoyo(
  codigo: string,
  tipo: DefCarta["tipo"],
  nombre: string,
  coste: number,
  rareza: Rareza,
  resto: Partial<DefCarta> & { textoExtra?: string },
): DefCarta {
  const { textoExtra: _texto, ...def } = resto;
  const efectos = resto.efectos ?? [];
  const habilidades = resto.habilidades ?? [];
  const bonus =
    tipo === "arma"
      ? [
          resto.salud ? `+${resto.salud} de Salud` : "",
          resto.ataque ? `+${resto.ataque} de Ataque` : "",
          resto.defensa ? `+${resto.defensa} de Defensa` : "",
        ].filter(Boolean)
      : [];
  const quien = resto.portador ? (resto.portadorNombre ?? "su VTuber") : "uno de tus VTubers";
  const texto = [
    bonus.length
      ? `Equípala a ${quien}: ${bonus.join(", ")}.`
      : tipo === "arma" && resto.portador
        ? `Solo la puede portar ${quien}.`
        : "",
    ...(resto.textoExtra ? [resto.textoExtra] : []),
    ...efectos.map(textoDeEfecto),
    ...habilidades.map((h) => h.texto),
  ]
    .filter(Boolean)
    .join("\n");
  return {
    codigo,
    tipo,
    nombre,
    coste,
    rareza,
    salud: 0,
    ataque: 0,
    defensa: 0,
    facciones: [],
    palabrasClave: [],
    objetivo: "ninguno",
    ...def,
    efectos,
    habilidades,
    texto,
  };
}

function habilidadApoyo(nombre: string, activador: Habilidad["activador"], efectos: Efecto[]): Habilidad {
  const base = { nombre, activador, requisito: { tipo: "indie" } as Requisito, efectos };
  return { ...base, texto: textoDeHabilidad(base, { sinRequisito: true }) };
}

type BaseApoyo = [string, DefCarta["tipo"], string, number, Rareza, Partial<DefCarta> & { textoExtra?: string }];

/** Las cartas de apoyo tal como se diseñaron; `cartasDeApoyo` les aplica lo asignado en el mantenedor. */
const APOYO_BASE: BaseApoyo[] = [
  ["SUP-A1", "arma", "Micrófono de condensador", 1, "normal", { ataque: 1, objetivo: "vtuber_propio" }],
  ["SUP-A2", "arma", "Auriculares cerrados", 2, "normal", { defensa: 2, salud: 1, objetivo: "vtuber_propio" }],
  ["SUP-A3", "arma", "Teclado mecánico", 2, "rara", { ataque: 2, objetivo: "vtuber_propio" }],
  ["SUP-A4", "arma", "Rig de captura facial", 4, "epica", { salud: 1, ataque: 2, defensa: 2, objetivo: "vtuber_propio" }],
  ["SUP-E1", "escenario", "Escenario de concierto", 3, "epica", {
    habilidades: [habilidadApoyo("Luces y humo", "continua", [{ tipo: "aura_ataque", n: 1, alcance: "todos_propios" }])],
  }],
  ["SUP-E2", "escenario", "Estudio acogedor", 2, "rara", {
    habilidades: [habilidadApoyo("Rincón seguro", "inicio_turno", [{ tipo: "defensa", n: 1, alcance: "propio_aleatorio" }])],
  }],
  ["SUP-E3", "escenario", "Sala de colab", 4, "legendaria", {
    habilidades: [habilidadApoyo("Invitados", "inicio_turno", [{ tipo: "robar", n: 1 }])],
  }],
  ["SUP-H1", "hechizo", "Clip viral", 2, "normal", { efectos: [{ tipo: "robar", n: 2 }] }],
  ["SUP-H2", "hechizo", "Superchat", 1, "rara", { efectos: [{ tipo: "viewers", n: 3 }] }],
  ["SUP-H3", "hechizo", "Ataque de trolls", 2, "normal", {
    palabrasClave: ["clipped"],
    objetivo: "vtuber_rival",
    efectos: [{ tipo: "danar", n: 3, alcance: "objetivo" }],
  }],
  ["SUP-H4", "hechizo", "Baneo temporal", 4, "epica", {
    objetivo: "vtuber_rival",
    efectos: [{ tipo: "destruir", maxAtaque: 4, alcance: "objetivo" }],
  }],
  ["SUP-H5", "hechizo", "Pausa para hidratarse", 1, "normal", {
    palabrasClave: ["clipped"],
    objetivo: "vtuber_propio",
    efectos: [
      { tipo: "defensa", n: 2, alcance: "objetivo" },
      { tipo: "salud", n: 1, alcance: "objetivo" },
    ],
  }],
  ["SUP-H6", "hechizo", "Donación sorpresa", 2, "normal", {
    palabrasClave: ["donacion"],
    valoresClave: { donacion: 5 },
    textoExtra: "Recuperas 5 PV.",
  }],
  ["SUP-H7", "hechizo", "Tren del hype", 3, "rara", {
    palabrasClave: ["hype_train"],
    efectos: [{ tipo: "ataque_temporal", n: 2, alcance: "todos_propios" }],
  }],
  ["SUP-H8", "hechizo", "Corte de luz", 5, "legendaria", {
    efectos: [{ tipo: "danar", n: 2, alcance: "todos_rivales" }],
  }],
  ["SUP-H9", "hechizo", "Ola de resubs", 2, "rara", {
    palabrasClave: ["resub"],
    valoresClave: { resub: 4 },
    efectos: [{ tipo: "robar", n: 1 }],
    textoExtra: "Devuelve 4 cartas de tu Hiatus al mazo.",
  }],
  ["SUP-H10", "hechizo", "Mensaje con donación", 1, "normal", {
    palabrasClave: ["clipped", "donacion"],
    valoresClave: { donacion: 3 },
    objetivo: "vtuber_propio",
    textoExtra: "Cura 3 de Salud a uno de tus VTubers.",
  }],
  ["SUP-H11", "hechizo", "Clip destacado", 3, "epica", {
    palabrasClave: ["vod"],
    efectos: [{ tipo: "robar", n: 2 }],
  }],
  // Catálogo ampliado (mad, 2026-12-16): un Canje, Arma o Escenario por familia de efectos nuevos,
  // para que se vean en partida sin asignar nada en el mantenedor.
  ["SUP-H12", "hechizo", "Moderación estricta", 2, "rara", {
    objetivo: "vtuber_rival",
    efectos: [{ tipo: "sellar", n: 1, alcance: "objetivo" }],
  }],
  ["SUP-H13", "hechizo", "Lag del directo", 1, "normal", {
    objetivo: "vtuber_rival",
    efectos: [{ tipo: "paralizar", n: 1, alcance: "objetivo" }],
  }],
  ["SUP-H14", "hechizo", "Pantalla en negro", 2, "rara", {
    efectos: [{ tipo: "cegar", n: 1 }, { tipo: "robar", n: 1 }],
  }],
  ["SUP-H15", "hechizo", "Spoiler", 1, "normal", {
    efectos: [{ tipo: "mirar_mano" }, { tipo: "descartar_rival", n: 1 }],
  }],
  ["SUP-H16", "hechizo", "Raid hostil", 4, "epica", {
    efectos: [{ tipo: "tomar_prestado", n: 5 }],
  }],
  ["SUP-H17", "hechizo", "Borrado del canal", 5, "legendaria", {
    objetivo: "vtuber_rival",
    efectos: [{ tipo: "desterrar", alcance: "objetivo" }],
  }],
  ["SUP-H18", "hechizo", "Revisar el VOD", 1, "normal", {
    efectos: [{ tipo: "mirar_tope", n: 3 }, { tipo: "robar", n: 1 }],
  }],
  ["SUP-H19", "hechizo", "Patrocinio", 3, "rara", {
    efectos: [{ tipo: "viewers_permanentes", n: 1 }],
  }],
  ["SUP-H20", "hechizo", "Cancelado en redes", 3, "epica", {
    efectos: [{ tipo: "anular" }, { tipo: "robar", n: 1 }],
  }],
  ["SUP-H21", "hechizo", "Bajón de ánimo", 2, "rara", {
    objetivo: "vtuber_rival",
    efectos: [{ tipo: "bajar_ataque", n: 2, alcance: "objetivo" }],
  }],
  ["SUP-H22", "hechizo", "Fichaje", 2, "rara", {
    efectos: [{ tipo: "buscar", tipoCarta: "vtuber" }],
  }],
  ["SUP-H23", "hechizo", "Llamar a los mods", 2, "normal", {
    efectos: [{ tipo: "token", n: 2 }],
  }],
  ["SUP-H24", "hechizo", "Reestreno", 3, "epica", {
    efectos: [{ tipo: "invocar", n: 4, origen: "hiatus" }],
  }],
  ["SUP-H25", "hechizo", "Horario cruzado", 1, "normal", {
    efectos: [{ tipo: "impuesto", n: 1 }, { tipo: "drenar", n: 1 }],
  }],
  ["SUP-H26", "hechizo", "Fin del directo", 3, "rara", {
    objetivo: "vtuber_rival",
    efectos: [{ tipo: "devolver", alcance: "objetivo", destino: "mano" }],
  }],
  ["SUP-H27", "hechizo", "Cuenta suspendida", 2, "rara", {
    efectos: [{ tipo: "restringir", que: "atacar" }],
  }],
  ["SUP-A5", "arma", "Escudo de moderador", 2, "rara", {
    defensa: 2,
    objetivo: "vtuber_propio",
    efectos: [{ tipo: "curar", n: 2, alcance: "objetivo" }],
  }],
  ["SUP-E4", "escenario", "Sala blindada", 4, "epica", {
    habilidades: [habilidadApoyo("Sin spoilers", "continua", [{ tipo: "inmunidad", contra: "hechizo", alcance: "todos_propios" }])],
  }],
];

/**
 * Lo asignado en el mantenedor a una carta de apoyo (clave: su código en minúsculas, `sup-h1`).
 * Las habilidades cuentan en los Escenarios y en las Armas (las usa quien la porta); los Canjes no
 * disparan habilidades (resuelven `efectos`). Cambiar las palabras clave quita el texto extra que las
 * explicaba («Recupera 5 PV.»), que dejaría de ser cierto. `stats` fija Coste y, en Armas, el bonus.
 */
function conAsignacion(
  tipo: DefCarta["tipo"],
  resto: BaseApoyo[5],
  a: AsignacionTcg | null | undefined,
): BaseApoyo[5] {
  if (!a) {
    return resto;
  }
  const salida = { ...resto };
  if (a.habilidades && (tipo === "escenario" || tipo === "arma")) {
    salida.habilidades = a.habilidades.map((h) => ({
      ...h,
      texto: textoDeHabilidad(h, { sinRequisito: tipo === "escenario" }),
    }));
  }
  if (a.stats && tipo === "arma") {
    for (const stat of ["salud", "ataque", "defensa"] as const) {
      if (a.stats[stat] !== undefined) {
        salida[stat] = a.stats[stat];
      }
    }
  }
  if (a.claves) {
    salida.palabrasClave = a.claves.map((c) => c.id);
    const conNumero = a.claves.filter((c) => c.n);
    salida.valoresClave = conNumero.length ? Object.fromEntries(conNumero.map((c) => [c.id, c.n])) : undefined;
    delete salida.textoExtra;
  }
  return salida;
}

/** Clave de una carta de apoyo en `tcg_asignacion` (la de un VTuber es su slug). */
export const claveDeApoyo = (codigo: string) => codigo.toLowerCase();

/**
 * Las cartas de apoyo con lo del mantenedor: las de diseño con lo asignado y, después, las cartas creadas (Armas, VTubers, Escenarios y Canjes).
 * Sin argumento: solo las de diseño, tal cual.
 */
export function cartasDeApoyo(datos?: Partial<ApoyoTcg> | null): DefCarta[] {
  const asignaciones = datos?.asignaciones;
  const creadas = datos?.armas ?? [];
  // Las de diseño editadas en el mantenedor: la editada ocupa el lugar (y el código) de la original.
  const editadas = new Map(
    creadas.filter((c) => c.reemplaza && CODIGOS_DE_DISENO.has(c.reemplaza)).map((c) => [c.reemplaza as string, c]),
  );
  const base = APOYO_BASE.map(([codigo, tipo, nombre, coste, rareza, resto]) => {
    const editada = editadas.get(codigo);
    if (editada) {
      return conObjetivoDeDiseno(cartaDeCartaCreada({ ...editada, codigo }), resto.objetivo);
    }
    const a = asignaciones?.[claveDeApoyo(codigo)];
    return apoyo(codigo, tipo, nombre, a?.stats?.coste ?? coste, rareza, conAsignacion(tipo, resto, a));
  });
  const nuevas = creadas.filter((c) => !(c.reemplaza && editadas.get(c.reemplaza) === c));
  return [...base, ...nuevas.map(cartaDeCartaCreada)];
}

/**
 * Las cartas creadas no eligen objetivo al jugarse (eligen sus efectos «a tu elección»), pero la Donación
 * de un Canje de diseño con objetivo propio («Mensaje con donación») cura al VTuber elegido y no tus PV.
 * La editada conserva ese objetivo mientras siga con Donación y ningún efecto elija por su cuenta (si no,
 * se elegiría dos veces).
 */
function conObjetivoDeDiseno(carta: DefCarta, objetivo: DefCarta["objetivo"] | undefined): DefCarta {
  const eligeSolo = carta.efectos.some((ef) => "alcance" in ef && (ef.alcance === "propio_elegido" || ef.alcance === "rival_elegido"));
  return carta.tipo === "hechizo" && objetivo === "vtuber_propio" && carta.palabrasClave.includes("donacion") && !eligeSolo
    ? { ...carta, objetivo }
    : carta;
}

/** Códigos de las cartas de diseño (`SUP-…`), las que se pueden editar en el mantenedor. */
export const CODIGOS_DE_DISENO: ReadonlySet<string> = new Set(APOYO_BASE.map(([codigo]) => codigo));

/** Lo que el formulario de cartas creadas necesita para editar una carta de diseño (`borradorDeDiseno`). */
export type BorradorDeDiseno = {
  tipo: "arma" | "escenario" | "hechizo";
  reemplaza: string;
  nombre: string;
  rareza: Rareza;
  coste: number;
  salud: number;
  ataque: number;
  defensa: number;
  efectos: Efecto[];
  /** Las habilidades de la carta (sin texto): el mantenedor las busca, o crea, en su catálogo. */
  habilidades: Omit<Habilidad, "texto">[];
  claves: { id: PalabraClave; n?: number }[];
};

/**
 * Una carta de diseño (con lo asignado en el mantenedor, si se le pasa así) como punto de partida para
 * editarla como carta creada (mad, 2026-12-18: «crear y editar las cartas antiguas de canjes y
 * escenario»). Lo que cambia de forma, no de lo que hace:
 *  - El objetivo de los Canjes de diseño (`objetivo` + alcance «el objetivo») pasa a los alcances «a tu
 *    elección» de las cartas creadas (`rival_elegido` / `propio_elegido`), que preguntan al resolverse.
 *  - El texto extra que explicaba una palabra clave («Recuperas 5 PV.») no viaja: lo dice la clave.
 * `null` si el código no es de una carta de diseño.
 */
export function borradorDeDiseno(def: DefCarta): BorradorDeDiseno | null {
  if (!CODIGOS_DE_DISENO.has(def.codigo) || def.tipo === "vtuber") {
    return null;
  }
  // «El objetivo» de un Canje de diseño pasa a «a tu elección»; en un Arma es quien la porta («Este VTuber»).
  const delObjetivo: Alcance | null =
    def.tipo === "arma"
      ? "propio"
      : def.objetivo === "vtuber_rival"
        ? "rival_elegido"
        : def.objetivo === "vtuber_propio"
          ? "propio_elegido"
          : null;
  const efectos = def.efectos.map((ef) =>
    delObjetivo && "alcance" in ef && ef.alcance === "objetivo" ? ({ ...ef, alcance: delObjetivo } as Efecto) : ef,
  );
  return {
    tipo: def.tipo,
    reemplaza: def.codigo,
    nombre: def.nombre,
    rareza: def.rareza,
    coste: def.coste,
    salud: def.tipo === "arma" ? def.salud : 0,
    ataque: def.tipo === "arma" ? def.ataque : 0,
    defensa: def.tipo === "arma" ? def.defensa : 0,
    efectos,
    habilidades: def.habilidades.map(({ texto: _texto, ...h }) => h),
    claves: def.palabrasClave.map((id) => {
      const n = def.valoresClave?.[id];
      return n ? { id, n } : { id };
    }),
  };
}

const valoresDe = (claves: CartaCreada["claves"]) => {
  const conNumero = claves.filter((c) => c.n);
  return conNumero.length ? Object.fromEntries(conNumero.map((c) => [c.id, c.n])) : undefined;
};

/**
 * Carta de cualquier carta creada en el mantenedor, según su tipo (Ritcher Code vía mad, 2026-12-17:
 * «crear nuevas cartas: VTubers, escenarios y cartas de canjes»):
 *  - Arma: `cartaDeArmaCreada`.
 *  - Escenario: habilidades sin «Indie/Facción» (como las de diseño, `sinRequisito`) y efectos al jugarlo.
 *    Con una facción (Ritcher, 2026-12-21), sus efectos solo tocan a tus VTubers de esa facción.
 *  - Canje: efectos al resolverse; sin objetivo al jugarlo (los alcances «a tu elección» preguntan solos).
 *  - VTuber: stats impresos tal cual, sus facciones como LINAJE (igual que `cartaDeFicha`, para que una
 *    subfacción comparta con su madre) y sus habilidades. No tiene slug ni dex: no es una ficha del
 *    catálogo, así que no trae Insignia legendaria ni puede ser portador de un Arma.
 */
export function cartaDeCartaCreada(c: CartaCreada): DefCarta {
  const tipo = c.tipo ?? "arma";
  const claves = {
    palabrasClave: c.claves.map((k) => k.id),
    valoresClave: valoresDe(c.claves),
    ...(c.imagen ? { imagen: c.imagen } : {}),
    ...(c.encuadre ? { encuadre: c.encuadre } : {}),
  };
  if (tipo === "escenario") {
    const faccion = c.facciones?.[0];
    return apoyo(c.codigo, "escenario", c.nombre, c.coste, c.rareza, {
      ...claves,
      efectos: c.efectos,
      habilidades: c.habilidades.map((h) => ({ ...h, texto: textoDeHabilidad(h, { sinRequisito: true }) })),
      ...(faccion
        ? {
            faccionEscenario: faccion.slug,
            nombresFaccion: [nombreDeFaccion(faccion)],
            emblemas: faccion.icono ? [{ faccion: faccion.label, icono: faccion.icono }] : [],
            textoExtra: `Solo para tus VTubers de la facción ${nombreDeFaccion(faccion)}.`,
          }
        : {}),
    });
  }
  if (tipo === "hechizo") {
    return apoyo(c.codigo, "hechizo", c.nombre, c.coste, c.rareza, { ...claves, efectos: c.efectos });
  }
  if (tipo === "vtuber") {
    const facciones = c.facciones ?? [];
    const habilidades = c.habilidades.map((h) => ({ ...h, texto: textoDeHabilidad(h) }));
    return {
      codigo: c.codigo,
      tipo: "vtuber",
      nombre: c.nombre,
      coste: c.coste,
      rareza: c.rareza,
      // Como en `cartaDeFicha`: con 0 de Salud entraría muerto.
      salud: Math.max(1, c.salud),
      ataque: c.ataque,
      defensa: c.defensa,
      facciones: linajeDeFicha({ facciones }),
      habilidades,
      ...claves,
      objetivo: "ninguno",
      efectos: [],
      texto: habilidades.map((h) => h.texto).join("\n"),
      nombresFaccion: facciones.map(nombreDeFaccion),
      emblemas: facciones.filter((f) => f.icono).map((f) => ({ faccion: f.label, icono: f.icono as string })),
      origenStats: "manual",
    };
  }
  return cartaDeArmaCreada(c);
}

/** Carta de un Arma creada en el mantenedor (mismo formato y texto que las de diseño). */
export function cartaDeArmaCreada(a: ArmaCreada): DefCarta {
  const conNumero = a.claves.filter((c) => c.n);
  return apoyo(a.codigo, "arma", a.nombre, a.coste, a.rareza, {
    salud: a.salud,
    ataque: a.ataque,
    defensa: a.defensa,
    objetivo: "vtuber_propio",
    efectos: a.efectos,
    habilidades: a.habilidades.map((h) => ({ ...h, texto: textoDeHabilidad(h) })),
    palabrasClave: a.claves.map((c) => c.id),
    valoresClave: conNumero.length ? Object.fromEntries(conNumero.map((c) => [c.id, c.n])) : undefined,
    ...(a.portador ? { portador: a.portador, portadorNombre: a.portadorNombre ?? undefined } : {}),
    ...(a.imagen ? { imagen: a.imagen } : {}),
    ...(a.encuadre ? { encuadre: a.encuadre } : {}),
  });
}

export const CARTAS_DE_APOYO: DefCarta[] = cartasDeApoyo();

// --- armas legendarias -------------------------------------------------------------------

/**
 * Arma legendaria (mad, 2026-12-16): «solo puede ser portada por un VTuber específico». Cada VTuber
 * Legendario trae la suya, con su nombre, y solo él la puede equipar (`portador`). Las Armas Épicas,
 * Raras y Comunes las porta cualquiera. Mejor que las comunes de su Coste, porque solo sirve con uno.
 */
export function armaLegendariaDe(vtuber: DefCarta): DefCarta | null {
  if (vtuber.tipo !== "vtuber" || vtuber.rareza !== "legendaria" || !vtuber.slug) {
    return null;
  }
  return apoyo(`INS-${vtuber.codigo.replace(/^VTD-/, "")}`, "arma", `Insignia de ${vtuber.nombre}`, 3, "legendaria", {
    salud: 2,
    ataque: 2,
    defensa: 1,
    objetivo: "vtuber_propio",
    portador: vtuber.slug,
    portadorNombre: vtuber.nombre,
  });
}

/** Las armas legendarias de una lista de VTubers (las de los Legendarios). */
export function armasLegendarias(vtubers: DefCarta[]): DefCarta[] {
  return vtubers.map(armaLegendariaDe).filter((a): a is DefCarta => a !== null);
}

// --- mazos --------------------------------------------------------------------------------

/**
 * Arma un mazo de 40: 12 VTubers × 2 copias + el Arma legendaria de cada Legendario + apoyo hasta
 * 40 (máx. 2 copias de cada una). Con `conLegendarias`, hay que sumar `armasLegendarias(vtubers)` a las defs.
 * Con menos de 12 VTubers repite hasta 3 copias y rellena con apoyo hasta llegar a 40. Las cartas
 * Legendarias van con una sola copia (`copiasPermitidas`, Ritcher Code, 2026-12-19).
 */
export function armarMazo(
  vtubers: DefCarta[],
  apoyos: DefCarta[],
  azar: () => number,
  total = 40,
  /** Añadir el Arma legendaria de cada Legendario (quien lo pida suma `armasLegendarias(vtubers)` a las defs). */
  conLegendarias = false,
): string[] {
  const mazo: string[] = [];
  const copias = vtubers.length >= 12 ? 2 : 3;
  for (const v of vtubers.slice(0, 12)) {
    for (let i = 0; i < Math.min(copias, copiasPermitidas(v.rareza)) && mazo.length < 24; i++) {
      mazo.push(v.codigo);
    }
  }
  // Una copia del Arma legendaria de cada Legendario del mazo (sus defs: `armasLegendarias`) y de las
  // Armas creadas en el mantenedor para un VTuber del mazo (ya vienen en `apoyos`).
  const enMazo = new Set(vtubers.slice(0, 12).map((v) => v.slug));
  const deSuPortador = apoyos.filter((a) => a.portador && enMazo.has(a.portador));
  for (const arma of conLegendarias ? [...armasLegendarias(vtubers.slice(0, 12)), ...deSuPortador] : []) {
    if (mazo.length < total) {
      mazo.push(arma.codigo);
    }
  }
  // Un Arma con portador solo entra si su VTuber está en el mazo (si no, sería una carta muerta).
  const sueltas = apoyos.filter((a) => !a.portador);
  const cuenta = new Map<string, number>();
  let guardia = 0;
  while (mazo.length < total && sueltas.length && guardia < 1000) {
    guardia += 1;
    const a = sueltas[Math.floor(azar() * sueltas.length)];
    const n = cuenta.get(a.codigo) ?? 0;
    if (n >= copiasPermitidas(a.rareza)) {
      continue;
    }
    if (n >= 2 && guardia < 900) {
      continue;
    }
    if (n >= 3) {
      continue;
    }
    cuenta.set(a.codigo, n + 1);
    mazo.push(a.codigo);
  }
  return mazo;
}
