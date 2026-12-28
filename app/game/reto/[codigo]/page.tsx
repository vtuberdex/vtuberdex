// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/** `/game/reto/:codigo` — el enlace que manda quien reta. Al compartirlo, el título ya dice quién reta. */
import type { Metadata } from "next";

import { RetoTcg } from "@/components/game/reto-tcg";
import { retoDe, type Reto } from "@/lib/tcg/salas";
import type { DefCarta } from "@/lib/tcg/tipos";

import { catalogo } from "../../_servidor/coleccion";
import { recuperarSala } from "../../_servidor/salas-guardadas";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ codigo: string }> };

async function leer({ params }: Ctx): Promise<Reto | null> {
  const { codigo } = await params;
  // Con la base caída no se sabe si el reto existe: la página lo vuelve a preguntar.
  await recuperarSala(codigo).catch(() => undefined);
  return retoDe(codigo);
}

export async function generateMetadata(ctx: Ctx): Promise<Metadata> {
  const reto = await leer(ctx);
  const title = reto?.retador ? `${reto.retador.nombre} te reta a un duelo` : "Te retan a un duelo";
  const description = "Acepta el reto y juega con las cartas de los VTubers del VTuberDex. Si no tienes mazo, te prestamos uno.";
  return { title, description, openGraph: { title, description }, robots: { index: false, follow: false } };
}

export default async function RetoPage(ctx: Ctx) {
  const { codigo } = await ctx.params;
  const reto = await leer(ctx);
  let carta: DefCarta | null = null;
  if (reto?.retador) {
    const { cartas, claveDe } = await catalogo();
    carta = cartas.get(claveDe.get(reto.retador.slug) ?? "")?.def ?? null;
  }
  return <RetoTcg codigo={codigo} inicial={reto} carta={carta} />;
}
