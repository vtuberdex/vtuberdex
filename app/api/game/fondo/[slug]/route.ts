// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/**
 * `GET /api/game/fondo/:slug?v=…` — el FONDO propio de la carta del TCG de una ficha (WebP guardado en
 * `tcg_fondo`, aparte del fondo del catálogo). Mismo origen que el juego por la misma razón que el
 * arte de las cartas creadas: la carta se sube como textura WebGL. La URL lleva la versión (`v`), así
 * que se cachea para siempre; subir otro fondo cambia la URL.
 */
import { ejecutorDeSolicitudes } from "@/lib/solicitudes.mjs";
import { leerFondoDeFicha } from "@/server/src/tcg-habilidades.mjs";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ slug: string }> };

export async function GET(request: Request, { params }: Ctx) {
  const { slug } = await params;
  try {
    const imagen = await leerFondoDeFicha(await ejecutorDeSolicitudes(), slug);
    if (!imagen) {
      return Response.json({ error: "no_encontrado" }, { status: 404, headers: { "cache-control": "no-store" } });
    }
    const conVersion = new URL(request.url).searchParams.get("v") === imagen.version;
    return new Response(new Uint8Array(imagen.bytes), {
      headers: {
        "content-type": "image/webp",
        "cache-control": conVersion ? "public, max-age=31536000, immutable" : "public, max-age=60",
        "x-content-type-options": "nosniff",
      },
    });
  } catch (error) {
    console.error(`[game] fondo TCG de ficha: ${(error as Error).message}`);
    return Response.json({ error: "no_disponible" }, { status: 503, headers: { "cache-control": "no-store" } });
  }
}
