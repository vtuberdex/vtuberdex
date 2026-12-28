// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/**
 * `/game/entrar` — entrar al juego con el correo de tu ficha (el enlace del correo llega aquí con `#t=…`) o, si no
 * tiene correo, con su canal de Twitch (`?twitch=<motivo>` cuando no se pudo).
 */
import type { Metadata } from "next";

import { EntrarTcg } from "@/components/game/entrar-tcg";
import { plataformaConfigurada } from "@/lib/directos.mjs";
import { MOTIVOS_TWITCH, type MotivoTwitch } from "@/lib/tcg/motivos-twitch";

export const metadata: Metadata = {
  title: "Entrar · Juego de cartas",
  description: "Entra al juego de cartas del VTuberDex con el correo de tu ficha.",
  robots: { index: false, follow: false },
  alternates: { canonical: "/game/entrar" },
};

export default async function EntrarPage({ searchParams }: Readonly<{ searchParams: Promise<{ twitch?: string }> }>) {
  const { twitch } = await searchParams;
  const aviso = twitch && Object.hasOwn(MOTIVOS_TWITCH, twitch) ? MOTIVOS_TWITCH[twitch as MotivoTwitch] : null;
  return <EntrarTcg conTwitch={plataformaConfigurada("twitch")} aviso={aviso} />;
}
