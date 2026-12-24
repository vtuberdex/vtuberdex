// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
"use client";
/**
 * Balance del juego de cartas: qué cartas ganan de más, cuáles de menos y cuáles tienen los jugadores pero nadie juega,
 * con los Duelos Aleatorios de verdad. Está en la misma pestaña donde se editan las habilidades y los stats.
 *
 * El porcentaje de victorias nunca va solo: la banda enseña entre qué valores puede estar el de verdad con los duelos
 * que hay (`lib/tcg/balance.ts`), y la raya vertical es lo normal. Una carta se señala cuando su banda no toca la raya.
 */
import { useEffect, useMemo, useState } from "react";

import { api, ApiError, type BalanceTcg, type CartaDeBalance } from "@/lib/api";
import { intervalo, loNormal, PARTIDAS_MINIMAS, veredicto } from "@/lib/tcg/balance";
import { CARTAS_DE_APOYO } from "@/lib/tcg/cartas";

import { ghostButton, inputClass } from "./ui";

const RANGOS = [
  { dias: 30, nombre: "30 días" },
  { dias: 90, nombre: "90 días" },
  { dias: 0, nombre: "Desde siempre" },
];
/** Los de `panel-estadisticas.tsx`, validados sobre `dex-panel`. */
const COLOR = { gana: "#e11d48", pierde: "#6366f1", normal: "#0d9488", pocas: "#6b7280" } as const;
const A_LA_VEZ = 25;

type Fila = CartaDeBalance & { titulo: string; codigo: string; p: number; banda: [number, number]; estado: keyof typeof COLOR };
type Vista = "gana" | "pierde" | "sin" | "todas";

const VISTAS: { id: Vista; nombre: string; explica: string; entra: (f: Fila) => boolean; orden: (a: Fila, b: Fila) => number }[] = [
  {
    id: "gana",
    nombre: "Ganan de más",
    explica: "Ganan más que el resto de las cartas, y es difícil que sea suerte. Candidatas a subir de Coste o bajar de stats.",
    entra: (f) => f.estado === "gana",
    orden: (a, b) => b.banda[0] - a.banda[0],
  },
  {
    id: "pierde",
    nombre: "Ganan de menos",
    explica: "Ganan menos que el resto de las cartas, y es difícil que sea mala suerte. Candidatas a mejorar.",
    entra: (f) => f.estado === "pierde",
    orden: (a, b) => a.banda[1] - b.banda[1],
  },
  {
    id: "sin",
    nombre: "Nadie las juega",
    explica: "Hay jugadores que las tienen, pero en estas fechas no salieron en ningún duelo. Primero, las que tiene más gente.",
    entra: (f) => f.partidas === 0 && f.duenos > 0,
    orden: (a, b) => b.duenos - a.duenos,
  },
  { id: "todas", nombre: "Todas", explica: "Todas las cartas que alguien tiene o jugó, de la más jugada a la menos.", entra: () => true, orden: (a, b) => b.partidas - a.partidas },
];

const pct = (n: number) => `${Math.round(n * 100)} %`;
const num = (n: number) => n.toLocaleString("es-CL");
const nombreDeDiseno = new Map(CARTAS_DE_APOYO.map((c) => [`a:${c.codigo}`, c.nombre]));

function Banda({ fila, normal }: Readonly<{ fila: Fila; normal: number }>) {
  const [desde, hasta] = fila.banda;
  const color = COLOR[fila.estado];
  return (
    <span className="relative block h-4 w-full min-w-28 rounded-sm bg-dex-line/40" title={`Entre ${pct(desde)} y ${pct(hasta)}. Lo normal es ${pct(normal)}.`}>
      <span className="absolute inset-y-1 rounded-sm opacity-50" style={{ left: `${desde * 100}%`, right: `${(1 - hasta) * 100}%`, background: color }} />
      <span className="absolute top-1/2 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-dex-panel" style={{ left: `${fila.p * 100}%`, background: color }} />
      <span className="absolute inset-y-0 w-px bg-dex-ink" style={{ left: `${normal * 100}%` }} />
    </span>
  );
}

export function BalanceTcg({ token }: Readonly<{ token: string }>) {
  const [dias, setDias] = useState(30);
  const [datos, setDatos] = useState<BalanceTcg | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [vista, setVista] = useState<Vista>("gana");
  const [texto, setTexto] = useState("");
  const [cuantas, setCuantas] = useState(A_LA_VEZ);

  useEffect(() => {
    let vivo = true;
    api
      .balanceTcg(token, dias)
      .then((r) => {
        if (vivo) {
          setDatos(r);
          setError(null);
        }
      })
      .catch((e: unknown) => vivo && setError(e instanceof ApiError ? e.message : "No se pudo leer el balance."));
    return () => {
      vivo = false;
    };
  }, [token, dias]);

  const { filas, normal } = useMemo(() => {
    const cartas = datos?.cartas ?? [];
    const media = loNormal(cartas);
    return {
      normal: media,
      filas: cartas.map((c): Fila => {
        const codigo = c.clave.slice(2);
        const deFicha = c.clave.startsWith("v:");
        return {
          ...c,
          titulo: c.nombre ?? nombreDeDiseno.get(c.clave) ?? codigo,
          codigo: deFicha ? "VTuber" : codigo,
          p: c.partidas ? c.victorias / c.partidas : 0,
          banda: intervalo(c),
          estado: veredicto(c, media),
        };
      }),
    };
  }, [datos]);

  const actual = VISTAS.find((v) => v.id === vista) ?? VISTAS[0];
  // En «Nadie las juega» esas columnas serían todo ceros.
  const jugadas = vista !== "sin";
  const buscado = texto.trim().toLowerCase();
  const visibles = filas.filter((f) => actual.entra(f) && (!buscado || f.titulo.toLowerCase().includes(buscado))).sort(actual.orden);

  return (
    <section aria-labelledby="tcg-balance-titulo" className="rounded-2xl border border-dex-line bg-dex-panel/60 p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="tcg-balance-titulo" className="text-lg font-bold text-dex-ink">
          Balance de las cartas
        </h2>
        <div role="group" aria-label="Fechas" className="flex gap-1">
          {RANGOS.map((r) => (
            <button
              key={r.dias}
              type="button"
              aria-pressed={dias === r.dias}
              onClick={() => setDias(r.dias)}
              className="rounded-lg px-3 py-1.5 text-xs text-dex-muted hover:text-dex-ink aria-pressed:bg-dex-accent aria-pressed:font-bold aria-pressed:text-dex-void"
            >
              {r.nombre}
            </button>
          ))}
        </div>
      </div>
      {error ? (
        <p role="alert" className="mt-3 text-sm text-red-300">
          {error}
        </p>
      ) : !datos ? (
        <p className="mt-3 text-sm text-dex-muted">Contando duelos…</p>
      ) : (
        <>
          <p className="mt-2 text-sm text-dex-ink">
            {datos.duelos === 0
              ? "Todavía no hay Duelos Aleatorios terminados en estas fechas."
              : `${num(datos.duelos)} ${datos.duelos === 1 ? "Duelo Aleatorio" : "Duelos Aleatorios"} de ${num(datos.jugadores)} ${datos.jugadores === 1 ? "jugador" : "jugadores"} con cuenta, ${pct(datos.contraIa / datos.duelos)} contra la IA. La mitad dura ${datos.turnos} turnos o menos.`}
          </p>
          <div className="mt-4 flex flex-wrap items-center gap-2">
            {VISTAS.map((v) => (
              <button
                key={v.id}
                type="button"
                aria-pressed={vista === v.id}
                onClick={() => {
                  setVista(v.id);
                  setCuantas(A_LA_VEZ);
                }}
                className="rounded-full border border-dex-line px-3 py-1.5 text-sm text-dex-muted hover:text-dex-ink aria-pressed:border-dex-accent aria-pressed:text-dex-ink"
              >
                {v.nombre} <span className="font-mono">{num(filas.filter(v.entra).length)}</span>
              </button>
            ))}
            <input className={`${inputClass} ml-auto max-w-56`} value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Buscar carta" aria-label="Buscar carta" />
          </div>
          <p className="mt-3 text-xs text-dex-muted">{actual.explica}</p>
          {visibles.length ? (
            <div className="mt-3 overflow-x-auto">
              <table className={`w-full text-left text-sm ${jugadas ? "min-w-[640px]" : ""}`}>
                <thead className="text-xs text-dex-muted">
                  <tr className="[&>th]:px-2 [&>th]:pb-2 [&>th]:font-normal">
                    <th scope="col">Carta</th>
                    {jugadas ? (
                      <>
                        <th scope="col" className="text-right">
                          Victorias
                        </th>
                        <th scope="col" className="w-[30%]">
                          Lo normal es {pct(normal)}
                        </th>
                        <th scope="col" className="text-right">
                          Partidas
                        </th>
                        <th scope="col" className="text-right">
                          Jugadores
                        </th>
                      </>
                    ) : null}
                    <th scope="col" className="text-right">
                      La tienen
                    </th>
                    <th scope="col" className="text-right">
                      En mazos
                    </th>
                  </tr>
                </thead>
                <tbody className="font-mono text-dex-muted">
                  {visibles.slice(0, cuantas).map((f) => (
                    <tr key={f.clave} className="border-t border-dex-line [&>*]:px-2 [&>*]:py-2" data-estado={f.estado}>
                      <th scope="row" className="font-sans font-semibold text-dex-ink">
                        {f.titulo} <span className="text-xs font-normal text-dex-muted">{f.codigo}</span>
                      </th>
                      {jugadas ? (
                        <>
                          <td className="text-right text-dex-ink">{f.partidas ? pct(f.p) : ""}</td>
                          <td>{f.partidas ? <Banda fila={f} normal={normal} /> : null}</td>
                          <td className="text-right">{num(f.partidas)}</td>
                          <td className="text-right">{num(f.jugadores)}</td>
                        </>
                      ) : null}
                      <td className="text-right">{num(f.duenos)}</td>
                      <td className="text-right">{num(f.mazos)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="mt-4 rounded-xl border border-dashed border-dex-line p-5 text-center text-sm text-dex-muted">
              {buscado ? "Ninguna carta con ese nombre en esta lista." : vista === "sin" ? "Todas las cartas repartidas se jugaron." : "Ninguna, por ahora."}
            </p>
          )}
          {visibles.length > cuantas ? (
            <button type="button" className={`${ghostButton} mt-3`} onClick={() => setCuantas((n) => n + A_LA_VEZ)}>
              Ver {Math.min(A_LA_VEZ, visibles.length - cuantas)} más de {num(visibles.length - cuantas)}
            </button>
          ) : null}
          <p className="mt-4 text-xs text-dex-muted">
            La banda es donde puede estar el porcentaje de verdad con las partidas que hay; en gris, las cartas con menos de {PARTIDAS_MINIMAS}, que
            todavía no se juzgan. Las Armas, los Escenarios y los Canjes se cuentan desde que salió este panel.
          </p>
        </>
      )}
    </section>
  );
}
