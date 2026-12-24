// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/**
 * Descarga de una carta del TCG como PNG (mad, 2026-12-21: «descarga de la carta en formato png
 * con letra nítida»). Es el MISMO dibujo 2D de la mesa (`dibujarCarta`), pero a `ESCALA_PNG`: el
 * texto y los iconos son vectoriales, así que a 4× (1440×2016) salen nítidos y no un estirado de la
 * miniatura. Antes de pintar se esperan TODAS sus imágenes (personaje, fondo y emblemas) y las
 * fuentes, para no bajar una carta a medio cargar.
 */
import type { DefCarta } from "@/lib/tcg/tipos";

import { ALTO, ANCHO, dibujarCarta } from "./dibujar-carta";
import { cargarImagen } from "./imagenes";

/** 360×504 × 4 = 1440×2016 px: nítida al imprimir o al subirla a redes. */
export const ESCALA_PNG = 4;

/** `vtuberdex-vtd-016-luka-lightwing.png`: sin tildes ni espacios, para cualquier sistema. */
export function nombreDeArchivo(def: Pick<DefCarta, "codigo" | "nombre">): string {
  const limpio = (s: string) =>
    s
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "");
  const partes = ["vtuberdex", limpio(def.codigo), limpio(def.nombre)].filter(Boolean);
  return `${partes.join("-").slice(0, 80).replace(/-+$/, "")}.png`;
}

/** La carta pintada a `escala` en un lienzo nuevo, con sus imágenes ya cargadas. */
export async function lienzoDeCarta(def: DefCarta, escala = ESCALA_PNG): Promise<HTMLCanvasElement> {
  const [arte, fondo, emblemas] = await Promise.all([
    cargarImagen(def.imagen),
    cargarImagen(def.fondo),
    Promise.all((def.emblemas ?? []).map((e) => cargarImagen(e.icono))),
    document.fonts?.ready,
  ]);
  const lienzo = document.createElement("canvas");
  lienzo.width = Math.round(ANCHO * escala);
  lienzo.height = Math.round(ALTO * escala);
  const ctx = lienzo.getContext("2d");
  if (!ctx) {
    throw new Error("Este navegador no deja dibujar la carta.");
  }
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  dibujarCarta(ctx, def, { arte, fondo, emblemas }, undefined, escala);
  return lienzo;
}

export function aBlob(lienzo: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolver, rechazar) => {
    try {
      lienzo.toBlob((b) => (b ? resolver(b) : rechazar(new Error("No se pudo generar el PNG."))), "image/png");
    } catch {
      // SecurityError: alguna imagen llegó sin CORS y «ensució» el lienzo.
      rechazar(new Error("Una imagen de la carta no deja exportarla. Prueba de nuevo en un momento."));
    }
  });
}

export function descargar(blob: Blob, nombre: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = nombre;
  document.body.appendChild(a);
  a.click();
  a.remove();
  // Safari necesita que el enlace siga vivo un instante después del clic.
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

/** Pinta la carta en alta resolución y la baja como PNG. */
export async function descargarCartaPng(def: DefCarta): Promise<void> {
  descargar(await aBlob(await lienzoDeCarta(def)), nombreDeArchivo(def));
}
