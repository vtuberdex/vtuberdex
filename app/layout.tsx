// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/**
 * Layout raíz.
 *
 * Resuelve el idioma de la petición (cookie del selector, luego `Accept-Language`) y lo usa
 * para `<html lang>` y para el primer render de toda la interfaz: un visitante en inglés o
 * japonés ya no ve primero español. Por eso todas las páginas se renderizan en cada petición.
 * El CSS de Tailwind se importa aquí, así que aplica a toda la app sin que ninguna página tenga
 * que acordarse.
 */
import type { Metadata, Viewport } from "next";
import { Asul, Knewave } from "next/font/google";

import { ClienteStats } from "@/components/cliente-stats";
import { I18nProvider } from "@/lib/i18n";
import { BCP47 } from "@/lib/i18n/locales";
import { diccionarioInicial, localeDePeticion } from "@/lib/i18n/servidor";
import { DESCRIPCION_SITIO, NOMBRE_SITIO, siteUrl } from "@/lib/seo";

import "./globals.css";

/**
 * Knewave para los títulos y Asul para el resto de la interfaz. `next/font` las baja en el
 * build y las sirve desde el propio dominio (sin pedir nada a Google en cada visita, y sin
 * el salto de diseño de una hoja de estilos externa). Knewave solo existe en peso 400, por
 * eso `globals.css` fija ese peso en los títulos: pedir negrita fabricaría una falsa.
 * Las CARTAS no las usan: sus lienzos dibujan con la constante `FONT` de
 * `card-texture/dimensiones.ts`.
 *
 * `preload: false` A PROPÓSITO (2026-11-19). En las páginas DINÁMICAS (`/`, `/v/[slug]`) Next manda la
 * precarga dos veces: como cabecera HTTP `Link` y, más tarde, como `<link rel="preload">` que inserta el
 * cliente. Para entonces el CSS ya pidió las fuentes, y Firefox avisaba «precargado con precarga de enlace
 * no se usó en unos pocos segundos» por cada una (comprobado en Firefox 160 por WebDriver BiDi: cada
 * `.woff2` se pedía DOS veces; sin JS, una). Chromium descarta el duplicado sin avisar. Sin precarga, el
 * `@font-face` de la hoja del `<head>` las pide una vez; son 42 KB y `display: swap` con el respaldo de
 * métricas ajustadas de `next/font` evita el salto de diseño.
 */
const knewave = Knewave({
  subsets: ["latin"],
  weight: "400",
  variable: "--font-knewave",
  display: "swap",
  preload: false,
});
const asul = Asul({
  subsets: ["latin"],
  weight: ["400", "700"],
  variable: "--font-asul",
  display: "swap",
  preload: false,
});

/**
 * Metadatos por defecto de todo el sitio; cada página los afina (`generateMetadata`).
 * `metadataBase` hace que Next convierta las rutas relativas (canonical, imágenes sociales) en
 * URLs absolutas, que es lo único que aceptan los buscadores y las vistas previas.
 */
export const metadata: Metadata = {
  metadataBase: new URL(siteUrl()),
  title: { default: NOMBRE_SITIO, template: `%s · ${NOMBRE_SITIO}` },
  description: DESCRIPCION_SITIO,
  applicationName: NOMBRE_SITIO,
  openGraph: { siteName: NOMBRE_SITIO, locale: "es_CL", type: "website" },
  twitter: { card: "summary_large_image" },
  /**
   * Reserva de derechos legible por máquina: `tdm-reservation` (protocolo TDM del W3C, la reserva de
   * minería de textos y datos de la directiva europea de copyright) y `noai`/`noimageai`, que respetan
   * varios rastreadores de entrenamiento. Se repiten en cabeceras (nginx) y en /.well-known/tdmrep.json.
   * Son una declaración, no una barrera: la barrera es nginx + sesión (ver AGENTS.md).
   */
  other: { "tdm-reservation": "1", robots: "noai, noimageai" },
};

export const viewport: Viewport = {
  themeColor: "#0a0412",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const locale = await localeDePeticion();
  const mensajes = await diccionarioInicial(locale);
  return (
    <html lang={BCP47[locale]} className={`${knewave.variable} ${asul.variable}`}>
      <body>
        <I18nProvider inicial={locale} mensajes={mensajes}>
          {children}
          <ClienteStats />
        </I18nProvider>
      </body>
    </html>
  );
}
