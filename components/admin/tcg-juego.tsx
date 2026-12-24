// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
"use client";
/** Pestaña «Juego TCG» del mantenedor: lo que se mueve cada semana en el juego. Las cartas y su balance están en «Habilidades TCG». */
import { CodigosTcg } from "./tcg-codigos";
import { DestacadasTcg } from "./tcg-destacadas";
import { EventosTcg } from "./tcg-eventos";

export function JuegoTcgAdmin({ token, notify }: Readonly<{ token: string; notify: (tipo: "ok" | "error", texto: string) => void }>) {
  return (
    <div className="grid gap-6">
      <CodigosTcg token={token} notify={notify} />
      <DestacadasTcg token={token} notify={notify} />
      <EventosTcg token={token} notify={notify} />
    </div>
  );
}
