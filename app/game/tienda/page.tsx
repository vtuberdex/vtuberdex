// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/** `/game/tienda` — fragmentos lunares y solares, y los sobres que se consiguen con ellos. */
import type { Metadata } from "next";

import { TiendaTcg } from "@/components/game/tienda-tcg";

export const metadata: Metadata = {
  title: "Tienda · Juego de cartas",
  description: "Cambia tus fragmentos lunares y solares por sobres en el juego de cartas del VTuberDex.",
  robots: { index: false, follow: false },
  alternates: { canonical: "/game/tienda" },
};

export default function TiendaPage() {
  return <TiendaTcg />;
}
