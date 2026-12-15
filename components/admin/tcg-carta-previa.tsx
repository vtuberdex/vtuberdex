// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
"use client";
/**
 * La carta del TCG dibujada con lo que se está asignando, antes de guardar. Usa el MISMO dibujo 2D
 * que la mesa y el constructor de mazos (`dibujarCarta`), así que lo que se ve aquí es lo que se verá
 * al jugar. Las imágenes salen de la caché del juego y la carta se repinta cuando llegan.
 */
import { useEffect, useRef, useState } from "react";

import { ALTO, ANCHO, dibujarCarta } from "@/components/game/dibujar-carta";
import { cargarImagen, imagenLista } from "@/components/game/imagenes";
import type { DefCarta } from "@/lib/tcg/tipos";

const ESCALA = 0.75;

export function CartaPrevia({ def }: Readonly<{ def: DefCarta }>) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [, setCargadas] = useState(0);
  useEffect(() => {
    const c = ref.current;
    const ctx = c?.getContext("2d");
    if (!ctx) {
      return;
    }
    const arte = imagenLista(def.imagen);
    const emblemas = (def.emblemas ?? []).map((e) => imagenLista(e.icono));
    dibujarCarta(ctx, def, { arte, emblemas }, undefined, ESCALA);
    const faltan = [
      ...(!arte && def.imagen ? [def.imagen] : []),
      ...(def.emblemas ?? []).filter((e, i) => !emblemas[i] && e.icono).map((e) => e.icono),
    ];
    for (const url of faltan) {
      void cargarImagen(url).then((img) => img && setCargadas((n) => n + 1));
    }
  });
  return (
    <canvas
      ref={ref}
      width={ANCHO * ESCALA}
      height={ALTO * ESCALA}
      className="h-auto w-full max-w-[270px] rounded-xl"
      role="img"
      aria-label={`Vista previa: ${def.nombre}. ${def.texto}`}
    />
  );
}
