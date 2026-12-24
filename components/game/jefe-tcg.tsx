// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
"use client";
/** El jefe de la semana: su cartel en el menú y su entrada al empezar el duelo. */
import { useEffect, useState } from "react";

import type { JefeDeLaSemana } from "@/app/game/_servidor/jefe";
import type { DefCarta } from "@/lib/tcg/tipos";

import { MiniCarta } from "./mini-carta";
import { sonar } from "./sonidos";
import "./jefe-tcg.css";

export function CartelJefe({ jefe: { carta, pv, sobres, vencido }, bloqueado, retar }: { jefe: JefeDeLaSemana; bloqueado: boolean; retar: () => void }) {
  return (
    <section className="jef" data-vencido={vencido || undefined} aria-label="Jefe de la semana">
      <div className="jef-carta" aria-hidden="true">
        <MiniCarta def={carta} />
        {vencido ? <span>Vencido</span> : null}
      </div>
      <div className="jef-texto">
        <p>Jefe de la semana</p>
        <h2>{carta.nombre}</h2>
        <p>{vencido ? "Ya cobraste sus sobres. El lunes llega otro." : `${pv} PV y mazo propio. Vencerlo da ${sobres} sobres.`}</p>
        <button type="button" disabled={bloqueado} onClick={retar}>
          {vencido ? "Retarlo otra vez" : "Retarlo"}
        </button>
      </div>
    </section>
  );
}

const ENTRADA_MS = 2900;

/** Entra de golpe antes de la mano inicial y se quita solo; un toque lo salta. */
export function EntradaJefe({ carta }: { carta: DefCarta }) {
  const [viva, setViva] = useState(true);
  useEffect(() => {
    sonar("carga_epica");
    const golpe = setTimeout(() => sonar("revelar_epica"), 900);
    const fin = setTimeout(() => setViva(false), ENTRADA_MS);
    return () => {
      clearTimeout(golpe);
      clearTimeout(fin);
    };
  }, []);
  return viva ? (
    <button type="button" className="jef-entrada" onClick={() => setViva(false)} aria-label={`${carta.nombre}, jefe de la semana. Tocar para seguir.`}>
      <span className="jef-franja" aria-hidden="true" />
      <span className="jef-franja" aria-hidden="true" />
      <span className="jef-foco">
        <MiniCarta def={carta} />
      </span>
      <strong>{carta.nombre}</strong>
    </button>
  ) : null;
}
