// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
import { Saira_Condensed } from "next/font/google";

/**
 * Saira Condensed solo para el juego: las cifras del HUD (PV, Viewers, código de sala) piden una
 * letra estrecha y de lectura rápida, como los overlays de directo. Se carga aquí y no en el
 * layout raíz para que el resto del sitio no la descargue.
 */
const saira = Saira_Condensed({
  subsets: ["latin"],
  weight: ["600", "800"],
  display: "swap",
  preload: false,
  variable: "--font-saira",
});

export default function GameLayout({ children }: { children: React.ReactNode }) {
  return <div data-tcg className={saira.variable}>{children}</div>;
}
