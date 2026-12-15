// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
"use client";
/**
 * Entrada de `/game`: menú (contra la IA, sala online, constructor de mazos) y la partida elegida.
 *
 * El mazo guardado vive en el navegador (`CLAVE_MAZO`); para jugarlo se piden sus fichas a
 * `/api/game/cartas?slugs=…` y se recalculan las cartas aquí (contra la IA) o en el servidor (online:
 * la sala vuelve a validarlo todo). `?sala=CÓDIGO` en la URL abre el menú con el código puesto.
 */
import Link from "next/link";
import { useEffect, useState } from "react";

import type { FichaTcg } from "@/lib/tcg/cartas";
import { CLAVE_MAZO, leerMazo, mazoDesdeGuardado, problemasDelMazo, totalDe, type MazoGuardado } from "@/lib/tcg/mazo-guardado";
import { asegurarSesion } from "@/lib/sesion-cliente";

import { Partida, type MazoPropio, type Online } from "./juego-tcg";

type Modo = { tipo: "menu" } | { tipo: "ia"; mazo: MazoPropio | null; clave: number } | { tipo: "online"; online: Online };

const CLAVE_SALA = "vtd-tcg-sala";

async function cargarMazoPropio(m: MazoGuardado): Promise<MazoPropio> {
  await asegurarSesion();
  const r = await fetch(`/api/game/cartas?slugs=${encodeURIComponent(Object.keys(m.vtubers).join(","))}`, { cache: "no-store" });
  const datos = (await r.json().catch(() => ({}))) as { fichas?: FichaTcg[]; detail?: string };
  if (!r.ok || !datos.fichas) {
    throw new Error(r.status === 429 ? "Tu red vio muchas fichas en poco tiempo. Prueba en unos minutos." : "No se pudo cargar tu mazo.");
  }
  const { defs, codigos } = mazoDesdeGuardado(m, datos.fichas);
  return { defs, codigos };
}

async function postJson(url: string, cuerpo: unknown): Promise<{ codigo: string; token: string }> {
  await asegurarSesion();
  const r = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(cuerpo) });
  const datos = (await r.json().catch(() => ({}))) as { codigo?: string; token?: string; detail?: string };
  if (!r.ok || !datos.codigo || !datos.token) {
    throw new Error(datos.detail ?? "No se pudo conectar con la sala.");
  }
  return { codigo: datos.codigo, token: datos.token };
}

export function JuegoTcg({ fichas, esperaS }: { fichas: FichaTcg[]; esperaS: number | null }) {
  const [modo, setModo] = useState<Modo>({ tipo: "menu" });
  const [mazo, setMazo] = useState<MazoGuardado | null>(null);
  const [usarMio, setUsarMio] = useState(true);
  const [codigo, setCodigo] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    try {
      setMazo(leerMazo(localStorage.getItem(CLAVE_MAZO)));
    } catch {
      setMazo(null);
    }
    const sala = new URLSearchParams(window.location.search).get("sala");
    if (sala) {
      setCodigo(sala.toUpperCase());
    }
    // Volver a una sala tras recargar la página.
    try {
      const guardada = JSON.parse(sessionStorage.getItem(CLAVE_SALA) ?? "null") as Online | null;
      if (guardada?.codigo && guardada.token) {
        setModo({ tipo: "online", online: guardada });
      }
    } catch {
      // nada guardado
    }
  }, []);

  const mazoListo = mazo && problemasDelMazo(mazo).length === 0 ? mazo : null;
  const conMio = Boolean(usarMio && mazoListo);

  const salir = () => {
    sessionStorage.removeItem(CLAVE_SALA);
    setModo({ tipo: "menu" });
  };

  const entrarOnline = (online: Online) => {
    sessionStorage.setItem(CLAVE_SALA, JSON.stringify(online));
    setModo({ tipo: "online", online });
  };

  const accion = async (fn: () => Promise<void>) => {
    setOcupado(true);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setOcupado(false);
    }
  };

  if (modo.tipo === "ia") {
    return <Partida key={modo.clave} fichas={fichas} mazoPropio={modo.mazo} online={null} alSalir={salir} />;
  }
  if (modo.tipo === "online") {
    return <Partida key={modo.online.codigo} fichas={[]} mazoPropio={null} online={modo.online} alSalir={salir} />;
  }

  return (
    <main className="fixed inset-0 overflow-y-auto bg-[radial-gradient(ellipse_at_top,#1a2140,#05060c_70%)] text-slate-100">
      <div className="mx-auto flex min-h-full max-w-md flex-col justify-center gap-5 p-6">
        <header className="text-center">
          <p className="text-xs uppercase tracking-[0.35em] text-teal-300/80">VTuberDex</p>
          <h1 className="text-4xl font-black tracking-tight">Trading Card Game</h1>
          <p className="mt-2 text-sm text-slate-400">Arma tu mesa, gasta tus Viewers y gana el directo.</p>
        </header>

        {esperaS ? (
          <p className="rounded-xl border border-amber-300/30 bg-amber-950/40 p-3 text-sm text-amber-200">
            Tu red ya vio muchas fichas en poco tiempo. Vuelve en unos {Math.ceil(esperaS / 60)} minutos para jugar contra la IA.
          </p>
        ) : null}

        <section className="rounded-2xl border border-white/10 bg-slate-950/70 p-4">
          <div className="flex items-center justify-between gap-3">
            <div className="text-sm">
              <p className="font-bold">{mazo ? mazo.nombre : "Sin mazo propio"}</p>
              <p className="text-slate-400">
                {mazoListo
                  ? `${totalDe(mazoListo)} cartas, listo para jugar`
                  : mazo
                    ? `Incompleto: ${problemasDelMazo(mazo)[0]}`
                    : "Juegas con VTubers al azar."}
              </p>
            </div>
            <Link href="/game/mazo" className="shrink-0 rounded-full border border-white/20 px-4 py-2 text-sm font-semibold hover:bg-slate-800">
              {mazo ? "Editar" : "Armar mazo"}
            </Link>
          </div>
          {mazoListo ? (
            <label className="mt-3 flex items-center gap-2 text-sm text-slate-300">
              <input type="checkbox" checked={usarMio} onChange={(e) => setUsarMio(e.target.checked)} className="h-4 w-4 accent-teal-400" />
              Jugar con mi mazo
            </label>
          ) : null}
        </section>

        <button
          type="button"
          disabled={ocupado || (!conMio && fichas.length < 4)}
          onClick={() =>
            void accion(async () => {
              const propio = conMio && mazoListo ? await cargarMazoPropio(mazoListo) : null;
              setModo({ tipo: "ia", mazo: propio, clave: Date.now() });
            })
          }
          className="min-h-14 rounded-2xl bg-teal-400 text-lg font-black text-slate-950 shadow-[0_0_30px_rgba(94,234,212,0.35)] hover:bg-teal-300 disabled:opacity-50"
        >
          Jugar contra la IA
        </button>

        <section className="flex flex-col gap-3 rounded-2xl border border-white/10 bg-slate-950/70 p-4">
          <h2 className="font-bold">Partida online</h2>
          <button
            type="button"
            disabled={ocupado}
            onClick={() => void accion(async () => entrarOnline(await postJson("/api/game/salas", { mazo: conMio ? mazoListo : null })))}
            className="min-h-11 rounded-full border border-teal-300/60 font-bold text-teal-200 hover:bg-teal-950 disabled:opacity-50"
          >
            Crear sala
          </button>
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              void accion(async () =>
                entrarOnline(await postJson(`/api/game/salas/${encodeURIComponent(codigo.trim())}`, { mazo: conMio ? mazoListo : null })),
              );
            }}
          >
            <label className="sr-only" htmlFor="codigo-sala">
              Código de la sala
            </label>
            <input
              id="codigo-sala"
              value={codigo}
              onChange={(e) => setCodigo(e.target.value.toUpperCase())}
              placeholder="Código"
              maxLength={12}
              autoComplete="off"
              className="min-h-11 min-w-0 flex-1 rounded-full border border-white/15 bg-slate-900 px-4 font-mono tracking-widest uppercase placeholder:tracking-normal placeholder:normal-case"
            />
            <button type="submit" disabled={ocupado || codigo.trim().length < 4} className="min-h-11 rounded-full bg-slate-200 px-5 font-bold text-slate-950 hover:bg-white disabled:opacity-50">
              Unirme
            </button>
          </form>
        </section>

        {error ? (
          <p role="alert" className="rounded-xl bg-rose-950/60 p-3 text-sm text-rose-200">
            {error}
          </p>
        ) : null}

        <Link href="/" className="text-center text-sm text-slate-400 hover:text-slate-200">
          Volver al VTuberDex
        </Link>
      </div>
    </main>
  );
}
