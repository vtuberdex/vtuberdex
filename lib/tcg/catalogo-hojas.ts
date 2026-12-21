// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/**
 * Las otras 5 hojas del catálogo v19 de mad (2026-12-21), tal cual vienen (la primera, los 309 efectos,
 * está en `catalogo-datos.ts`). `catalogo-hojas.test.ts` comprueba cada hoja contra el motor y el
 * mantenedor. No editar a mano: si cambia la planilla, se regenera.
 */

/** Hoja «Excepciones_Reglas»: las 20 excepciones y si son Base o Nueva v15. */
export const EXCEPCIONES_HOJA: { nombre: string; tipo: "Base" | "Nueva v15" }[] = [
  { nombre: "Al entrar en juego", tipo: "Base" },
  { nombre: "Al inicio del turno", tipo: "Base" },
  { nombre: "Una vez por turno", tipo: "Base" },
  { nombre: "Al ser enviada a Hiatus", tipo: "Base" },
  { nombre: "Al ser enviada a Zona de Graduados", tipo: "Base" },
  { nombre: "Al ataque", tipo: "Base" },
  { nombre: "Al defender", tipo: "Base" },
  { nombre: "Al recibir daño directo", tipo: "Base" },
  { nombre: "Al recibir daño (VTuber)", tipo: "Base" },
  { nombre: "Al activar / jugar", tipo: "Base" },
  { nombre: "Al final del turno", tipo: "Base" },
  { nombre: "Al robar carta", tipo: "Nueva v15" },
  { nombre: "Al descartar carta", tipo: "Nueva v15" },
  { nombre: "Al equipar Arma", tipo: "Nueva v15" },
  { nombre: "Al activar Escenario", tipo: "Nueva v15" },
  { nombre: "Al invocar Token", tipo: "Nueva v15" },
  { nombre: "Al ganar Viewers", tipo: "Nueva v15" },
  { nombre: "Al curar PV", tipo: "Nueva v15" },
  { nombre: "Al anular un efecto", tipo: "Nueva v15" },
  { nombre: "Al finalizar cadena", tipo: "Nueva v15" },
];

/** Hoja «Tokens_Invocables». */
export const TOKENS_HOJA: { token: string; ataque: number; defensa: number; salud: number; excepcion: string; uso: string }[] = [
  { token: "Suscriptor", ataque: 1, defensa: 1, salud: 1, excepcion: "Al entrar en juego", uso: "Chaff/bloqueo rápido, tributo o activar Efecto Facción." },
  { token: "Máximo Donador", ataque: 2, defensa: 2, salud: 2, excepcion: "Al entrar en juego", uso: "Combate de rango medio y sinergia con bonos de Facción." },
  { token: "Moderador", ataque: 3, defensa: 3, salud: 3, excepcion: "Al entrar en juego", uso: "Defensa sólida, presión en mesa y control de tablero." },
];

/** Hoja «Decks_y_Escenarios»: reglas de mazo y bonos de Escenario por Facción. */
export const DECKS_Y_ESCENARIOS_HOJA: { tipo: string; regla: string; condicion: string; restriccion: string }[] = [
  { tipo: "Deck Indie", regla: "VTubers libres sin Facción", condicion: "Al entrar en juego (1 sola vez)", restriccion: "No repite efectos; cualquier VTuber permitido." },
  { tipo: "Deck de Facción", regla: "2 Facciones por VTuber Insignia", condicion: "Construcción de mazo + Efecto Facción", restriccion: "Requiere >=1 VTuber de la misma Facción en juego." },
  { tipo: "Escenario", regla: "ATK + DEF + Salud", condicion: "Facción asignada en habilidad", restriccion: "Solo VTubers de esa Facción reciben el bono." },
  { tipo: "Escenario", regla: "ATK / DEF / Salud (individual)", condicion: "Facción asignada en habilidad", restriccion: "Solo VTubers de esa Facción reciben el bono." },
  { tipo: "Escenario", regla: "ATK+DEF / ATK+Salud / DEF+Salud", condicion: "Facción asignada en habilidad", restriccion: "Solo VTubers de esa Facción reciben el bono." },
];

/** Hoja «Habilidades_Clave»: excepción y velocidad de cada palabra clave. */
export const HABILIDADES_CLAVE_HOJA: { id: string; clave: string; excepcion: string; velocidad: string; regla: string }[] = [
  { id: "KEY-0206", clave: "DEBUT", excepcion: "Al entrar en juego", velocidad: "SS1", regla: "Ataca cuando entra en juego." },
  { id: "KEY-0207", clave: "SHADOWBAN", excepcion: "Una vez por turno", velocidad: "SS1", regla: "Ataca directo a los PV (puntos de vida) del rival." },
  { id: "KEY-0208", clave: "VOD", excepcion: "Al ser enviada a Hiatus", velocidad: "SS1", regla: "Puede regresar desde Hiatus pagando su coste." },
  { id: "KEY-0209", clave: "RESUB (1 a 3)", excepcion: "Al entrar en juego", velocidad: "SS1", regla: "Recupera desde Hiatus tantas cartas como el nivel de RESUB (1 a 3)." },
  { id: "KEY-0210", clave: "MOD SHIELD", excepcion: "Al recibir daño directo", velocidad: "SS0 / SS2", regla: "Bloquea cartas SHADOWBAN." },
  { id: "KEY-0211", clave: "CALLOUT", excepcion: "Una vez por turno", velocidad: "SS0", regla: "Si no tienes cartas en juego, esta carta tiene coste X Viewers." },
  { id: "KEY-0212", clave: "HYPE TRAIN", excepcion: "Una vez por turno", velocidad: "SS0", regla: "Si jugaste una carta de tu facción en este turno, cuesta X Viewers menos." },
  { id: "KEY-0213", clave: "RAID (1 a 3)", excepcion: "Al entrar en juego", velocidad: "SS1", regla: "Al entrar en juego puedes invocar X carta de coste igual al tipo de RAID (1 a 3)." },
  { id: "KEY-0214", clave: "CLIPPED", excepcion: "Una vez por turno", velocidad: "SS2", regla: "Puede ser jugado en cualquier momento del juego, incluso en el turno del rival." },
  { id: "KEY-0215", clave: "DONACION (1 a 3)", excepcion: "Al entrar en juego", velocidad: "SS1", regla: "Cura PV igual al tipo de DONACION que tenga la carta (1 a 3)." },
  { id: "KEY-0216", clave: "GUARDIA", excepcion: "Al defender", velocidad: "SS0 / SS2", regla: "Redirecciona el ataque a esta carta." },
  { id: "KEY-0217", clave: "ARROLLAR (Daño excedente)", excepcion: "Al ataque", velocidad: "SS0", regla: "Si un VTuber elimina a otro en combate, el daño sobrante pasa directo a los PV del rival." },
  { id: "KEY-0218", clave: "ROBO DE VIDA", excepcion: "Al ataque", velocidad: "SS1", regla: "Al atacar a un VTuber rival, recupera la misma cantidad de Salud igual al daño realizado." },
  { id: "KEY-0219", clave: "CONTRA EFECTO", excepcion: "Una vez por turno", velocidad: "SS2 / SS3", regla: "Anula un efecto que afecte a uno de tus VTubers (va directo a Hiatus)." },
  { id: "KEY-0220", clave: "ATAQUE MULTIPLE", excepcion: "Al ataque", velocidad: "SS1", regla: "Puedes pagar su coste para realizar un segundo ataque." },
];

/** Hoja «Dashboard»: la regla de los modificadores y las categorías (sin conteos en la planilla). */
export const DASHBOARD_HOJA = {
  reglaDeModificadores: "Aumentos, reducciones, costes, daños y curaciones se definen con X al crear la carta o habilidad.",
  categorias: [
    "Anulación Rápida (Mano)",
    "Armas Legendarias",
    "Barajar en Mazo",
    "Búsqueda y Remoción Rival",
    "Combate Avanzado",
    "Control de Mano",
    "Control de Mazo y Robo",
    "Control por Coste",
    "Control y Robo de Mesa",
    "Daño y Combate",
    "Devolución a Mano (Tipo)",
    "Economía Viewers",
    "Economía y Cadena",
    "Escenarios",
    "Escenarios por Facción",
    "Estado y Control",
    "Excepciones y Disparadores",
    "Habilidades Clave",
    "Invocación y Zonas",
    "Manipulación de Deck",
    "Mecánicas de Stream",
    "Protección y Combate",
    "Redirección (Ataques y Efectos)",
    "Reglas de Deck",
    "Robo y Mazo",
    "Stats VTubers",
    "Tokens Invocables",
    "Transformar (Copia)",
    "Tutorización Propia",
    "Viewers",
    "Zonas Especiales",
  ],
};
