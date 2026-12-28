// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
"use client";
/**
 * La mano del tutorial: hace sobre la mesa el arrastre que el paso pide, con una carta que de verdad se puede mover.
 * Se aparta en cuanto el jugador toca la mesa, para no taparle su propio gesto.
 */
import { useEffect, useState, type RefObject } from "react";

import type { Arrastre } from "@/lib/tcg/tutorial";

import type { MesaTres } from "./mesa-3d";
import "./mano-guia.css";

/** Una vuelta de la animación (igual que en `mano-guia.css`): en cada una se vuelve a mirar dónde quedó la carta. */
const VUELTA_MS = 2600;

type Punto = { x: number; y: number };
type Mesa = Pick<MesaTres, "proyectar" | "proyectarLado">;

/** El camino del gesto: una curva suave, combada hacia arriba como la flecha de ataque. */
export function caminoDe(mesa: Mesa, { carta, hasta }: Arrastre): string | null {
  const desde = mesa.proyectar(carta);
  const fin: Punto | null = hasta ? mesa.proyectar(hasta) : mesa.proyectarLado(hasta === null ? 1 : 0);
  if (!desde || !fin) {
    return null;
  }
  const n = (v: number) => Math.round(v);
  const medio = { x: (desde.x + fin.x) / 2 + (fin.y - desde.y) * 0.18, y: (desde.y + fin.y) / 2 };
  return `M${n(desde.x)} ${n(desde.y)}Q${n(medio.x)} ${n(medio.y)} ${n(fin.x)} ${n(fin.y)}`;
}

export function ManoGuia({ mesa, carta, hasta }: { mesa: RefObject<Mesa | null> } & Arrastre) {
  const [vuelta, setVuelta] = useState<{ n: number; camino: string | null }>({ n: 0, camino: null });
  const [tocando, setTocando] = useState(false);
  useEffect(() => {
    const mirar = () => setVuelta((v) => ({ n: v.n + 1, camino: mesa.current && caminoDe(mesa.current, { carta, hasta }) }));
    // La carta puede estar volando a su sitio: la primera vuelta espera a que llegue.
    const primera = setTimeout(mirar, 700);
    const t = setInterval(mirar, VUELTA_MS);
    return () => {
      clearTimeout(primera);
      clearInterval(t);
    };
  }, [mesa, carta, hasta]);
  useEffect(() => {
    const pulsa = () => setTocando(true);
    const suelta = () => setTocando(false);
    window.addEventListener("pointerdown", pulsa);
    window.addEventListener("pointerup", suelta);
    window.addEventListener("pointercancel", suelta);
    return () => {
      window.removeEventListener("pointerdown", pulsa);
      window.removeEventListener("pointerup", suelta);
      window.removeEventListener("pointercancel", suelta);
    };
  }, []);
  if (!vuelta.camino || tocando) {
    return null;
  }
  return (
    <div className="guia" key={vuelta.n} aria-hidden="true">
      <svg className="guia-estela">
        <path d={vuelta.camino} pathLength={1} />
      </svg>
      <div className="guia-mano" style={{ offsetPath: `path("${vuelta.camino}")` }}>
        <i />
        <svg viewBox="0 0 48 60" width="48" height="60">
          <path
            d="M17 4c3 0 5 2 5 5v17l3-1c2-1 5 0 6 2 2-1 5 0 6 2 3-1 6 1 6 5v9c0 9-5 14-14 14-7 0-11-3-14-8L6 36c-2-3-1-6 1-7s5 0 6 2l-1 1V9c0-3 2-5 5-5Z"
            fill="#fff8e6"
            stroke="#120b24"
            strokeWidth="2.5"
            strokeLinejoin="round"
          />
          <path d="M22 26v9M31 27v7M37 29v6" stroke="#120b24" strokeWidth="2" strokeLinecap="round" />
        </svg>
      </div>
    </div>
  );
}
