// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
"use client";
/** La carta destacada de la semana en el menú: gira bajo un foco y dice por qué conviene abrir sobres ahora. */
import type { DefCarta } from "@/lib/tcg/tipos";

import { Dorso, MiniCarta } from "./mini-carta";
import "./destacada-tcg.css";

export function DestacadaTcg({ carta, copias }: Readonly<{ carta: DefCarta; copias: number }>) {
  return (
    <section className="des" aria-label="Carta destacada de la semana">
      <div className="des-foco" aria-hidden="true">
        <div className="des-carta">
          <span>
            <MiniCarta def={carta} />
          </span>
          <span>
            <Dorso />
          </span>
        </div>
      </div>
      <div className="des-texto">
        <p>Destacada de la semana</p>
        <h2>{carta.nombre}</h2>
        <p>Hasta el domingo sale mucho más en los sobres.{copias ? ` Tienes ${copias}.` : " Todavía no la tienes."}</p>
      </div>
    </section>
  );
}
