// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/** `/game/entrar` — entrar al juego con el correo de tu ficha (el enlace del correo llega aquí con `#t=…`). */
import type { Metadata } from "next";

import { EntrarTcg } from "@/components/game/entrar-tcg";

export const metadata: Metadata = {
  title: "Entrar · Juego de cartas",
  description: "Entra al juego de cartas del VTuberDex con el correo de tu ficha.",
  robots: { index: false, follow: false },
  alternates: { canonical: "/game/entrar" },
};

export default function EntrarPage() {
  return <EntrarTcg />;
}
