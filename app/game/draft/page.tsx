// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/** `/game/draft` — un mazo armado al momento con cartas prestadas y una serie contra la IA. */
import type { Metadata } from "next";

import { DraftTcg } from "@/components/game/draft-tcg";

export const metadata: Metadata = {
  title: "Draft · Juego de cartas",
  description: "Arma un mazo al momento, eligiendo una de tres cartas, y juega con él contra la IA.",
  robots: { index: false, follow: false },
  alternates: { canonical: "/game/draft" },
};

export default function DraftPage() {
  return <DraftTcg />;
}
