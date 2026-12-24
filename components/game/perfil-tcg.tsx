// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
"use client";
/** `/game/perfil`: la marca de un jugador, cómo le va a su propia carta con los demás y sus cartas con más maestría. */
import Link from "next/link";
import { useEffect, useState, type CSSProperties, type PointerEvent } from "react";

import type { PerfilTcg as Perfil } from "@/app/game/_servidor/perfil";
import type { Resultado } from "@/lib/tcg/maestria";
import { DIVISIONES, mesDe, nivelDeDivision, nombreDeTemporada } from "@/lib/tcg/temporadas";
import type { DefCarta } from "@/lib/tcg/tipos";

import { CartaAmpliada } from "./carta-ampliada";
import { type ErrorDeCuenta, pedirCuenta } from "./cuenta-tcg";
import { Estrellas } from "./estrellas";
import { LogrosTcg } from "./logros-tcg";
import { ConMarco } from "./marco-tcg";
import { MiniCarta } from "./mini-carta";
import { SinCuenta } from "./sin-cuenta";
import "./perfil-tcg.css";

type Respuesta = { nombre: string; slug: string; propio: boolean; perfil: Perfil };

const NOMBRE: Record<Resultado, string> = { victoria: "Victoria", derrota: "Derrota", empate: "Empate" };
const n = (cuantos: number, uno: string, varios: string) => `${cuantos} ${cuantos === 1 ? uno : varios}`;

/** La carta se inclina hacia el puntero, como en la mano. */
function inclinar(e: PointerEvent<HTMLElement>) {
  const caja = e.currentTarget.getBoundingClientRect();
  e.currentTarget.style.setProperty("--mx", String((e.clientX - caja.left) / caja.width - 0.5));
  e.currentTarget.style.setProperty("--my", String((e.clientY - caja.top) / caja.height - 0.5));
}
function soltar(e: PointerEvent<HTMLElement>) {
  e.currentTarget.style.setProperty("--mx", "0");
  e.currentTarget.style.setProperty("--my", "0");
}

function Carta({ def, ver }: { def: DefCarta; ver: (d: DefCarta) => void }) {
  return (
    <button type="button" className="prf-carta" aria-label={`Ver ${def.nombre} en grande`} onClick={() => ver(def)} onPointerMove={inclinar} onPointerLeave={soltar}>
      <MiniCarta def={def} />
    </button>
  );
}

function Marca({ perfil: { victorias, derrotas, empates, rachas, ultimas } }: { perfil: Perfil }) {
  const total = victorias + derrotas + empates;
  if (!total) {
    return <p className="prf-vacio">Aún no termina ningún Duelo Aleatorio. Aquí saldrán las victorias, la racha y las cartas más jugadas.</p>;
  }
  return (
    <>
      <p className="prf-marca">
        <strong>{victorias}</strong> {victorias === 1 ? "victoria" : "victorias"} en {n(total, "duelo", "duelos")}
      </p>
      {/* Un ecualizador con su historia: barra alta si ganó, baja si perdió. */}
      <ol className="prf-historia" aria-label={ultimas.length === 1 ? "Último duelo" : `Últimos ${ultimas.length} duelos, del más antiguo al más reciente`}>
        {ultimas.map((r, i) => (
          <li key={i} data-r={r} style={{ "--i": i } as CSSProperties} title={NOMBRE[r]}>
            <span className="sr-only">{NOMBRE[r]}</span>
          </li>
        ))}
      </ol>
      <p className="prf-rachas">
        {rachas.actual > 1 ? `${rachas.actual} victorias seguidas ahora mismo. ` : ""}
        {rachas.mejor > 1 ? (rachas.actual === rachas.mejor ? "Es la mejor racha hasta hoy." : `Mejor racha: ${rachas.mejor} seguidas.`) : ""}
      </p>
    </>
  );
}

function Temporada({ perfil: { temporada, medallas } }: { perfil: Perfil }) {
  const d = DIVISIONES[nivelDeDivision(temporada.fans)];
  return (
    <p className="prf-temporada">
      {temporada.puesto ? (
        <Link href="/game/clasificacion">
          <strong style={{ color: d.color }}>{d.nombre}</strong> {temporada.puesto}.º en {mesDe(temporada.temporada)}, {n(temporada.fans, "fan", "fans")}
        </Link>
      ) : null}
      {medallas.map((m) => (
        <span key={m.temporada} data-puesto={m.puesto}>
          {m.puesto}.º de {nombreDeTemporada(m.temporada)}
        </span>
      ))}
    </p>
  );
}

function CartaPropia({ c }: { c: Perfil["propias"][number] }) {
  if (!c.jugadores) {
    return <p className="prf-vacio">Todavía no la tiene nadie más. Sale en los sobres, como las demás.</p>;
  }
  return (
    <ul className="prf-datos">
      <li>
        <strong>{c.jugadores}</strong> {c.jugadores === 1 ? "jugador más la tiene" : "jugadores más la tienen"}
      </li>
      <li>
        <strong>{c.mazos}</strong> {c.mazos === 1 ? "mazo la lleva" : "mazos la llevan"}
      </li>
      <li>
        <strong>{c.sobres}</strong> {c.sobres === 1 ? "sobre la trajo" : "sobres la trajeron"}
      </li>
      <li>
        <strong>{c.victorias}</strong> {c.victorias === 1 ? "victoria" : "victorias"} de otros con ella{c.partidas ? `, en ${n(c.partidas, "duelo", "duelos")}` : ""}
      </li>
    </ul>
  );
}

export function PerfilTcg({ slug }: { slug?: string }) {
  /** `undefined` = cargando, `null` = invitado. */
  const [datos, setDatos] = useState<Respuesta | null>();
  const [error, setError] = useState<string | null>(null);
  const [ampliada, setAmpliada] = useState<DefCarta | null>(null);
  const [copiado, setCopiado] = useState(false);
  /** Se ve puesto al momento; si el servidor dice que no, vuelve a lo de antes. */
  const ponerse = (cambio: Partial<Perfil>, cuerpo: { titulo: string | null } | { marco: string | null }) => {
    const antes = datos;
    setDatos((d) => d && { ...d, perfil: { ...d.perfil, ...cambio } });
    pedirCuenta("POST", "/api/game/perfil", cuerpo).catch((e: ErrorDeCuenta) => {
      setDatos(antes);
      setError(e.message);
    });
  };

  useEffect(() => {
    let vivo = true;
    pedirCuenta<Respuesta>("GET", `/api/game/perfil${slug ? `?de=${encodeURIComponent(slug)}` : ""}`)
      .then((r) => vivo && setDatos(r))
      .catch((e: ErrorDeCuenta) => {
        if (vivo) {
          setDatos(e.status === 401 ? null : undefined);
          setError(e.status === 401 ? null : e.message);
        }
      });
    return () => {
      vivo = false;
    };
  }, [slug]);

  if (datos === null) {
    return <SinCuenta titulo="Perfil de jugador" />;
  }
  const perfil = datos?.perfil;
  const titulo = perfil?.logros.find((l) => l.id === perfil.titulo)?.titulo;
  const copiar = async () => {
    await navigator.clipboard.writeText(`${window.location.origin}/game/perfil/${datos?.slug}`).then(
      () => setCopiado(true),
      () => setError("Tu navegador no dejó copiar el enlace."),
    );
  };
  return (
    <main className="prf">
      <header className="prf-cabecera">
        <Link href="/game">Volver al juego</Link>
        {datos ? (
          <button type="button" onClick={() => void copiar()}>
            {copiado ? "Enlace copiado" : "Copiar enlace del perfil"}
          </button>
        ) : null}
      </header>
      {error ? <p role="alert">{error}</p> : null}
      {!error && !perfil ? <p role="status">Buscando el perfil…</p> : null}
      {datos && perfil ? (
        <>
          <section className="prf-portada">
            {perfil.propias[0] ? (
              <div className="prf-foco">
                <ConMarco faccion={perfil.marco}>
                  <Carta def={perfil.propias[0].carta} ver={setAmpliada} />
                </ConMarco>
              </div>
            ) : null}
            <div className="prf-resumen">
              <div>
                <h1>{datos.nombre}</h1>
                {titulo ? <p className="prf-titulo">{titulo}</p> : null}
              </div>
              <Temporada perfil={perfil} />
              <Marca perfil={perfil} />
              {perfil.propias[0] ? (
                <>
                  <h2>{datos.propio ? "Tu carta con los demás" : "Su carta con los demás"}</h2>
                  <CartaPropia c={perfil.propias[0]} />
                </>
              ) : null}
            </div>
          </section>

          {perfil.propias.slice(1).map((c) => (
            <section key={c.carta.codigo} className="prf-otra">
              <Carta def={c.carta} ver={setAmpliada} />
              <div>
                <h2>{c.carta.nombre}</h2>
                <CartaPropia c={c} />
              </div>
            </section>
          ))}

          <LogrosTcg logros={perfil.logros} puesto={perfil.titulo} llevar={datos.propio ? (titulo) => ponerse({ titulo }, { titulo }) : undefined} />

          {perfil.marcos.length ? (
            <section className="prf-marcos">
              <h2>Marcos ganados</h2>
              <p>{datos.propio ? "De las guerras de facciones que ganaste. Toca uno para ponérselo a tu carta." : "De las guerras de facciones que ganó."}</p>
              <ul>
                {perfil.marcos.map((f) => {
                  const puesto = f.slug === perfil.marco?.slug;
                  const muestra = (
                    <ConMarco faccion={f}>
                      <span className="prf-muestra" />
                    </ConMarco>
                  );
                  return (
                    <li key={f.slug}>
                      {datos.propio ? (
                        <button type="button" aria-pressed={puesto} onClick={() => ponerse({ marco: puesto ? null : f }, { marco: puesto ? null : f.slug })}>
                          {muestra}
                          {f.nombre}
                        </button>
                      ) : (
                        <div>
                          {muestra}
                          {f.nombre}
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            </section>
          ) : null}

          {perfil.cartas.length ? (
            <section className="prf-maestria">
              <h2>Cartas con más maestría</h2>
              <p>Cada duelo con la carta en la mesa le da un punto, y ganarlo, otro. Los puntos encienden sus estrellas.</p>
              <ul>
                {perfil.cartas.map((c) => (
                  <li key={c.carta.codigo}>
                    <Carta def={c.carta} ver={setAmpliada} />
                    <Estrellas nivel={c.nivel} />
                    <span>{n(c.victorias, "victoria", "victorias")} en {n(c.partidas, "duelo", "duelos")}</span>
                    <span>{c.siguiente ? `${n(c.siguiente - c.puntos, "punto", "puntos")} para otra` : "Maestría completa"}</span>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </>
      ) : null}
      {ampliada ? <CartaAmpliada def={ampliada} cerrar={() => setAmpliada(null)} /> : null}
    </main>
  );
}
