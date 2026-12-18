// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/**
 * CAPA 1 — el personaje, única imagen fuente del VTuber.
 *
 * El encuadre (`shared/encuadre.mjs`, 2026-12-18) mueve y escala el dibujo SOBRE el encaje de siempre
 * (alto completo, centrado): sin encuadre el rectángulo es exactamente el de antes. Lo que sale del lienzo
 * se recorta solo (la capa mide lo que la carta).
 */
import { rectanguloConEncuadre } from "@/shared/encuadre.mjs";
import type { Encuadre } from "@/lib/types";

import { FONT } from "./dimensiones";
import { createLayer } from "./lienzo";

/** Capa 1: personaje, transparente, solo el arte con su alfa. */
export function drawCharacterLayer({
  art,
  width,
  frame = null,
}: {
  art: HTMLImageElement | null;
  width: number;
  /** Encuadre del dibujo de la ficha (`card.artFrame`); `null` = como siempre. */
  frame?: Encuadre | null;
}): HTMLCanvasElement {
  const { canvas, ctx, W, H } = createLayer(width);
  if (!ctx) {
    return canvas;
  }
  if (art) {
    const scaleToHeight = H / art.height;
    const dw = art.width * scaleToHeight;
    const r = rectanguloConEncuadre(
      { x: (W - dw) / 2, y: 0, w: dw, h: H },
      { x: 0, y: 0, w: W, h: H },
      frame,
    );
    ctx.drawImage(art, r.x, r.y, r.w, r.h);
  } else {
    ctx.font = `700 44px ${FONT}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "rgba(200,200,200,0.5)";
    ctx.fillText("SIN IMAGEN", W / 2, H / 2);
  }
  return canvas;
}
