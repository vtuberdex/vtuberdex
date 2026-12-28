// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
"use client";
/** Qué VTuber es la carta destacada de cada semana del TCG: sale más en los sobres y va en su portada. */
import { useEffect, useState } from "react";

import { api, ApiError, type DestacadasTcgAdmin } from "@/lib/api";
import { lunesDe, sumarDias } from "@/shared/tcg-dias.mjs";

import { BuscadorDeFicha } from "./tcg-asignaciones";
import { fecha, SEMANAS_A_LA_VISTA } from "./tcg-eventos";
import { ghostButton } from "./ui";

const mensaje = (e: unknown, porDefecto: string) => (e instanceof ApiError ? e.message : porDefecto);

export function DestacadasTcg({ token, notify }: Readonly<{ token: string; notify: (tipo: "ok" | "error", texto: string) => void }>) {
  const [datos, setDatos] = useState<DestacadasTcgAdmin | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [abierta, setAbierta] = useState<string | null>(null);

  useEffect(() => {
    let vivo = true;
    api
      .destacadasTcg(token)
      .then((r) => vivo && setDatos(r))
      .catch((e: unknown) => vivo && setError(mensaje(e, "No se pudieron leer las cartas destacadas.")));
    return () => {
      vivo = false;
    };
  }, [token]);

  const poner = async (semana: string, ficha: { slug: string; nombre: string } | null) => {
    try {
      // Una ficha sin personaje, de grado 1 o Black Label no es una carta: esa semana saldría otra sin avisar.
      if (ficha && !(await api.fichaTcg(token, ficha.slug)).ficha) {
        notify("error", `${ficha.nombre} no tiene carta en el juego.`);
        return;
      }
      setDatos(await api.ponerDestacadaTcg(token, semana, ficha?.slug ?? null));
      setAbierta(null);
      notify("ok", ficha ? `${ficha.nombre} es la destacada de esa semana.` : "Esa semana saldrá al azar.");
    } catch (e) {
      notify("error", mensaje(e, "No se pudo guardar."));
    }
  };

  const esta = datos ? lunesDe(datos.hoy) : "";
  return (
    <section aria-labelledby="tcg-destacadas-titulo" className="rounded-2xl border border-dex-line bg-dex-panel/60 p-4">
      <h2 id="tcg-destacadas-titulo" className="text-lg font-bold text-dex-ink">
        Carta destacada
      </h2>
      <p className="text-sm text-dex-muted">Sale mucho más en los sobres de su semana y va en su portada. Si no eliges a nadie, sale un VTuber al azar.</p>
      {error ? (
        <p role="alert" className="mt-3 text-sm text-red-300">
          {error}
        </p>
      ) : !datos ? (
        <p className="mt-3 text-sm text-dex-muted">Cargando…</p>
      ) : (
        <ul className="mt-3 divide-y divide-dex-line">
          {Array.from({ length: SEMANAS_A_LA_VISTA }, (_, i) => sumarDias(esta, i * 7)).map((semana) => {
            const puesta = datos.destacadas.find((d) => d.semana === semana);
            const cuando = semana === esta ? "Esta semana" : `${fecha(semana)} al ${fecha(sumarDias(semana, 6))}`;
            return (
              <li key={semana} className="py-2.5" data-semana={semana}>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
                  <span className="w-36 shrink-0 text-dex-muted">{cuando}</span>
                  <span className={`min-w-0 flex-1 basis-40 ${puesta ? "font-bold text-dex-ink" : "text-dex-muted"}`}>{puesta?.nombre ?? "Al azar"}</span>
                  <span className="flex gap-2">
                    {puesta ? (
                      <button type="button" className={ghostButton} aria-label={`Al azar: ${cuando}`} onClick={() => void poner(semana, null)}>
                        Al azar
                      </button>
                    ) : null}
                    <button type="button" className={ghostButton} aria-expanded={abierta === semana} aria-label={`Elegir: ${cuando}`} onClick={() => setAbierta(abierta === semana ? null : semana)}>
                      Elegir
                    </button>
                  </span>
                </div>
                {abierta === semana ? (
                  <div className="mt-3">
                    <BuscadorDeFicha token={token} soloFichas etiqueta="VTuber destacado" onElegir={(f) => void poner(semana, f)} />
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
