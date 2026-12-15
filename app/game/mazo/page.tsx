// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/**
 * `/game/mazo` — constructor de mazos del TCG. Todo en el cliente: las fichas llegan por
 * `/api/game/cartas` (sesión de visitante + cupo por red) y el mazo se guarda en el navegador.
 */
import type { Metadata } from "next";

import { ConstructorMazo } from "@/components/game/constructor-mazo";

export const metadata: Metadata = {
  title: "Armar mazo · Juego de cartas",
  description: "Elige tus VTubers y cartas de apoyo para el juego de cartas del VTuberDex.",
  alternates: { canonical: "/game/mazo" },
};

export default function MazoPage() {
  return <ConstructorMazo />;
}
