// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
"use client";
/** El libro del catálogo en 2D (sin WebGL): las cartas de la página en los mismos huecos que la escena. Aquí sí son enlaces de verdad. */
import Link from "next/link";

import { CARD_H, CARD_W, bookDimensions, cartasPorHoja, slotPosition } from "@/components/card-binder-layout";
import { CartaPlana } from "@/components/carta-plana";
import { esFichaDeteriorada } from "@/lib/premium";
import type { VtuberCard } from "@/lib/types";

export default function LibroPlano({
  items,
  single,
  columnas,
  seAbre,
}: Readonly<{
  items: VtuberCard[];
  single: boolean;
  columnas: number;
  /** Se llama al pulsar una carta; `false` si fue un gesto de pasar página y no hay que abrirla. */
  seAbre: () => boolean;
}>) {
  const { spreadW, pageW, pageH, pageCenterX } = bookDimensions(columnas);
  // En el celular se ve solo la hoja derecha.
  const ancho = single ? pageW : spreadW;
  const pct = (n: number) => `${(100 * n).toFixed(3)}%`;
  return (
    <div data-testid="libro-plano" className="absolute inset-0">
      {items.map((card, i) => {
        const { x, y } = slotPosition(single ? cartasPorHoja(columnas) + i : i, columnas);
        const style = {
          left: pct((x - (single ? pageCenterX : 0) - CARD_W / 2) / ancho + 0.5),
          top: pct(0.5 - (y + CARD_H / 2) / pageH),
          width: pct(CARD_W / ancho),
          height: pct(CARD_H / pageH),
        };
        const carta = <CartaPlana card={card} className="h-full w-full" />;
        // Una ficha dada de baja no tiene página.
        return esFichaDeteriorada(card) ? (
          <div key={card.id} className="absolute" style={style}>
            {carta}
          </div>
        ) : (
          <Link
            key={card.id}
            href={`/v/${card.slug}`}
            draggable={false}
            aria-label={`${card.name}, VTuber número ${card.dexNumber}`}
            onClick={(e) => {
              // En otra pestaña, esta no va a ningún sitio.
              if (!(e.ctrlKey || e.metaKey || e.shiftKey) && !seAbre()) {
                e.preventDefault();
              }
            }}
            className="absolute transition-transform duration-150 hover:-translate-y-1 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-dex-accent motion-reduce:transition-none"
            style={style}
          >
            {carta}
          </Link>
        );
      })}
    </div>
  );
}
