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
import { esBlackLabel } from "@/shared/premium.mjs";

import type { DefCarta, Efecto, Habilidad, PalabraClave, Rareza, Requisito } from "./tipos";

/** Lo que el servidor manda de cada ficha (nada de datos personales ni texto largo). */
/**
 * Si una ficha del catálogo puede ser carta del juego. Quedan fuera:
 *  - las que no tienen arte de personaje;
 *  - las de baja (grado 1 o slug `deteriorada-*`);
 *  - las Black Label: es el grado de los VTubers fallecidos y mad pidió sacarlas del juego (2026-12-15).
 * Se aplica en el servidor al cargar fichas, así que no llegan a la IA, al constructor ni a las salas.
 */
export function fichaJugable(f: { slug: string; grado: string | null; conImagen: boolean }): boolean {
  return f.conImagen && !f.slug.startsWith("deteriorada-") && f.grado !== "1" && !esBlackLabel(f.grado);
}

export type FichaTcg = {
  slug: string;
  nombre: string;
  dex: number;
  color: string | null;
  /** Color secundario de la ficha (hex o nombre, como en el catálogo). */
  colorSecundario?: string | null;
  imagen: string | null;
  /** Imagen de fondo asignada a la ficha (casi ninguna la tiene: se usa el degradado de sus colores). */
  fondo?: string | null;
  facciones: { slug: string; label: string; icono: string | null }[];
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

/** Habilidades (ya resueltas, sin texto) y palabras clave asignadas desde el mantenedor. */
export type AsignacionTcg = {
  habilidades: Omit<Habilidad, "texto">[] | null;
  claves: { id: PalabraClave; n?: number }[] | null;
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

/** Rareza = solo estética (propuesta): sale del Coste; una premium nunca baja de Épica. */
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
      const bonos = tabla[f.slug] ?? tabla[f.slug.replace("duelist", "dualist")] ?? {};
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
  objetivo: { texto: "el VTuber elegido", plural: false },
};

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
      return "Devuelve a tu mano el último VTuber de su facción que llegó a tu Hiatus.";
    case "aura_ataque": {
      const a = alcanceDe(ef.alcance);
      return `${mayus(a.texto)} ${a.plural ? "tienen" : "tiene"} +${ef.n} de Ataque.`;
    }
  }
}

const mayus = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

const ACTIVADOR_TEXTO: Record<Habilidad["activador"], string> = {
  al_entrar: "Al entrar",
  una_vez_por_turno: "Una vez por turno",
  continua: "Siempre",
  al_hiatus: "Al ir al Hiatus",
  inicio_turno: "Al inicio de tu turno",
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
  const cabecera = opciones.sinRequisito ? cuando : `${cuando} · ${h.requisito.tipo === "indie" ? "Indie" : "Facción"}`;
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
        efectos: plantilla.efectos.map((e) => (e.tipo === "recuperar_del_hiatus" ? { ...e, faccion: f.slug } : e)),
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
  const coste = costeDe(ficha);
  const generada = habilidadDe(ficha, coste);
  const manual = AJUSTES_MANUALES[ficha.slug];
  const fuente = pesosDe(ficha);
  const asignadas = habilidadesAsignadas(ficha);
  const claves = ficha.tcg?.claves
    ? ficha.tcg.claves.map((c) => ({ p: c.id, n: c.n }))
    : [claveDe(ficha, coste, fuente.pesos)].filter((c): c is { p: PalabraClave; n?: number } => c !== null);
  const habilidades = asignadas ?? (generada.h ? [generada.h] : []);
  // Las asignadas a mano no llevan nivel: solo cuenta la generada de nivel 3.
  const fuerte = !asignadas && generada.fuerte;
  // Las habilidades de Facción fuertes (3+) y las palabras clave fuertes restan 1 punto cada una.
  const presupuesto = Math.max(
    3,
    presupuestoBase(coste) - (fuerte ? 1 : 0) - claves.filter((c) => CLAVES_FUERTES.has(c.p)).length,
  );
  const [salud, ataque, defensa] = manual
    ? [manual.salud, manual.ataque, manual.defensa]
    : repartir(presupuesto, fuente.pesos, topesDeStats(coste));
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
    rareza: rarezaDe(coste, ficha.premium),
    salud,
    ataque,
    defensa,
    facciones: ficha.facciones.map((f) => f.slug),
    habilidades,
    palabrasClave,
    valoresClave,
    objetivo: "ninguno",
    efectos: [],
    texto: lineas.join("\n"),
    slug: ficha.slug,
    imagen: ficha.imagen ?? undefined,
    color: ficha.color ?? undefined,
    colorSecundario: ficha.colorSecundario ?? undefined,
    fondo: ficha.fondo ?? undefined,
    emblemas: ficha.facciones
      .filter((f) => f.icono)
      .map((f) => ({ faccion: f.label, icono: f.icono as string })),
    dex: ficha.dex,
    origenStats: manual ? "manual" : fuente.origen,
  };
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
  const texto = [
    bonus.length ? `Equípala a uno de tus VTubers: ${bonus.join(", ")}.` : "",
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
];

/**
 * Lo asignado en el mantenedor a una carta de apoyo (clave: su código en minúsculas, `sup-h1`).
 * Las habilidades solo cuentan en los Escenarios: el motor no dispara habilidades de Armas ni
 * Hechizos (esos resuelven `efectos`). Cambiar las palabras clave quita el texto extra que las
 * explicaba («Recupera 5 PV.»), que dejaría de ser cierto.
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
  if (a.habilidades && tipo === "escenario") {
    salida.habilidades = a.habilidades.map((h) => ({
      ...h,
      texto: textoDeHabilidad(h, { sinRequisito: true }),
    }));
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

/** Las cartas de apoyo con lo asignado en el mantenedor (sin argumento: las de diseño). */
export function cartasDeApoyo(asignaciones?: Record<string, AsignacionTcg | null> | null): DefCarta[] {
  return APOYO_BASE.map(([codigo, tipo, nombre, coste, rareza, resto]) =>
    apoyo(codigo, tipo, nombre, coste, rareza, conAsignacion(tipo, resto, asignaciones?.[claveDeApoyo(codigo)])),
  );
}

export const CARTAS_DE_APOYO: DefCarta[] = cartasDeApoyo();

// --- mazos --------------------------------------------------------------------------------

/**
 * Arma un mazo de 40: 12 VTubers × 2 copias + 16 de apoyo (máx. 2 copias de cada una).
 * Con menos de 12 VTubers repite hasta 3 copias y rellena con apoyo hasta llegar a 40.
 */
export function armarMazo(
  vtubers: DefCarta[],
  apoyos: DefCarta[],
  azar: () => number,
  total = 40,
): string[] {
  const mazo: string[] = [];
  const copias = vtubers.length >= 12 ? 2 : 3;
  for (const v of vtubers.slice(0, 12)) {
    for (let i = 0; i < copias && mazo.length < 24; i++) {
      mazo.push(v.codigo);
    }
  }
  const cuenta = new Map<string, number>();
  let guardia = 0;
  while (mazo.length < total && apoyos.length && guardia < 1000) {
    guardia += 1;
    const a = apoyos[Math.floor(azar() * apoyos.length)];
    const n = cuenta.get(a.codigo) ?? 0;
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
