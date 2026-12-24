// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/** `/game/perfil/:slug` — el perfil de otro jugador. */
import type { Metadata } from "next";

import { PerfilTcg } from "@/components/game/perfil-tcg";

export const metadata: Metadata = {
  title: "Perfil de jugador · Juego de cartas",
  robots: { index: false, follow: false },
};

export default async function PerfilDeOtroPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return <PerfilTcg key={slug} slug={decodeURIComponent(slug)} />;
}
