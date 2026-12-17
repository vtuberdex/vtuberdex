// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/**
 * `GET /api/game/cartas` — fichas para el constructor de mazos del TCG.
 *
 * `?q=&page=` pagina el catálogo (24 por página) y `?slugs=a,b` trae las de un mazo guardado. Para el
 * mazo de Facción: `&facciones=a,b` deja solo las VTubers de esas facciones (o de sus subfacciones) e `&insignias=1` solo las
 * que tienen facción (candidatas a carta insignia).
 * Mismas defensas que el catálogo: sesión de visitante y el cupo de fichas por red. `apoyo` lleva lo
 * del mantenedor para las cartas de apoyo: asignaciones y cartas creadas (Armas, VTubers, Escenarios y Canjes; el cliente arma con `cartasDeApoyo`).
 */
import { redDeLaPeticion, respuestaAgotada } from "@/lib/anti-scraping.mjs";
import { CACHE_CON_SESION, exigirSesion } from "@/lib/sesion-visitante.mjs";

import { cargarApoyoTcg, cargarFichasTcg } from "../../../game/_servidor/fichas";

export const dynamic = "force-dynamic";

const POR_PAGINA = 24;

export async function GET(request: Request) {
  const sinSesion = exigirSesion(request);
  if (sinSesion) {
    return sinSesion;
  }
  const url = new URL(request.url);
  const red = redDeLaPeticion(request.headers);
  const slugs = url.searchParams.get("slugs");
  const r = slugs
    ? await cargarFichasTcg(red, { tipo: "slugs", slugs: slugs.split(",").map((s) => s.trim()).filter(Boolean).slice(0, 50) })
    : await cargarFichasTcg(red, {
        tipo: "pagina",
        q: (url.searchParams.get("q") ?? "").slice(0, 60),
        page: Math.max(1, Math.min(200, Number(url.searchParams.get("page")) || 1)),
        perPage: POR_PAGINA,
        facciones: (url.searchParams.get("facciones") ?? "")
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean)
          // 2 facciones por VTuber, cada una con sus madres (subfacciones): cabe de sobra en 12.
          .slice(0, 12),
        conFaccion: url.searchParams.get("insignias") === "1",
      });
  if (r.esperaS) {
    return respuestaAgotada({ reintentarEnS: r.esperaS });
  }
  return Response.json(
    { fichas: r.fichas, total: r.total, porPagina: POR_PAGINA, apoyo: await cargarApoyoTcg() },
    { headers: { "cache-control": CACHE_CON_SESION } },
  );
}
