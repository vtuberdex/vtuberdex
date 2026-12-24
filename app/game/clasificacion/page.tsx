// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/** `/game/clasificacion` — la temporada del Duelo Aleatorio. */
import type { Metadata } from "next";

import { ClasificacionTcg } from "@/components/game/clasificacion-tcg";

export const metadata: Metadata = {
  title: "Clasificación · Juego de cartas",
  description: "Quién va primero este mes en el Duelo Aleatorio del VTuberDex.",
  robots: { index: false, follow: false },
  alternates: { canonical: "/game/clasificacion" },
};

export default function ClasificacionPage() {
  return <ClasificacionTcg />;
}
