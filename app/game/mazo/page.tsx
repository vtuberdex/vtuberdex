// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/**
 * `/game/mazo` — constructor de mazos del TCG, con las cartas de tu colección. Todo en el cliente: llegan por
 * `/api/game/coleccion` y el mazo se guarda en la cuenta.
 */
import type { Metadata } from "next";

import { ConstructorMazo } from "@/components/game/constructor-mazo";

export const metadata: Metadata = {
  title: "Armar mazo · Juego de cartas",
  description: "Elige tus VTubers y cartas de apoyo para el juego de cartas del VTuberDex.",
  // Beta sin enlaces: accesible a mano en /game, fuera de buscadores hasta que se publique.
  robots: { index: false, follow: false },
  alternates: { canonical: "/game/mazo" },
};

export default function MazoPage() {
  return <ConstructorMazo />;
}
