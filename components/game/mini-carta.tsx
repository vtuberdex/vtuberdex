// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
"use client";
/** Una carta en miniatura: el mismo dibujo 2D de la mesa, repintado según llegan sus imágenes. También su reverso y el tablero. */
import { useLayoutEffect, useRef, useState } from "react";

import type { DefCarta } from "@/lib/tcg/tipos";

import { tableroPorId } from "./cosmeticos";
import { ALTO, ANCHO, dibujarCarta, dibujarDorso, type Vivo } from "./dibujar-carta";
import { imagenesDeCarta } from "./imagenes";

/**
 * Resolución de las miniaturas. Se ven a ~150-220 px de ancho; a 0.5 (180 px) el texto salía
 * estirado y borroso en pantallas de alta densidad, así que se pintan a tamaño completo (360 px).
 */
const ESCALA_MINI = 1;

/** `vivo`: cómo está en la mesa; se dibuja con la cara de mesa, de números grandes. */
export function MiniCarta({ def, vivo }: { def: DefCarta; vivo?: Vivo }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [, setCargadas] = useState(0);
  // Antes de pintar la página: si no, la carta aparece un instante en blanco (se nota en el álbum y los sobres).
  useLayoutEffect(() => {
    const c = ref.current;
    if (!c) {
      return;
    }
    const imgs = imagenesDeCarta(def, () => setCargadas((n) => n + 1));
    dibujarCarta(c.getContext("2d") as CanvasRenderingContext2D, def, imgs, vivo, ESCALA_MINI, vivo ? "mesa" : "completa");
  });
  return (
    <canvas
      ref={ref}
      width={ANCHO * ESCALA_MINI}
      height={ALTO * ESCALA_MINI}
      className="h-auto w-full rounded-lg"
      role="img"
      aria-label={`${def.nombre} (coste ${def.coste}): ${def.texto}`}
    />
  );
}

/** El dorso, con las mismas medidas que la carta; `reverso`: el cosmético que lleva puesto. */
export function Dorso({ reverso }: { reverso?: string | null }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => {
    const ctx = ref.current?.getContext("2d");
    if (ctx) {
      dibujarDorso(ctx, ESCALA_MINI, reverso);
    }
  }, [reverso]);
  return <canvas ref={ref} width={ANCHO * ESCALA_MINI} height={ALTO * ESCALA_MINI} className="h-auto w-full rounded-lg" aria-hidden="true" />;
}

/** El tablero de la tienda, llenando a su contenedor. */
export function FondoDeTablero({ tablero }: { tablero: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => {
    const c = ref.current;
    if (!c) {
      return;
    }
    const pintar = () => {
      const densidad = Math.min(window.devicePixelRatio || 1, 2);
      c.width = Math.round(c.clientWidth * densidad);
      c.height = Math.round(c.clientHeight * densidad);
      const ctx = c.getContext("2d");
      if (ctx && c.width && c.height) {
        tableroPorId(tablero)?.pintar(ctx, c.width, c.height);
      }
    };
    pintar();
    window.addEventListener("resize", pintar);
    return () => window.removeEventListener("resize", pintar);
  }, [tablero]);
  return <canvas ref={ref} className="absolute inset-0 h-full w-full" aria-hidden="true" />;
}
