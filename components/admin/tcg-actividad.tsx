// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
"use client";
/**
 * Actividad del juego de cartas: cuánta gente juega cada día, cuánta vuelve y cuántos sobres se abren. Los números los
 * calcula `server/src/tcg-actividad.mjs`; aquí se dibujan.
 *
 * Los colores son los de `panel-estadisticas.tsx`, validados otra vez sobre el `dex-panel` de ahora (#1c0d30).
 */
import { useEffect, useState } from "react";

import { api, ApiError, type ActividadTcgAdmin, type DiaDeActividad } from "@/lib/api";
import { sumarDias } from "@/shared/tcg-dias.mjs";

import { fecha } from "./tcg-eventos";

const COLOR = { vuelven: "#0d9488", nuevos: "#d97706", sobres: "#6366f1" } as const;
const RANGOS = [30, 90];

const num = (n: number) => n.toLocaleString("es-CL");
const pct = (parte: number, total: number) => `${Math.round((100 * parte) / total)} %`;
const con = (n: number, uno: string, varios: string) => `${num(n)} ${n === 1 ? uno : varios}`;

/** Un tope redondo para el eje, siempre par para que la línea del medio también sea un entero. */
function topeDe(max: number): number {
  if (max <= 4) {
    return 4;
  }
  const base = 10 ** Math.floor(Math.log10(max));
  return [1, 2, 4, 6, 8, 10].map((m) => m * base).find((t) => t >= max && t % 2 === 0) ?? 10 * base;
}

type Serie = { nombre: string; color: string; de: (d: DiaDeActividad) => number };

/** Una columna por día, con las series apiladas. La lectura del día señalado sale encima; las mismas cifras están en la tabla. */
function Columnas({ titulo, dias, series, extra }: Readonly<{ titulo: string; dias: DiaDeActividad[]; series: Serie[]; extra?: (d: DiaDeActividad) => string }>) {
  const [sobre, setSobre] = useState<number | null>(null);
  const total = (d: DiaDeActividad) => series.reduce((t, s) => t + s.de(d), 0);
  const tope = topeDe(Math.max(...dias.map(total)));
  const dia = sobre === null ? null : dias[sobre];
  const mover = (n: number) => setSobre((i) => Math.max(0, Math.min(dias.length - 1, (i ?? dias.length - 1) + n)));
  return (
    <figure className="min-w-0">
      <figcaption className="flex min-h-12 flex-wrap items-start justify-between gap-x-4">
        <h3 className="font-bold text-dex-ink">{titulo}</h3>
        <div className="text-sm text-dex-muted" aria-live="polite">
          {dia ? (
            <p>
              {fecha(dia.dia)}.{" "}
              {series.map((s, i) => (
                <span key={s.nombre}>
                  {i ? ". " : ""}
                  <span aria-hidden="true" className="mr-1 inline-block h-[3px] w-3 align-middle" style={{ background: s.color }} />
                  {s.nombre}: <strong className="text-dex-ink">{num(s.de(dia))}</strong>
                </span>
              ))}
              {extra ? `. ${extra(dia)}` : ""}
            </p>
          ) : series.length > 1 ? (
            <ul className="flex flex-wrap gap-x-4">
              {series.map((s) => (
                <li key={s.nombre} className="flex items-center gap-1.5">
                  <span aria-hidden="true" className="h-2.5 w-2.5 rounded-sm" style={{ background: s.color }} />
                  {s.nombre}
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      </figcaption>
      <div className="mt-2 grid grid-cols-[auto_1fr] gap-x-2">
        <div className="flex h-40 flex-col justify-between text-right font-mono text-[11px] leading-none text-dex-muted" aria-hidden="true">
          {[tope, tope / 2, 0].map((t) => (
            <span key={t} className="-translate-y-1/2 last:translate-y-1/2">
              {num(t)}
            </span>
          ))}
        </div>
        <div
          className="relative h-40 outline-none focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-dex-accent"
          role="group"
          aria-label={`${titulo}, por día. Con las flechas se recorre cada día.`}
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
              e.preventDefault();
              mover(e.key === "ArrowLeft" ? -1 : 1);
            }
          }}
          onBlur={() => setSobre(null)}
          onPointerLeave={() => setSobre(null)}
        >
          {[0, 50, 100].map((alto) => (
            <span key={alto} aria-hidden="true" className={`absolute inset-x-0 h-px ${alto ? "bg-dex-line/25" : "bg-dex-line/70"}`} style={{ bottom: `${alto}%` }} />
          ))}
          <div className="absolute inset-0 flex">
            {dias.map((d, i) => (
              <div key={d.dia} data-dia={d.dia} className={`flex min-w-0 flex-1 flex-col-reverse items-center px-px ${sobre === i ? "bg-dex-ink/10" : ""}`} onPointerEnter={() => setSobre(i)} onPointerDown={() => setSobre(i)}>
                {series
                  .filter((s) => s.de(d) > 0)
                  .map((s, k, puestas) => (
                    <span
                      key={s.nombre}
                      className={`w-full max-w-6 shrink-0 ${k === puestas.length - 1 ? "rounded-t" : ""} ${k ? "border-b-2 border-dex-panel" : ""}`}
                      style={{ height: `${(100 * s.de(d)) / tope}%`, background: s.color }}
                    />
                  ))}
              </div>
            ))}
          </div>
        </div>
        <div className="col-start-2 mt-1.5 flex justify-between font-mono text-[11px] text-dex-muted" aria-hidden="true">
          <span>{fecha(dias[0].dia)}</span>
          <span>{fecha(dias[Math.floor(dias.length / 2)].dia)}</span>
          <span>Hoy</span>
        </div>
      </div>
    </figure>
  );
}

function Cifra({ valor, que, nota }: Readonly<{ valor: string; que: string; nota: string }>) {
  return (
    <div>
      <dt className="text-sm text-dex-muted">{que}</dt>
      <dd className="text-3xl font-bold leading-tight text-dex-ink">{valor}</dd>
      <dd className="text-xs text-dex-muted">{nota}</dd>
    </div>
  );
}

/** Quién vuelve, por la semana en que jugó por primera vez. Más color = vuelve más gente. */
function Cohortes({ cohortes }: Readonly<{ cohortes: ActividadTcgAdmin["cohortes"] }>) {
  const columnas = Math.max(...cohortes.map((c) => c.semanas.length));
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[520px] border-separate border-spacing-0.5 text-sm">
        <thead className="text-xs text-dex-muted">
          <tr className="[&>th]:px-2 [&>th]:pb-1 [&>th]:font-normal">
            <th scope="col" className="text-left">
              Empezaron la semana del
            </th>
            <th scope="col" className="text-right">
              Jugadores
            </th>
            {Array.from({ length: columnas }, (_, i) => (
              <th key={i} scope="col">
                {i + 1}.ª después
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {cohortes.map((c) => (
            <tr key={c.lunes}>
              <th scope="row" className="px-2 text-left font-normal text-dex-ink">
                {fecha(c.lunes)}
              </th>
              <td className="px-2 text-right font-mono text-dex-muted">{num(c.entraron)}</td>
              {c.semanas.map((n, i) => {
                // La última es siempre la semana en curso: aún puede subir.
                const enCurso = i === c.semanas.length - 1;
                return (
                  <td
                    key={i}
                    title={`${con(n, "volvió", "volvieron")} de ${num(c.entraron)}${enCurso ? ", y la semana no ha terminado" : ""}`}
                    className={`rounded px-2 py-1.5 text-center text-dex-ink ${enCurso ? "outline-1 -outline-offset-1 outline-dashed outline-dex-line" : ""}`}
                    style={{ background: `color-mix(in srgb, ${COLOR.vuelven} ${Math.round((85 * n) / c.entraron)}%, transparent)` }}
                  >
                    {pct(n, c.entraron)}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function ActividadTcg({ token }: Readonly<{ token: string }>) {
  const [dias, setDias] = useState(RANGOS[0]);
  const [datos, setDatos] = useState<ActividadTcgAdmin | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let vivo = true;
    api
      .actividadTcg(token, dias)
      .then((r) => {
        if (vivo) {
          setDatos(r);
          setError(null);
        }
      })
      .catch((e: unknown) => vivo && setError(e instanceof ApiError ? e.message : "No se pudo leer la actividad."));
    return () => {
      vivo = false;
    };
  }, [token, dias]);

  const suma = (de: (d: DiaDeActividad) => number) => (datos?.dias ?? []).reduce((t, d) => t + de(d), 0);
  const diferencia = datos ? datos.semana.jugadores - datos.semana.antes : 0;
  return (
    <section aria-labelledby="tcg-actividad-titulo" className="min-w-0 rounded-2xl border border-dex-line bg-dex-panel/60 p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="tcg-actividad-titulo" className="text-lg font-bold text-dex-ink">
          Actividad
        </h2>
        <div role="group" aria-label="Fechas" className="flex gap-1">
          {RANGOS.map((r) => (
            <button
              key={r}
              type="button"
              aria-pressed={dias === r}
              onClick={() => setDias(r)}
              className="rounded-lg px-3 py-1.5 text-xs text-dex-muted hover:text-dex-ink aria-pressed:bg-dex-accent aria-pressed:font-bold aria-pressed:text-dex-void"
            >
              {r} días
            </button>
          ))}
        </div>
      </div>
      {error ? (
        <p role="alert" className="mt-3 text-sm text-red-300">
          {error}
        </p>
      ) : !datos ? (
        <p className="mt-3 text-sm text-dex-muted">Contando partidas…</p>
      ) : !datos.jugaron ? (
        <p className="mt-4 rounded-xl border border-dashed border-dex-line p-5 text-center text-sm text-dex-muted">
          {datos.cuentas ? `Entraron ${con(datos.cuentas, "VTuber", "VTubers")}, pero nadie terminó un duelo todavía.` : "Nadie ha entrado al juego con su ficha todavía."}
        </p>
      ) : (
        <div className={datos.dias.length === dias ? "" : "opacity-60"}>
          <dl className="mt-4 grid grid-cols-2 gap-x-6 gap-y-4 lg:grid-cols-4">
            <Cifra
              que="Jugaron en los últimos 7 días"
              valor={num(datos.semana.jugadores)}
              nota={diferencia ? `${con(Math.abs(diferencia), diferencia > 0 ? "más" : "menos", diferencia > 0 ? "más" : "menos")} que los 7 anteriores` : "Igual que los 7 anteriores"}
            />
            <Cifra
              que="Vuelven en su primera semana"
              valor={datos.vuelven.de ? pct(datos.vuelven.n, datos.vuelven.de) : "Aún no se sabe"}
              nota={datos.vuelven.de ? `${num(datos.vuelven.n)} de ${num(datos.vuelven.de)} jugadores` : "Hace falta una semana desde el primer duelo"}
            />
            <Cifra que="Duelos" valor={num(suma((d) => d.duelos))} nota={`En ${dias} días`} />
            <Cifra que="Sobres abiertos" valor={num(suma((d) => d.abiertos))} nota={`En ${dias} días. Quedan ${num(datos.porAbrir)} por abrir`} />
          </dl>
          <div className="mt-6 grid gap-8 xl:grid-cols-2">
            <Columnas
              titulo="Jugadores por día"
              dias={datos.dias}
              series={[
                { nombre: "Ya habían jugado", color: COLOR.vuelven, de: (d) => d.jugadores - d.nuevos },
                { nombre: "Nuevos", color: COLOR.nuevos, de: (d) => d.nuevos },
              ]}
              extra={(d) => `Duelos: ${num(d.duelos)}`}
            />
            <Columnas titulo="Sobres abiertos por día" dias={datos.dias} series={[{ nombre: "Abiertos", color: COLOR.sobres, de: (d) => d.abiertos }]} />
          </div>

          <h3 className="mt-8 font-bold text-dex-ink">Quién vuelve</h3>
          <p className="mb-2 text-sm text-dex-muted">De los que empezaron cada semana, cuántos jugaron también en las siguientes. Con borde, la semana en curso.</p>
          {datos.cohortes.some((c) => c.semanas.length) ? (
            <Cohortes cohortes={datos.cohortes} />
          ) : (
            <p className="text-sm text-dex-muted">Se sabrá la semana que viene: todos empezaron en esta.</p>
          )}

          {datos.jugadores.length ? (
            <>
              <h3 className="mt-8 font-bold text-dex-ink">Quién juega más</h3>
              <div className="mt-2 max-h-80 overflow-auto">
                <table className="w-full text-left text-sm">
                  <thead className="text-xs text-dex-muted">
                    <tr className="[&>th]:px-2 [&>th]:pb-2 [&>th]:font-normal">
                      <th scope="col">VTuber</th>
                      <th scope="col" className="text-right">
                        Días
                      </th>
                      <th scope="col" className="text-right">
                        Duelos
                      </th>
                      <th scope="col" className="text-right">
                        Último
                      </th>
                    </tr>
                  </thead>
                  <tbody className="font-mono text-dex-muted">
                    {datos.jugadores.map((j, i) => (
                      <tr key={i} className="border-t border-dex-line/50 [&>*]:px-2 [&>*]:py-1.5">
                        <th scope="row" className="font-semibold text-dex-ink">
                          {j.nombre}
                        </th>
                        <td className="text-right">{num(j.dias)}</td>
                        <td className="text-right">{num(j.duelos)}</td>
                        <td className="text-right">{j.ultimo === datos.hoy ? "Hoy" : j.ultimo === sumarDias(datos.hoy, -1) ? "Ayer" : fecha(j.ultimo)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          ) : null}

          <details className="mt-6 text-sm text-dex-muted">
            <summary className="cursor-pointer font-semibold text-dex-ink">Ver las cifras de cada día</summary>
            <div className="mt-2 max-h-80 overflow-auto">
              <table className="w-full text-right font-mono">
                <thead className="text-xs">
                  <tr className="[&>th]:px-2 [&>th]:pb-2 [&>th]:font-normal">
                    <th scope="col" className="text-left">
                      Día
                    </th>
                    <th scope="col">Jugadores</th>
                    <th scope="col">Nuevos</th>
                    <th scope="col">Duelos</th>
                    <th scope="col">Sobres</th>
                  </tr>
                </thead>
                <tbody>
                  {[...datos.dias].reverse().map((d) => (
                    <tr key={d.dia} className="border-t border-dex-line/50 [&>*]:px-2 [&>*]:py-1">
                      <th scope="row" className="text-left font-normal">
                        {fecha(d.dia)}
                      </th>
                      <td>{num(d.jugadores)}</td>
                      <td>{num(d.nuevos)}</td>
                      <td>{num(d.duelos)}</td>
                      <td>{num(d.abiertos)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
          <p className="mt-4 text-xs text-dex-muted">
            Cuentan los duelos terminados de quien entró con su ficha ({num(datos.jugaron)} de {num(datos.cuentas)} que entraron). Los invitados y las salas con amigos no se registran.
          </p>
        </div>
      )}
    </section>
  );
}
