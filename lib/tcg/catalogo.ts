// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/**
 * Catálogo TCG v19 de mad (2026-12-21): 309 efectos «depurados» (sin combinaciones), cada uno con su
 * excepción (cuándo se dispara), como base para diseñar cartas. Reglas de fusión que dio mad:
 *
 * - Si el efecto ya existe en el motor, no se cambia: solo se le suma la excepción (los activadores
 *   nuevos `al_robar`, `al_final_turno`… entraron en el motor para eso).
 * - Si no existe, se agrega al roster (`estado: "roster"`, con el motivo) para hacerlo después.
 * - Mecánicas nuevas: «Efecto en cadena» y «Efecto por reacción» (`mecanicas`).
 *
 * Los datos crudos están en `catalogo-datos.ts`; aquí solo se CLASIFICAN contra el motor y se arma la
 * plantilla (activador + efectos con X = 1) que el mantenedor ofrece en «Partir del catálogo».
 */
import { FILAS_V19 } from "./catalogo-datos";
import type { Activador, Alcance, Efecto, PalabraClave, Requisito } from "./tipos";

export type FilaCatalogo = {
  id: string;
  categoria: string;
  accion: string;
  tipo: string;
  velocidad: string;
  ventana: string;
  excepcion: string;
  zona: string;
  alcance: string;
  coste: string;
  duracion: string;
  compatibles: string;
  descripcion: string;
};

/** Las 20 excepciones del catálogo (hoja «Excepciones_Reglas») y el activador del motor que las hace. */
export type ExcepcionCatalogo = { nombre: string; activador: Activador | null; nueva: boolean; nota?: string };

export const EXCEPCIONES_V19: ExcepcionCatalogo[] = [
  { nombre: "Al entrar en juego", activador: "al_entrar", nueva: false },
  { nombre: "Al inicio del turno", activador: "inicio_turno", nueva: false },
  { nombre: "Una vez por turno", activador: "una_vez_por_turno", nueva: false },
  { nombre: "Al ser enviada a Hiatus", activador: "al_hiatus", nueva: false },
  { nombre: "Al ser enviada a Zona de Graduados", activador: "al_graduar", nueva: true, nota: "Graduados = el Destierro del motor." },
  { nombre: "Al ataque", activador: "al_atacar", nueva: false },
  { nombre: "Al defender", activador: "al_ser_atacado", nueva: false },
  { nombre: "Al recibir daño directo", activador: "al_recibir_dano_directo", nueva: true },
  { nombre: "Al recibir daño (VTuber)", activador: "al_recibir_dano", nueva: false },
  { nombre: "Al activar / jugar", activador: "al_entrar", nueva: false, nota: "Jugar la carta es su «Al entrar»." },
  { nombre: "Al final del turno", activador: "al_final_turno", nueva: true },
  { nombre: "Al robar carta", activador: "al_robar", nueva: true },
  { nombre: "Al descartar carta", activador: "al_descartar", nueva: true },
  { nombre: "Al equipar Arma", activador: "al_equipar_arma", nueva: true },
  { nombre: "Al activar Escenario", activador: "al_activar_escenario", nueva: true },
  { nombre: "Al invocar Token", activador: "al_invocar_token", nueva: true },
  { nombre: "Al ganar Viewers", activador: "al_ganar_viewers", nueva: true },
  { nombre: "Al curar PV", activador: "al_curar_pv", nueva: true },
  { nombre: "Al anular un efecto", activador: "al_anular", nueva: true },
  {
    nombre: "Al finalizar cadena",
    activador: null,
    nueva: true,
    nota: "El motor no tiene cadena LIFO: lo que se activa se resuelve en el acto.",
  },
];

const POR_EXCEPCION = new Map(EXCEPCIONES_V19.map((x) => [x.nombre, x]));

/** Mecánicas que mad pidió sumar como categorías: efectos que se encadenan y efectos que reaccionan. */
export type Mecanica = "cadena" | "reaccion";

export const MECANICAS: Record<Mecanica, string> = {
  cadena: "Efecto en cadena",
  reaccion: "Efecto por reacción",
};

const REACCIONES = new Set<Activador>([
  "al_ser_atacado",
  "al_recibir_dano",
  "al_recibir_dano_directo",
  "al_robar",
  "al_descartar",
  "al_curar_pv",
  "al_ganar_viewers",
  "al_anular",
  "al_equipar_arma",
  "al_activar_escenario",
  "al_invocar_token",
]);

export type ResultadoCatalogo =
  /** El motor ya lo hace: la plantilla son estos efectos (X = 1) con la excepción como activador. */
  | { estado: "existe"; efectos: Efecto[]; activador?: Activador; requisito?: Requisito; aproximada?: string }
  /** Es una palabra clave del motor (se asigna a la carta, no es una habilidad). */
  | { estado: "clave"; clave: PalabraClave; aproximada?: string }
  /** Es una excepción (cuándo se dispara) o una regla de mazo, no un efecto. */
  | { estado: "regla"; nota: string }
  /** Nuevo: va al roster para hacerse después. */
  | { estado: "roster"; motivo: string };

export type EntradaCatalogo = FilaCatalogo & {
  /** El activador que hace su excepción (null = la excepción todavía no existe en el motor). */
  activador: Activador | null;
  mecanicas: Mecanica[];
  resultado: ResultadoCatalogo;
};

// --- de los textos de la planilla a valores del motor ------------------------------------------

/** «X carta mía (elegida)», «Todas las cartas del oponente»… al alcance del motor. */
function alcanceDe(texto: string): Alcance | null {
  const t = texto.toLowerCase();
  const rival = /oponente|enemig|rival/.test(t);
  if (/todas|todos/.test(t)) {
    return rival ? "todos_rivales" : "todos_propios";
  }
  if (/azar/.test(t)) {
    return rival ? "rival_aleatorio" : "propio_aleatorio";
  }
  if (/elegid|objetivo|1 vtuber|x carta/.test(t)) {
    return rival ? "rival_elegido" : "propio_elegido";
  }
  return null;
}

const esRival = (a: Alcance | null) => a === "rival_elegido" || a === "rival_aleatorio" || a === "todos_rivales";

/** «Deck propio», «Deck del oponente» o «Ambos decks». */
function ladosDe(texto: string): ("propio" | "rival")[] {
  if (/ambos/i.test(texto)) {
    return ["propio", "rival"];
  }
  return /oponente|rival/i.test(texto) ? ["rival"] : ["propio"];
}

/** Un aura no puede preguntar: «elegida» o «al azar» pasan a «este VTuber». */
const alcanceContinuo = (a: Alcance | null): Alcance => (a === "todos_propios" || a === "todos_rivales" ? a : "propio");

const existe = (efectos: Efecto[], extra: { activador?: Activador; requisito?: Requisito; aproximada?: string } = {}): ResultadoCatalogo => ({
  estado: "existe",
  efectos,
  ...extra,
});
const roster = (motivo: string): ResultadoCatalogo => ({ estado: "roster", motivo });

const CLAVES: Record<string, PalabraClave> = {
  DEBUT: "debut",
  SHADOWBAN: "shadowban",
  VOD: "vod",
  RESUB: "resub",
  "MOD SHIELD": "mod_shield",
  CALLOUT: "callout",
  "HYPE TRAIN": "hype_train",
  RAID: "raid",
  CLIPPED: "clipped",
  DONACION: "donacion",
  GUARDIA: "guardia",
  ARROLLAR: "arrollar",
  "ROBO DE VIDA": "robo_de_vida",
  "CONTRA EFECTO": "contra_efecto",
  "ATAQUE MULTIPLE": "ataque_multiple",
};

const SIN_CADENA = "El motor no tiene cadena (respuestas apiladas que se resuelven al revés)";

/** Modificar Salud / Ataque / Defensa (por X turno, permanente o continuo), propio o rival. */
function stats(f: FilaCatalogo, a: Alcance | null): ResultadoCatalogo {
  const stat = /salud/i.test(f.accion) ? "salud" : /ataque/i.test(f.accion) ? "ataque" : "defensa";
  const modo = /continuo/i.test(f.accion) ? "continuo" : /permanente/i.test(f.accion) ? "permanente" : "turno";
  const alc = a ?? "propio_elegido";
  if (modo === "continuo") {
    if (esRival(alc)) {
      return roster("No hay auras que resten: las auras solo suman a tus VTubers.");
    }
    const tipo = ({ salud: "aura_salud", ataque: "aura_ataque", defensa: "aura_defensa" } as const)[stat];
    return existe([{ tipo, n: 1, alcance: alcanceContinuo(alc) }], {
      activador: "continua",
      aproximada: alc === "todos_propios" ? undefined : "Un aura no pregunta: toca a este VTuber (o a todos los tuyos).",
    });
  }
  if (esRival(alc)) {
    if (stat === "salud") {
      return existe([{ tipo: "danar", n: 1, alcance: alc }], { aproximada: "Bajar Salud al rival es hacerle daño." });
    }
    const tipo = stat === "ataque" ? "bajar_ataque" : "bajar_defensa";
    return existe([{ tipo, n: 1, alcance: alc }], modo === "turno" ? { aproximada: "La baja es permanente, no por X turnos." } : {});
  }
  if (stat === "salud") {
    return existe([{ tipo: "salud", n: 1, alcance: alc }], modo === "turno" ? { aproximada: "La Salud ganada no vence: no hay Salud temporal." } : {});
  }
  if (stat === "ataque") {
    return modo === "turno"
      ? existe([{ tipo: "ataque_temporal", n: 1, alcance: alc }], { aproximada: "Dura este turno, no X turnos." })
      : existe([{ tipo: "ataque", n: 1, alcance: alc }]);
  }
  return modo === "turno"
    ? existe([{ tipo: "defensa_temporal", n: 1, hasta: "hasta_tu_turno", alcance: alc }])
    : existe([{ tipo: "defensa", n: 1, alcance: alc }]);
}

/** Aumentar / Bajar Viewers (por X turno, permanente o continuo) para ti, el rival o ambos. */
function viewers(f: FilaCatalogo): ResultadoCatalogo {
  const sube = /aumentar/i.test(f.accion);
  const yo = /^yo/i.test(f.alcance);
  const modo = /continuo/i.test(f.accion) ? "continuo" : /permanente/i.test(f.accion) ? "permanente" : "turno";
  if (sube) {
    if (!yo) {
      return roster("El motor no da Viewers al rival.");
    }
    if (modo === "turno") {
      return existe([{ tipo: "viewers", n: 1 }]);
    }
    return existe([{ tipo: "viewers_permanentes", n: 1 }], modo === "continuo" ? { aproximada: "Sube tu tope de Viewers para siempre." } : {});
  }
  if (yo) {
    return modo === "turno"
      ? existe([{ tipo: "pagar_viewers", n: 1 }], { aproximada: "Bajar tus Viewers es un coste: «Pagar Viewers»." })
      : roster("El motor no baja tu tope de Viewers.");
  }
  if (/ambos/i.test(f.alcance)) {
    return roster("El motor no baja los Viewers de los dos a la vez.");
  }
  return modo === "turno"
    ? existe([{ tipo: "drenar", n: 1 }], { aproximada: "Drenar también te los da a ti." })
    : roster("El motor no baja el tope de Viewers del rival.");
}

/** «Bonificación de Escenario (ATK + DEF) por Facción» y parecidos: auras continuas. */
function auras(texto: string): Efecto[] {
  const t = texto.replace(/Salud \/ ATK \/ DEF/, "ATK + DEF + Salud");
  const lista: Efecto[] = [];
  if (/ATK/.test(t)) {
    lista.push({ tipo: "aura_ataque", n: 1, alcance: "todos_propios" });
  }
  if (/DEF/.test(t)) {
    lista.push({ tipo: "aura_defensa", n: 1, alcance: "todos_propios" });
  }
  if (/Salud/.test(t)) {
    lista.push({ tipo: "aura_salud", n: 1, alcance: "todos_propios" });
  }
  return lista;
}

type Regla = [RegExp, (f: FilaCatalogo, a: Alcance | null) => ResultadoCatalogo];

/**
 * De la acción de la planilla a lo que hace el motor. Van en orden: gana la primera que calza. Cada
 * regla que no es exacta lo dice en `aproximada`; lo que no hay va al roster con su motivo.
 */
const REGLAS: Regla[] = [
  // --- manipulación de mazo ---
  [
    /^Ver Top X y reordenar/,
    (f) => existe(ladosDe(f.alcance).map((lado) => ({ tipo: "reordenar_tope", n: 3, lado }) as Efecto)),
  ],
  [
    /^Ver Top X, reordenar y robar/,
    (f) => existe([...ladosDe(f.alcance).map((lado) => ({ tipo: "reordenar_tope", n: 3, lado }) as Efecto), { tipo: "robar", n: 1 }]),
  ],
  [
    /^Ver Top X, reordenar y enviar 1 a Hiatus/,
    (f) => {
      const lados = ladosDe(f.alcance);
      return existe([...lados.map((lado) => ({ tipo: "reordenar_tope", n: 3, lado }) as Efecto), { tipo: "moler", n: 1, lado: lados[0] }], {
        aproximada: "Manda al Hiatus la del tope (después de ordenar), no una elegida.",
      });
    },
  ],
  // --- control por coste ---
  [/^Bloquear activación\/invocación por coste/, () => roster("No se bloquea por Coste; lo más cercano es «Restringir al rival».")],
  [/^Destruir \/ enviar a Hiatus por coste/, () => roster("«Enviar al Hiatus (Ataque ≤ N)» filtra por Ataque, no por Coste.")],
  [/^Enviar a Zona de Graduados por coste/, () => roster("«Desterrar» no filtra por Coste.")],
  [/^Negar efecto en Cadena según coste/, () => roster(`${SIN_CADENA} ni negación por Coste; lo más cercano es Contra-efecto.`)],
  [
    /^Buscar \/ recuperar \/ revivir por coste/,
    (_f, a) =>
      esRival(a)
        ? existe([{ tipo: "invocar_de_mano_rival", n: 3 }], { aproximada: "Del rival solo se toma de la mano." })
        : existe([{ tipo: "invocar", n: 3, origen: "hiatus" }], { aproximada: "Elige en «Desde» si busca en el mazo o revive del Hiatus." }),
  ],
  [
    /^Impuesto \/ descuento dinámico por coste/,
    (_f, a) =>
      esRival(a)
        ? existe([{ tipo: "impuesto", n: 1 }], { aproximada: "El impuesto no depende del Coste de la carta." })
        : existe([{ tipo: "descuento", n: 1 }], { aproximada: "El descuento no depende del Coste de la carta." }),
  ],
  // --- transformar ---
  [
    /^Transformar \(Duplicar habilidad/,
    () => existe([{ tipo: "copiar", origen: "mesa" }], { aproximada: "Copia al VTuber más caro de la mesa, no a uno elegido." }),
  ],
  [
    /^Transformar y encadenar/,
    () =>
      existe([{ tipo: "pagar_viewers", n: 1 }, { tipo: "copiar", origen: "mesa" }], {
        aproximada: "Paga y copia, sin cadena.",
      }),
  ],
  // --- armas legendarias ---
  [/^Revivir portador/, () => roster("Las Armas no disparan nada al ir al Hiatus (igual que el glosario H-52).")],
  [/^Protección de cadena/, () => roster(SIN_CADENA + ".")],
  // --- mano rival ---
  [/^Mirar mano del oponente y descartar/, () => existe([{ tipo: "mirar_mano" }, { tipo: "descartar_rival", n: 1 }], { aproximada: "El rival descarta al azar." })],
  [
    /^Mirar mano del oponente y controlar 1 VTuber \(X turno\)/,
    () => existe([{ tipo: "invocar_de_mano_rival", n: 3 }], { aproximada: "Queda en tu mesa hasta que salga, no X turnos." }),
  ],
  [/^Mirar mano del oponente y controlar/, () => existe([{ tipo: "invocar_de_mano_rival", n: 3 }])],
  [/^Mirar mano del oponente/, () => existe([{ tipo: "mirar_mano" }])],
  // --- stats y viewers ---
  [/^Modificar (Salud|Ataque|Defensa)/, stats],
  [/^(Aumentar|Bajar) Viewers/, viewers],
  // --- escenarios ---
  [/^Bonificación Salud \/ ATK \/ DEF/, (f) => existe(auras(f.accion), { activador: "continua", aproximada: /Facción/.test(f.alcance) ? "Elige la facción en el formulario («Solo a la facción»)." : undefined })],
  [/^Reducción de coste en Viewers/, () => existe([{ tipo: "descuento", n: 1 }], { activador: "inicio_turno", aproximada: "Abarata tu próxima carta cada turno." })],
  [
    /^Protección contra (Hiatus|objetivos)/,
    () => existe([{ tipo: "inmunidad", contra: "hechizo", alcance: "todos_propios" }], { activador: "continua", aproximada: "Inmunidad a Canjes; elige otro tipo en «Inmune a»." }),
  ],
  [/^Trigger al entrar \/ End Phase/, () => ({ estado: "regla", nota: "Excepciones «Al entrar» y «Al final del turno» (nueva) de un Escenario." })],
  // --- devolver y barajar ---
  [/^Devolver VTuber a la mano/, (_f, a) => existe([{ tipo: "devolver", alcance: a ?? "rival_elegido", destino: "mano" }])],
  [/^Devolver (Arma|Escenario) a la mano/, () => roster("«Devolver» solo mueve VTubers de la mesa.")],
  [/^Barajar carta de mano/, () => roster("El motor no baraja cartas de la mano en el mazo.")],
  [/^Barajar carta del campo/, (_f, a) => existe([{ tipo: "devolver", alcance: a ?? "rival_elegido", destino: "barajar" }])],
  // --- buscar ---
  [
    /^Buscar en deck rival y enviar a Hiatus/,
    (f) => (/azar/i.test(f.alcance) ? existe([{ tipo: "moler", n: 1, lado: "rival" }], { aproximada: "La del tope del mazo rival (que está barajado)." }) : roster("No se busca una carta concreta en el mazo rival.")),
  ],
  [/^Buscar en deck rival y enviar a Zona de Graduados/, () => roster("No se destierran cartas del mazo rival.")],
  [
    /^Buscar en tu deck y añadir a tu mano/,
    (f) => (/azar/i.test(f.alcance) ? existe([{ tipo: "robar", n: 1 }], { aproximada: "Robar es tomar una al azar del mazo barajado." }) : existe([{ tipo: "buscar", tipoCarta: "vtuber" }])),
  ],
  [
    /^Buscar en tu deck y enviar a tu Hiatus/,
    (f) => (/azar/i.test(f.alcance) ? existe([{ tipo: "moler", n: 1, lado: "propio" }]) : roster("No se busca una carta concreta para mandarla al Hiatus.")),
  ],
  // --- redirección ---
  [
    /^Redireccionar ataque oponente/,
    (f) => {
      const rival = /enemigo/i.test(f.accion);
      const azar = /azar/i.test(f.accion);
      const alcance: Alcance = rival ? (azar ? "rival_aleatorio" : "rival_elegido") : azar ? "propio_aleatorio" : "propio_elegido";
      return existe([{ tipo: "redirigir_ataque", alcance }], { activador: "al_ser_atacado", aproximada: "La planilla dice «Al ataque»: quien desvía reacciona «Al ser atacado»." });
    },
  ],
  [/^Redireccionar efecto/, () => roster(`${SIN_CADENA}: un efecto no cambia de blanco (solo los ataques).`)],
  // --- excepciones ---
  [/^Disparador \/ Reacción/, (f) => (POR_EXCEPCION.get(f.excepcion)?.activador ? { estado: "regla", nota: "Excepción (cuándo se dispara), no un efecto." } : roster(`${SIN_CADENA}.`))],
  // --- anulación rápida ---
  [
    /^Anular /,
    (f) => {
      const notas = [
        /ingreso/i.test(f.accion) ? "Anula su efecto, no impide que entre." : "",
        /Todos los eslabones/i.test(f.alcance) ? "Anula uno: no hay cadena." : "",
      ].filter(Boolean);
      return { estado: "clave", clave: "contra_efecto", ...(notas.length ? { aproximada: notas.join(" ") } : {}) };
    },
  ],
  // --- reglas de mazo y tokens ---
  [/^Deck Indie/, () => ({ estado: "regla", nota: "Es el requisito Indie de la habilidad." })],
  [/^Deck de Facción \(Doble Facción/, () => roster("No hay VTuber Insignia ni mazos de doble facción.")],
  [/^Efecto Facción/, () => ({ estado: "regla", nota: "Es el requisito Facción de la habilidad (≥1 aliado de su facción en mesa)." })],
  [/^Token Suscriptor/, () => existe([{ tipo: "token", n: 1 }], { aproximada: "El token es el Mod del chat 1/1/1." })],
  [/^Token (Máximo Donador|Moderador)/, () => roster("Solo hay un token (1/1/1): faltan el 2/2/2 y el 3/3/3.")],
  // --- efectos sueltos ---
  [/^Parálisis/, (_f, a) => existe([{ tipo: "paralizar", n: 1, alcance: a ?? "rival_elegido" }])],
  [/^Carta Sellada/, (_f, a) => existe([{ tipo: "sellar", n: 1, alcance: a ?? "rival_elegido" }])],
  [/^Ceguera/, () => existe([{ tipo: "cegar", n: 1 }])],
  [/^Restringir \/ Bloquear/, () => existe([{ tipo: "restringir", que: "atacar" }], { aproximada: "Elige qué impide en «Qué impide»." })],
  [/^Aceleración \(Ramp\)/, () => existe([{ tipo: "viewers_permanentes", n: 1 }])],
  [/^Reducción de coste$/, () => existe([{ tipo: "descuento", n: 1 }])],
  [/^Impuesto \/ Encarecimiento/, () => existe([{ tipo: "impuesto", n: 1 }])],
  [/^Drenar \/ Robar Viewers/, () => existe([{ tipo: "drenar", n: 1 }])],
  [/^Inmunidad/, () => existe([{ tipo: "inmunidad", contra: "hechizo", alcance: "propio" }], { activador: "continua", aproximada: "Elige el tipo o la facción en «Inmune a»." })],
  [/^Reducción de ATK letal/, () => existe([{ tipo: "bajar_ataque", n: 1, alcance: "rival_elegido" }])],
  [/^Reducción de Salud letal/, () => existe([{ tipo: "danar", n: 1, alcance: "rival_elegido" }])],
  [/^Reducción de DEF letal/, () => existe([{ tipo: "bajar_defensa", n: 1, alcance: "rival_elegido" }], { aproximada: "Con Defensa 0 no se va al Hiatus." })],
  [/^Girar/, () => existe([{ tipo: "girar", alcance: "rival_elegido" }])],
  [/^Invocar \/ Poner en juego/, () => existe([{ tipo: "invocar", n: 3, origen: "mano" }], { aproximada: "Invoca VTubers; los tokens son «Crear tokens»." })],
  [/^Filtrar/, () => existe([{ tipo: "filtrar", n: 2 }])],
  [/^Buscar \/ Tutorizar/, () => existe([{ tipo: "buscar", tipoCarta: "vtuber" }])],
  [/^Mirar \/ Scry/, () => existe([{ tipo: "mirar_tope", n: 3, lado: "propio" }])],
  [/^Reordenar tope/, () => existe([{ tipo: "reordenar_tope", n: 3, lado: "propio" }])],
  [/^Daño directo \/ Quemadura/, () => existe([{ tipo: "danar_jugador", n: 1 }])],
  [/^Reflejo de daño/, () => roster("No se devuelve el daño recibido.")],
  [/^Daño dividido/, () => roster("No se reparte un daño entre varios blancos.")],
  [/^Silencio global/, () => existe([{ tipo: "restringir", que: "habilidades" }], { aproximada: "Sin cadena: impide activar habilidades." })],
  [/^Provocar \/ Taunt/, () => existe([{ tipo: "otorgar_clave", clave: "guardia", duracion: "permanente", alcance: "propio" }])],
  [/^Desarmar/, () => roster("No se le quita el Arma a un VTuber.")],
  [/^Descarte dirigido/, () => existe([{ tipo: "mirar_mano" }, { tipo: "descartar_rival", n: 1 }], { aproximada: "El rival descarta al azar, no una elegida." })],
  [/^Moler mazo/, () => existe([{ tipo: "moler", n: 2, lado: "rival" }])],
  [/^Reembolso \/ Cashback/, () => roster("No se devuelven Viewers gastados.")],
  [/^Escudo de Burbuja/, () => roster("No hay escudo que anule un golpe entero.")],
  [/^Intercambio de control/, () => existe([{ tipo: "robar_control", n: 3 }], { aproximada: "Toma un VTuber; los Escenarios no cambian de dueño." })],
  [/^Sacrificio \/ Tributo con bono/, () => existe([{ tipo: "sacrificar" }, { tipo: "ataque", n: 1, alcance: "propio" }])],
  // --- mecánicas de stream ---
  [/^Hype Meter/, () => roster("No hay contadores en las cartas.")],
  [/^Modo Lento/, () => roster("No se limita cuántas cartas juega el rival.")],
  [/^Donación en Cadena/, () => roster(`${SIN_CADENA}.`)],
  [/^Superchat Explosivo/, () => existe([{ tipo: "pagar_viewers", n: 1 }, { tipo: "danar", n: 2, alcance: "rival_elegido" }])],
  [/^Raid Coordinado/, () => existe([{ tipo: "invocar", n: 3, origen: "mano" }], { aproximada: "Invoca uno, no varios." })],
  [/^Subathon/, () => roster("Los efectos no se alargan por Viewers ganados.")],
  [/^Chat Tóxico/, () => roster("No hay auras que resten a los rivales.")],
  [/^Emote Exclusivo/, () => roster("No hay VTuber Insignia.")],
  // --- zonas ---
  [/^Rescate desde Zona de Graduados/, () => existe([{ tipo: "rescatar_desterrada", n: 1, destino: "mano" }])],
  [/^Clonar efecto desde Hiatus/, () => roster("No se copian Canjes del Hiatus.")],
  [/^Reciclaje de Arma/, () => roster("No se recuperan Armas del Hiatus.")],
  [/^Purga de Hiatus rival/, () => existe([{ tipo: "desterrar_hiatus", n: 2 }])],
  [/^Intercambio Hiatus <-> Mano/, () => existe([{ tipo: "reciclar", n: 1, destino: "mano" }], { aproximada: "Recupera del Hiatus sin dejar otra a cambio." })],
  [/^Sello de Zona/, () => roster("No se bloquean los efectos que salen del Hiatus.")],
  // --- combate ---
  [/^Doble Golpe/, () => existe([{ tipo: "otorgar_clave", clave: "ataque_multiple", duracion: "turno", alcance: "propio" }])],
  [/^Golpe Preventivo/, () => roster("En un choque los dos se golpean a la vez: no hay golpe primero.")],
  [
    /^Contraataque Letal/,
    () => existe([{ tipo: "danar", n: 2, alcance: "atacante" }], { activador: "al_ser_atacado", aproximada: "Golpea antes del choque, no tras sobrevivirlo." }),
  ],
  [/^Transferencia de Stats/, () => roster("No se pasan los stats a otro VTuber al salir.")],
  [/^Duplicar ATK temporal/, () => existe([{ tipo: "ataque_temporal", n: 2, alcance: "propio" }], { aproximada: "Suma X, no duplica." })],
  [/^Igualar Stats/, () => existe([{ tipo: "copiar", origen: "mesa" }], { aproximada: "Copia stats y habilidades del más caro de la mesa." })],
  [/^Daño perforante a Escenario/, () => roster("Los Escenarios no reciben daño.")],
  // --- mazo y robo ---
  [/^Robo Condicional por Facción/, () => existe([{ tipo: "robar", n: 1 }], { requisito: { tipo: "faccion" } })],
  [/^Robo en el turno rival/, () => roster(`Pide la excepción «Al finalizar cadena»: ${SIN_CADENA.toLowerCase()}.`)],
  [/^Límite de mano extendido/, () => roster("El tope de mano es fijo.")],
  [/^Reclamo de descarte/, () => existe([{ tipo: "reciclar", n: 1, destino: "mano" }], { aproximada: "Recupera una del Hiatus, no la recién descartada." })],
  [/^Bloqueo de robo rival/, () => existe([{ tipo: "restringir", que: "robar" }])],
  // --- economía y cadena ---
  [/^Generador de Contadores/, () => roster("No hay contadores en las cartas.")],
  [/^Conversión PV -> Viewers/, () => roster("No se pagan PV como coste.")],
  [/^Bloqueo de Negación/, () => roster(`${SIN_CADENA}.`)],
  [/^Reinicio de OPT/, () => roster("No se reinicia «Una vez por turno».")],
  [/^Copia de Cadena/, () => roster(`${SIN_CADENA}.`)],
  [/^Adivinar tope/, () => roster("No se adivina el tipo de la carta del tope.")],
  // --- robar control ---
  [/^Robar control temporal \(sin restricción/, () => existe([{ tipo: "tomar_prestado", n: 9 }])],
  [/^Robar control temporal \(coste/, () => existe([{ tipo: "tomar_prestado", n: 3 }])],
  [/^Robar control temporal \(por coste/, () => existe([{ tipo: "sacrificar" }, { tipo: "tomar_prestado", n: 9 }])],
  [/^Robar control permanente \(sin restricción/, () => existe([{ tipo: "robar_control", n: 9 }])],
  [/^Robar control permanente \(coste/, () => existe([{ tipo: "robar_control", n: 3 }])],
  [/^Robar control permanente \(por coste/, () => existe([{ tipo: "sacrificar" }, { tipo: "robar_control", n: 9 }])],
];

function clasificar(f: FilaCatalogo): ResultadoCatalogo {
  if (f.categoria === "Habilidades Clave") {
    const clave = CLAVES[f.accion.replace(/\s*\(.*\)$/, "").trim()];
    return clave ? { estado: "clave", clave } : roster("Palabra clave que el motor no tiene.");
  }
  if (f.categoria === "Escenarios por Facción") {
    return existe(auras(f.accion), { activador: "continua", aproximada: "Elige la facción en el formulario («Solo a la facción»)." });
  }
  const regla = REGLAS.find(([re]) => re.test(f.accion));
  return regla ? regla[1](f, alcanceDe(f.alcance)) : roster("Sin clasificar todavía.");
}

function mecanicasDe(f: FilaCatalogo, activador: Activador | null): Mecanica[] {
  const lista: Mecanica[] = [];
  if (/cadena/i.test(`${f.ventana} ${f.accion} ${f.alcance} ${f.coste} ${f.excepcion}`)) {
    lista.push("cadena");
  }
  if ((activador && REACCIONES.has(activador)) || /reacci|rápido/i.test(`${f.accion} ${f.tipo} ${f.coste}`)) {
    lista.push("reaccion");
  }
  return lista;
}

/** El catálogo v19 completo, clasificado contra el motor. */
export const CATALOGO: EntradaCatalogo[] = FILAS_V19.map((f) => {
  const activador = POR_EXCEPCION.get(f.excepcion)?.activador ?? null;
  return { ...f, activador, mecanicas: mecanicasDe(f, activador), resultado: clasificar(f) };
});

const POR_ID = new Map(CATALOGO.map((c) => [c.id, c]));

export const entradaCatalogo = (id: string) => POR_ID.get(id);

/** Habilidad lista para el formulario (sin `texto`), o null si no es un efecto que el motor haga. */
export type HabilidadDeCatalogo = { nombre: string; activador: Activador; requisito: Requisito; efectos: Efecto[] };

/** Las categorías de la planilla en orden de aparición, más las dos mecánicas nuevas. */
export const CATEGORIAS_CATALOGO: string[] = [...new Set(CATALOGO.map((c) => c.categoria))];

/**
 * La plantilla de una entrada: sus efectos (X = 1) con su excepción como activador. Un aura va
 * «Siempre» aunque la planilla diga otra excepción (un aura no se activa: está mientras la carta siga).
 */
export function plantillaDeCatalogo(c: EntradaCatalogo): HabilidadDeCatalogo | null {
  const r = c.resultado;
  if (r.estado !== "existe" || !r.efectos.length) {
    return null;
  }
  const activador = r.activador ?? c.activador;
  if (!activador) {
    return null;
  }
  return {
    nombre: c.accion.replace(/\s*\(.*$/, "").slice(0, 40).trim(),
    activador,
    requisito: r.requisito ?? { tipo: "indie" },
    efectos: structuredClone(r.efectos),
  };
}

export type ResumenCatalogo = {
  total: number;
  existe: number;
  aproximadas: number;
  claves: number;
  reglas: number;
  roster: number;
  excepciones: number;
  excepcionesConSoporte: number;
  mecanicas: Record<Mecanica, number>;
};

export function resumenCatalogo(): ResumenCatalogo {
  const cuenta = (estado: ResultadoCatalogo["estado"]) => CATALOGO.filter((c) => c.resultado.estado === estado).length;
  return {
    total: CATALOGO.length,
    existe: cuenta("existe"),
    aproximadas: CATALOGO.filter((c) => (c.resultado.estado === "existe" || c.resultado.estado === "clave") && c.resultado.aproximada).length,
    claves: cuenta("clave"),
    reglas: cuenta("regla"),
    roster: cuenta("roster"),
    excepciones: EXCEPCIONES_V19.length,
    excepcionesConSoporte: EXCEPCIONES_V19.filter((x) => x.activador).length,
    mecanicas: {
      cadena: CATALOGO.filter((c) => c.mecanicas.includes("cadena")).length,
      reaccion: CATALOGO.filter((c) => c.mecanicas.includes("reaccion")).length,
    },
  };
}

/** Busca por id, acción, categoría o excepción, sin tildes ni mayúsculas. */
export function filtrarCatalogo(texto: string, mecanica?: Mecanica | "", categoria?: string): EntradaCatalogo[] {
  const norma = (t: string) => t.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
  const q = norma(texto.trim());
  return CATALOGO.filter(
    (c) =>
      (!categoria || c.categoria === categoria) &&
      (!mecanica || c.mecanicas.includes(mecanica)) &&
      (!q || norma(`${c.id} ${c.accion} ${c.categoria} ${c.excepcion} ${c.alcance}`).includes(q)),
  );
}
