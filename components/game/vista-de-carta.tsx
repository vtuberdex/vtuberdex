// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
"use client";
/**
 * Reconocer una carta de la lista del mazo sin abrirla (mad, 2026-12-28): un recorte de su dibujo en la fila, siempre a la
 * vista (en pantallas táctiles no hay puntero), y la carta entera al pasar el ratón o llegar con el teclado.
 */
import { memo } from "react";

import type { DefCarta } from "@/lib/tcg/tipos";

import { MiniCarta } from "./mini-carta";

const ANCHO = 260;
/** 360×504, la proporción de `dibujarCarta`. */
const ALTO = ANCHO * 1.4;
const MARGEN = 8;

/**
 * El recorte deja fuera el marco y el Coste, que la fila ya dice: a este tamaño lo que se reconoce es la cara. Con `memo`
 * porque `MiniCarta` se repinta en cada render y aquí hay una por fila: escribir el nombre del mazo las pintaría todas.
 */
export const Miniatura = memo(function Miniatura({ def }: { def: DefCarta }) {
  return (
    <span className="relative block h-10 w-10 shrink-0 overflow-hidden rounded-md bg-slate-950" aria-hidden="true">
      <span className="absolute -left-[35%] -top-[28%] block w-[170%]">
        <MiniCarta def={def} />
      </span>
    </span>
  );
});

type Caja = Pick<DOMRect, "left" | "top" | "bottom" | "height">;

/** A la izquierda de la fila, sin taparla ni salirse; si ahí no cabe (ventana angosta), encima o debajo, donde haya más sitio. */
export function sitioDeVista(fila: Caja, ventana: { ancho: number; alto: number }): { left: number; top: number } {
  const left = fila.left - ANCHO - 12;
  if (left >= MARGEN) {
    const top = fila.top + fila.height / 2 - ALTO / 2;
    return { left, top: Math.max(MARGEN, Math.min(top, ventana.alto - ALTO - MARGEN)) };
  }
  const debajo = ventana.alto - fila.bottom >= fila.top;
  return { left: Math.max(MARGEN, (ventana.ancho - ANCHO) / 2), top: debajo ? fila.bottom + MARGEN : fila.top - ALTO - MARGEN };
}

/** No recibe el puntero: si lo tapara, la fila lo perdería y la carta parpadearía. */
export function VistaDeCarta({ def, fila }: Readonly<{ def: DefCarta; fila: Caja }>) {
  return (
    <div
      className="pointer-events-none fixed z-40 drop-shadow-[0_24px_48px_rgba(0,0,0,0.8)]"
      style={{ width: ANCHO, ...sitioDeVista(fila, { ancho: window.innerWidth, alto: window.innerHeight }) }}
      data-testid="vista-de-carta"
      aria-hidden="true"
    >
      <MiniCarta def={def} />
    </div>
  );
}
