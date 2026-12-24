// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/** `/game/sobres` — abrir los sobres ganados en el Duelo Aleatorio. */
import type { Metadata } from "next";

import { SobresTcg } from "@/components/game/sobres-tcg";

export const metadata: Metadata = {
  title: "Sobres · Juego de cartas",
  description: "Abre los sobres que ganaste en el juego de cartas del VTuberDex.",
  robots: { index: false, follow: false },
  alternates: { canonical: "/game/sobres" },
};

export default function SobresPage() {
  return <SobresTcg />;
}
