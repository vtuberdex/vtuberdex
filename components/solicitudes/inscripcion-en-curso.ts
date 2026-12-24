// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/**
 * La inscripción a medias de ESTA pestaña, para seguir donde estaba si la página se recarga.
 *
 * POR QUÉ (auditoría 2026-12-24): el teléfono descarta la pestaña cuando la persona va a su correo a buscar el
 * código (o a elegir una foto) y al volver la página se carga de cero. Todo vivía en memoria: volvía al paso 1,
 * había que pedir OTRO código (4 por día y uno por minuto) y el que tenía en la mano no había dónde escribirlo.
 *
 * Es `sessionStorage` y no `localStorage` a propósito: guarda el correo y la sesión, así que muere con la
 * pestaña y no queda en un equipo compartido. Nunca se guardan los términos aceptados. Sin almacenamiento
 * (modo privado estricto) el formulario funciona igual, solo que no sobrevive a una recarga.
 */
import type { BorradorDeInscripcion } from "@/lib/api";

const CLAVE = "vtuberdex.inscripcion";

export interface InscripcionEnCurso {
  /** Del 2 (esperando el código) al 5. */
  paso: 2 | 3 | 4 | 5;
  email: string;
  sesion: string;
  datos: BorradorDeInscripcion;
}

export function leerEnCurso(): InscripcionEnCurso | null {
  try {
    const guardado = JSON.parse(
      window.sessionStorage.getItem(CLAVE) ?? "null",
    ) as InscripcionEnCurso | null;
    if (!guardado || ![2, 3, 4, 5].includes(guardado.paso) || !guardado.datos) {
      return null;
    }
    // Del 3 en adelante hace falta la sesión: sin ella no se puede guardar ni enviar.
    return guardado.paso > 2 && !guardado.sesion ? null : guardado;
  } catch {
    return null;
  }
}

export function guardarEnCurso(enCurso: InscripcionEnCurso): void {
  try {
    window.sessionStorage.setItem(CLAVE, JSON.stringify(enCurso));
  } catch {
    /* sin almacenamiento: no sobrevive a una recarga, nada más */
  }
}

export function olvidarEnCurso(): void {
  try {
    window.sessionStorage.removeItem(CLAVE);
  } catch {
    /* sin almacenamiento */
  }
}
