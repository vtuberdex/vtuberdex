// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
"use client";
/** Pestaña «Juego TCG» del mantenedor: lo que se mueve cada semana en el juego. Las cartas y su balance están en «Habilidades TCG». */
import { ActividadTcg } from "./tcg-actividad";
import { CodigosTcg } from "./tcg-codigos";
import { DestacadasTcg } from "./tcg-destacadas";
import { EventosTcg } from "./tcg-eventos";
import { TiendaTcgAdministrada } from "./tcg-tienda";

export function JuegoTcgAdmin({ token, notify }: Readonly<{ token: string; notify: (tipo: "ok" | "error", texto: string) => void }>) {
  return (
    <div className="grid gap-6">
      <ActividadTcg token={token} />
      <TiendaTcgAdministrada token={token} notify={notify} />
      <CodigosTcg token={token} notify={notify} />
      <DestacadasTcg token={token} notify={notify} />
      <EventosTcg token={token} notify={notify} />
    </div>
  );
}
