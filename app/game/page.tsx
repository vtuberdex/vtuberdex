// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/**
 * `/game` — TCG Vtuberdex: partida contra la IA sobre una mesa 3D.
 *
 * El servidor elige UNA página del catálogo al azar (24 fichas: 12 por mazo) y manda al cliente
 * solo lo que la carta necesita (nombre, dex, color, personaje, facciones, stats RPG y nombres de
 * habilidad). Gasta el MISMO cupo de fichas por red que el catálogo (`gastarFichas`): una página de
 * juego cuenta como una página del libro, así el juego no abre una puerta al scraping.
 */
import type { Metadata } from "next";
import { headers } from "next/headers";

import { JuegoTcg } from "@/components/game/juego-tcg";
import { gastarFichas, redDeLaPeticion } from "@/lib/anti-scraping.mjs";
import { dbConDiario } from "@/lib/diario.mjs";
import { aplicarReemplazosALista } from "@/lib/ediciones.mjs";
import { urlDelLibro } from "@/lib/variante-libro.mjs";
import type { FichaTcg } from "@/lib/tcg/cartas";
import { searchVtubers } from "@/server/src/search.mjs";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Juego de cartas",
  description: "Duelo de cartas con las VTubers del VTuberDex: arma tu mesa, gasta tus Viewers y gana el directo.",
  alternates: { canonical: "/game" },
};

const FICHAS_POR_PARTIDA = 24;

type Item = {
  id: number;
  dexNumber: number;
  slug: string;
  name: string;
  themeColor: string | null;
  powerScore: number | null;
  premium: { grade: string } | null;
  factionIcons: { label: string; slug: string; icon: string | null }[];
  images: { character: string | null };
};

async function fichasDePartida(): Promise<{ fichas: FichaTcg[]; esperaS: number | null }> {
  const db = await dbConDiario({ ttlMs: 2000 });
  const { total } = searchVtubers(db, { perPage: 1 });
  const paginas = Math.max(1, Math.ceil(Number(total) / FICHAS_POR_PARTIDA));
  const page = 1 + Math.floor(Math.random() * paginas);
  const { items } = searchVtubers(db, { perPage: FICHAS_POR_PARTIDA, page, sort: "dex" });
  // Una ficha de baja sale como carta rota y sin nombre: no entra al juego.
  const validas = (items as Item[]).filter(
    (c) => c.images.character && !c.slug.startsWith("deteriorada-") && c.premium?.grade !== "1",
  );
  const cupo = gastarFichas(
    redDeLaPeticion(await headers()),
    validas.map((c) => c.id),
  );
  if (!cupo.permitido) {
    return { fichas: [], esperaS: cupo.reintentarEnS ?? 60 };
  }
  const conImagenes = (await aplicarReemplazosALista(validas)) as Item[];
  const ids = conImagenes.map((c) => c.id);
  const marcas = ids.map(() => "?").join(",");
  const stats = new Map<number, Record<string, number>>();
  const habilidades = new Map<number, string[]>();
  if (ids.length) {
    for (const fila of db
      .prepare(
        `SELECT vtuber_id AS id, slug, value FROM stat
          WHERE vtuber_id IN (${marcas}) AND slug IN ('hp','attack','defense') AND value IS NOT NULL`,
      )
      .all(...ids)) {
      const id = Number(fila.id);
      stats.set(id, { ...stats.get(id), [String(fila.slug)]: Number(fila.value) });
    }
    for (const fila of db
      .prepare(`SELECT vtuber_id AS id, name FROM skill WHERE vtuber_id IN (${marcas}) ORDER BY position`)
      .all(...ids)) {
      const id = Number(fila.id);
      habilidades.set(id, [...(habilidades.get(id) ?? []), String(fila.name)]);
    }
  }
  const fichas: FichaTcg[] = conImagenes.map((c) => {
    const s = stats.get(c.id);
    return {
      slug: c.slug,
      nombre: c.name,
      dex: c.dexNumber,
      color: c.themeColor,
      imagen: urlDelLibro(c.images.character),
      facciones: (c.factionIcons ?? []).map((f) => ({ slug: f.slug, label: f.label, icono: f.icon })),
      stats: s?.hp && s.attack && s.defense ? { hp: s.hp, attack: s.attack, defense: s.defense } : null,
      powerScore: c.powerScore,
      premium: c.premium?.grade ?? null,
      habilidades: habilidades.get(c.id) ?? [],
    };
  });
  return { fichas, esperaS: null };
}

export default async function GamePage() {
  let datos: { fichas: FichaTcg[]; esperaS: number | null } = { fichas: [], esperaS: null };
  try {
    datos = await fichasDePartida();
  } catch (error) {
    console.error(`[game] sin fichas para la partida: ${(error as Error).message}`);
  }
  return <JuegoTcg fichas={datos.fichas} esperaS={datos.esperaS} />;
}
