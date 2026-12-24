// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/** Nivel de maestría de una carta: cinco estrellas de cuatro puntas, las ganadas encendidas. */
import type { CSSProperties } from "react";

import { NIVELES_DE_MAESTRIA } from "@/lib/tcg/maestria";

import "./estrellas.css";

export function Estrellas({ nivel }: { nivel: number }) {
  return (
    <span className="vtd-estrellas" role="img" aria-label={`Maestría ${nivel} de ${NIVELES_DE_MAESTRIA.length}`}>
      {NIVELES_DE_MAESTRIA.map((n, i) => (
        <svg key={n} viewBox="-12 -16 24 32" data-on={i < nivel || undefined} style={{ "--i": i } as CSSProperties} aria-hidden="true">
          <path d="M0 -15Q2 -2 11 0Q2 2 0 15Q-2 2 -11 0Q-2 -2 0 -15Z" />
        </svg>
      ))}
    </span>
  );
}
