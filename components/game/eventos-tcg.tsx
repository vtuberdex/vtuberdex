// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
"use client";
/** Las cartas de evento que se consiguen ahora, en el menú: en abanico y con el día en que se acaban. */
import Link from "next/link";
import type { CSSProperties } from "react";

import type { DefCarta } from "@/lib/tcg/tipos";
import { fechaLarga } from "@/shared/tcg-dias.mjs";

import { MiniCarta } from "./mini-carta";
import "./eventos-tcg.css";

/** Las que caben en el abanico. */
const A_LA_VISTA = 3;

/** `cartas`: primero las que antes se acaban. `tengo`: copias por código. */
export function EventosTcg({ cartas, tengo }: Readonly<{ cartas: DefCarta[]; tengo: Record<string, number> }>) {
  const [primera] = cartas;
  const mias = cartas.filter((c) => tengo[c.codigo]).length;
  const vistas = cartas.slice(0, A_LA_VISTA);
  const una = cartas.length === 1;
  const dia = fechaLarga(primera.evento?.hasta ?? "");
  const juntas = cartas.every((c) => c.evento?.hasta === primera.evento?.hasta);
  return (
    <section className="evt" aria-label="Cartas de evento">
      <ul className="evt-abanico" aria-hidden="true">
        {vistas.map((c, i) => (
          <li key={c.codigo} style={{ "--i": i - (vistas.length - 1) / 2 } as CSSProperties}>
            <MiniCarta def={c} />
          </li>
        ))}
      </ul>
      <div className="evt-texto">
        <h2>{una ? primera.nombre : `${cartas.length} cartas de evento`}</h2>
        <p>
          {una
            ? `Carta de evento, solo hasta el ${dia}. ${mias ? "Ya la tienes." : "Todavía no la tienes."}`
            : `${juntas ? "Solo hasta el" : "La primera se va el"} ${dia}. Tienes ${mias} de ${cartas.length}.`}
        </p>
        <Link href="/game/album#evento">Ver en el álbum</Link>
      </div>
    </section>
  );
}
