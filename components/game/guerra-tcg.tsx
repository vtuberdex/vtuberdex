// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
"use client";
/** La guerra de facciones en el menú: elegir bando y ver quién va ganando. */
import { useState, type CSSProperties } from "react";

import type { FinDeGuerra, GuerraDeLaSemana } from "@/app/game/_servidor/guerra";

import { pedirCuenta } from "./cuenta-tcg";
import { ConMarco, Emblema } from "./marco-tcg";
import { sonar } from "./sonidos";
import "./guerra-tcg.css";

export function GuerraTcg({ inicial }: { inicial: GuerraDeLaSemana }) {
  const [elegida, setElegida] = useState<GuerraDeLaSemana | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Lo que llega del menú tras un duelo manda; lo de aquí solo cubre hasta entonces.
  const { bandos, mio, fansParaElMarco } = inicial.mio || !elegida ? inicial : elegida;
  const [a, b] = bandos;
  const total = a.puntos + b.puntos;
  const suyo = bandos.find((x) => x.slug === mio?.faccion);
  const unirse = async (faccion: string) => {
    setOcupado(true);
    setError(null);
    try {
      setElegida(await pedirCuenta<GuerraDeLaSemana>("POST", "/api/game/guerra", { faccion }));
      sonar("revelar_epica");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setOcupado(false);
    }
  };
  return (
    <section className="gue" data-lado={suyo ? (suyo === a ? "a" : "b") : undefined} data-recien={elegida !== null || undefined} style={{ "--p": total ? a.puntos / total : 0.5 } as CSSProperties} aria-label="Guerra de facciones">
      <h2>Guerra de facciones</h2>
      <div className="gue-campo">
        {bandos.map((f, i) => (
          <div key={f.slug} className="gue-bando" data-lado={i ? "b" : "a"}>
            <Emblema faccion={f} />
            <strong>{f.nombre}</strong>
            <span>
              {f.puntos.toLocaleString("es-CL")} fans, {f.jugadores} {f.jugadores === 1 ? "jugador" : "jugadores"}
            </span>
            {suyo ? null : (
              <button type="button" disabled={ocupado} onClick={() => void unirse(f.slug)} aria-label={`Unirme a ${f.nombre}`}>
                {f.tuya ? "Unirme a la mía" : "Unirme"}
              </button>
            )}
          </div>
        ))}
      </div>
      <div className="gue-cuerda" aria-hidden="true" />
      <p>
        {suyo && mio
          ? mio.fans >= fansParaElMarco
            ? `Luchas por ${suyo.nombre} y llevas ${mio.fans} fans. Si gana el domingo, su marco es tuyo.`
            : `Luchas por ${suyo.nombre} y llevas ${mio.fans} de los ${fansParaElMarco} fans que hacen falta para su marco.`
          : "Elige bando hasta el domingo. Los fans que ganes cuentan para el tuyo, y la ganadora se lleva su marco."}
      </p>
      {error ? <p role="alert">{error}</p> : null}
    </section>
  );
}

/** Cómo acabó la de la semana pasada. */
export function AvisoDeGuerra({ fin: { faccion, gano, marco } }: { fin: FinDeGuerra }) {
  return (
    <div role="status" className="gue-fin" data-gano={gano || undefined}>
      {marco ? (
        <span className="gue-premio" aria-hidden="true">
          <ConMarco faccion={faccion}>
            <span className="gue-hueco" />
          </ConMarco>
        </span>
      ) : null}
      <p>
        <strong>{gano ? `${faccion.nombre} ganó la guerra` : `${faccion.nombre} perdió la guerra`}</strong>{" "}
        {marco ? "Su marco es tuyo. Se ve en tu perfil y en la clasificación." : gano ? "No llegaste a los fans que pedía su marco." : "Esta semana hay otra."}
      </p>
    </div>
  );
}
