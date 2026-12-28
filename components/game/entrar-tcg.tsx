// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
"use client";
/**
 * `/game/entrar`: el correo de la ficha y el código que llega a él. El enlace del correo abre esta misma página
 * con el código en el fragmento (`#t=…`): se rellena, pero se canjea con el botón, porque muchos clientes de
 * correo abren los enlaces solos para revisarlos y gastarían el código.
 *
 * Las fichas sin correo entran con su canal de Twitch: el botón sale solo si el servidor tiene las credenciales.
 */
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { pedirCuenta } from "./cuenta-tcg";

const CAMPO =
  "min-h-12 w-full rounded-full bg-[#120b24] px-5 text-[#f3efff] shadow-[inset_0_0_0_1px_rgba(201,189,245,0.25)] placeholder:text-[#c9bdf5]/50 focus:outline-none focus:shadow-[inset_0_0_0_1.5px_#4ff0c8]";
const BOTON =
  "min-h-12 rounded-full bg-[#4ff0c8] px-6 font-bold text-[#120b24] transition hover:bg-[#8ff6dc] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white disabled:opacity-50";

export function EntrarTcg({ conTwitch = false, aviso = null }: Readonly<{ conTwitch?: boolean; aviso?: string | null }>) {
  const router = useRouter();
  const [paso, setPaso] = useState<"correo" | "codigo">("correo");
  const [email, setEmail] = useState("");
  const [codigo, setCodigo] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<string | null>(aviso);

  useEffect(() => {
    const t = /(?:^#|&)t=([\w-]+)/.exec(window.location.hash)?.[1];
    if (t) {
      setCodigo(t);
      setPaso("codigo");
      // Fuera de la barra: se usa una vez y no tiene por qué quedar en el historial ni en una captura.
      window.history.replaceState(null, "", window.location.pathname);
    }
  }, []);

  const enviar = async (e: React.FormEvent) => {
    e.preventDefault();
    setOcupado(true);
    setError(null);
    try {
      if (paso === "correo") {
        await pedirCuenta("POST", "/api/game/cuenta/codigo", { email });
        setPaso("codigo");
      } else {
        await pedirCuenta("POST", "/api/game/cuenta", { codigo });
        router.push("/game");
        return;
      }
    } catch (err) {
      setError((err as Error).message);
    }
    setOcupado(false);
  };

  return (
    <main className="grid min-h-screen place-items-center bg-[#120b24] bg-[radial-gradient(ellipse_70%_55%_at_50%_0%,rgba(185,165,255,0.22),transparent_70%)] p-6 text-[#f3efff]">
      <form onSubmit={(e) => void enviar(e)} className="flex w-full max-w-md flex-col gap-4 rounded-2xl bg-[#24163f]/80 p-6 shadow-[inset_0_0_0_1px_rgba(201,189,245,0.14)]">
        <h1 className="font-[family-name:var(--font-knewave)] text-3xl">Entra con tu ficha</h1>
        {paso === "correo" ? (
          <>
            <p className="text-sm text-[#c9bdf5]">
              Escribe el correo con el que inscribiste a tu VTuber y te mandamos un código. Tus mazos quedan en tu cuenta.
            </p>
            <label htmlFor="correo-tcg" className="sr-only">
              Correo de tu ficha
            </label>
            <input id="correo-tcg" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Correo de tu ficha" className={CAMPO} />
            <button type="submit" disabled={ocupado} className={BOTON}>
              {ocupado ? "Enviando…" : "Enviarme el código"}
            </button>
            <button type="button" onClick={() => setPaso("codigo")} className="text-sm text-[#c9bdf5] underline hover:text-white">
              Ya tengo un código
            </button>
            {conTwitch ? (
              <div className="flex flex-col gap-3 border-t border-white/10 pt-4">
                <p className="text-sm text-[#c9bdf5]">¿Tu ficha no tiene correo? Entra con el canal de Twitch que sale en ella.</p>
                <a
                  href="/api/game/cuenta/twitch"
                  className="grid min-h-12 place-items-center rounded-full bg-[#9146ff] px-6 font-bold text-white transition hover:bg-[#a66bff] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white"
                >
                  Entrar con Twitch
                </a>
              </div>
            ) : null}
          </>
        ) : (
          <>
            <p className="text-sm text-[#c9bdf5]">
              {email
                ? `Si ${email} tiene una ficha inscrita, el código ya va en camino. Revisa también el correo no deseado.`
                : "Este es el código que te mandamos al correo. Vale una hora y se usa una vez."}
            </p>
            <label htmlFor="codigo-tcg" className="sr-only">
              Código del correo
            </label>
            <input
              id="codigo-tcg"
              required
              autoComplete="one-time-code"
              autoCapitalize="characters"
              spellCheck={false}
              value={codigo}
              onChange={(e) => setCodigo(e.target.value)}
              placeholder="XXXX-XXXX-XXXX"
              className={`${CAMPO} text-center font-[family-name:var(--font-saira)] text-xl font-semibold uppercase tracking-widest`}
            />
            <button type="submit" disabled={ocupado} className={BOTON}>
              {ocupado ? "Entrando…" : "Entrar al juego"}
            </button>
            <button
              type="button"
              onClick={() => {
                setPaso("correo");
                setCodigo("");
                setError(null);
              }}
              className="text-sm text-[#c9bdf5] underline hover:text-white"
            >
              Pedir otro código
            </button>
          </>
        )}
        {error ? (
          <p role="alert" className="rounded-xl bg-[#ff5c8a]/15 p-3 text-sm text-[#ffc2d3]">
            {error}
          </p>
        ) : null}
        <p className="border-t border-white/10 pt-4 text-sm text-[#c9bdf5]/80">
          ¿Aún no tienes ficha?{" "}
          <Link href="/inscripcion" className="underline hover:text-white">
            Inscribe a tu VTuber
          </Link>{" "}
          o{" "}
          <Link href="/game" className="underline hover:text-white">
            juega como invitado
          </Link>
          .
        </p>
      </form>
    </main>
  );
}
