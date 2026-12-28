// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
"use client";
/** Los logros del perfil, como insignias de suscriptor. En el tuyo, tocar una conseguida pone su título. */
import type { CSSProperties } from "react";

import type { AvanceDeLogro } from "@/lib/tcg/logros";

import "./logros-tcg.css";

/** El dibujo de cada una, en un cuadro de 24. */
const DIBUJO: Record<string, string> = {
  debut: "M8 5.5v13l11-6.5Z",
  clip: "M4 9h16v10H4ZM4 9l1-4 15 1.5M9 5.3 7.5 9M14 5.8 12.5 9M10 12.5v3l3-1.5Z",
  habitual: "M4 11.5 12 5l8 6.5M6.5 10v9h11v-9M10.5 19v-5h3v5",
  veterano: "M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16ZM12 7.5V12l3 2",
  colaboracion: "M4 5h10v8H9l-3 3v-3H4ZM16.5 9H20v7h-2v3l-3-3h-4.5v-1",
  circuitos: "M7 7h10v10H7ZM10 4v3M14 4v3M10 17v3M14 17v3M4 10h3M4 14h3M17 10h3M17 14h3M13 7l-2.5 4.5h3L11 17",
  jefes: "M12 4.5c-4 0-6.5 2.7-6.5 6.3 0 2.4 1.2 3.9 2.5 4.8V19h8v-3.4c1.3-.9 2.5-2.4 2.5-4.8 0-3.6-2.5-6.3-6.5-6.3ZM9.2 11.5h.1M14.7 11.5h.1M10.5 16.5V19M13.5 16.5V19M4 4l2.5 2M20 4l-2.5 2",
  copa: "M7.5 4.5h9v5a4.5 4.5 0 0 1-9 0ZM7.5 6H4.5c0 3 1 4.5 3.3 4.8M16.5 6h3c0 3-1 4.5-3.3 4.8M12 14v3.5M8.5 19.5h7",
  racha5: "M12 4c1 3.5 5 5 5 10a5 5 0 0 1-10 0c0-2 1-3.5 2-4.5.4 1.4 1 2 1.8 2.2C10.5 9 10.5 6.5 12 4Z",
  racha10: "M13.5 3 6 13.5h5L9.5 21 18 10h-5.5Z",
  semana: "M5 6.5h14V19H5ZM5 10.5h14M8.5 4v4M15.5 4v4M9 14.5l2.2 2.2L15.5 13",
  mes: "M12 14.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5ZM7.5 16.5a6.4 6.4 0 0 1 0-9M16.5 7.5a6.4 6.4 0 0 1 0 9M4.8 19.2a10 10 0 0 1 0-14.4M19.2 4.8a10 10 0 0 1 0 14.4",
  raid: "M4.5 6l5 6-5 6M10 6l5 6-5 6M15.5 6l4.5 6-4.5 6",
  hiatus: "M12 4v8M7.5 7a7 7 0 1 0 9 0",
  coleccion: "M4.5 8l7-2 3.5 11.5-7 2ZM14 5.5l5.5 1.5-3 10.5",
  archivo: "M4 5h16v4H4ZM5.5 9v10h13V9M10 12.5h4",
  leyendas: "M12 3.5l2.5 5.6 6 .6-4.5 4 1.3 6L12 16.6 6.7 19.7l1.3-6-4.5-4 6-.6Z",
  oshi: "M12 19.5C6 15.5 4 12.5 4 9.5A4 4 0 0 1 12 8a4 4 0 0 1 8 1.5c0 3-2 6-8 10Z",
  partner: "M12 3.5l2.3 1.9 3-.2.7 2.9 2.5 1.6-1.1 2.8 1.1 2.8-2.5 1.6-.7 2.9-3-.2L12 21.5l-2.3-1.9-3 .2-.7-2.9-2.5-1.6 1.1-2.8-1.1-2.8L6 8.1l.7-2.9 3 .2ZM8.5 12.5l2.5 2.5 4.5-5",
  estrella: "M4.5 17.5 3.5 8l5 3.5L12 5l3.5 6.5 5-3.5-1 9.5ZM5 20.5h14",
  podio: "M9 20V8h6v12M3.5 20v-7H9M15 11h5.5v9ZM3.5 20h17",
};

export function Insignia({ id, dificil }: { id: string; dificil?: boolean }) {
  return (
    <span className="log-insignia" data-dificil={dificil} aria-hidden="true">
      <svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
        <path d={DIBUJO[id]} />
      </svg>
    </span>
  );
}

type Props = {
  logros: AvanceDeLogro[];
  /** El logro cuyo título lleva puesto. */
  puesto: string | null;
  /** Solo en el perfil propio. `null` = quitárselo. */
  llevar?: (id: string | null) => void;
};

export function LogrosTcg({ logros, puesto, llevar }: Props) {
  const conseguidos = logros.filter((l) => l.desde !== null).length;
  return (
    <section className="log">
      <h2>Logros</h2>
      <p>
        {conseguidos} de {logros.length}.{" "}
        {llevar ? "Cada uno da un título: toca una insignia conseguida para llevarlo junto a tu nombre. Las doradas traen además un sobre." : "Cada uno da un título."}
      </p>
      <ul>
        {logros.map(({ id, titulo, texto, meta, hecho, desde, sobre }, i) => {
          const suyo = desde !== null;
          const lleva = puesto === id;
          const contenido = (
            <>
              <Insignia id={id} dificil={sobre} />
              <span className="log-texto">
                <strong>{titulo}</strong>
                <span>{texto}</span>
                {!suyo && meta > 1 ? (
                  <span className="log-avance" style={{ "--p": hecho / meta } as CSSProperties}>
                    {hecho} de {meta}
                  </span>
                ) : null}
                {lleva && llevar ? <span className="log-lleva">Es tu título</span> : null}
              </span>
            </>
          );
          return (
            <li key={id} data-suyo={suyo} data-lleva={lleva} style={{ "--i": i } as CSSProperties}>
              {suyo && llevar ? (
                <button type="button" aria-pressed={lleva} onClick={() => llevar(lleva ? null : id)}>
                  {contenido}
                </button>
              ) : (
                <div>{contenido}</div>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
