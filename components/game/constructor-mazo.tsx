// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
"use client";
/**
 * Constructor de mazos: catálogo paginado (con búsqueda) + cartas de apoyo a la izquierda, el mazo
 * a la derecha. Se guarda solo en `localStorage` a cada cambio (por slug y código, ver
 * `mazo-guardado.ts`). Las miniaturas son el MISMO dibujo 2D de la mesa (`dibujarCarta`), así la
 * carta que eliges es la que ves al jugar. Sin WebGL: es una página de listas.
 */
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { asegurarSesion } from "@/lib/sesion-cliente";
import { cartaDeFicha, cartasDeApoyo, type AsignacionTcg, type FichaTcg } from "@/lib/tcg/cartas";
import { CLAVE_MAZO, leerMazo, mazoVacio, problemasDelMazo, totalDe, type MazoGuardado } from "@/lib/tcg/mazo-guardado";
import { REGLAS_POR_DEFECTO } from "@/lib/tcg/reglas";
import type { DefCarta } from "@/lib/tcg/tipos";

import { ALTO, ANCHO, dibujarCarta } from "./dibujar-carta";
import { cargarImagen, imagenLista } from "./imagenes";

const ESCALA_MINI = 0.5;

function MiniCarta({ def }: { def: DefCarta }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [, setCargadas] = useState(0);
  useEffect(() => {
    const c = ref.current;
    if (!c) {
      return;
    }
    const arte = imagenLista(def.imagen);
    const emblemas = (def.emblemas ?? []).map((e) => imagenLista(e.icono));
    dibujarCarta(c.getContext("2d") as CanvasRenderingContext2D, def, { arte, emblemas }, undefined, ESCALA_MINI);
    if (!arte && def.imagen) {
      void cargarImagen(def.imagen).then((img) => img && setCargadas((n) => n + 1));
    }
  });
  return (
    <canvas
      ref={ref}
      width={ANCHO * ESCALA_MINI}
      height={ALTO * ESCALA_MINI}
      className="h-auto w-full rounded-lg"
      role="img"
      aria-label={`${def.nombre} (coste ${def.coste}): ${def.texto}`}
    />
  );
}

type Pagina = { fichas: FichaTcg[]; total: number; porPagina: number; apoyo?: Record<string, AsignacionTcg> };

async function pedirCartas(params: string): Promise<Pagina> {
  await asegurarSesion();
  const r = await fetch(`/api/game/cartas?${params}`, { cache: "no-store" });
  if (r.status === 429) {
    throw new Error("Tu red vio muchas fichas en poco tiempo. Espera unos minutos.");
  }
  if (!r.ok) {
    throw new Error("No se pudieron cargar las cartas.");
  }
  return (await r.json()) as Pagina;
}

export function ConstructorMazo() {
  const [mazo, setMazo] = useState<MazoGuardado>(mazoVacio);
  const [cargado, setCargado] = useState(false);
  const [pestana, setPestana] = useState<"vtubers" | "apoyo">("vtubers");
  const [q, setQ] = useState("");
  const [busqueda, setBusqueda] = useState("");
  const [page, setPage] = useState(1);
  const [pagina, setPagina] = useState<Pagina | null>(null);
  const [error, setError] = useState<string | null>(null);
  /** Fichas conocidas (de las páginas vistas y del mazo guardado), por slug. */
  const [conocidas, setConocidas] = useState<Map<string, FichaTcg>>(new Map());
  // Cartas de apoyo con lo asignado en el mantenedor (llega con cada página de /api/game/cartas).
  const apoyos = useMemo(() => cartasDeApoyo(pagina?.apoyo), [pagina?.apoyo]);

  const recordar = useCallback((fichas: FichaTcg[]) => {
    setConocidas((m) => {
      const copia = new Map(m);
      for (const f of fichas) {
        copia.set(f.slug, f);
      }
      return copia;
    });
  }, []);

  // Carga del mazo guardado y de sus fichas.
  useEffect(() => {
    const guardado = leerMazo(localStorage.getItem(CLAVE_MAZO));
    if (guardado) {
      setMazo(guardado);
      const slugs = Object.keys(guardado.vtubers);
      if (slugs.length) {
        pedirCartas(`slugs=${encodeURIComponent(slugs.join(","))}`)
          .then((p) => recordar(p.fichas))
          .catch((e: Error) => setError(e.message));
      }
    }
    setCargado(true);
  }, [recordar]);

  useEffect(() => {
    if (cargado) {
      localStorage.setItem(CLAVE_MAZO, JSON.stringify(mazo));
    }
  }, [mazo, cargado]);

  useEffect(() => {
    let vivo = true;
    pedirCartas(`q=${encodeURIComponent(busqueda)}&page=${page}`)
      .then((p) => {
        if (vivo) {
          setPagina(p);
          recordar(p.fichas);
          setError(null);
        }
      })
      .catch((e: Error) => vivo && setError(e.message));
    return () => {
      vivo = false;
    };
  }, [busqueda, page, recordar]);

  const defsPagina = useMemo(() => (pagina?.fichas ?? []).map((f) => ({ slug: f.slug, def: cartaDeFicha(f) })), [pagina]);

  const cambiar = (tipo: "vtubers" | "apoyo", clave: string, delta: number) => {
    setMazo((m) => {
      const lista = { ...m[tipo] };
      const n = Math.max(0, Math.min(REGLAS_POR_DEFECTO.copiasMaximas, (lista[clave] ?? 0) + delta));
      if (n === 0) {
        delete lista[clave];
      } else {
        lista[clave] = n;
      }
      return { ...m, [tipo]: lista };
    });
  };

  const total = totalDe(mazo);
  const problemas = problemasDelMazo(mazo);
  const filas = [
    ...Object.entries(mazo.vtubers).map(([slug, n]) => {
      const f = conocidas.get(slug);
      return { tipo: "vtubers" as const, clave: slug, n, def: f ? cartaDeFicha(f) : null };
    }),
    ...Object.entries(mazo.apoyo).map(([codigo, n]) => ({
      tipo: "apoyo" as const,
      clave: codigo,
      n,
      def: apoyos.find((c) => c.codigo === codigo) ?? null,
    })),
  ].sort((a, b) => (a.def?.coste ?? 99) - (b.def?.coste ?? 99));
  const curva = Array.from({ length: 8 }, (_, i) => filas.filter((f) => f.def?.coste === i + 1).reduce((a, f) => a + f.n, 0));
  const maxCurva = Math.max(1, ...curva);
  const paginas = pagina ? Math.max(1, Math.ceil(pagina.total / pagina.porPagina)) : 1;

  const tarjeta = (tipo: "vtubers" | "apoyo", clave: string, def: DefCarta) => {
    const n = mazo[tipo][clave] ?? 0;
    return (
      <li key={clave} className="relative">
        <button
          type="button"
          onClick={() => cambiar(tipo, clave, 1)}
          disabled={n >= REGLAS_POR_DEFECTO.copiasMaximas}
          className="block w-full transition hover:-translate-y-1 disabled:opacity-60"
          aria-label={`Añadir ${def.nombre} al mazo`}
        >
          <MiniCarta def={def} />
        </button>
        {n ? (
          <span className="pointer-events-none absolute right-1 top-1 rounded-full bg-teal-400 px-2 text-xs font-black text-slate-950">×{n}</span>
        ) : null}
      </li>
    );
  };

  return (
    <main className="min-h-screen bg-[#05060c] text-slate-100">
      <div className="mx-auto flex max-w-7xl flex-col gap-4 p-4 lg:flex-row">
        <section className="flex-1">
          <header className="mb-3 flex flex-wrap items-center gap-3">
            <Link href="/game" className="rounded-full border border-white/20 px-3 py-1.5 text-sm hover:bg-slate-800">
              ← Juego
            </Link>
            <h1 className="text-2xl font-black">Armar mazo</h1>
          </header>
          <div className="mb-3 flex flex-wrap gap-2" role="tablist">
            {(["vtubers", "apoyo"] as const).map((t) => (
              <button
                key={t}
                type="button"
                role="tab"
                aria-selected={pestana === t}
                onClick={() => setPestana(t)}
                className={`rounded-full px-4 py-1.5 text-sm font-semibold ${pestana === t ? "bg-teal-400 text-slate-950" : "border border-white/15 hover:bg-slate-800"}`}
              >
                {t === "vtubers" ? "VTubers" : "Apoyo"}
              </button>
            ))}
            {pestana === "vtubers" ? (
              <form
                className="ml-auto flex gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  setPage(1);
                  setBusqueda(q.trim());
                }}
              >
                <label htmlFor="buscar-carta" className="sr-only">
                  Buscar VTuber
                </label>
                <input
                  id="buscar-carta"
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  placeholder="Buscar VTuber"
                  className="min-h-9 rounded-full border border-white/15 bg-slate-900 px-4 text-sm"
                />
                <button type="submit" className="rounded-full bg-slate-200 px-4 text-sm font-bold text-slate-950">
                  Buscar
                </button>
              </form>
            ) : null}
          </div>
          {error ? <p className="mb-3 rounded-xl bg-rose-950/60 p-3 text-sm text-rose-200">{error}</p> : null}
          <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-6">
            {pestana === "vtubers"
              ? defsPagina.map(({ slug, def }) => tarjeta("vtubers", slug, def))
              : apoyos.map((def) => tarjeta("apoyo", def.codigo, def))}
          </ul>
          {pestana === "vtubers" ? (
            <nav className="mt-3 flex items-center justify-center gap-3 text-sm" aria-label="Páginas">
              <button type="button" disabled={page <= 1} onClick={() => setPage((p) => p - 1)} className="rounded-full border border-white/15 px-3 py-1 disabled:opacity-40">
                Anterior
              </button>
              <span>
                {page} / {paginas}
              </span>
              <button type="button" disabled={page >= paginas} onClick={() => setPage((p) => p + 1)} className="rounded-full border border-white/15 px-3 py-1 disabled:opacity-40">
                Siguiente
              </button>
            </nav>
          ) : null}
        </section>

        <aside className="w-full shrink-0 rounded-2xl border border-white/10 bg-slate-950/80 p-4 lg:sticky lg:top-4 lg:max-h-[calc(100vh-2rem)] lg:w-80 lg:overflow-y-auto">
          <label htmlFor="nombre-mazo" className="text-xs uppercase tracking-widest text-slate-400">
            Nombre del mazo
          </label>
          <input
            id="nombre-mazo"
            value={mazo.nombre}
            maxLength={40}
            onChange={(e) => setMazo((m) => ({ ...m, nombre: e.target.value }))}
            className="mt-1 w-full rounded-lg border border-white/15 bg-slate-900 px-3 py-2 font-bold"
          />
          <p className={`mt-3 text-sm font-bold ${problemas.length ? "text-amber-300" : "text-teal-300"}`}>
            {total} / {REGLAS_POR_DEFECTO.mazoMinimo}–{REGLAS_POR_DEFECTO.mazoMaximo} cartas
          </p>
          <div className="mt-2 flex h-16 items-end gap-1" aria-label="Curva de costes">
            {curva.map((n, i) => (
              <div key={i} className="flex flex-1 flex-col items-center gap-0.5 text-[10px] text-slate-400">
                <div className="w-full rounded-t bg-teal-400/70" style={{ height: `${(n / maxCurva) * 44}px` }} />
                {i + 1}
              </div>
            ))}
          </div>
          {problemas.length ? (
            <ul className="mt-2 list-disc pl-4 text-xs text-amber-200">
              {problemas.map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-xs text-teal-200">Listo para jugar: el menú del juego lo usará.</p>
          )}
          <ul className="mt-3 flex flex-col gap-1 text-sm">
            {filas.map((f) => (
              <li key={`${f.tipo}-${f.clave}`} className="flex items-center gap-2 rounded-lg bg-slate-900/80 px-2 py-1">
                <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-teal-950 text-xs font-black text-teal-200">{f.def?.coste ?? "?"}</span>
                <span className="min-w-0 flex-1 truncate">{f.def?.nombre ?? f.clave}</span>
                <button type="button" onClick={() => cambiar(f.tipo, f.clave, -1)} className="h-7 w-7 rounded-full border border-white/15" aria-label={`Quitar una copia de ${f.def?.nombre ?? f.clave}`}>
                  −
                </button>
                <span className="w-5 text-center font-bold">{f.n}</span>
                <button
                  type="button"
                  onClick={() => cambiar(f.tipo, f.clave, 1)}
                  disabled={f.n >= REGLAS_POR_DEFECTO.copiasMaximas}
                  className="h-7 w-7 rounded-full border border-white/15 disabled:opacity-40"
                  aria-label={`Añadir una copia de ${f.def?.nombre ?? f.clave}`}
                >
                  +
                </button>
              </li>
            ))}
          </ul>
          <div className="mt-4 flex gap-2">
            <Link href="/game" className="flex-1 rounded-full bg-teal-400 py-2 text-center font-bold text-slate-950 hover:bg-teal-300">
              Jugar
            </Link>
            <button type="button" onClick={() => setMazo(mazoVacio())} className="rounded-full border border-white/20 px-4 py-2 text-sm hover:bg-slate-800">
              Vaciar
            </button>
          </div>
        </aside>
      </div>
    </main>
  );
}
