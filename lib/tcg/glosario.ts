// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/**
 * Glosario de habilidades del TCG y sus combinaciones de a dos (planilla de mad, 2026-12-19:
 * «TCG_VTuber_Habilidades_Y_Combinaciones_Completas»). La planilla tiene 56 filas (H-01 a H-56; H-37 y
 * H-38 son las dos caras de «Copiar») y 1485 pares, P-0001 a P-1485 = C(55, 2): cada nombre con los
 * que vienen después, en el orden de la lista. Por eso los pares no se guardan: salen de este orden
 * (`combinaciones`) y un test comprueba los extremos contra la planilla.
 *
 * Cada entrada trae la PLANTILLA con la que nace en el mantenedor: qué efectos del motor hacen esa
 * habilidad y cuándo se dispara. No es una lista de cartas: Ritcher parte de aquí y ajusta números y
 * alcances. Las que el motor todavía no sabe hacer quedan con `sinSoporte` (el motivo) y no ofrecen
 * plantilla; las que se acercan sin ser idénticas llevan `aproximada` (qué cambia).
 *
 * Las columnas comunes a TODAS las filas (Alcance Propio/Rival/Facción, Selección a elección/al
 * azar/condicional, Temporalidad instantáneo/turno/permanente/aura y las excepciones HOPT, coste vs
 * efecto, no target, límite ±3) no se repiten aquí: son los menús de alcance, activador y duración del
 * formulario (`docs/tcg-glosario.md` dice cuál es cuál).
 */
import { MAX_NOMBRE } from "@/shared/tcg-habilidades.mjs";
import type { Activador, Efecto } from "./tipos";

export type CategoriaGlosario =
  | "Mano y Mazo"
  | "Mesa y Zonas"
  | "Estadísticas y Daño"
  | "Recursos (Viewers)"
  | "Interacción y Control";

export type PlantillaGlosario = {
  activador: Activador;
  efectos: Efecto[];
  /**
   * Solo cambia CUÁNDO se dispara (los «Disparadores»): combinada, pone su activador a los efectos
   * de la otra; sola, usa `efectos` como ejemplo.
   */
  soloActivador?: boolean;
};

export type EntradaGlosario = {
  /** H-01…H-56 (Copiar junta H-37 y H-38). */
  id: string;
  ids: string[];
  categoria: CategoriaGlosario;
  nombre: string;
  /** Nombre corto para la habilidad que nace (dos caben en los 40 caracteres del nombre). */
  corto: string;
  descripcion: string;
  rol: string;
  plantilla: PlantillaGlosario | null;
  aproximada?: string;
  sinSoporte?: string;
};

const E = (
  id: string,
  categoria: CategoriaGlosario,
  nombre: string,
  corto: string,
  descripcion: string,
  rol: string,
  plantilla: PlantillaGlosario | null,
  extra: { aproximada?: string; sinSoporte?: string; ids?: string[] } = {},
): EntradaGlosario => ({
  id,
  ids: extra.ids ?? [id],
  categoria,
  nombre,
  corto,
  descripcion,
  rol,
  plantilla,
  ...(extra.aproximada ? { aproximada: extra.aproximada } : {}),
  ...(extra.sinSoporte ? { sinSoporte: extra.sinSoporte } : {}),
});

const al = (activador: Activador, ...efectos: Efecto[]): PlantillaGlosario => ({ activador, efectos });
const alEntrar = (...efectos: Efecto[]) => al("al_entrar", ...efectos);

const MM = "Mano y Mazo";
const MZ = "Mesa y Zonas";
const ED = "Estadísticas y Daño";
const RV = "Recursos (Viewers)";
const IC = "Interacción y Control";

/** Las 55 habilidades del glosario, en el orden de la planilla (el que numera las combinaciones). */
export const GLOSARIO: EntradaGlosario[] = [
  E("H-01", MM, "Robar", "Robar", "Añadir cartas desde el tope del mazo a la mano.", "Support", alEntrar({ tipo: "robar", n: 1 })),
  E("H-02", MM, "Descartar", "Descartar", "Enviar cartas de la mano al Hiatus (voluntario o forzado).", "Atacante / Support", alEntrar({ tipo: "descartar_rival", n: 1 }), {
    aproximada: "La plantilla hace descartar al rival al azar; el descarte propio a elección es el efecto «Descartar de tu mano».",
  }),
  E("H-03", MM, "Buscar / Tutorizar", "Buscar", "Revisar el mazo, elegir una carta y llevarla a mano/mesa, barajando.", "Support", alEntrar({ tipo: "buscar", tipoCarta: "vtuber" })),
  E("H-04", MM, "Mirar / Scry", "Mirar tope", "Ver primeras cartas del mazo; dejar arriba o mandar al fondo/Hiatus.", "Support", alEntrar({ tipo: "mirar_tope", n: 3, lado: "propio" }), {
    aproximada: "Las que no quiere van al fondo del mazo, no al Hiatus.",
  }),
  E("H-05", MM, "Reordenar tope (Stacking)", "Reordenar tope", "Ver cartas superiores del mazo y cambiar su orden sin sacarlas.", "Support", alEntrar({ tipo: "reordenar_tope", n: 3, lado: "propio" })),
  E("H-06", MM, "Robar y descartar / Filtrar", "Filtrar", "Robar cartas y descartar la misma cantidad para mejorar la mano.", "Support", alEntrar({ tipo: "filtrar", n: 2 })),
  E("H-07", MM, "Moler (Mill)", "Moler", "Enviar cartas directamente desde el tope del mazo al Hiatus.", "Atacante / Support", alEntrar({ tipo: "moler", n: 2, lado: "rival" })),
  E("H-08", MM, "Reciclar", "Reciclar", "Devolver cartas desde el Hiatus al mazo.", "Support / Defensor", alEntrar({ tipo: "reciclar", n: 2, destino: "barajar" })),
  E("H-09", MM, "Mirar mano", "Mirar mano", "Ver la mano del rival y opcionalmente descartar o devolver una carta.", "Atacante / Support", alEntrar({ tipo: "mirar_mano" }), {
    aproximada: "Mira la mano; para que además descarte, súmale «El rival descarta al azar».",
  }),
  E("H-10", MZ, "Invocar / Poner en juego", "Invocar", "Colocar VTubers, Armas, Escenarios o Tokens en mesa.", "Support / Atacante", alEntrar({ tipo: "invocar", n: 3, origen: "mano" })),
  E("H-11", MZ, "Destruir / Enviar al Hiatus", "Destruir", "Mandar una carta en juego al Hiatus por efecto o combate.", "Atacante", alEntrar({ tipo: "enviar_al_hiatus", alcance: "rival_elegido" })),
  E("H-12", MZ, "Regresar a la mano / Al mazo", "Regresar", "Devolver carta en juego a la mano o mazo sin pasar por el Hiatus.", "Support / Defensor", alEntrar({ tipo: "devolver", alcance: "rival_elegido", destino: "arriba" })),
  E("H-13", MZ, "Subir carta del campo a la mano", "Subir a la mano", "Devolver carta en juego (propia o rival) directo a la mano.", "Support", alEntrar({ tipo: "devolver", alcance: "rival_elegido", destino: "mano" })),
  E("H-14", MZ, "Barajar carta en juego", "Barajar en mazo", "Mezclar una carta en juego dentro de su respectivo mazo.", "Defensor / Support", alEntrar({ tipo: "devolver", alcance: "rival_elegido", destino: "barajar" })),
  E("H-15", MZ, "Girar / Cambiar posición", "Girar", "Alterar estado o visibilidad en mesa (dormida, girada, boca abajo).", "Defensor / Support", alEntrar({ tipo: "girar", alcance: "rival_elegido" })),
  E("H-16", MZ, "Robar control", "Robar control", "Pasar un VTuber rival a tu lado de la mesa (temporal o permanente).", "Atacante / Support", alEntrar({ tipo: "robar_control", n: 3 })),
  E("H-17", MZ, "Desterrar (Banish)", "Desterrar", "Remover carta del juego o Hiatus de forma permanente.", "Atacante / Defensor", alEntrar({ tipo: "desterrar", alcance: "rival_elegido" })),
  E("H-18", MZ, "Transformar / Evolucionar", "Transformar", "Reemplazar un VTuber por otro desde mano, Hiatus o mazo sin pagar el coste.", "Support / Atacante", al("una_vez_por_turno", { tipo: "transformar", n: 2, origen: "mano" })),
  E("H-19", ED, "Modificar stats (ATK/DEF/Vida)", "Stats", "Subir o bajar ATK, DEF o Vida por turno / Stats estaticos / continuo", "Todos", alEntrar({ tipo: "ataque", n: 1, alcance: "propio_elegido" })),
  E("H-20", ED, "Reducción de ATK letal", "−ATK letal", "Bajar ATK de un VTuber rival; si llega a 0, va al Hiatus.", "Atacante / Defensor", alEntrar({ tipo: "bajar_ataque", n: 2, alcance: "rival_elegido" })),
  E("H-21", ED, "Reducción ATK escalada por facción", "−ATK por facción", "Bajar ATK según total de VTubers de tu facción; si llega a 0, al Hiatus.", "Atacante", alEntrar({ tipo: "bajar_ataque_faccion", alcance: "rival_elegido" })),
  E("H-22", ED, "Daño directo", "Daño directo", "Restar Vida a un VTuber o puntos de vida al jugador rival.", "Atacante", alEntrar({ tipo: "danar_jugador", n: 2 })),
  E("H-23", ED, "Curar / Recuperar", "Curar", "Subir Vida de un VTuber o del jugador sin pasar del máximo.", "Defensor / Support", alEntrar({ tipo: "curar", n: 2, alcance: "propio_elegido" })),
  E("H-24", ED, "Inmunidad por tipo de carta", "Inmune a tipo", "Evita ser afectada por un tipo específico (VTubers, Hechizos, etc.).", "Defensor", al("continua", { tipo: "inmunidad", contra: "hechizo", alcance: "propio" })),
  E("H-25", ED, "Inmunidad por facción", "Inmune a facción", "Evita ser afectada por cartas de una facción específica.", "Defensor", al("continua", { tipo: "inmunidad", contra: "faccion", alcance: "propio" })),
  E("H-26", ED, "Arrollar (Daño excedente)", "Arrollar", "Si elimina a un VTuber en combate, el daño sobrante va al jugador.", "Atacante", alEntrar({ tipo: "otorgar_clave", clave: "arrollar", duracion: "permanente", alcance: "propio" })),
  E("H-27", RV, "Aceleración (Ramp)", "Ramp", "Ganar Viewers extra temporales o permanentes.", "Support", alEntrar({ tipo: "viewers_permanentes", n: 1 })),
  E("H-28", RV, "Reducción de coste", "Descuento", "Disminuir coste de Viewers para jugar cartas o habilidades.", "Support", al("una_vez_por_turno", { tipo: "descuento", n: 1 })),
  E("H-29", RV, "Impuesto / Encarecimiento", "Impuesto", "Aumentar coste de Viewers que paga el rival.", "Defensor / Support", alEntrar({ tipo: "impuesto", n: 1 })),
  E("H-30", RV, "Drenar / Robar Viewers", "Drenar Viewers", "Quitar Viewers al rival o sumarlos a tu reserva.", "Atacante / Support", alEntrar({ tipo: "drenar", n: 1 })),
  E("H-31", IC, "Anular / Cancelar", "Anular", "Detener la activación o resolución de un efecto o carta rival.", "Defensor / Support", alEntrar({ tipo: "anular" })),
  E("H-32", IC, "Restringir / Bloquear", "Restringir", "Impedir atacar, activar habilidades, invocar o robar.", "Defensor", alEntrar({ tipo: "restringir", que: "atacar" })),
  E("H-33", IC, "Provocación / Guardia", "Provocación", "Obligar a que los ataques rivales vayan primero a este VTuber.", "Defensor", alEntrar({ tipo: "otorgar_clave", clave: "guardia", duracion: "hasta_tu_turno", alcance: "propio" })),
  E("H-34", IC, "Ataque múltiple", "Ataque doble", "Permitir atacar dos o más veces en un mismo turno.", "Atacante", al("al_atacar", { tipo: "otorgar_clave", clave: "ataque_multiple", duracion: "turno", alcance: "propio" })),
  E("H-35", IC, "Debut", "Debut", "Permitir atacar el mismo turno en que entra en juego.", "Atacante", alEntrar({ tipo: "otorgar_clave", clave: "debut", duracion: "turno", alcance: "propio" })),
  E("H-36", IC, "Intercambio / Sacrificio", "Sacrificio", "Enviar un VTuber propio al Hiatus como coste.", "Atacante / Support", al("una_vez_por_turno", { tipo: "sacrificar" }, { tipo: "robar", n: 2 })),
  E(
    "H-37",
    IC,
    "Copiar",
    "Copiar",
    "Duplicar el texto o los stats de otra carta en juego o Hiatus por un turno.",
    "Support",
    alEntrar({ tipo: "copiar", origen: "mesa" }),
    {
      ids: ["H-37", "H-38"],
      aproximada: "Copia a la vez los stats impresos y las habilidades, y dura mientras siga en mesa (no un turno).",
    },
  ),
  E("H-39", IC, "Recurrencia / Rescate", "Rescate del Hiatus", "Recuperar cartas desde el Hiatus hacia la mano o mesa.", "Support", alEntrar({ tipo: "reciclar", n: 1, destino: "mano" })),
  E("H-40", IC, "Disparadores (Al entrar/atacar/Hiatus)", "Disparador", "Respuestas automáticas ante eventos del turno.", "Todos", {
    activador: "al_hiatus",
    efectos: [{ tipo: "robar", n: 1 }],
    soloActivador: true,
  }),
  E("H-41", IC, "Ceguera", "Ceguera", "Ocultar o bloquear visibilidad de cartas en mano o mesa.", "Support / Atacante", alEntrar({ tipo: "cegar", n: 1 })),
  E("H-42", IC, "Carta Sellada", "Sellar", "No puede atacar, bloquear ni usar habilidades.", "Defensor / Support", alEntrar({ tipo: "sellar", n: 1, alcance: "rival_elegido" })),
  E("H-43", IC, "Parálisis", "Parálisis", "No puede atacar ni bloquear.", "Defensor / Support", alEntrar({ tipo: "paralizar", n: 1, alcance: "rival_elegido" })),
  E("H-44", IC, "Robar control (Temporal / Permanente)", "Tomar prestado", "Especifica si robar control de un VTuber rival dura hasta fin de turno o es permanente.", "Atacante / Support", alEntrar({ tipo: "tomar_prestado", n: 3 }), {
    aproximada: "La plantilla es la temporal (hasta fin de turno); la permanente es «Robar control».",
  }),
  E("H-45", MM, "Mirar mano y tomar control / invocar", "Tomar de la mano", "Mira la mano rival y toma control o invoca un VTuber de ella (con o sin coste).", "Atacante / Support", alEntrar({ tipo: "invocar_de_mano_rival", n: 3 })),
  E("H-46", ED, "Drenaje de Vida (al atacar/dañar)", "Robo de vida", "Al atacar o infligir daño, recupera Vida/PV equivalente al daño o fracción.", "Atacante / Defensor", alEntrar({ tipo: "otorgar_clave", clave: "robo_de_vida", duracion: "permanente", alcance: "propio" }), {
    aproximada: "Recupera en PV todo el daño de combate que hace; el daño de efectos no cuenta.",
  }),
  E("H-47", IC, "Reacción de combate (Destruir atacante/bloqueador)", "Reacción", "Efecto disparado al ser atacado o bloqueado que destruye o elimina al VTuber rival.", "Defensor", al("al_ser_atacado", { tipo: "enviar_al_hiatus", alcance: "atacante" })),
  E("H-48", IC, "Contra-efecto por descarte (Hand Trap)", "Contra-efecto", "Descarta esta carta de tu mano para anular la activación o efecto de una carta rival.", "Defensor / Support", alEntrar({ tipo: "anular" }), {
    aproximada: "El de verdad es la palabra clave Contra-efecto en la carta (desde la mano, la descartas para anular lo que activa el rival). Esta plantilla es la versión habilidad: deja una anulación lista.",
  }),
  E("H-49", MZ, "Invocar desde el Hiatus", "Invocar del Hiatus", "Coloca un VTuber desde el Hiatus en mesa (con o sin pagar coste).", "Support / Atacante", alEntrar({ tipo: "invocar", n: 3, origen: "hiatus" })),
  E("H-50", MZ, "Rescate desde el Destierro", "Rescate del destierro", "Recupera una carta desterrada boca arriba hacia mano, mazo o mesa.", "Support", alEntrar({ tipo: "rescatar_desterrada", n: 1, destino: "mano" })),
  E("H-51", MZ, "Invocar desde el Mazo", "Invocar del mazo", "Busca y coloca un VTuber directo desde el mazo a la mesa, barajando.", "Support / Atacante", alEntrar({ tipo: "invocar", n: 3, origen: "mazo" })),
  E("H-52", MZ, "Vínculo de Arma al Hiatus (Portador)", "Vínculo de Arma", "Si esta Arma va al Hiatus, pon a su portador en juego sin pagar su coste.", "Support / Atacante", null, {
    sinSoporte: "Las Armas no disparan nada al ir al Hiatus y el motor no sabe buscar «a su portador».",
  }),
  E("H-53", ED, "Aura de Escenario por Facción", "Aura de facción", "Otorga bonificaciones/penalizaciones de ATK, DEF o Vida a una facción específica.", "Support / Defensor", al(
    "continua",
    // Elige la facción en el formulario («Solo a la facción»); sin ella, toca a todos tus VTubers.
    { tipo: "aura_ataque", n: 1, alcance: "todos_propios" },
    { tipo: "aura_defensa", n: 1, alcance: "todos_propios" },
  )),
  E("H-54", ED, "Escudo / Barrera Temporal", "Escudo", "Otorga Vida temporal que absorbe daño antes de tocar la Vida base.", "Defensor / Support", alEntrar({ tipo: "defensa_temporal", n: 2, hasta: "hasta_tu_turno", alcance: "propio_elegido" })),
  E("H-55", IC, "Redirección de Objetivo / Daño", "Redirección", "Cambia el objetivo de un ataque o efecto rival a otro objetivo válido.", "Defensor / Support", al(
    "al_ser_atacado",
    { tipo: "redirigir_ataque", alcance: "propio_elegido" },
  ), {
    aproximada: "Desvía ataques (Al ser atacado o con una Clipped en la respuesta); los efectos rivales no cambian de blanco.",
  }),
  E("H-56", MZ, "Sacrificio Preventivo (Escudo de Mesa)", "Sacrificio preventivo", "En lugar de destruir una carta, envía un Token o aliado de menor coste al Hiatus.", "Defensor", null, {
    sinSoporte: "El motor no tiene efectos de reemplazo («en lugar de…»).",
  }),
];

const POR_ID = new Map(GLOSARIO.flatMap((g) => g.ids.map((id) => [id, g] as const)));

/** La entrada de un H-xx (H-38 da la de Copiar). */
export const entradaGlosario = (id: string) => POR_ID.get(id);

export type Combinacion = { id: string; a: EntradaGlosario; b: EntradaGlosario };

/** Las 1485 combinaciones, numeradas como la planilla (P-0001 = las dos primeras). */
export const COMBINACIONES: Combinacion[] = GLOSARIO.flatMap((a, i) => GLOSARIO.slice(i + 1).map((b) => ({ a, b }))).map((c, i) => ({
  id: `P-${String(i + 1).padStart(4, "0")}`,
  ...c,
}));

const COMB_POR_PAR = new Map(COMBINACIONES.map((c) => [`${c.a.id}|${c.b.id}`, c]));

/** La combinación de dos entradas (en cualquier orden), o `undefined` si son la misma. */
export function combinacionDe(idA: string, idB: string): Combinacion | undefined {
  const a = entradaGlosario(idA);
  const b = entradaGlosario(idB);
  if (!a || !b || a === b) {
    return undefined;
  }
  return COMB_POR_PAR.get(`${a.id}|${b.id}`) ?? COMB_POR_PAR.get(`${b.id}|${a.id}`);
}

/** Habilidad lista para el formulario y para `validarHabilidad`. */
export type HabilidadDeGlosario = {
  nombre: string;
  activador: Activador;
  requisito: { tipo: "indie" };
  efectos: Efecto[];
};

const ES_COSTE = new Set<Efecto["tipo"]>(["sacrificar", "pagar_viewers"]);
const recortar = (t: string) => (t.length <= MAX_NOMBRE ? t : `${t.slice(0, MAX_NOMBRE - 1).trimEnd()}…`);
/** Copia profunda: el formulario edita la habilidad y no debe tocar la plantilla. */
const copia = (efectos: Efecto[]) => efectos.map((e) => ({ ...e }));

/** La habilidad que nace de UNA entrada del glosario (null si el motor no la soporta). */
export function habilidadDeGlosario(g: EntradaGlosario): HabilidadDeGlosario | null {
  if (!g.plantilla) {
    return null;
  }
  return { nombre: recortar(g.corto), activador: g.plantilla.activador, requisito: { tipo: "indie" }, efectos: copia(g.plantilla.efectos) };
}

/**
 * Las habilidades que hacen una combinación: UNA con los efectos de las dos cuando pueden ir juntos,
 * o DOS cuando no (una continua, como aura o inmunidad, no se mezcla con efectos de una sola vez; y
 * dos activadores distintos no caben en una habilidad). Los costes (Sacrificio, Pagar Viewers) van
 * primero. `null` si alguna de las dos no tiene soporte.
 */
export function habilidadesDeCombinacion(c: Combinacion): HabilidadDeGlosario[] | null {
  const pa = c.a.plantilla;
  const pb = c.b.plantilla;
  if (!pa || !pb) {
    return null;
  }
  const nombre = recortar(`${c.a.corto} + ${c.b.corto}`);
  // «Disparadores»: la otra se dispara con su activador (salvo que sea continua, que no se dispara).
  const disparador = pa.soloActivador ? pa : pb.soloActivador ? pb : null;
  if (disparador) {
    const otra = disparador === pa ? pb : pa;
    // Solo cambia el «Al entrar» de la plantilla: una continua no se dispara y otro momento propio
    // (al atacar, al ser atacado, una vez por turno) es parte de lo que la habilidad hace.
    if (otra.activador !== "al_entrar" || otra.soloActivador) {
      return [habilidadDeGlosario(c.a) as HabilidadDeGlosario, habilidadDeGlosario(c.b) as HabilidadDeGlosario];
    }
    return [{ nombre, activador: disparador.activador, requisito: { tipo: "indie" }, efectos: copia(otra.efectos) }];
  }
  const continuaA = pa.activador === "continua";
  const continuaB = pb.activador === "continua";
  if (continuaA !== continuaB) {
    return [habilidadDeGlosario(c.a) as HabilidadDeGlosario, habilidadDeGlosario(c.b) as HabilidadDeGlosario];
  }
  // Mismo momento, o uno «Al entrar» (el de por defecto) que cede ante el otro. Dos especiales
  // distintos (p. ej. «Al atacar» y «Al ser atacado») no caben juntos.
  let activador: Activador = pa.activador;
  if (pa.activador !== pb.activador) {
    if (pa.activador === "al_entrar") {
      activador = pb.activador;
    } else if (pb.activador !== "al_entrar") {
      return [habilidadDeGlosario(c.a) as HabilidadDeGlosario, habilidadDeGlosario(c.b) as HabilidadDeGlosario];
    }
  }
  const todos = [...copia(pa.efectos), ...copia(pb.efectos)];
  const costes = todos.filter((e) => ES_COSTE.has(e.tipo));
  const resto = todos.filter((e) => !ES_COSTE.has(e.tipo));
  return [{ nombre, activador, requisito: { tipo: "indie" }, efectos: [...costes.slice(0, 1), ...resto] }];
}

/** Cuántas entradas y combinaciones funcionan hoy en el motor (para el resumen del mantenedor). */
export function coberturaDelGlosario() {
  const conSoporte = GLOSARIO.filter((g) => g.plantilla).length;
  const aproximadas = GLOSARIO.filter((g) => g.plantilla && g.aproximada).length;
  const combinaciones = COMBINACIONES.filter((c) => c.a.plantilla && c.b.plantilla).length;
  return { total: GLOSARIO.length, conSoporte, aproximadas, combinaciones, totalCombinaciones: COMBINACIONES.length };
}
