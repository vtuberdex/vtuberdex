// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/**
 * Palabras clave del TCG (lista de Ritcher Code, 2026-12-15): efectos «externos» a las habilidades.
 *
 * En la carta va SOLO el nombre, en negrita y encima de la habilidad («Debut · Donación 3»); qué hace
 * cada una se explica aparte (ayuda de la partida y panel de la carta ampliada). Por eso el texto
 * vive aquí UNA vez y lo leen la carta, la ayuda y el motor.
 *
 * Las que llevan número (Donación, Resub, Raid) lo guardan en `DefCarta.valoresClave`.
 */
import type { DefCarta, PalabraClave, VtuberEnMesa } from "./tipos";

/**
 * `excepcion` y `velocidad`: la excepción (cuándo actúa) y la velocidad (SS0 a SS3) que les da la hoja
 * «Habilidades_Clave» del catálogo v19 de mad (2026-12-21). Son referencia: el efecto no cambió.
 */
export type InfoClave = { nombre: string; efecto: string; numero?: boolean; excepcion: string; velocidad: string };

export const PALABRAS_CLAVE: Record<PalabraClave, InfoClave> = {
  debut: {
    nombre: "Debut",
    efecto: "Puede atacar el turno en que entra en juego.",
    excepcion: "Al entrar en juego",
    velocidad: "SS1",
  },
  shadowban: {
    nombre: "Shadowban",
    efecto: "Al atacar ignora a los bloqueantes rivales, salvo a los que tienen Mod Shield.",
    excepcion: "Una vez por turno",
    velocidad: "SS1",
  },
  mod_shield: {
    nombre: "Mod Shield",
    efecto: "Los efectos de cartas no le bajan la Defensa (el daño de combate sí). Sigue protegiendo a su dueño ante VTubers con Shadowban.",
    excepcion: "Al recibir daño directo",
    velocidad: "SS0 / SS2",
  },
  callout: {
    nombre: "Callout",
    efecto: "Puede atacar a cualquier VTuber rival aunque haya bloqueantes (a los PV, solo cuando no los hay).",
    excepcion: "Una vez por turno",
    velocidad: "SS0",
  },
  hype_train: {
    nombre: "Hype Train",
    efecto: "Cuesta 1 Viewer menos si ya jugaste otra carta este turno o si tienes 3 o más VTubers en mesa.",
    excepcion: "Una vez por turno",
    velocidad: "SS0",
  },
  raid: {
    nombre: "Raid",
    numero: true,
    efecto: "Al entrar, trae a la mesa un VTuber de Coste N o menos de tu mano (o, si no hay, de tu mazo) pagándolo con los Viewers que te queden.",
    excepcion: "Al entrar en juego",
    velocidad: "SS1",
  },
  vod: {
    nombre: "VOD",
    efecto: "Desde el Hiatus puedes volver a jugarla pagando su Coste, una vez por partida.",
    excepcion: "Al ser enviada a Hiatus",
    velocidad: "SS1",
  },
  clipped: {
    nombre: "Clipped",
    efecto: "Se puede jugar en respuesta durante el turno rival: cuando te atacan, antes de que llegue el golpe.",
    excepcion: "Una vez por turno",
    velocidad: "SS2",
  },
  donacion: {
    nombre: "Donación",
    numero: true,
    efecto:
      "Recupera N de Salud al VTuber propio que elijas. Si no elige a nadie, recupera N PV; con los PV llenos, cura a tu VTuber más herido. Nunca pasa del valor inicial.",
    excepcion: "Al entrar en juego",
    velocidad: "SS1",
  },
  resub: {
    nombre: "Resub",
    numero: true,
    efecto: "Baraja N cartas al azar de tu Hiatus dentro de tu mazo.",
    excepcion: "Al entrar en juego",
    velocidad: "SS1",
  },
  guardia: {
    nombre: "Guardia",
    efecto:
      "Provocación: mientras esté en mesa (aunque ya haya atacado), los ataques rivales tienen que ir contra él antes que contra otros VTubers o tus PV. Shadowban y Callout la saltan.",
    excepcion: "Al defender",
    velocidad: "SS0 / SS2",
  },
  arrollar: {
    nombre: "Arrollar",
    efecto: "Si tumba a un VTuber en combate, el daño que sobra pasa a los PV del rival.",
    excepcion: "Al ataque",
    velocidad: "SS0",
  },
  ataque_multiple: {
    nombre: "Ataque múltiple",
    numero: true,
    efecto: "Puede atacar N veces en el mismo turno.",
    excepcion: "Al ataque",
    velocidad: "SS1",
  },
  robo_de_vida: {
    nombre: "Robo de vida",
    efecto: "El daño de combate que hace (a un VTuber o a los PV) lo recupera su controlador en PV, sin pasar del valor inicial.",
    excepcion: "Al ataque",
    velocidad: "SS1",
  },
  contra_efecto: {
    nombre: "Contra-efecto",
    efecto:
      "Desde tu mano: cuando el rival activa una habilidad o juega un Canje, puedes descartar esta carta para anularlo. Una vez por turno.",
    excepcion: "Una vez por turno",
    velocidad: "SS2 / SS3",
  },
};

export const tiene = (def: DefCarta, p: PalabraClave) => def.palabrasClave.includes(p);

export const valorClave = (def: DefCarta, p: PalabraClave, porDefecto = 0) => def.valoresClave?.[p] ?? porDefecto;

/** Ataques por turno que da un «Ataque múltiple» otorgado por un efecto (ataque doble). */
export const ATAQUES_OTORGADOS = 2;

/** La tiene impresa o se la dio un efecto mientras está en mesa (`otorgar_clave`). */
export const tieneEnMesa = (def: DefCarta, v: Pick<VtuberEnMesa, "clavesOtorgadas"> | null | undefined, p: PalabraClave) =>
  tiene(def, p) || Boolean(v?.clavesOtorgadas?.some((c) => c.clave === p));

/** «Raid 2», «Debut»: lo que se imprime en la carta. */
export function etiquetaClave(def: DefCarta, p: PalabraClave): string {
  const info = PALABRAS_CLAVE[p];
  const n = def.valoresClave?.[p];
  return info.numero && n ? `${info.nombre} ${n}` : info.nombre;
}

/** Línea en negrita de la carta: «Debut · Shadowban». Vacía si no tiene ninguna. */
export function lineaDeClaves(def: DefCarta): string {
  return def.palabrasClave.map((p) => etiquetaClave(def, p)).join(" · ");
}

/** Explicaciones de las palabras clave de una carta, para el panel de ayuda. */
export function explicaciones(def: DefCarta): { titulo: string; efecto: string }[] {
  return def.palabrasClave.map((p) => ({
    titulo: etiquetaClave(def, p),
    efecto: PALABRAS_CLAVE[p].efecto.replace(/\bN\b/g, String(def.valoresClave?.[p] ?? "N")),
  }));
}

/**
 * Explicaciones de un VTuber en mesa: las impresas y, detrás, las que le dio un efecto (marcadas
 * «por efecto» para que no parezcan de la carta).
 */
export function explicacionesEnMesa(def: DefCarta, v: Pick<VtuberEnMesa, "clavesOtorgadas"> | null | undefined): { titulo: string; efecto: string }[] {
  const propias = explicaciones(def);
  const extra = [...new Set((v?.clavesOtorgadas ?? []).map((c) => c.clave))]
    .filter((p) => !tiene(def, p))
    .map((p) => {
      const info = PALABRAS_CLAVE[p];
      const n = p === "ataque_multiple" ? ATAQUES_OTORGADOS : undefined;
      return {
        titulo: `${n ? `${info.nombre} ${n}` : info.nombre} (por efecto)`,
        efecto: info.efecto.replace(/\bN\b/g, String(n ?? "N")),
      };
    });
  return [...propias, ...extra];
}
