// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
"use client";
/** Lo que ve un invitado donde hace falta colección (constructor y sobres): qué gana entrando con su ficha. */
import Link from "next/link";

export function SinCuenta({ titulo, error }: Readonly<{ titulo: string; error?: string | null }>) {
  return (
    <main className="grid min-h-screen place-items-center bg-[#120b24] bg-[radial-gradient(ellipse_70%_55%_at_50%_0%,rgba(185,165,255,0.22),transparent_70%)] p-6 text-[#f3efff]">
      <div className="flex w-full max-w-md flex-col gap-4 rounded-2xl bg-[#24163f]/80 p-6 shadow-[inset_0_0_0_1px_rgba(201,189,245,0.14)]">
        <h1 className="font-[family-name:var(--font-knewave)] text-3xl">{titulo}</h1>
        <p className="text-[#c9bdf5]">
          Los VTubers inscritos empiezan con un mazo de 40 cartas, la suya incluida, y ganan un sobre en cada Duelo Aleatorio que
          ganan. Entra con el correo de tu ficha.
        </p>
        {error ? (
          <p role="alert" className="rounded-xl bg-[#ff5c8a]/15 p-3 text-sm text-[#ffc2d3]">
            {error}
          </p>
        ) : null}
        <Link
          href="/game/entrar"
          className="grid min-h-12 place-items-center rounded-full bg-[#4ff0c8] px-6 font-bold text-[#120b24] transition hover:bg-[#8ff6dc] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white"
        >
          Entrar con mi ficha
        </Link>
        <Link href="/game" className="text-center text-sm text-[#c9bdf5] underline hover:text-white">
          Volver al juego
        </Link>
      </div>
    </main>
  );
}
