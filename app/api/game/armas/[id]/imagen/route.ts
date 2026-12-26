// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/**
 * `GET /api/game/armas/:id/imagen?v=…` — el arte de una carta creada en el mantenedor (Arma, VTuber,
 * Escenario o Canje; WebP guardado en `tcg_arma`). Mismo origen que el juego a propósito: la carta se sube como textura WebGL y una imagen
 * de otro sitio sin CORS «ensuciaría» el lienzo. La URL lleva la versión (`v`), así que se cachea para
 * siempre; subir otra imagen cambia la URL.
 */
import { ejecutorDeSolicitudes } from "@/lib/solicitudes.mjs";
import { leerImagenDeArma } from "@/server/src/tcg-habilidades.mjs";
import { diaDe } from "@/shared/tcg-dias.mjs";
import { sinEstrenar } from "@/shared/tcg-habilidades.mjs";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(request: Request, { params }: Ctx) {
  const { id } = await params;
  try {
    const imagen = await leerImagenDeArma(await ejecutorDeSolicitudes(), id);
    const conVersion = new URL(request.url).searchParams.get("v") === imagen?.version;
    // El dibujo de una carta de evento sin estrenar solo lo pide el mantenedor, que conoce su versión.
    if (!imagen || (!conVersion && sinEstrenar(imagen.evento, diaDe(Date.now())))) {
      return Response.json({ error: "no_encontrado" }, { status: 404, headers: { "cache-control": "no-store" } });
    }
    return new Response(new Uint8Array(imagen.bytes), {
      headers: {
        "content-type": "image/webp",
        "cache-control": conVersion ? "public, max-age=31536000, immutable" : "public, max-age=60",
        "x-content-type-options": "nosniff",
      },
    });
  } catch (error) {
    console.error(`[game] imagen de Arma: ${(error as Error).message}`);
    return Response.json({ error: "no_disponible" }, { status: 503, headers: { "cache-control": "no-store" } });
  }
}
