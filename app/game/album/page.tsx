// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/** `/game/album` — tu colección de cartas en un álbum. */
import type { Metadata } from "next";

import { AlbumTcg } from "@/components/game/album-tcg";

export const metadata: Metadata = {
  title: "Álbum · Juego de cartas",
  description: "Las cartas que tienes y las que te faltan en el juego del VTuberDex.",
  robots: { index: false, follow: false },
  alternates: { canonical: "/game/album" },
};

export default function AlbumPage() {
  return <AlbumTcg />;
}
