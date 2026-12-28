// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
"use client";
/**
 * La carta en 2D, para el navegador que no puede crear un contexto WebGL.
 *
 * Usa las MISMAS capas que la carta 3D (`card-texture/fabrica.ts` las dibuja sin GPU) y las apila en un lienzo: es la
 * carta vista de frente, sin foil, relieve ni paralaje. Lo que en 3D pone el shader, el logo y los emblemas de facción,
 * se pinta aquí en su sitio.
 */
import { useEffect, useRef } from "react";

import { FACTION, TEXTURAS } from "@/components/card3d-config";
import { CARD_TEXTURE_HEIGHT, CARD_TEXTURE_WIDTH } from "@/components/card-texture/dimensiones";
import { generarTexturas, type TexturasDeCarta } from "@/components/card-texture/fabrica";
import { iconosDeFaccion } from "@/components/card-texture/facciones";
import { loadImage } from "@/components/card-texture/imagen";
import { PremiumBadge } from "@/components/premium-badge";
import type { VtuberCard } from "@/lib/types";

function pintar(lienzo: HTMLCanvasElement, t: TexturasDeCarta, emblemas: (HTMLImageElement | null)[]) {
  const ctx = lienzo.getContext("2d");
  if (!ctx) {
    return;
  }
  const { width: W, height: H } = lienzo;
  ctx.clearRect(0, 0, W, H);
  const [fondo, personaje, , titulo, , , marca] = t.layers;
  for (const capa of [fondo, personaje, t.logoSticker, titulo, marca]) {
    ctx.drawImage(capa, 0, 0, W, H);
  }
  emblemas.forEach((img, i) => {
    // Con un solo emblema se usa la ranura de la derecha.
    const r = FACTION.slots[FACTION.slots.length - emblemas.length + i];
    if (img && r) {
      ctx.drawImage(img, (r.x - r.w / 2) * W, (1 - r.y - r.h / 2) * H, r.w * W, r.h * H);
    }
  });
}

export function CartaPlana({ card, width = TEXTURAS.ancho, className = "" }: Readonly<{ card: VtuberCard; width?: number; className?: string }>) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    let cancelada = false;
    const emblemas = Promise.all(iconosDeFaccion(card).map((src) => loadImage(src)));
    const poner = (t: TexturasDeCarta | null) =>
      emblemas.then((imgs) => {
        if (!cancelada && t && ref.current) {
          pintar(ref.current, t, imgs);
        }
      });
    void generarTexturas(card, { width, cancelada: () => cancelada, alRapida: (t) => void poner(t) }).then(poner);
    return () => {
      cancelada = true;
    };
  }, [card, width]);
  return (
    <div className={`flex items-center justify-center ${className}`}>
      <div className="relative max-h-full max-w-full" style={{ aspectRatio: `${CARD_TEXTURE_WIDTH} / ${CARD_TEXTURE_HEIGHT}` }}>
        <canvas
          ref={ref}
          width={width}
          height={Math.round((width * CARD_TEXTURE_HEIGHT) / CARD_TEXTURE_WIDTH)}
          role="img"
          aria-label={`Carta de ${card.name}`}
          className="block h-full w-full rounded-[4.5%/3.2%] bg-dex-panel shadow-lg shadow-black/50"
        />
        {card.premium ? (
          <PremiumBadge premium={card.premium} compacto className="absolute left-1/2 top-0 -translate-x-1/2 -translate-y-1/2 !bg-dex-void" />
        ) : null}
      </div>
    </div>
  );
}
