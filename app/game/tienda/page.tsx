// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/** `/game/tienda` — lunares por sobres y solares por marcos, reversos, tableros y títulos. */
import type { Metadata } from "next";

import { TiendaTcg } from "@/components/game/tienda-tcg";

export const metadata: Metadata = {
  title: "Tienda · Juego de cartas",
  description: "Cambia tus fragmentos por sobres, marcos, reversos, tableros y títulos en el juego de cartas del VTuberDex.",
  robots: { index: false, follow: false },
  alternates: { canonical: "/game/tienda" },
};

export default function TiendaPage() {
  return <TiendaTcg />;
}
