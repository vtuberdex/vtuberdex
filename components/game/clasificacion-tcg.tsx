// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
"use client";
/** `/game/clasificacion`: la temporada del mes, con los tres primeros en el podio con su carta. */
import Link from "next/link";
import { useEffect, useState, type CSSProperties } from "react";

import type { Clasificacion, FilaDeTabla } from "@/app/game/_servidor/temporadas";
import { DIVISIONES, FANS, FANS_POR_DIA, mesDe, nivelDeDivision } from "@/lib/tcg/temporadas";

import { pedirCuenta } from "./cuenta-tcg";
import { ConMarco, Emblema } from "./marco-tcg";
import { Dorso, MiniCarta } from "./mini-carta";
import "./clasificacion-tcg.css";

const sobres = (n: number) => (n === 1 ? "1 sobre" : `${n} sobres`);
const fans = (n: number) => `${n.toLocaleString("es-CL")} ${n === 1 ? "fan" : "fans"}`;
const division = (n: number) => DIVISIONES[nivelDeDivision(n)];

/** Cuánto lleva y cuánto falta para la división siguiente. */
function MiTemporada({ fila }: { fila: FilaDeTabla }) {
  const nivel = nivelDeDivision(fila.fans);
  const actual = DIVISIONES[nivel];
  const siguiente = DIVISIONES.at(nivel + 1);
  const p = siguiente ? (fila.fans - actual.desde) / (siguiente.desde - actual.desde) : 1;
  return (
    <section className="cla-mia" style={{ "--color": actual.color, "--siguiente": siguiente?.color ?? actual.color, "--p": p } as CSSProperties} aria-label="Tu temporada">
      <p>
        <strong>{actual.nombre}</strong> Vas {fila.puesto}.º con {fans(fila.fans)}
      </p>
      <div className="cla-barra" role="progressbar" aria-label="Hacia la división siguiente" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(p * 100)} />
      <p>
        {siguiente ? `Faltan ${fans(siguiente.desde - fila.fans)} para ${siguiente.nombre}. ` : "Es la división más alta. "}
        {actual.sobres ? `Si el mes cierra así, te llevas ${sobres(actual.sobres)}.` : "Desde Indie, al cerrar el mes hay sobres."}
      </p>
    </section>
  );
}

function Podio({ filas }: { filas: FilaDeTabla[] }) {
  return (
    <ol className="cla-podio">
      {filas.map((f, i) => (
        <li key={f.slug} data-lugar={i + 1}>
          <Link href={`/game/perfil/${encodeURIComponent(f.slug)}`}>
            <span className="cla-carta" aria-hidden="true">
              <ConMarco faccion={f.marco}>{f.carta ? <MiniCarta def={f.carta} /> : <Dorso />}</ConMarco>
            </span>
            <span className="cla-peana">
              <b>{f.puesto}</b>
              <strong>{f.nombre}</strong>
              {f.titulo ? <i>{f.titulo}</i> : null}
              <span>{fans(f.fans)}</span>
            </span>
          </Link>
        </li>
      ))}
    </ol>
  );
}

function Fila({ f, tope }: { f: FilaDeTabla; tope: number }) {
  const d = division(f.fans);
  return (
    <tr data-yo={f.yo} style={{ "--color": d.color, "--p": tope ? f.fans / tope : 0 } as CSSProperties}>
      <td>{f.puesto}</td>
      <th scope="row">
        {f.marco ? <Emblema faccion={f.marco} /> : null}
        <Link href={`/game/perfil/${encodeURIComponent(f.slug)}`}>{f.nombre}</Link>
        {f.titulo ? <i>{f.titulo}</i> : null}
      </th>
      <td className="cla-division">{d.nombre}</td>
      <td>{f.victorias}</td>
      <td className="cla-fans">{f.fans.toLocaleString("es-CL")}</td>
    </tr>
  );
}

export function ClasificacionTcg() {
  const [datos, setDatos] = useState<Clasificacion | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let vivo = true;
    pedirCuenta<Clasificacion>("GET", "/api/game/clasificacion")
      .then((r) => vivo && setDatos(r))
      .catch((e: Error) => vivo && setError(e.message));
    return () => {
      vivo = false;
    };
  }, []);

  const tabla = datos?.tabla ?? [];
  const tope = tabla[0]?.fans ?? 0;
  return (
    <main className="cla">
      <header className="cla-cabecera">
        <Link href="/game">Volver al juego</Link>
        <Link href="/game/perfil">Mi perfil</Link>
      </header>
      {error ? <p role="alert">{error}</p> : !datos ? <p role="status">Buscando la tabla…</p> : null}
      {datos ? (
        <>
          <div className="cla-titulo">
            <h1>Temporada de {mesDe(datos.temporada)}</h1>
            <p>{datos.diasRestantes === 1 ? "Termina hoy." : `Quedan ${datos.diasRestantes} días.`} Los fans se ganan en el Duelo Aleatorio y contra la IA.</p>
          </div>
          {datos.yo ? <MiTemporada fila={datos.yo} /> : null}
          {tabla.length ? (
            <>
              <Podio filas={tabla.slice(0, 3)} />
              {tabla.length > 3 ? (
                <table className="cla-tabla">
                  <thead>
                    <tr>
                      <th scope="col">
                        <span className="sr-only">Puesto</span>
                      </th>
                      <th scope="col">Jugador</th>
                      <th scope="col" className="cla-division">
                        División
                      </th>
                      <th scope="col">Victorias</th>
                      <th scope="col">Fans</th>
                    </tr>
                  </thead>
                  <tbody>
                    {tabla.slice(3).map((f) => (
                      <Fila key={f.slug} f={f} tope={tope} />
                    ))}
                    {datos.yo && !tabla.some((f) => f.yo) ? <Fila f={datos.yo} tope={tope} /> : null}
                  </tbody>
                </table>
              ) : null}
            </>
          ) : (
            <p className="cla-vacio">Nadie ha jugado todavía este mes. La primera partida se lleva el primer puesto.</p>
          )}

          <section className="cla-reglas">
            <div>
              <h2>Cómo se ganan fans</h2>
              <ul>
                <li>Ganarle a una persona: {FANS.persona}</li>
                <li>
                  Ganarle a la IA: {FANS.facil} en Fácil, {FANS.ia} en Normal y {FANS.dificil} en Difícil
                </li>
                <li>Empatar: {FANS.empate}</li>
                <li>Perder: {FANS.derrota}</li>
              </ul>
              <p>Hasta {FANS_POR_DIA} al día. Nunca se pierden, y el mes siguiente se empieza de cero.</p>
            </div>
            <div>
              <h2>Al cerrar el mes</h2>
              <ul>
                {DIVISIONES.map((d) => (
                  <li key={d.nombre} style={{ "--color": d.color } as CSSProperties}>
                    <strong>{d.nombre}</strong> desde {fans(d.desde)}: {d.sobres ? sobres(d.sobres) : "sin sobres"}
                  </li>
                ))}
              </ul>
            </div>
            {datos.anterior ? (
              <div>
                <h2>Podio de {mesDe(datos.anterior.temporada)}</h2>
                <ol>
                  {datos.anterior.podio.map((f) => (
                    <li key={f.slug}>
                      {f.puesto}.º <Link href={`/game/perfil/${encodeURIComponent(f.slug)}`}>{f.nombre}</Link>, {fans(f.fans)}
                    </li>
                  ))}
                </ol>
              </div>
            ) : null}
          </section>
        </>
      ) : null}
    </main>
  );
}
