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
 * Los datos crudos están en `catalogo-datos.ts`; aquí solo se CLASIFICAN contra el motor (qué efecto de
 * la lista del mantenedor hace cada fila, con X = 1). No se muestra aparte: mad pidió (2026-12-21) que lo
 * nuevo entrara en la MISMA lista de efectos del formulario, no en un glosario nuevo. Esto queda como la
 * tabla que los tests recorren para comprobar que cada fila tiene su efecto.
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
    activador: "al_finalizar_cadena",
    nueva: true,
    nota: "Cadena = la ventana de respuestas (Contra-efecto, o Clipped ante un ataque) hasta que se cierra.",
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
  "al_finalizar_cadena",
]);

export type ResultadoCatalogo =
  /** El motor ya lo hace: la plantilla son estos efectos (X = 1) con la excepción como activador. */
  | { estado: "existe"; efectos: Efecto[]; activador?: Activador; requisito?: Requisito; aproximada?: string; nuevo?: boolean }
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
/** Lo que no existía y se sumó a la lista de efectos del mantenedor (catálogo v19). */
const nuevo = (efectos: Efecto[], extra: { activador?: Activador; requisito?: Requisito; aproximada?: string } = {}): ResultadoCatalogo => ({
  estado: "existe",
  efectos,
  nuevo: true,
  ...extra,
});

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


/** Modificar Salud / Ataque / Defensa (por X turno, permanente o continuo), propio o rival. */
function stats(f: FilaCatalogo, a: Alcance | null): ResultadoCatalogo {
  const stat = /salud/i.test(f.accion) ? "salud" : /ataque/i.test(f.accion) ? "ataque" : "defensa";
  const modo = /continuo/i.test(f.accion) ? "continuo" : /permanente/i.test(f.accion) ? "permanente" : "turno";
  const alc = a ?? "propio_elegido";
  if (modo === "continuo") {
    if (esRival(alc)) {
      return nuevo([{ tipo: "aura_rival", stat, n: 1 }], {
        activador: "continua",
        aproximada: alc === "todos_rivales" ? undefined : "El aura resta a todos los VTubers rivales.",
      });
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
  const quien = yo ? "propio" : /ambos/i.test(f.alcance) ? "ambos" : "rival";
  const ajuste = (sentido: "sube" | "baja") =>
    nuevo([{ tipo: "ajustar_viewers", n: 1, quien, sentido, modoViewers: modo === "turno" ? "turno" : "permanente" }]);
  if (sube) {
    if (!yo) {
      return ajuste("sube");
    }
    if (modo === "turno") {
      return existe([{ tipo: "viewers", n: 1 }]);
    }
    return existe([{ tipo: "viewers_permanentes", n: 1 }], modo === "continuo" ? { aproximada: "Sube tu tope de Viewers para siempre." } : {});
  }
  if (yo) {
    return modo === "turno" ? existe([{ tipo: "pagar_viewers", n: 1 }], { aproximada: "Bajar tus Viewers es un coste: «Pagar Viewers»." }) : ajuste("baja");
  }
  if (quien === "ambos") {
    return ajuste("baja");
  }
  return modo === "turno" ? existe([{ tipo: "drenar", n: 1 }], { aproximada: "Drenar también te los da a ti." }) : ajuste("baja");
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
  [
    /^Bloquear activación\/invocación por coste/,
    (_f, a) =>
      nuevo([{ tipo: "bloquear_por_coste", n: 3, comparador: "menor_igual", lado: esRival(a) ? "rival" : "propio" }], {
        aproximada: "Bloquea a todas las cartas del jugador con ese Coste, no a una.",
      }),
  ],
  [/^Destruir \/ enviar a Hiatus por coste/, (_f, a) => nuevo([{ tipo: "destruir_por_coste", n: 3, comparador: "menor_igual", alcance: a ?? "rival_elegido" }])],
  [/^Enviar a Zona de Graduados por coste/, (_f, a) => nuevo([{ tipo: "desterrar_por_coste", n: 3, comparador: "menor_igual", alcance: a ?? "rival_elegido" }])],
  [
    /^Negar efecto en Cadena según coste/,
    () => nuevo([{ tipo: "negar_por_coste", n: 3, comparador: "menor_igual" }], { aproximada: "Se deja preparado: anula el próximo efecto rival con ese Coste." }),
  ],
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
  [/^Revivir portador/, () => nuevo([{ tipo: "revivir_portador" }], { activador: "al_hiatus" })],
  [/^Protección de cadena/, () => nuevo([{ tipo: "sin_negacion" }], { aproximada: "Protege todos tus efectos este turno, no solo el del Arma." })],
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
  [/^Devolver Arma a la mano/, (_f, a) => nuevo([{ tipo: "quitar_arma", alcance: a ?? "rival_elegido", destino: "mano" }])],
  [
    /^Devolver Escenario a la mano/,
    (_f, a) => nuevo([{ tipo: "devolver_escenario", lado: esRival(a) ? "rival" : "propio" }], { aproximada: "Cada jugador tiene un Escenario: vuelve ese." }),
  ],
  [/^Barajar carta de mano/, (_f, a) => nuevo([{ tipo: "barajar_mano", n: 1, lado: esRival(a) ? "rival" : "propio" }], { aproximada: "Las cartas van al azar." })],
  [/^Barajar carta del campo/, (_f, a) => existe([{ tipo: "devolver", alcance: a ?? "rival_elegido", destino: "barajar" }])],
  // --- buscar ---
  [
    /^Buscar en deck rival y enviar a Hiatus/,
    (f) =>
      /azar/i.test(f.alcance)
        ? existe([{ tipo: "moler", n: 1, lado: "rival" }], { aproximada: "La del tope del mazo rival (que está barajado)." })
        : nuevo([{ tipo: "buscar_y_enviar", n: 1, lado: "rival", zona: "hiatus" }]),
  ],
  [/^Buscar en deck rival y enviar a Zona de Graduados/, () => nuevo([{ tipo: "buscar_y_enviar", n: 1, lado: "rival", zona: "desterrar" }])],
  [
    /^Buscar en tu deck y añadir a tu mano/,
    (f) => (/azar/i.test(f.alcance) ? existe([{ tipo: "robar", n: 1 }], { aproximada: "Robar es tomar una al azar del mazo barajado." }) : existe([{ tipo: "buscar", tipoCarta: "vtuber" }])),
  ],
  [
    /^Buscar en tu deck y enviar a tu Hiatus/,
    (f) => (/azar/i.test(f.alcance) ? existe([{ tipo: "moler", n: 1, lado: "propio" }]) : nuevo([{ tipo: "buscar_y_enviar", n: 1, lado: "propio", zona: "hiatus" }])),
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
  [
    /^Redireccionar efecto/,
    (f) => {
      const origen = /Canje/.test(f.accion) ? "hechizo" : /VTuber \/ Arma/.test(f.accion) ? "campo" : "todos";
      const rival = /enemigo/i.test(f.accion);
      const alcance: Alcance = /azar/i.test(f.accion) ? (rival ? "rival_aleatorio" : "propio_aleatorio") : rival ? "rival_elegido" : "propio_elegido";
      return nuevo([{ tipo: "redirigir_efecto", alcance, origen }], { aproximada: "Se deja preparado: desvía el próximo efecto rival que toque a uno de tus VTubers." });
    },
  ],
  // --- excepciones ---
  [/^Disparador \/ Reacción/, () => ({ estado: "regla", nota: "Excepción (cuándo se dispara), no un efecto." })],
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
  [
    /^Deck de Facción \(Doble Facción/,
    () => ({ estado: "regla", nota: "Es el mazo de Facción: la VTuber insignia fija sus facciones (dos, si la insignia tiene dos)." }),
  ],
  [/^Efecto Facción/, () => ({ estado: "regla", nota: "Es el requisito Facción de la habilidad (≥1 aliado de su facción en mesa)." })],
  [/^Token Suscriptor/, () => existe([{ tipo: "token", n: 1 }], { aproximada: "El token es el Mod del chat 1/1/1." })],
  [/^Token Máximo Donador/, () => nuevo([{ tipo: "invocar_token", n: 1, token: "donador" }])],
  [/^Token Moderador/, () => nuevo([{ tipo: "invocar_token", n: 1, token: "moderador" }])],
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
  [/^Reflejo de daño/, () => nuevo([{ tipo: "reflejar_dano" }])],
  [/^Daño dividido/, () => nuevo([{ tipo: "danar_dividido", n: 2 }], { aproximada: "Reparte al azar." })],
  [/^Silencio global/, () => existe([{ tipo: "restringir", que: "habilidades" }], { aproximada: "Sin cadena: impide activar habilidades." })],
  [/^Provocar \/ Taunt/, () => existe([{ tipo: "otorgar_clave", clave: "guardia", duracion: "permanente", alcance: "propio" }])],
  [/^Desarmar/, () => nuevo([{ tipo: "quitar_arma", alcance: "rival_elegido", destino: "hiatus" }])],
  [/^Descarte dirigido/, () => existe([{ tipo: "mirar_mano" }, { tipo: "descartar_rival", n: 1 }], { aproximada: "El rival descarta al azar, no una elegida." })],
  [/^Moler mazo/, () => existe([{ tipo: "moler", n: 2, lado: "rival" }])],
  [/^Reembolso \/ Cashback/, () => nuevo([{ tipo: "reembolso", n: 1 }])],
  [/^Escudo de Burbuja/, () => nuevo([{ tipo: "escudo", alcance: "propio" }])],
  [/^Intercambio de control/, () => existe([{ tipo: "robar_control", n: 3 }], { aproximada: "Toma un VTuber; los Escenarios no cambian de dueño." })],
  [/^Sacrificio \/ Tributo con bono/, () => existe([{ tipo: "sacrificar" }, { tipo: "ataque", n: 1, alcance: "propio" }])],
  // --- mecánicas de stream ---
  [/^Hype Meter/, () => nuevo([{ tipo: "contador_hype", n: 1 }], { requisito: { tipo: "faccion" } })],
  [/^Modo Lento/, () => nuevo([{ tipo: "modo_lento", n: 1 }])],
  [/^Donación en Cadena/, () => existe([{ tipo: "curar_jugador", n: 1 }], { aproximada: "Cura otra vez al curar PV (una vez por turno)." })],
  [/^Superchat Explosivo/, () => existe([{ tipo: "pagar_viewers", n: 1 }, { tipo: "danar", n: 2, alcance: "rival_elegido" }])],
  [/^Raid Coordinado/, () => existe([{ tipo: "invocar", n: 3, origen: "mano" }], { aproximada: "Invoca uno, no varios." })],
  [/^Subathon/, () => nuevo([{ tipo: "extender_estados", n: 1 }], { aproximada: "Alarga Selladas y Parálisis rivales." })],
  [/^Chat Tóxico/, () => nuevo([{ tipo: "aura_rival", stat: "ataque", n: 1 }], { activador: "continua", requisito: { tipo: "faccion" } })],
  [
    /^Emote Exclusivo/,
    () =>
      existe([{ tipo: "robar", n: 1 }], {
        requisito: { tipo: "insignia" },
        aproximada: "Requisito «Insignia» (nuevo); el beneficio es a elegir: robo, Escudo o rebaja de Coste.",
      }),
  ],
  // --- zonas ---
  [/^Rescate desde Zona de Graduados/, () => existe([{ tipo: "rescatar_desterrada", n: 1, destino: "mano" }])],
  [/^Clonar efecto desde Hiatus/, () => nuevo([{ tipo: "repetir_canje", luego: "desterrar" }])],
  [/^Reciclaje de Arma/, () => nuevo([{ tipo: "recuperar_arma" }])],
  [/^Purga de Hiatus rival/, () => existe([{ tipo: "desterrar_hiatus", n: 2 }])],
  [/^Intercambio Hiatus <-> Mano/, () => existe([{ tipo: "reciclar", n: 1, destino: "mano" }], { aproximada: "Recupera del Hiatus sin dejar otra a cambio." })],
  [/^Sello de Zona/, () => nuevo([{ tipo: "sellar_hiatus", n: 1 }])],
  // --- combate ---
  [/^Doble Golpe/, () => existe([{ tipo: "otorgar_clave", clave: "ataque_multiple", duracion: "turno", alcance: "propio" }])],
  [/^Golpe Preventivo/, () => nuevo([{ tipo: "primer_golpe", alcance: "propio" }])],
  [
    /^Contraataque Letal/,
    () => existe([{ tipo: "danar", n: 2, alcance: "atacante" }], { activador: "al_ser_atacado", aproximada: "Golpea antes del choque, no tras sobrevivirlo." }),
  ],
  [/^Transferencia de Stats/, () => nuevo([{ tipo: "transferir_stats", alcance: "propio_elegido" }])],
  [/^Duplicar ATK temporal/, () => existe([{ tipo: "ataque_temporal", n: 2, alcance: "propio" }], { aproximada: "Suma X, no duplica." })],
  [/^Igualar Stats/, () => existe([{ tipo: "copiar", origen: "mesa" }], { aproximada: "Copia stats y habilidades del más caro de la mesa." })],
  [/^Daño perforante a Escenario/, () => nuevo([{ tipo: "destruir_escenario", lado: "rival" }], { aproximada: "Los Escenarios no tienen Salud: lo manda al Hiatus." })],
  // --- mazo y robo ---
  [/^Robo Condicional por Facción/, () => existe([{ tipo: "robar", n: 1 }], { requisito: { tipo: "faccion" } })],
  [/^Robo en el turno rival/, () => existe([{ tipo: "robar", n: 1 }])],
  [/^Límite de mano extendido/, () => nuevo([{ tipo: "ampliar_mano", n: 1 }], { activador: "continua" })],
  [/^Reclamo de descarte/, () => existe([{ tipo: "reciclar", n: 1, destino: "mano" }], { aproximada: "Recupera una del Hiatus, no la recién descartada." })],
  [/^Bloqueo de robo rival/, () => existe([{ tipo: "restringir", que: "robar" }])],
  // --- economía y cadena ---
  [/^Generador de Contadores/, () => nuevo([{ tipo: "contador_hype", n: 1 }])],
  [/^Conversión PV -> Viewers/, () => nuevo([{ tipo: "pv_a_viewers", n: 1 }])],
  [/^Bloqueo de Negación/, () => nuevo([{ tipo: "sin_negacion" }])],
  [/^Reinicio de OPT/, () => nuevo([{ tipo: "reiniciar_opt", alcance: "propio_elegido" }])],
  [/^Copia de Cadena/, () => nuevo([{ tipo: "repetir_canje", luego: "queda" }])],
  [
    /^Adivinar tope/,
    (f) =>
      nuevo([{ tipo: "adivinar_tope", lado: /Mazo rival \(tope\)\)$/.test(f.accion) ? "rival" : "propio", tipoCarta: "vtuber" }], {
        aproximada: /propio o rival/.test(f.accion) ? "Elige el mazo en «De qué mazo»." : "Elige el tipo en «Tipo de carta».",
      }),
  ],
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
