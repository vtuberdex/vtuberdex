// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
"use client";
/**
 * `/game/reto/:codigo`: aceptar el reto de alguien con un toque. Mientras quien reta no tenga la partida abierta (en un
 * teléfono, al pasar a WhatsApp para mandar el enlace) no se puede aceptar: empezaría a correr su reloj sin que lo vea.
 */
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import type { Reto } from "@/lib/tcg/salas";
import type { DefCarta } from "@/lib/tcg/tipos";

import { CLAVE_SALA, pedirCuenta, useCuentaTcg } from "./cuenta-tcg";
import { postJson } from "./menu-tcg";
import { Dorso, MiniCarta } from "./mini-carta";
import "./reto-tcg.css";

const SONDEO_MS = 2500;

export function RetoTcg({ codigo, inicial, carta }: Readonly<{ codigo: string; inicial: Reto | null; carta: DefCarta | null }>) {
  const router = useRouter();
  const { cuenta, abierto, mesa } = useCuentaTcg();
  const [reto, setReto] = useState(inicial);
  const [aceptando, setAceptando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (aceptando) {
      return;
    }
    const preguntar = () =>
      pedirCuenta<{ reto: Reto | null }>("GET", `/api/game/reto/${encodeURIComponent(codigo)}`).then(
        (r) => setReto(r.reto),
        () => undefined, // Sin red se queda lo último; el siguiente intento lo arregla.
      );
    const t = setInterval(() => void preguntar(), SONDEO_MS);
    return () => clearInterval(t);
  }, [codigo, aceptando]);

  const aceptar = async () => {
    setAceptando(true);
    setError(null);
    try {
      const sala = await postJson(`/api/game/salas/${encodeURIComponent(codigo)}`, { mazo: cuenta ? (abierto?.mazo ?? null) : null });
      sessionStorage.setItem(CLAVE_SALA, JSON.stringify(sala));
      router.push("/game");
    } catch (e) {
      setError((e as Error).message);
      setAceptando(false);
    }
  };

  if (!reto) {
    return (
      <main className="ret">
        <h1>Este reto ya no está</h1>
        <p>Alguien lo aceptó antes, o quien retaba lo canceló.</p>
        <Link href="/game" className="ret-boton">
          Ir al juego
        </Link>
      </main>
    );
  }
  const nombre = reto.retador?.nombre;
  return (
    <main className="ret">
      <div className="ret-duelo" aria-hidden="true">
        <div className="ret-suya">{carta ? <MiniCarta def={carta} /> : <Dorso reverso={reto.reverso} />}</div>
        <span>VS</span>
        <div className="ret-mia">
          <Dorso reverso={mesa?.reverso} />
        </div>
      </div>
      <h1>{nombre ? `${nombre} te reta` : "Te retan a un duelo"}</h1>
      <p>
        {reto.rapida ? "Partida rápida: 20 PV y 3 Viewers de inicio. " : ""}
        {cuenta ? `Juegas como ${cuenta.nombre}, con tu mazo.` : "Juegas como invitado, con un mazo prestado."}
      </p>
      <button type="button" className="ret-boton ret-aceptar" disabled={aceptando || !reto.presente || !abierto} onClick={() => void aceptar()}>
        {aceptando ? "Preparando la mesa…" : "Aceptar el reto"}
      </button>
      <p role="status" className="ret-espera">
        {reto.presente ? "" : `${nombre ?? "Tu rival"} salió un momento. Podrás aceptar en cuanto vuelva.`}
      </p>
      {error ? <p role="alert">{error}</p> : null}
      {abierto && !cuenta ? <Link href="/game/entrar">Entrar con mi ficha</Link> : null}
    </main>
  );
}
