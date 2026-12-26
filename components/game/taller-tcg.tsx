// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
"use client";
/**
 * La forja del álbum: gasta brillos y saca la carta que falta. Los brillos se juntan en el bolsillo vacío mientras el
 * servidor responde; con la respuesta, la carta sale de golpe girando sobre sí misma.
 */
import { useEffect, useRef, useState, type CSSProperties } from "react";

import type { Hueco } from "@/lib/tcg/album";
import { FABRICAR } from "@/lib/tcg/taller";
import type { DefCarta, Rareza } from "@/lib/tcg/tipos";
import { fechaLarga } from "@/shared/tcg-dias.mjs";

import { MiniCarta } from "./mini-carta";
import { sonar } from "./sonidos";
import "./taller-tcg.css";

export const UNA: Record<Rareza, string> = { normal: "Común", rara: "Rara", epica: "Épica", legendaria: "Legendaria" };
/** Lo que tardan en juntarse los brillos, aunque el servidor conteste antes. */
const CARGA_MS = 1700;
const MOTAS = 56;
const CHISPAS = 40;

export const brillos = (n: number) => `${n.toLocaleString("es-CL")} ${n === 1 ? "brillo" : "brillos"}`;

export function IconoBrillo() {
  return (
    <svg viewBox="-12 -16 24 32" width="13" height="18" aria-hidden="true">
      <path d="M0 -15Q2 -2 11 0Q2 2 0 15Q-2 2 -11 0Q-2 -2 0 -15Z" fill="currentColor" />
    </svg>
  );
}

/** Repartidas en espiral, siempre igual. */
const motas = (cuantas: number) =>
  Array.from({ length: cuantas }, (_, i) => {
    const angulo = i * 2.39996;
    const lejos = 190 + ((i * 53) % 150);
    return { "--x": `${Math.cos(angulo) * lejos}px`, "--y": `${Math.sin(angulo) * lejos}px`, "--i": i, "--t": `${3 + (i % 4) * 2}px` } as CSSProperties;
  });

/** El del bolsillo de una carta de evento en el álbum. */
const ROJO_DE_EVENTO = "#ff4d6d";

type Props = { hueco: Hueco; tengo: number; color: string; fabricar: () => Promise<DefCarta>; cerrar: () => void };

export function Forja({ hueco, tengo, color, fabricar, cerrar }: Props) {
  const dialogo = useRef<HTMLDialogElement>(null);
  const [fase, setFase] = useState<"lista" | "carga" | "sale">("lista");
  const [carta, setCarta] = useState<DefCarta | null>(null);
  const [error, setError] = useState<string | null>(null);
  const coste = FABRICAR[hueco.rareza];
  // El álbum se actualiza al fabricar y lo que se tiene baja: aquí vale lo que había al abrir.
  const [tenia] = useState(tengo);
  const falta = Math.max(0, coste - tenia);

  useEffect(() => {
    const nodo = dialogo.current;
    nodo?.showModal();
    return () => nodo?.close();
  }, []);

  const empezar = async () => {
    setError(null);
    setFase("carga");
    sonar(`carga_${hueco.rareza}`);
    const espera = new Promise((r) => setTimeout(r, CARGA_MS));
    try {
      const def = await fabricar();
      await espera;
      setCarta(def);
      setFase("sale");
      sonar(`revelar_${hueco.rareza}`);
    } catch (e) {
      setError((e as Error).message);
      setFase("lista");
    }
  };

  const nombre = hueco.hasta
    ? `Carta de evento ${UNA[hueco.rareza].toLowerCase()}`
    : hueco.numero === null
      ? `Carta de apoyo ${UNA[hueco.rareza].toLowerCase()}`
      : `${UNA[hueco.rareza]} n.º ${hueco.numero}`;
  return (
    <dialog
      ref={dialogo}
      className="frj"
      data-fase={fase}
      style={{ "--color": hueco.hasta ? ROJO_DE_EVENTO : color } as CSSProperties}
      aria-labelledby="frj-titulo"
      onCancel={(e) => {
        e.preventDefault();
        if (fase !== "carga") {
          cerrar();
        }
      }}
    >
      <div className="frj-escena">
        <div className="frj-rayos" aria-hidden="true" />
        <div className="frj-molde" aria-hidden="true">
          <span>{hueco.hasta ? "Evento" : hueco.numero === null ? "Apoyo" : String(hueco.numero).padStart(3, "0")}</span>
        </div>
        {fase === "carga" ? (
          <div className="frj-motas" aria-hidden="true">
            {motas(MOTAS).map((estilo, i) => (
              <i key={i} style={estilo} />
            ))}
          </div>
        ) : null}
        {carta ? (
          <>
            <div className="frj-carta">
              <MiniCarta def={carta} />
            </div>
            <div className="frj-golpe" aria-hidden="true">
              <b />
              <b />
              {motas(CHISPAS).map((estilo, i) => (
                <i key={i} style={estilo} />
              ))}
            </div>
          </>
        ) : null}
      </div>
      <div className="frj-pie">
        <h2 id="frj-titulo" aria-live="polite">
          {carta ? carta.nombre : nombre}
        </h2>
        {carta ? null : (
          <p>
            {hueco.falta ??
              (falta
                ? `Fabricarla cuesta ${brillos(coste)} y tienes ${tenia.toLocaleString("es-CL")}. Recicla repetidas para juntar los ${falta.toLocaleString("es-CL")} que faltan.`
                : `Tienes ${brillos(tenia)}.${hueco.numero === null ? "" : " Con el número puedes ver quién es en la VTuberDex."}`)}
          </p>
        )}
        {hueco.hasta && !carta ? <p>Solo se consigue hasta el {fechaLarga(hueco.hasta)}, aquí o en los sobres.</p> : null}
        {error ? <p role="alert">{error}</p> : null}
        <div className="frj-acciones">
          {!carta && !falta && !hueco.falta ? (
            <button type="button" className="frj-fabricar" disabled={fase === "carga"} onClick={() => void empezar()}>
              {fase === "carga" ? "Fabricando…" : `Fabricar por ${brillos(coste)}`}
            </button>
          ) : null}
          <button type="button" disabled={fase === "carga"} onClick={cerrar}>
            {carta ? "Ponerla en el álbum" : "Volver al álbum"}
          </button>
        </div>
      </div>
    </dialog>
  );
}
