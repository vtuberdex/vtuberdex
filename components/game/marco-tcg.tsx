// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
"use client";
/** El marco alrededor de una carta y su emblema suelto: el de una facción (ganar su guerra) o uno de la tienda. */
import type { CSSProperties, ReactNode } from "react";

import type { MarcoPuesto } from "@/lib/tcg/guerra";
import { huella } from "@/lib/tcg/misiones";
import { cosmeticoPorId } from "@/shared/tcg-cosmeticos.mjs";

import "./marco-tcg.css";

/** Las facciones no tienen color en el catálogo: cada una saca el suyo de su slug, siempre el mismo. */
export const tonoDe = (slug: string) => huella(`tono:${slug}`) % 360;

export function Emblema({ marco }: { marco: MarcoPuesto }) {
  if (typeof marco === "string") {
    return <span className="mar-emblema" data-emblema={cosmeticoPorId(marco)?.coleccion} aria-hidden="true" />;
  }
  const { nombre, icono } = marco;
  return (
    <span className="mar-emblema" aria-hidden="true">
      <b>{nombre[0]}</b>
      {icono ? <img src={icono} alt="" draggable={false} onLoad={(e) => e.currentTarget.parentElement?.setAttribute("data-listo", "")} onError={(e) => void (e.currentTarget.style.display = "none")} /> : null}
    </span>
  );
}

/** Sin marco no envuelve nada: la carta queda igual que siempre. */
export function ConMarco({ marco, children }: { marco: MarcoPuesto | null | undefined; children: ReactNode }) {
  if (!marco) {
    return children;
  }
  const deTienda = typeof marco === "string" ? cosmeticoPorId(marco) : null;
  return (
    <span
      className="mar"
      data-marco={deTienda?.coleccion}
      style={typeof marco === "string" ? undefined : ({ "--tono": tonoDe(marco.slug) } as CSSProperties)}
      title={typeof marco === "string" ? deTienda?.nombre : `Marco de ${marco.nombre}`}
    >
      {children}
      <Emblema marco={marco} />
    </span>
  );
}
