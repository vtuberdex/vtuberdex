// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
"use client";
/**
 * ¿Cuántas columnas por hoja caben en el libro del catálogo?
 *
 * El libro se limita por ALTO (`--binder-chrome`), así que con dos hojas de 2x2 una pantalla ancha
 * dejaba franjas vacías a los lados. Aquí se mide el hueco que de verdad tiene el libro (todo el
 * ancho del catálogo × el alto que le deja `--binder-chrome`) y se eligen las columnas que lo llenan
 * (`columnasParaProporcion`). Como `useSingleSheet`, la decisión la toma el CATÁLOGO: cambia cuántas
 * cartas pide a la API, no solo cómo se dibujan.
 *
 * `medida` es la `ref` del elemento que marca ese hueco. Sin `ResizeObserver` (jsdom, navegadores
 * viejos) y en celular quedan las columnas de serie. El servidor no tiene viewport: el primer
 * render (y el HTML) usan las de serie y el cliente corrige al montar.
 */
import { useEffect, useState } from "react";

import { BINDER } from "@/components/card3d-config";
import { columnasParaProporcion } from "@/components/card-binder-layout";

export function useColumnasDelLibro(single: boolean): {
  columnas: number;
  medida: (nodo: HTMLElement | null) => void;
} {
  const [nodo, setNodo] = useState<HTMLElement | null>(null);
  const [columnas, setColumnas] = useState<number>(BINDER.columns);

  useEffect(() => {
    if (!nodo || typeof ResizeObserver === "undefined") {
      return undefined;
    }
    const medir = () => {
      const { width, height } = nodo.getBoundingClientRect();
      setColumnas(
        height > 0 ? columnasParaProporcion(width / height) : BINDER.columns,
      );
    };
    medir();
    const observador = new ResizeObserver(medir);
    observador.observe(nodo);
    return () => observador.disconnect();
  }, [nodo]);

  return { columnas: single ? BINDER.columns : columnas, medida: setNodo };
}
