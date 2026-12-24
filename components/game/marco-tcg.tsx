// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
"use client";
/** El marco que da ganar la guerra de facciones, alrededor de una carta, y el emblema suelto. */
import type { CSSProperties, ReactNode } from "react";

import type { Faccion } from "@/lib/tcg/guerra";
import { huella } from "@/lib/tcg/misiones";

import "./marco-tcg.css";

/** Las facciones no tienen color en el catálogo: cada una saca el suyo de su slug, siempre el mismo. */
export const tonoDe = (slug: string) => huella(`tono:${slug}`) % 360;

export function Emblema({ faccion: { nombre, icono } }: { faccion: Faccion }) {
  return (
    <span className="mar-emblema" aria-hidden="true">
      <b>{nombre[0]}</b>
      {icono ? <img src={icono} alt="" draggable={false} onLoad={(e) => e.currentTarget.parentElement?.setAttribute("data-listo", "")} onError={(e) => void (e.currentTarget.style.display = "none")} /> : null}
    </span>
  );
}

/** Sin marco no envuelve nada: la carta queda igual que siempre. */
export function ConMarco({ faccion, children }: { faccion: Faccion | null | undefined; children: ReactNode }) {
  return faccion ? (
    <span className="mar" style={{ "--tono": tonoDe(faccion.slug) } as CSSProperties} title={`Marco de ${faccion.nombre}`}>
      {children}
      <Emblema faccion={faccion} />
    </span>
  ) : (
    children
  );
}
