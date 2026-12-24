// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/** `/game/perfil` — tu perfil de jugador. */
import type { Metadata } from "next";

import { PerfilTcg } from "@/components/game/perfil-tcg";

export const metadata: Metadata = {
  title: "Tu perfil · Juego de cartas",
  description: "Tus victorias, tus rachas y la maestría de tus cartas en el juego del VTuberDex.",
  robots: { index: false, follow: false },
  alternates: { canonical: "/game/perfil" },
};

export default function PerfilPage() {
  return <PerfilTcg />;
}
