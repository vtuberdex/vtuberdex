// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/**
 * Habilidades del TCG creadas desde el mantenedor: catálogo de piezas y validación.
 *
 * El motor (`lib/tcg/motor.ts`) solo sabe ejecutar efectos ESTRUCTURADOS (`Efecto` en `lib/tcg/tipos.ts`),
 * así que una habilidad del mantenedor no es texto libre: es `{ nombre, activador, requisito, efectos[] }`
 * y el texto de la carta se genera a partir de eso. Este archivo es la ÚNICA lista de lo que se puede
 * elegir y la ÚNICA validación: la usan el formulario (cliente), las rutas de Next y el Express local.
 * Si el motor aprende un efecto nuevo, se añade aquí y en `tipos.ts` a la vez (`tcg-habilidades.test.ts`
 * comprueba que las plantillas de `cartas.ts` pasan esta validación).
 *
 * JS puro (solo importa otros módulos de `shared/`): lo importan `shared/`, `server/` y el navegador.
 */

import { validarEncuadre } from "./encuadre.mjs";
import { esDia } from "./tcg-dias.mjs";

/**
 * Cuándo se activa una habilidad. `grupo` sigue la hoja «Excepciones_Reglas» del catálogo v19 de mad
 * (Base / Nueva v15); «Siempre (continua)» es del motor y no está en la hoja. El mantenedor los
 * muestra agrupados.
 */
export const ACTIVADORES = [
  { id: "al_entrar", etiqueta: "Al entrar", grupo: "Base" },
  { id: "una_vez_por_turno", etiqueta: "Una vez por turno", grupo: "Base" },
  { id: "continua", etiqueta: "Siempre (continua)", grupo: "Del motor" },
  { id: "al_hiatus", etiqueta: "Al ir al Hiatus", grupo: "Base" },
  { id: "inicio_turno", etiqueta: "Al inicio de tu turno", grupo: "Base" },
  { id: "al_atacar", etiqueta: "Al atacar", grupo: "Base" },
  { id: "al_recibir_dano", etiqueta: "Al recibir daño", grupo: "Base" },
  // Glosario de mad (2026-12-19), «Reacción de combate»: antes del golpe, con el atacante a mano.
  { id: "al_ser_atacado", etiqueta: "Al ser atacado", grupo: "Base" },
  // Catálogo v19 de mad (2026-12-21): las excepciones que faltaban. Las reacciones (robar, descartar,
  // daño directo, curar PV, ganar Viewers, anular, equipar, Escenario, Token) se disparan tras
  // resolverse lo que pasó, una vez por turno por habilidad.
  { id: "al_final_turno", etiqueta: "Al final del turno", grupo: "Base" },
  { id: "al_robar", etiqueta: "Al robar carta", grupo: "Nuevas (v15)" },
  { id: "al_descartar", etiqueta: "Al descartar carta", grupo: "Nuevas (v15)" },
  { id: "al_recibir_dano_directo", etiqueta: "Al recibir daño directo (PV)", grupo: "Base" },
  { id: "al_curar_pv", etiqueta: "Al curar PV", grupo: "Nuevas (v15)" },
  { id: "al_ganar_viewers", etiqueta: "Al ganar Viewers", grupo: "Nuevas (v15)" },
  { id: "al_anular", etiqueta: "Al anular un efecto rival", grupo: "Nuevas (v15)" },
  { id: "al_equipar_arma", etiqueta: "Al equipar un Arma", grupo: "Nuevas (v15)" },
  { id: "al_activar_escenario", etiqueta: "Al activar un Escenario", grupo: "Nuevas (v15)" },
  { id: "al_invocar_token", etiqueta: "Al invocar un Token", grupo: "Nuevas (v15)" },
  { id: "al_graduar", etiqueta: "Al ser desterrado (Graduados)", grupo: "Base" },
  { id: "al_finalizar_cadena", etiqueta: "Al finalizar cadena (respuestas)", grupo: "Nuevas (v15)" },
];

/** Grupos del menú «Se activa», en orden. */
export const GRUPOS_DE_ACTIVADOR = ["Base", "Nuevas (v15)", "Del motor"];

/** Excepciones de reacción del catálogo v19 (ver `resolverReacciones` en el motor). */
export const ACTIVADORES_DE_REACCION = [
  "al_robar",
  "al_descartar",
  "al_recibir_dano_directo",
  "al_curar_pv",
  "al_ganar_viewers",
  "al_anular",
  "al_equipar_arma",
  "al_activar_escenario",
  "al_invocar_token",
  "al_finalizar_cadena",
];

/** A quién toca un efecto. */
export const ALCANCES = [
  { id: "propio", etiqueta: "Este VTuber" },
  { id: "otro_propio_aleatorio", etiqueta: "Otro VTuber propio al azar" },
  { id: "propio_aleatorio", etiqueta: "Un VTuber propio al azar" },
  { id: "todos_propios", etiqueta: "Todos tus VTubers" },
  { id: "otros_propios_faccion", etiqueta: "Tus otros VTubers de la facción" },
  { id: "rival_aleatorio", etiqueta: "Un VTuber rival al azar" },
  { id: "todos_rivales", etiqueta: "Todos los VTubers rivales" },
  { id: "rival_mas_fuerte", etiqueta: "El VTuber rival de más Ataque" },
  { id: "propio_elegido", etiqueta: "Un VTuber propio que elija el jugador" },
  { id: "rival_elegido", etiqueta: "Un VTuber rival que elija el jugador" },
  { id: "atacante", etiqueta: "El VTuber que lo ataca (en combate)" },
];

/**
 * El alcance `atacante` solo tiene a quién tocar en combate: en una habilidad «Al ser atacado» o
 * «Al recibir daño» (si el daño viene de un choque). En cualquier otro sitio no tocaría a nadie.
 */
export const ACTIVADORES_DE_COMBATE = ["al_ser_atacado", "al_recibir_dano"];
const MENSAJE_ATACANTE = "«El VTuber que lo ataca» solo sirve en habilidades «Al ser atacado» o «Al recibir daño».";

/** Alcances que preguntan al resolverse: un efecto continuo (aura, inmunidad) no puede usarlos. */
export const ALCANCES_ELEGIDOS = ["propio_elegido", "rival_elegido"];
const CONTINUOS = new Set(["aura_ataque", "aura_defensa", "aura_salud", "inmunidad", "aura_rival", "ampliar_mano", "bono_faccion"]);

/**
 * A quién se puede desviar un ataque rival (`redirigir_ataque`): a uno de tus VTubers (glosario H-55)
 * o a otro VTuber del lado del atacante (catálogo v19, RDR-0181/0182). Nunca al atacante.
 */
export const ALCANCES_DE_REDIRECCION = [
  "propio",
  "propio_elegido",
  "propio_aleatorio",
  "otro_propio_aleatorio",
  "rival_elegido",
  "rival_aleatorio",
];

/**
 * Opciones de los campos de lista que piden algunos efectos (además de `alcance`). El formulario
 * pinta un menú por cada campo de `campos` que esté aquí.
 */
export const OPCIONES_DE_CAMPO = {
  tipoCarta: {
    etiqueta: "Tipo de carta",
    opciones: [
      { id: "vtuber", etiqueta: "VTuber" },
      { id: "arma", etiqueta: "Arma" },
      { id: "escenario", etiqueta: "Escenario" },
      { id: "hechizo", etiqueta: "Canje" },
    ],
  },
  lado: {
    etiqueta: "De qué mazo",
    opciones: [
      { id: "rival", etiqueta: "Del rival" },
      { id: "propio", etiqueta: "El tuyo" },
    ],
  },
  destino: {
    etiqueta: "Adónde",
    opciones: [
      { id: "mano", etiqueta: "A la mano" },
      { id: "arriba", etiqueta: "Arriba del mazo" },
      { id: "fondo", etiqueta: "Al fondo del mazo" },
      { id: "barajar", etiqueta: "Barajada en el mazo" },
    ],
  },
  origen: {
    etiqueta: "Desde",
    opciones: [
      { id: "mano", etiqueta: "Tu mano" },
      { id: "mazo", etiqueta: "Tu mazo" },
      { id: "hiatus", etiqueta: "Tu Hiatus" },
    ],
  },
  origenCopia: {
    etiqueta: "Copiar de",
    opciones: [
      { id: "mesa", etiqueta: "La mesa" },
      { id: "hiatus", etiqueta: "Tu Hiatus" },
    ],
  },
  contra: {
    etiqueta: "Inmune a",
    opciones: [
      { id: "hechizo", etiqueta: "Canjes" },
      { id: "vtuber", etiqueta: "VTubers" },
      { id: "escenario", etiqueta: "Escenarios" },
      { id: "arma", etiqueta: "Armas" },
      { id: "faccion", etiqueta: "Una facción" },
    ],
  },
  clave: {
    etiqueta: "Palabra clave",
    opciones: [
      { id: "guardia", etiqueta: "Guardia (Provocación)" },
      { id: "arrollar", etiqueta: "Arrollar" },
      { id: "ataque_multiple", etiqueta: "Ataque doble" },
      { id: "shadowban", etiqueta: "Shadowban" },
      { id: "mod_shield", etiqueta: "Mod Shield" },
      { id: "callout", etiqueta: "Callout" },
      { id: "debut", etiqueta: "Debut (ataca el turno en que entra)" },
      { id: "robo_de_vida", etiqueta: "Robo de vida" },
    ],
  },
  duracion: {
    etiqueta: "Cuánto dura",
    opciones: [
      { id: "turno", etiqueta: "Este turno" },
      { id: "hasta_tu_turno", etiqueta: "Hasta tu próximo turno" },
      { id: "permanente", etiqueta: "Mientras siga en mesa" },
    ],
  },
  hasta: {
    etiqueta: "Cuánto dura",
    opciones: [
      { id: "turno", etiqueta: "Este turno" },
      { id: "hasta_tu_turno", etiqueta: "Hasta tu próximo turno" },
    ],
  },
  // --- catálogo v19 de mad (2026-12-21) ---
  comparador: {
    etiqueta: "Filtro de Coste",
    opciones: [
      { id: "menor_igual", etiqueta: "Coste ≤ N" },
      { id: "mayor_igual", etiqueta: "Coste ≥ N" },
      { id: "igual", etiqueta: "Coste = N" },
    ],
  },
  quien: {
    etiqueta: "A quién",
    opciones: [
      { id: "propio", etiqueta: "A ti" },
      { id: "rival", etiqueta: "Al rival" },
      { id: "ambos", etiqueta: "A los dos" },
    ],
  },
  sentido: {
    etiqueta: "Sube o baja",
    opciones: [
      { id: "sube", etiqueta: "Sube" },
      { id: "baja", etiqueta: "Baja" },
    ],
  },
  modoViewers: {
    etiqueta: "Cuánto dura",
    opciones: [
      { id: "turno", etiqueta: "Este turno" },
      { id: "permanente", etiqueta: "El tope, para siempre" },
    ],
  },
  stat: {
    etiqueta: "Stat",
    opciones: [
      { id: "ataque", etiqueta: "Ataque" },
      { id: "defensa", etiqueta: "Defensa" },
      { id: "salud", etiqueta: "Salud" },
    ],
  },
  token: {
    etiqueta: "Token",
    opciones: [
      { id: "suscriptor", etiqueta: "Suscriptor (1/1/1)" },
      { id: "donador", etiqueta: "Máximo Donador (2/2/2)" },
      { id: "moderador", etiqueta: "Moderador (3/3/3)" },
    ],
  },
  zona: {
    etiqueta: "Adónde",
    opciones: [
      { id: "hiatus", etiqueta: "Al Hiatus" },
      { id: "desterrar", etiqueta: "Desterrada (Graduados)" },
    ],
  },
  destinoArma: {
    etiqueta: "Adónde va el Arma",
    opciones: [
      { id: "mano", etiqueta: "A la mano de su dueño" },
      { id: "hiatus", etiqueta: "Al Hiatus" },
    ],
  },
  origenDesvio: {
    etiqueta: "Qué efecto desvía",
    opciones: [
      { id: "todos", etiqueta: "Cualquiera" },
      { id: "hechizo", etiqueta: "Un Canje" },
      { id: "campo", etiqueta: "Un VTuber, Arma o Escenario" },
    ],
  },
  luego: {
    etiqueta: "Después",
    opciones: [
      { id: "queda", etiqueta: "Queda en el Hiatus" },
      { id: "desterrar", etiqueta: "Se destierra" },
    ],
  },
  // Hoja «Decks_y_Escenarios» del catálogo v19: el bono del Escenario va a los stats que elijas.
  statsBono: {
    etiqueta: "Stats del bono",
    opciones: [
      { id: "todos", etiqueta: "Ataque + Defensa + Salud" },
      { id: "ataque", etiqueta: "Ataque" },
      { id: "defensa", etiqueta: "Defensa" },
      { id: "salud", etiqueta: "Salud" },
      { id: "ataque_defensa", etiqueta: "Ataque + Defensa" },
      { id: "ataque_salud", etiqueta: "Ataque + Salud" },
      { id: "defensa_salud", etiqueta: "Defensa + Salud" },
    ],
  },
  que: {
    etiqueta: "Qué impide",
    opciones: [
      { id: "atacar", etiqueta: "Atacar" },
      { id: "habilidades", etiqueta: "Activar habilidades" },
      { id: "invocar", etiqueta: "Invocar VTubers" },
      { id: "robar", etiqueta: "Robar cartas" },
    ],
  },
};

/**
 * Efectos que el motor ejecuta. `campos` dice qué pide el formulario:
 * `n` (número 1-9), `alcance`, `maxAtaque` (1-9), `faccion` (opcional) y los menús de
 * `OPCIONES_DE_CAMPO` (`origenCopia` se guarda como `origen`). `grupo` ordena el menú.
 */
export const TIPOS_DE_EFECTO = [
  { id: "robar", etiqueta: "Robar cartas", campos: ["n"] },
  { id: "danar_jugador", etiqueta: "Quitar PV al rival", campos: ["n"] },
  { id: "curar_jugador", etiqueta: "Recuperar PV", campos: ["n"] },
  { id: "danar", etiqueta: "Hacer daño a VTuber", campos: ["n", "alcance"] },
  { id: "ataque_temporal", etiqueta: "+Ataque este turno", campos: ["n", "alcance"] },
  { id: "ataque", etiqueta: "+Ataque permanente", campos: ["n", "alcance"] },
  { id: "defensa", etiqueta: "+Defensa", campos: ["n", "alcance"] },
  { id: "salud", etiqueta: "+Salud", campos: ["n", "alcance"] },
  { id: "viewers", etiqueta: "+Viewers este turno", campos: ["n"] },
  { id: "destruir", etiqueta: "Enviar al Hiatus (Ataque ≤ N)", campos: ["maxAtaque", "alcance"] },
  { id: "recuperar_del_hiatus", etiqueta: "Recuperar VTuber del Hiatus", campos: ["faccion"] },
  // Con facción (opcional), el aura solo toca a esa facción: un Escenario de facción (Ritcher, 2026-12-20).
  { id: "aura_ataque", etiqueta: "Aura de +Ataque (continua)", campos: ["n", "alcance", "faccion"] },
  { id: "aura_defensa", etiqueta: "Aura de +Defensa (continua)", campos: ["n", "alcance", "faccion"] },
  { id: "aura_salud", etiqueta: "Aura de +Salud (continua)", campos: ["n", "alcance", "faccion"] },
  // Catálogo ampliado (mad, 2026-12-16).
  { id: "descartar", etiqueta: "Descartar de tu mano", campos: ["n"], grupo: "Mano y mazo" },
  { id: "descartar_rival", etiqueta: "El rival descarta al azar", campos: ["n"], grupo: "Mano y mazo" },
  { id: "buscar", etiqueta: "Buscar en tu mazo (tutor)", campos: ["tipoCarta", "faccion"], grupo: "Mano y mazo" },
  { id: "mirar_tope", etiqueta: "Mirar y ordenar el tope (scry)", campos: ["n", "lado"], grupo: "Mano y mazo" },
  { id: "reordenar_tope", etiqueta: "Reordenar tope", campos: ["n", "lado"], grupo: "Mano y mazo" },
  { id: "filtrar", etiqueta: "Robar y descartar (filtrar)", campos: ["n"], grupo: "Mano y mazo" },
  { id: "moler", etiqueta: "Moler (mazo → Hiatus)", campos: ["n", "lado"], grupo: "Mano y mazo" },
  { id: "reciclar", etiqueta: "Reciclar / rescatar del Hiatus", campos: ["n", "destino"], grupo: "Mano y mazo" },
  { id: "mirar_mano", etiqueta: "Mirar la mano rival", campos: [], grupo: "Mano y mazo" },
  { id: "invocar", etiqueta: "Invocar VTuber (Coste ≤ N)", campos: ["n", "origen"], grupo: "Mesa y zonas" },
  { id: "token", etiqueta: "Crear tokens Mod del chat", campos: ["n"], grupo: "Mesa y zonas" },
  { id: "enviar_al_hiatus", etiqueta: "Destruir (al Hiatus)", campos: ["alcance"], grupo: "Mesa y zonas" },
  { id: "devolver", etiqueta: "Devolver a mano o mazo", campos: ["alcance", "destino"], grupo: "Mesa y zonas" },
  { id: "girar", etiqueta: "Girar (agotar)", campos: ["alcance"], grupo: "Mesa y zonas" },
  { id: "preparar", etiqueta: "Preparar (vuelve a atacar)", campos: ["alcance"], grupo: "Mesa y zonas" },
  { id: "tomar_prestado", etiqueta: "Tomar prestado (Coste ≤ N)", campos: ["n"], grupo: "Mesa y zonas" },
  { id: "robar_control", etiqueta: "Robar control (Coste ≤ N)", campos: ["n"], grupo: "Mesa y zonas" },
  { id: "desterrar", etiqueta: "Desterrar de la mesa", campos: ["alcance"], grupo: "Mesa y zonas" },
  { id: "desterrar_hiatus", etiqueta: "Desterrar del Hiatus rival", campos: ["n"], grupo: "Mesa y zonas" },
  { id: "transformar", etiqueta: "Transformar / evolucionar", campos: ["n", "origen"], grupo: "Mesa y zonas" },
  { id: "tope_rival_boca_abajo", etiqueta: "Tope del mazo rival boca abajo en tu mesa", campos: [], grupo: "Mesa y zonas" },
  { id: "bajar_ataque", etiqueta: "−Ataque (a 0: al Hiatus)", campos: ["n", "alcance"], grupo: "Stats y daño" },
  { id: "bajar_ataque_faccion", etiqueta: "−Ataque por aliados de facción (a 0: al Hiatus)", campos: ["alcance"], grupo: "Stats y daño" },
  { id: "bajar_defensa", etiqueta: "−Defensa", campos: ["n", "alcance"], grupo: "Stats y daño" },
  { id: "curar", etiqueta: "Curar Salud de VTuber", campos: ["n", "alcance"], grupo: "Stats y daño" },
  { id: "inmunidad", etiqueta: "Inmunidad (continua)", campos: ["contra", "faccion", "alcance"], grupo: "Stats y daño" },
  { id: "viewers_permanentes", etiqueta: "+Viewers para siempre (ramp)", campos: ["n"], grupo: "Viewers" },
  { id: "descuento", etiqueta: "Próxima carta cuesta menos", campos: ["n"], grupo: "Viewers" },
  { id: "impuesto", etiqueta: "Impuesto al rival", campos: ["n"], grupo: "Viewers" },
  { id: "drenar", etiqueta: "Drenar Viewers", campos: ["n"], grupo: "Viewers" },
  { id: "anular", etiqueta: "Anular próximo efecto rival", campos: [], grupo: "Control y turno" },
  { id: "restringir", etiqueta: "Restringir al rival", campos: ["que"], grupo: "Control y turno" },
  { id: "sellar", etiqueta: "Carta sellada (turnos)", campos: ["n", "alcance"], grupo: "Control y turno" },
  { id: "paralizar", etiqueta: "Parálisis (turnos)", campos: ["n", "alcance"], grupo: "Control y turno" },
  { id: "cegar", etiqueta: "Ceguera (turnos)", campos: ["n"], grupo: "Control y turno" },
  { id: "sacrificar", etiqueta: "Sacrificio (coste)", campos: [], grupo: "Control y turno" },
  // Coste en Viewers (matriz de Ritcher, 2026-12-17: «Transformar = pagar Viewers para subir stats»).
  { id: "pagar_viewers", etiqueta: "Pagar Viewers (coste)", campos: ["n"], grupo: "Viewers" },
  { id: "copiar", etiqueta: "Copiar VTuber", campos: ["origenCopia"], grupo: "Control y turno" },
  // Matriz de Ritcher, fase 1 (2026-12-19): Provocación/Guardia, ataque doble y Arrollar que da una habilidad.
  { id: "otorgar_clave", etiqueta: "Dar palabra clave", campos: ["clave", "duracion", "alcance"], grupo: "Control y turno" },
  { id: "defensa_temporal", etiqueta: "+Defensa por un tiempo", campos: ["n", "hasta", "alcance"], grupo: "Stats y daño" },
  // Glosario de mad (2026-12-19): «Mirar mano y tomar control» y «Rescate desde el Destierro».
  { id: "invocar_de_mano_rival", etiqueta: "Tomar VTuber de la mano rival (Coste ≤ N)", campos: ["n"], grupo: "Mesa y zonas" },
  // Ritcher (2026-12-22): «robar cartas al oponente». Ve su mano y se lleva N a la propia.
  { id: "robar_mano_rival", etiqueta: "Robar cartas de la mano rival", campos: ["n"], grupo: "Mano y mazo" },
  { id: "rescatar_desterrada", etiqueta: "Rescatar cartas desterradas", campos: ["n", "destino"], grupo: "Mesa y zonas" },
  // Glosario H-55 «Redirección»: el ataque rival en curso cambia de blanco a uno de tus VTubers.
  { id: "redirigir_ataque", etiqueta: "Desviar el ataque rival", campos: ["alcance"], grupo: "Control y turno" },
  // Catálogo v19 de mad (2026-12-21): los efectos que faltaban, en los grupos de siempre y en dos
  // nuevos («Control por Coste» y «Cadena y reacción», las mecánicas que pidió sumar).
  { id: "bloquear_por_coste", etiqueta: "Bloquear cartas por Coste", campos: ["n", "comparador", "lado"], grupo: "Control por Coste" },
  { id: "destruir_por_coste", etiqueta: "Destruir por Coste (al Hiatus)", campos: ["n", "comparador", "alcance"], grupo: "Control por Coste" },
  { id: "desterrar_por_coste", etiqueta: "Desterrar por Coste (Graduados)", campos: ["n", "comparador", "alcance"], grupo: "Control por Coste" },
  { id: "negar_por_coste", etiqueta: "Negar efecto rival por Coste", campos: ["n", "comparador"], grupo: "Control por Coste" },
  { id: "aura_rival", etiqueta: "Aura de −stat a los rivales (continua)", campos: ["stat", "n"], grupo: "Stats y daño" },
  { id: "danar_dividido", etiqueta: "Daño dividido entre rivales", campos: ["n"], grupo: "Stats y daño" },
  { id: "escudo", etiqueta: "Escudo de un golpe", campos: ["alcance"], grupo: "Stats y daño" },
  { id: "primer_golpe", etiqueta: "Golpe preventivo (este turno)", campos: ["alcance"], grupo: "Stats y daño" },
  { id: "transferir_stats", etiqueta: "Pasar sus mejoras al salir (Baton Pass)", campos: ["alcance"], grupo: "Stats y daño" },
  { id: "contador_hype", etiqueta: "Contadores de Hype (+1 Ataque c/u)", campos: ["n"], grupo: "Stats y daño" },
  { id: "ajustar_viewers", etiqueta: "Subir o bajar Viewers (tú, rival o ambos)", campos: ["n", "quien", "sentido", "modoViewers"], grupo: "Viewers" },
  { id: "reembolso", etiqueta: "Reembolso de Viewers gastados", campos: ["n"], grupo: "Viewers" },
  { id: "pv_a_viewers", etiqueta: "Pagar PV por Viewers", campos: ["n"], grupo: "Viewers" },
  { id: "quitar_arma", etiqueta: "Quitar el Arma (a la mano o al Hiatus)", campos: ["alcance", "destinoArma"], grupo: "Mesa y zonas" },
  { id: "devolver_escenario", etiqueta: "Devolver el Escenario a la mano", campos: ["lado"], grupo: "Mesa y zonas" },
  { id: "destruir_escenario", etiqueta: "Mandar el Escenario al Hiatus", campos: ["lado"], grupo: "Mesa y zonas" },
  { id: "invocar_token", etiqueta: "Invocar tokens (Suscriptor, Donador, Moderador)", campos: ["n", "token"], grupo: "Mesa y zonas" },
  { id: "revivir_portador", etiqueta: "Revivir al portador (Arma al Hiatus)", campos: [], grupo: "Mesa y zonas" },
  { id: "recuperar_arma", etiqueta: "Recuperar un Arma del Hiatus", campos: [], grupo: "Mesa y zonas" },
  { id: "sellar_hiatus", etiqueta: "Sellar el Hiatus rival (turnos)", campos: ["n"], grupo: "Mesa y zonas" },
  { id: "barajar_mano", etiqueta: "Barajar cartas de la mano en el mazo", campos: ["n", "lado"], grupo: "Mano y mazo" },
  { id: "buscar_y_enviar", etiqueta: "Buscar en un mazo y enviar al Hiatus o desterrar", campos: ["n", "lado", "zona"], grupo: "Mano y mazo" },
  { id: "adivinar_tope", etiqueta: "Adivinar el tipo del tope y tomarla", campos: ["lado", "tipoCarta"], grupo: "Mano y mazo" },
  { id: "ampliar_mano", etiqueta: "Tope de mano +N (continua)", campos: ["n"], grupo: "Mano y mazo" },
  { id: "modo_lento", etiqueta: "Modo lento (el rival juega N cartas)", campos: ["n"], grupo: "Control y turno" },
  { id: "extender_estados", etiqueta: "Alargar Sellada y Parálisis rivales", campos: ["n"], grupo: "Control y turno" },
  { id: "reiniciar_opt", etiqueta: "Reiniciar «Una vez por turno»", campos: ["alcance"], grupo: "Control y turno" },
  { id: "redirigir_efecto", etiqueta: "Desviar el próximo efecto rival", campos: ["alcance", "origenDesvio"], grupo: "Cadena y reacción" },
  { id: "sin_negacion", etiqueta: "Bloqueo de negación (este turno)", campos: [], grupo: "Cadena y reacción" },
  { id: "repetir_canje", etiqueta: "Repetir el último Canje del Hiatus (Echo)", campos: ["luego"], grupo: "Cadena y reacción" },
  // Hoja «Decks_y_Escenarios» del catálogo v19: el Escenario da ATK, DEF y/o Salud solo a los VTubers
  // de la facción asignada en la habilidad (uno, dos o los tres stats).
  { id: "bono_faccion", etiqueta: "Bono de Escenario por Facción (continuo)", campos: ["n", "statsBono", "faccion"], grupo: "Escenarios por Facción" },
  { id: "reflejar_dano", etiqueta: "Reflejar el daño directo recibido", campos: [], grupo: "Cadena y reacción" },
];

/**
 * Menús que se guardan con otra clave en el efecto: Copiar y el desvío usan `origen`, quitar el Arma
 * usa `destino` (con opciones propias de cada uno).
 */
export const CLAVE_DE_CAMPO = { origenCopia: "origen", origenDesvio: "origen", destinoArma: "destino", statsBono: "stats" };
export const claveDeCampo = (campo) => CLAVE_DE_CAMPO[campo] ?? campo;

/** Efectos continuos: los únicos que van en una habilidad «Siempre» (y solo ahí). */
export const EFECTOS_CONTINUOS = new Set(["aura_ataque", "aura_defensa", "aura_salud", "inmunidad", "aura_rival", "ampliar_mano", "bono_faccion"]);

/** Palabras clave que se pueden asignar a un VTuber; `numero` = llevan valor (Raid 2). */
export const CLAVES_ASIGNABLES = [
  { id: "debut", etiqueta: "Debut", numero: false },
  { id: "shadowban", etiqueta: "Shadowban", numero: false },
  { id: "mod_shield", etiqueta: "Mod Shield", numero: false },
  { id: "callout", etiqueta: "Callout", numero: false },
  { id: "hype_train", etiqueta: "Hype Train", numero: false },
  { id: "raid", etiqueta: "Raid", numero: true },
  { id: "vod", etiqueta: "VOD", numero: false },
  { id: "clipped", etiqueta: "Clipped", numero: false },
  { id: "donacion", etiqueta: "Donación", numero: true },
  { id: "resub", etiqueta: "Resub", numero: true },
  { id: "guardia", etiqueta: "Guardia (Provocación)", numero: false },
  { id: "arrollar", etiqueta: "Arrollar", numero: false },
  { id: "ataque_multiple", etiqueta: "Ataque múltiple", numero: true },
  { id: "robo_de_vida", etiqueta: "Robo de vida", numero: false },
  { id: "contra_efecto", etiqueta: "Contra-efecto (desde la mano anula)", numero: false },
];

/** Palabras clave que hacen algo por sí solas al jugar la carta (Donación cura, Resub recupera cartas). */
export const CLAVES_QUE_RESUELVEN_SOLAS = new Set(["donacion", "resub"]);

export const MAX_EFECTOS = 3;
/**
 * Efectos que son un coste: van primero y no cuentan para `MAX_EFECTOS`, para que «paga 2 Viewers:
 * +2 Ataque, +2 Defensa y roba 1» siga cabiendo en una habilidad.
 */
export const EFECTOS_DE_COSTE = new Set(["sacrificar", "pagar_viewers"]);
export const MAX_HABILIDADES_POR_CARTA = 3;
export const MAX_NOMBRE = 40;
/**
 * Texto del efecto escrito a mano (opcional). Lo pidió Ritcher Code (2026-12-16: «no me deja
 * escribir en las habilidades»): el EFECTO sigue armándose con menús (el motor lo ejecuta), pero lo
 * que se lee en la carta se puede redactar. Mismo tope que `MAX_TEXTO_PROPIO` de `lib/tcg/cartas.ts`.
 */
export const MAX_TEXTO_PROPIO = 160;

const ids = (lista) => new Set(lista.map((x) => x.id));
const ACTIVADOR_IDS = ids(ACTIVADORES);
const ALCANCE_IDS = ids(ALCANCES);
const EFECTO_POR_ID = new Map(TIPOS_DE_EFECTO.map((t) => [t.id, t]));
const CLAVE_POR_ID = new Map(CLAVES_ASIGNABLES.map((c) => [c.id, c]));
const SLUG = /^[a-z0-9][a-z0-9-]{0,59}$/;

/** Campos que un efecto guardado antes puede no traer (se leen con este valor). */
const VALOR_POR_DEFECTO = { mirar_tope: { lado: "propio" }, reordenar_tope: { lado: "propio" } };

const entero = (v, min, max) => Number.isInteger(v) && v >= min && v <= max;

/** Un efecto limpio (solo los campos de su tipo) o el motivo por el que no vale. */
function validarEfecto(crudo, i) {
  const ruta = `efectos.${i}`;
  if (!crudo || typeof crudo !== "object") {
    return { error: { ruta, mensaje: "El efecto está vacío." } };
  }
  const tipo = EFECTO_POR_ID.get(crudo.tipo);
  if (!tipo) {
    return { error: { ruta: `${ruta}.tipo`, mensaje: "Elige un tipo de efecto." } };
  }
  const limpio = { tipo: tipo.id };
  for (const campo of tipo.campos) {
    const v = crudo[campo];
    if (campo === "n" || campo === "maxAtaque") {
      if (!entero(v, 1, 9)) {
        return { error: { ruta: `${ruta}.${campo}`, mensaje: "El número va de 1 a 9." } };
      }
      limpio[campo] = v;
    } else if (campo === "alcance") {
      if (!ALCANCE_IDS.has(v)) {
        return { error: { ruta: `${ruta}.alcance`, mensaje: "Elige a quién afecta." } };
      }
      if (CONTINUOS.has(tipo.id) && ALCANCES_ELEGIDOS.includes(v)) {
        return { error: { ruta: `${ruta}.alcance`, mensaje: "Un efecto continuo no puede pedir que el jugador elija." } };
      }
      if ((tipo.id === "redirigir_ataque" || tipo.id === "redirigir_efecto") && !ALCANCES_DE_REDIRECCION.includes(v)) {
        return { error: { ruta: `${ruta}.alcance`, mensaje: "El ataque se desvía a un VTuber (tuyo o del rival), de a uno." } };
      }
      limpio.alcance = v;
    } else if (campo === "faccion" && v !== undefined && v !== null && v !== "") {
      if (typeof v !== "string" || !SLUG.test(v)) {
        return { error: { ruta: `${ruta}.faccion`, mensaje: "Facción no válida." } };
      }
      limpio.faccion = v;
    } else if (OPCIONES_DE_CAMPO[campo]) {
      // `origenCopia` es el menú de Copiar, pero se guarda como `origen` (lo que lee el motor).
      const clave = claveDeCampo(campo);
      // Mirar/Reordenar tope se guardaban sin `lado` (siempre el mazo propio): sin él, el propio.
      const valor = crudo[clave] ?? VALOR_POR_DEFECTO[tipo.id]?.[clave];
      if (!OPCIONES_DE_CAMPO[campo].opciones.some((o) => o.id === valor)) {
        return { error: { ruta: `${ruta}.${clave}`, mensaje: `Elige: ${OPCIONES_DE_CAMPO[campo].etiqueta.toLowerCase()}.` } };
      }
      limpio[clave] = valor;
    }
  }
  if (limpio.tipo === "bono_faccion" && !limpio.faccion) {
    return { error: { ruta: `${ruta}.faccion`, mensaje: "Elige la facción que recibe el bono." } };
  }
  if (limpio.tipo === "inmunidad" && limpio.contra === "faccion" && !limpio.faccion) {
    return { error: { ruta: `${ruta}.faccion`, mensaje: "Elige de qué facción protege." } };
  }
  return { efecto: limpio };
}

/**
 * Valida una habilidad que llega del formulario. Devuelve la habilidad LIMPIA (sin campos de más,
 * lista para guardarse como JSON y para el motor) o la lista de errores con la ruta del campo.
 * @returns {{ ok: true, habilidad: { nombre: string, activador: string, requisito: object, efectos: object[], textoPropio?: string } } | { ok: false, errores: { ruta: string, mensaje: string }[] }}
 */
export function validarHabilidad(crudo) {
  const errores = [];
  const h = crudo && typeof crudo === "object" ? crudo : {};
  const nombre = typeof h.nombre === "string" ? h.nombre.trim().replace(/\s+/g, " ") : "";
  if (!nombre || nombre.length > MAX_NOMBRE) {
    errores.push({ ruta: "nombre", mensaje: `El nombre va de 1 a ${MAX_NOMBRE} caracteres.` });
  }
  if (!ACTIVADOR_IDS.has(h.activador)) {
    errores.push({ ruta: "activador", mensaje: "Elige cuándo se activa." });
  }
  let requisito = { tipo: "indie" };
  const r = h.requisito;
  if (r?.tipo === "faccion") {
    // Facción = se activa con otro VTuber propio que comparta alguna facción con el dueño (mad,
    // 2026-12-16). Ya no hay facción fija ni 1+/2+/3+: los campos viejos se aceptan y se descartan.
    requisito = { tipo: "faccion" };
  } else if (r?.tipo === "insignia") {
    // Insignia (catálogo v19, «Sinergia Insignia»): se activa si la VTuber insignia del mazo de
    // Facción de su dueño está en su mesa.
    requisito = { tipo: "insignia" };
  } else if (r?.tipo !== "indie") {
    errores.push({ ruta: "requisito", mensaje: "Elige Indie, Facción o Insignia." });
  }
  const efectos = [];
  // Un coste al principio no cuenta para el máximo (ver `EFECTOS_DE_COSTE`).
  const conCoste = Array.isArray(h.efectos) && EFECTOS_DE_COSTE.has(h.efectos[0]?.tipo) ? 1 : 0;
  if (!Array.isArray(h.efectos) || h.efectos.length === 0 || h.efectos.length > MAX_EFECTOS + conCoste) {
    errores.push({ ruta: "efectos", mensaje: `Entre 1 y ${MAX_EFECTOS} efectos (más un coste al principio).` });
  } else {
    h.efectos.forEach((e, i) => {
      const res = validarEfecto(e, i);
      if (res.error) {
        errores.push(res.error);
      } else {
        efectos.push(res.efecto);
      }
    });
  }
  // Las auras solo tienen sentido en habilidades continuas, y una continua solo hace auras: el motor
  // no ejecuta efectos de una sola vez en una habilidad continua.
  if (ACTIVADOR_IDS.has(h.activador) && efectos.length === h.efectos?.length) {
    const auras = efectos.filter((e) => EFECTOS_CONTINUOS.has(e.tipo)).length;
    if (h.activador === "continua" && auras !== efectos.length) {
      errores.push({ ruta: "efectos", mensaje: "Una habilidad «Siempre» solo puede tener efectos continuos (aura o inmunidad)." });
    } else if (h.activador !== "continua" && auras > 0) {
      errores.push({ ruta: "efectos", mensaje: "El aura y la inmunidad solo van en habilidades «Siempre»." });
    }
    if (!ACTIVADORES_DE_COMBATE.includes(h.activador)) {
      const iAtacante = efectos.findIndex((e) => e.alcance === "atacante");
      if (iAtacante >= 0) {
        errores.push({ ruta: `efectos.${iAtacante}.alcance`, mensaje: MENSAJE_ATACANTE });
      }
    }
    // Sacrificio es un coste: va primero, para que sin víctima no se resuelva nada más.
    const iSac = efectos.findIndex((e) => e.tipo === "sacrificar");
    if (iSac > 0) {
      errores.push({ ruta: `efectos.${iSac}`, mensaje: "El Sacrificio es un coste: ponlo como primer efecto." });
    }
    // Pagar Viewers también es un coste: primero, para que sin Viewers no se resuelva nada más.
    const iPago = efectos.findIndex((e) => e.tipo === "pagar_viewers");
    if (iPago > 0) {
      errores.push({ ruta: `efectos.${iPago}`, mensaje: "Pagar Viewers es un coste: ponlo como primer efecto." });
    }
  }
  const textoPropio = typeof h.textoPropio === "string" ? h.textoPropio.trim().replace(/\s+/g, " ") : "";
  if (textoPropio.length > MAX_TEXTO_PROPIO) {
    errores.push({ ruta: "textoPropio", mensaje: `El texto de la carta va hasta ${MAX_TEXTO_PROPIO} caracteres.` });
  }
  if (errores.length) {
    return { ok: false, errores };
  }
  const habilidad = { nombre, activador: h.activador, requisito, efectos };
  if (textoPropio) {
    habilidad.textoPropio = textoPropio;
  }
  return { ok: true, habilidad };
}

/** Palabras clave `[{ id, n? }]` limpias, sin repetir y con su número donde lo piden (hasta 3). */
function validarClaves(crudas, errores) {
  if (!Array.isArray(crudas) || crudas.length > 3) {
    errores.push({ ruta: "claves", mensaje: "Hasta 3 palabras clave." });
    return null;
  }
  const claves = [];
  crudas.forEach((c, i) => {
    const info = CLAVE_POR_ID.get(c?.id);
    if (!info) {
      errores.push({ ruta: `claves.${i}.id`, mensaje: "Palabra clave desconocida." });
    } else if (claves.some((x) => x.id === info.id)) {
      errores.push({ ruta: `claves.${i}.id`, mensaje: "Palabra clave repetida." });
    } else if (info.numero && !entero(c.n, 1, 9)) {
      errores.push({ ruta: `claves.${i}.n`, mensaje: `${info.etiqueta} necesita un número de 1 a 9.` });
    } else {
      claves.push(info.numero ? { id: info.id, n: c.n } : { id: info.id });
    }
  });
  return claves;
}

/** Ids de habilidades del catálogo (en orden, sin repetir, hasta `MAX_HABILIDADES_POR_CARTA`). */
function validarIdsDeHabilidad(crudos, errores) {
  if (
    !Array.isArray(crudos) ||
    crudos.length > MAX_HABILIDADES_POR_CARTA ||
    !crudos.every((id) => entero(id, 1, Number.MAX_SAFE_INTEGER)) ||
    new Set(crudos).size !== crudos.length
  ) {
    errores.push({ ruta: "habilidades", mensaje: `Hasta ${MAX_HABILIDADES_POR_CARTA} habilidades distintas.` });
    return null;
  }
  return [...crudos];
}

/**
 * Coste y stats que se pueden fijar a mano (mad, 2026-12-16: «poder modificar los stats y coste»).
 * Un dígito, como se imprimen. En un Arma son el bonus y pueden ser 0; la Salud de un VTuber nunca
 * baja de 1 (con 0 entraría muerto): eso lo asegura `cartaDeFicha`.
 */
export const LIMITES_DE_STATS = {
  coste: { min: 0, max: 9, etiqueta: "Coste" },
  salud: { min: 0, max: 9, etiqueta: "Salud" },
  ataque: { min: 0, max: 9, etiqueta: "Ataque" },
  defensa: { min: 0, max: 9, etiqueta: "Defensa" },
};
const CAMPOS_DE_STATS = Object.keys(LIMITES_DE_STATS);

/**
 * Stats fijados a mano sobre los de la carta: `{ coste?, salud?, ataque?, defensa? }`. Solo los campos
 * presentes mandan; los demás siguen saliendo como siempre. Un objeto sin campos = `null` (sin ajuste).
 */
function validarStats(crudo, errores) {
  if (crudo === null || crudo === undefined) {
    return null;
  }
  if (typeof crudo !== "object" || Array.isArray(crudo)) {
    errores.push({ ruta: "stats", mensaje: "Stats no válidos." });
    return null;
  }
  const stats = {};
  for (const campo of CAMPOS_DE_STATS) {
    const v = crudo[campo];
    if (v === undefined || v === null || v === "") {
      continue;
    }
    const { min, max, etiqueta } = LIMITES_DE_STATS[campo];
    if (!entero(v, min, max)) {
      errores.push({ ruta: `stats.${campo}`, mensaje: `${etiqueta} va de ${min} a ${max}.` });
      continue;
    }
    stats[campo] = v;
  }
  return Object.keys(stats).length ? stats : null;
}

/**
 * Valida lo que se asigna a una carta (de VTuber o de apoyo):
 *  - `habilidades`: ids (en orden) o `null` = usar la habilidad generada automáticamente.
 *  - `claves`: `[{ id, n? }]` o `null` = usar la palabra clave generada. `[]` = sin palabras clave.
 *  - `stats`: `{ coste?, salud?, ataque?, defensa? }` o `null` = los generados (ver `validarStats`).
 *  - `rareza`: `normal`, `rara`, `epica` o `legendaria` fijada a mano (mad, 2026-12-23: «convertir una
 *    carta de vtuber en común, rara, épica y legendaria»), o `null` = la que sale del Coste.
 * @returns {{ ok: true, asignacion: { habilidades: number[] | null, claves: { id: string, n?: number }[] | null, stats: Record<string, number> | null, rareza: string | null } } | { ok: false, errores: { ruta: string, mensaje: string }[] }}
 */
export function validarAsignacion(crudo) {
  const errores = [];
  const a = crudo && typeof crudo === "object" ? crudo : {};
  const habilidades =
    a.habilidades === null || a.habilidades === undefined ? null : validarIdsDeHabilidad(a.habilidades, errores);
  const claves = a.claves === null || a.claves === undefined ? null : validarClaves(a.claves, errores);
  const stats = validarStats(a.stats, errores);
  const rareza = a.rareza === null || a.rareza === undefined || a.rareza === "" ? null : a.rareza;
  if (rareza !== null && !RAREZA_IDS.has(rareza)) {
    errores.push({ ruta: "rareza", mensaje: "Rareza no válida." });
  }
  if (errores.length) {
    return { ok: false, errores };
  }
  return { ok: true, asignacion: { habilidades, claves, stats, rareza } };
}

/** Rarezas de carta (la de un VTuber sale de su Coste; la de un Arma creada se elige). */
export const RAREZAS = [
  { id: "normal", etiqueta: "Común" },
  { id: "rara", etiqueta: "Rara" },
  { id: "epica", etiqueta: "Épica" },
  { id: "legendaria", etiqueta: "Legendaria" },
];
const RAREZA_IDS = ids(RAREZAS);
export const MAX_NOMBRE_ARMA = 40;
export const MAX_NOMBRE_PORTADOR = 80;

/**
 * Valida un Arma (Accesorio) creada en el mantenedor. Lo que hace en la partida:
 *  - `salud`/`ataque`/`defensa`: el bonus al equiparla (0-9 cada uno).
 *  - `efectos`: se resuelven UNA vez al equiparla («Este VTuber» = quien la porta). Sin continuos.
 *  - `habilidades`: ids del catálogo; las porta quien la lleve (al atacar, al recibir daño, auras…).
 *  - `portador`: slug de la ficha que puede equiparla (las legendarias de un VTuber); `null` = cualquiera.
 * La imagen va aparte (`PUT …/imagen`), porque son bytes.
 */
export function validarArma(crudo) {
  const errores = [];
  const a = crudo && typeof crudo === "object" ? crudo : {};
  const nombre = typeof a.nombre === "string" ? a.nombre.trim().replace(/\s+/g, " ") : "";
  if (!nombre || nombre.length > MAX_NOMBRE_ARMA) {
    errores.push({ ruta: "nombre", mensaje: `El nombre va de 1 a ${MAX_NOMBRE_ARMA} caracteres.` });
  }
  if (!RAREZA_IDS.has(a.rareza)) {
    errores.push({ ruta: "rareza", mensaje: "Elige la rareza." });
  }
  const numeros = {};
  for (const campo of CAMPOS_DE_STATS) {
    const { min, max, etiqueta } = LIMITES_DE_STATS[campo];
    if (!entero(a[campo], min, max)) {
      errores.push({ ruta: campo, mensaje: `${etiqueta} va de ${min} a ${max}.` });
    } else {
      numeros[campo] = a[campo];
    }
  }
  const efectos = [];
  if (!Array.isArray(a.efectos ?? []) || (a.efectos ?? []).length > MAX_EFECTOS) {
    errores.push({ ruta: "efectos", mensaje: `Hasta ${MAX_EFECTOS} efectos al equiparla.` });
  } else {
    (a.efectos ?? []).forEach((e, i) => {
      const res = validarEfecto(e, i);
      if (res.error) {
        errores.push(res.error);
      } else if (EFECTOS_CONTINUOS.has(res.efecto.tipo)) {
        errores.push({ ruta: `efectos.${i}`, mensaje: "El aura y la inmunidad van en una habilidad «Siempre», no al equipar." });
      } else if (res.efecto.alcance === "atacante") {
        errores.push({ ruta: `efectos.${i}.alcance`, mensaje: MENSAJE_ATACANTE });
      } else {
        efectos.push(res.efecto);
      }
    });
  }
  const habilidades = validarIdsDeHabilidad(a.habilidades ?? [], errores) ?? [];
  const claves = validarClaves(a.claves ?? [], errores) ?? [];
  let portador = null;
  let portadorNombre = null;
  if (a.portador !== null && a.portador !== undefined && a.portador !== "") {
    if (!esSlugDeFicha(a.portador)) {
      errores.push({ ruta: "portador", mensaje: "Elige un VTuber del catálogo como portador." });
    } else {
      portador = a.portador;
      const n = typeof a.portadorNombre === "string" ? a.portadorNombre.trim().slice(0, MAX_NOMBRE_PORTADOR) : "";
      portadorNombre = n || null;
    }
  }
  if (Object.keys(numeros).length === CAMPOS_DE_STATS.length && !numeros.salud && !numeros.ataque && !numeros.defensa && !efectos.length && !habilidades.length) {
    errores.push({ ruta: "efectos", mensaje: "El Arma no hace nada: dale un bonus, un efecto o una habilidad." });
  }
  if (errores.length) {
    return { ok: false, errores };
  }
  return {
    ok: true,
    arma: { nombre, rareza: a.rareza, ...numeros, efectos, habilidades, claves, portador, portadorNombre },
  };
}

export const esSlugDeFicha = (slug) => typeof slug === "string" && SLUG.test(slug);

// --- Cartas creadas por tipo -----------------------------------------------------------------

/**
 * Tipos de carta que se crean en el mantenedor (Ritcher Code vía mad, 2026-12-17: «dame la opción de
 * crear nuevas cartas: VTubers, escenarios y cartas de canjes»). Todas viven en `tcg_arma` (una sola
 * tabla, columna `tipo`) y cada tipo tiene su prefijo de código. El de las Armas NO cambia (`ARM-<id>`):
 * hay mazos guardados en los navegadores que ya lo usan. «hechizo» es el id interno de los Canjes.
 */
export const TIPOS_CREABLES = [
  { id: "vtuber", etiqueta: "VTuber", prefijo: "VTC" },
  { id: "arma", etiqueta: "Arma", prefijo: "ARM" },
  { id: "escenario", etiqueta: "Escenario", prefijo: "ESC" },
  { id: "hechizo", etiqueta: "Canje", prefijo: "CNJ" },
];
const PREFIJO_POR_TIPO = new Map(TIPOS_CREABLES.map((t) => [t.id, t.prefijo]));

/** Código de la carta en el juego y en los mazos guardados: `VTC-3`, `ARM-3`, `ESC-3`, `CNJ-3`. */
export const codigoDeCartaCreada = (tipo, id) => `${PREFIJO_POR_TIPO.get(tipo) ?? "ARM"}-${id}`;

/** Facciones de un VTuber creado: como las fichas del catálogo, 0 a 2. */
export const MAX_FACCIONES = 2;

/**
 * Cuándo se dispara una habilidad de Escenario. El motor solo las mira al jugarlo (`al_entrar`), al
 * inicio del turno de su dueño y como aura (`continua`): un Escenario no ataca, no recibe daño ni va al
 * Hiatus por combate, así que con otro activador la habilidad nunca se dispararía.
 */
export const ACTIVADORES_DE_ESCENARIO = ["al_entrar", "continua", "inicio_turno", "al_final_turno"];

/**
 * Efectos y alcances que necesitan un VTuber que los cause (la «fuente»). Un Canje o un Escenario se
 * resuelven SIN fuente (`fuente: null` en el motor): «este VTuber» no toca a nadie, Transformar y Copiar
 * no tienen a quién cambiar y la facción de nadie no cuenta aliados. Se rechazan en vez de imprimir una
 * carta que no hace lo que dice.
 */
export const EFECTOS_CON_FUENTE = new Set(["transformar", "copiar", "bajar_ataque_faccion", "contador_hype"]);
export const ALCANCES_CON_FUENTE = new Set(["propio", "otros_propios_faccion"]);

/** Por qué un efecto ya validado no sirve sin fuente (Canje, Escenario), o `null` si sirve. */
export function motivoEfectoSinFuente(ef) {
  if (EFECTOS_CON_FUENTE.has(ef?.tipo)) {
    return "Ese efecto necesita un VTuber que lo cause: no sirve en un Canje ni en un Escenario.";
  }
  if (ALCANCES_CON_FUENTE.has(ef?.alcance)) {
    return "«Este VTuber» y «Tus otros VTubers de la facción» necesitan un VTuber que lo cause: elige otro alcance.";
  }
  if (ef?.alcance === "atacante") {
    return MENSAJE_ATACANTE;
  }
  return null;
}

/** Por qué una habilidad del catálogo no funcionaría en un Escenario, o `null` si funciona. */
export function motivoHabilidadDeEscenario(h) {
  if (!ACTIVADORES_DE_ESCENARIO.includes(h?.activador)) {
    return "Un Escenario solo dispara habilidades «Al entrar», «Al inicio de tu turno», «Al final del turno» o «Siempre».";
  }
  if (h?.requisito?.tipo === "faccion") {
    return "Un Escenario no tiene facción: sus habilidades tienen que ser Indie (o Insignia).";
  }
  if ((h.efectos ?? []).some((ef) => motivoEfectoSinFuente(ef))) {
    return "Esa habilidad usa «Este VTuber» u otro efecto que necesita un VTuber: en un Escenario no haría nada.";
  }
  return null;
}

/**
 * Rareza de un VTuber según su Coste: la misma regla que `rarezaDe(coste, null)` de `lib/tcg/cartas.ts`
 * (un VTuber del catálogo no elige rareza, sale de su Coste). Duplicada a propósito porque `shared/` no
 * importa `lib/`; `cartas-creadas.test.ts` comprueba que ambas dan lo mismo.
 */
export function rarezaDeCoste(coste) {
  return coste >= 8 ? "legendaria" : coste >= 6 ? "epica" : coste >= 4 ? "rara" : "normal";
}

const TIPO_CREABLE_IDS = new Set(TIPOS_CREABLES.map((t) => t.id));

/** Efectos de un Canje o Escenario: validados, sin continuos y sin depender de una fuente. */
function validarEfectosSinFuente(crudos, min, errores) {
  const lista = crudos ?? [];
  if (!Array.isArray(lista) || lista.length < min || lista.length > MAX_EFECTOS) {
    errores.push({ ruta: "efectos", mensaje: min ? `Entre ${min} y ${MAX_EFECTOS} efectos.` : `Hasta ${MAX_EFECTOS} efectos.` });
    return [];
  }
  const efectos = [];
  lista.forEach((e, i) => {
    const res = validarEfecto(e, i);
    if (res.error) {
      errores.push(res.error);
    } else if (EFECTOS_CONTINUOS.has(res.efecto.tipo)) {
      errores.push({ ruta: `efectos.${i}`, mensaje: "El aura y la inmunidad van en una habilidad «Siempre», no como efecto suelto." });
    } else if (motivoEfectoSinFuente(res.efecto)) {
      errores.push({ ruta: `efectos.${i}`, mensaje: motivoEfectoSinFuente(res.efecto) });
    } else {
      efectos.push(res.efecto);
    }
  });
  return efectos;
}

/** Slugs de facción de un VTuber creado (0 a `MAX_FACCIONES`, sin repetir). */
function validarFacciones(crudas, errores) {
  const lista = crudas ?? [];
  if (
    !Array.isArray(lista) ||
    lista.length > MAX_FACCIONES ||
    !lista.every((s) => typeof s === "string" && SLUG.test(s)) ||
    new Set(lista).size !== lista.length
  ) {
    errores.push({ ruta: "facciones", mensaje: `Hasta ${MAX_FACCIONES} facciones distintas del catálogo.` });
    return [];
  }
  return [...lista];
}

/**
 * Valida una carta creada en el mantenedor de cualquier tipo. Todas salen con la MISMA forma (la fila de
 * `tcg_arma`): lo que no aplica a su tipo queda en 0, `[]` o `null`. Sin `tipo` = Arma (las filas y los
 * clientes de antes no lo mandaban).
 *  - Arma: `validarArma`.
 *  - VTuber: nombre, Coste, Salud ≥ 1, Ataque, Defensa, habilidades (ids), palabras clave y facciones
 *    (slugs). La rareza sale del Coste, como en las del catálogo (`rarezaDeCoste`), salvo que se fije a
 *    mano (`normal`, `rara`, `epica` o `legendaria`; mad, 2026-12-23). Vacía o ausente = la del Coste.
 *  - Escenario: nombre, rareza, Coste, habilidades (ids; el servidor comprueba que sirvan en un
 *    Escenario con `motivoHabilidadDeEscenario`) y efectos al jugarlo. Al menos una de las dos cosas.
 *  - Canje: nombre, rareza, Coste, hasta `MAX_EFECTOS` efectos y palabras clave (Clipped, Donación…), al menos
 *    un efecto o Donación/Resub (`CLAVES_QUE_RESUELVEN_SOLAS`). Sin habilidades: un Canje se resuelve y va al Hiatus. Para elegir objetivo, los alcances «que elija el
 *    jugador» (`rival_elegido`, `propio_elegido`): no hace falta un campo de objetivo aparte.
 * @returns {{ ok: true, carta: { tipo: string, nombre: string, rareza: string, coste: number, salud: number, ataque: number, defensa: number, efectos: object[], habilidades: number[], claves: string[], portador: string | null, portadorNombre: string | null, facciones: string[], encuadre: { x: number, y: number, zoom: number } | null, reemplaza: string | null, evento: { desde: string, hasta: string } | null } } | { ok: false, errores: { ruta: string, mensaje: string }[] }}
 */
export function validarCartaCreada(crudo) {
  const r = validarCartaSinEncuadre(crudo);
  const c = crudo && typeof crudo === "object" ? crudo : {};
  const errores = r.ok ? [] : [...r.errores];
  // El encuadre del dibujo (posición y zoom) vale igual para todos los tipos: se valida aparte y se
  // suma a la carta. Neutro o ausente = `null` (el dibujo se ve como siempre).
  const e = validarEncuadre(c.encuadre ?? null);
  if (!e.ok) {
    errores.push({ ruta: "encuadre", mensaje: e.mensaje });
  }
  const reemplaza = validarReemplazo(c.reemplaza, c.tipo ?? "arma", errores);
  const evento = validarEvento(c.evento, reemplaza, errores);
  if (errores.length) {
    return { ok: false, errores };
  }
  return { ok: true, carta: { ...r.carta, encuadre: e.encuadre, reemplaza, evento } };
}

/**
 * Fechas de una carta de EVENTO (Ritcher Code, 2026-12-26: «un tope con fechas para desbloquearlos»): el primer y el último
 * día en que se consigue, los dos incluidos. `null` = carta normal. Las de diseño no pueden serlo: ya están en los mazos.
 */
function validarEvento(crudo, reemplaza, errores) {
  if (crudo === undefined || crudo === null) {
    return null;
  }
  const { desde, hasta } = crudo;
  if (reemplaza) {
    errores.push({ ruta: "evento", mensaje: "Una carta de diseño no puede ser de evento: ya está en los mazos de todos." });
  } else if (!esDia(desde) || !esDia(hasta)) {
    errores.push({ ruta: "evento", mensaje: "Pon el primer y el último día del evento." });
  } else if (hasta < desde) {
    errores.push({ ruta: "evento", mensaje: "El evento termina antes de empezar." });
  }
  return { desde, hasta };
}

/**
 * Las fechas que se guardan al editar una carta: `yaSalio` si estuvo en el juego antes de ellas. Así se puede repetir un
 * evento, o hacer de evento una carta de siempre, sin quitársela a quien la tiene.
 */
export const fechasTrasEditar = (evento, antes, hoy) =>
  evento && (!antes || antes.yaSalio || antes.desde <= hoy) ? { ...evento, yaSalio: true } : evento;
/** Todavía no la puede ver nadie. */
export const sinEstrenar = (evento, hoy) => Boolean(evento && !evento.yaSalio && hoy < evento.desde);
/** Ese día se puede conseguir: una de evento, dentro de sus fechas; las demás, siempre. */
export const enFechas = (evento, hoy) => !evento || (evento.desde <= hoy && hoy <= evento.hasta);

/**
 * Cartas de DISEÑO (las de `APOYO_BASE` en `lib/tcg/cartas.ts`): `SUP-A…` Armas, `SUP-E…` Escenarios y
 * `SUP-H…` Canjes. Una carta creada con `reemplaza: "SUP-H1"` TOMA el lugar de esa carta de diseño
 * (mad, 2026-12-18: «necesito crear y editar las cartas antiguas de canjes y escenario»): mismo código,
 * así los mazos guardados que la tenían la siguen teniendo, ahora con lo editado.
 */
const CODIGO_DE_DISENO = /^SUP-([AEH])([1-9]\d{0,2})$/;
const TIPO_POR_LETRA = { A: "arma", E: "escenario", H: "hechizo" };

/** Tipo de una carta de diseño por su código (`SUP-H1` → `hechizo`), o `null` si no es un código de diseño. */
export function tipoDeCartaDeDiseno(codigo) {
  const m = typeof codigo === "string" ? CODIGO_DE_DISENO.exec(codigo) : null;
  return m ? TIPO_POR_LETRA[m[1]] : null;
}

/** `reemplaza` de una carta creada: `null` (carta nueva) o el código de una carta de diseño de su mismo tipo. */
function validarReemplazo(crudo, tipo, errores) {
  if (crudo === undefined || crudo === null || crudo === "") {
    return null;
  }
  if (tipoDeCartaDeDiseno(crudo) !== tipo) {
    errores.push({ ruta: "reemplaza", mensaje: "Esa carta de diseño no existe o es de otro tipo." });
    return null;
  }
  return crudo;
}

/** `validarCartaCreada` sin el encuadre del dibujo (lo propio de cada tipo). */
function validarCartaSinEncuadre(crudo) {
  const c = crudo && typeof crudo === "object" ? crudo : {};
  const tipo = c.tipo ?? "arma";
  if (!TIPO_CREABLE_IDS.has(tipo)) {
    return { ok: false, errores: [{ ruta: "tipo", mensaje: "Elige el tipo de carta." }] };
  }
  if (tipo === "arma") {
    const r = validarArma(c);
    return r.ok ? { ok: true, carta: { tipo, ...r.arma, facciones: [] } } : r;
  }
  const errores = [];
  const nombre = typeof c.nombre === "string" ? c.nombre.trim().replace(/\s+/g, " ") : "";
  if (!nombre || nombre.length > MAX_NOMBRE_ARMA) {
    errores.push({ ruta: "nombre", mensaje: `El nombre va de 1 a ${MAX_NOMBRE_ARMA} caracteres.` });
  }
  const { min, max, etiqueta } = LIMITES_DE_STATS.coste;
  if (!entero(c.coste, min, max)) {
    errores.push({ ruta: "coste", mensaje: `${etiqueta} va de ${min} a ${max}.` });
  }
  let rareza = c.rareza;
  if (tipo === "vtuber") {
    if (rareza === null || rareza === undefined || rareza === "") {
      rareza = rarezaDeCoste(entero(c.coste, min, max) ? c.coste : 0);
    } else if (!RAREZA_IDS.has(rareza)) {
      errores.push({ ruta: "rareza", mensaje: "Rareza no válida." });
    }
  } else if (!RAREZA_IDS.has(rareza)) {
    errores.push({ ruta: "rareza", mensaje: "Elige la rareza." });
  }
  const carta = {
    tipo,
    nombre,
    rareza,
    coste: c.coste,
    salud: 0,
    ataque: 0,
    defensa: 0,
    efectos: [],
    habilidades: [],
    claves: validarClaves(c.claves ?? [], errores) ?? [],
    portador: null,
    portadorNombre: null,
    facciones: [],
  };
  if (tipo === "vtuber") {
    for (const campo of ["salud", "ataque", "defensa"]) {
      const { max: tope, etiqueta: nombreStat } = LIMITES_DE_STATS[campo];
      // Con Salud 0 entraría muerto a la mesa: un VTuber necesita al menos 1.
      const minimo = campo === "salud" ? 1 : LIMITES_DE_STATS[campo].min;
      if (!entero(c[campo], minimo, tope)) {
        errores.push({ ruta: campo, mensaje: `${nombreStat} va de ${minimo} a ${tope}.` });
      } else {
        carta[campo] = c[campo];
      }
    }
    carta.habilidades = validarIdsDeHabilidad(c.habilidades ?? [], errores) ?? [];
    carta.facciones = validarFacciones(c.facciones, errores);
  } else if (tipo === "escenario") {
    carta.habilidades = validarIdsDeHabilidad(c.habilidades ?? [], errores) ?? [];
    // Ritcher (2026-12-21): «El Escenario puede ser para todas las cartas o a una facción en específico».
    // Sin facción, para todas (como siempre); con una, sus efectos solo tocan a tus VTubers de ella.
    carta.facciones = validarFacciones(c.facciones, errores);
    if (carta.facciones.length > 1) {
      errores.push({ ruta: "facciones", mensaje: "Un Escenario es para todas las facciones o para una sola." });
    }
    carta.efectos = validarEfectosSinFuente(c.efectos, 0, errores);
    if (!errores.length && !carta.habilidades.length && !carta.efectos.length) {
      errores.push({ ruta: "efectos", mensaje: "El Escenario no hace nada: dale una habilidad o un efecto al jugarlo." });
    }
  } else {
    // Un Canje hace algo con sus efectos o con una palabra clave que se resuelve sola al jugarlo
    // («Donación sorpresa», de diseño, solo trae Donación 5). Sin ninguna de las dos no haría nada.
    carta.efectos = validarEfectosSinFuente(c.efectos, 0, errores);
    // Contra-efecto también vale sin efectos: su gracia es descartarla desde la mano para anular.
    const haceAlgo = carta.claves.some((k) => CLAVES_QUE_RESUELVEN_SOLAS.has(k.id) || k.id === "contra_efecto");
    if (!errores.length && !carta.efectos.length && !haceAlgo) {
      errores.push({ ruta: "efectos", mensaje: "El Canje no hace nada: dale un efecto, Donación, Resub o Contra-efecto." });
    }
  }
  if (errores.length) {
    return { ok: false, errores };
  }
  return { ok: true, carta };
}
