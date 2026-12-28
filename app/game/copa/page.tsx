// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/** `/game/copa` — el torneo por eliminación de cada sábado. */
import type { Metadata } from "next";

import { CopaTcg } from "@/components/game/copa-tcg";

export const metadata: Metadata = {
  title: "La Copa · Juego de cartas",
  description: "El torneo por eliminación de cada sábado en el juego de cartas del VTuberDex.",
  robots: { index: false, follow: false },
  alternates: { canonical: "/game/copa" },
};

export default function CopaPage() {
  return <CopaTcg />;
}
