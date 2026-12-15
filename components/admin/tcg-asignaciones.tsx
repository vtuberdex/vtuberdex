// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
"use client";
/**
 * Asignar habilidades y palabras clave a la carta de un VTuber (pestaña «Habilidades TCG»).
 *
 * Cada parte se elige por separado: «Generada» deja lo que calcula `cartas.ts` desde la ficha y
 * «Elegidas» la reemplaza por lo marcado aquí (también vacío: una carta sin habilidad o sin palabra
 * clave). «Volver a la generada» borra la asignación entera.
 */
import { useEffect, useState } from "react";

import { CLAVES_ASIGNABLES, MAX_HABILIDADES_POR_CARTA } from "@/shared/tcg-habilidades.mjs";
import { ApiError, api, type AsignacionTcgAdmin, type HabilidadTcgAdmin } from "@/lib/api";
import type { VtuberCard } from "@/lib/types";

import { borradorDe, vistaPrevia } from "./tcg-formulario";
import { ghostButton, inputClass, primaryButton } from "./ui";

type Notify = (tipo: "ok" | "error", texto: string) => void;
type Clave = { id: string; n?: number };
type Elegida = { slug: string; nombre: string; dex: number | null };

const nombreDeClave = (c: Clave) => {
  const info = CLAVES_ASIGNABLES.find((x) => x.id === c.id);
  return info ? `${info.etiqueta}${info.numero && c.n ? ` ${c.n}` : ""}` : c.id;
};

export function AsignacionesTcg({
  token,
  habilidades,
  asignaciones,
  etiquetaFaccion,
  notify,
  onCambio,
}: Readonly<{
  token: string;
  habilidades: HabilidadTcgAdmin[];
  asignaciones: AsignacionTcgAdmin[];
  etiquetaFaccion: (slug: string) => string;
  notify: Notify;
  onCambio: () => Promise<void>;
}>) {
  const [elegida, setElegida] = useState<Elegida | null>(null);
  const porId = new Map(habilidades.map((h) => [h.id, h]));

  return (
    <section aria-labelledby="tcg-asignar-titulo">
      <h2 id="tcg-asignar-titulo" className="mb-3 text-lg font-bold text-dex-ink">
        Cartas con habilidades asignadas
      </h2>
      <BuscadorDeFicha token={token} onElegir={setElegida} />

      {elegida && (
        <EditorAsignacion
          key={elegida.slug}
          token={token}
          ficha={elegida}
          actual={asignaciones.find((a) => a.slug === elegida.slug) ?? null}
          habilidades={habilidades}
          etiquetaFaccion={etiquetaFaccion}
          notify={notify}
          onListo={async () => {
            await onCambio();
            setElegida(null);
          }}
          onCancelar={() => setElegida(null)}
        />
      )}

      {asignaciones.length === 0 ? (
        <p className="mt-4 rounded-xl border border-dashed border-dex-line p-6 text-center text-sm text-dex-muted">
          Ninguna carta tiene habilidades elegidas a mano: todas usan las generadas.
        </p>
      ) : (
        <ul className="mt-4 divide-y divide-dex-line rounded-xl border border-dex-line">
          {asignaciones.map((a) => (
            <li key={a.slug} className="flex flex-wrap items-start justify-between gap-2 p-3">
              <div className="min-w-0 text-sm">
                <p className="font-semibold text-dex-ink">
                  {a.dex ? <span className="text-dex-muted">#{String(a.dex).padStart(3, "0")} </span> : null}
                  {a.nombre ?? a.slug}
                </p>
                <p className="text-xs text-dex-ink/80">
                  Habilidades:{" "}
                  {a.habilidades === null
                    ? "generada"
                    : a.habilidades.length
                      ? a.habilidades.map((id) => porId.get(id)?.nombre ?? `#${id}`).join(", ")
                      : "ninguna"}
                </p>
                <p className="text-xs text-dex-ink/80">
                  Palabras clave:{" "}
                  {a.claves === null ? "generada" : a.claves.length ? a.claves.map(nombreDeClave).join(" · ") : "ninguna"}
                </p>
              </div>
              <button
                type="button"
                className={ghostButton}
                onClick={() => setElegida({ slug: a.slug, nombre: a.nombre ?? a.slug, dex: a.dex ?? null })}
              >
                Editar
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** Busca fichas del catálogo (incluye borradores) para elegir a cuál asignar. */
function BuscadorDeFicha({ token, onElegir }: Readonly<{ token: string; onElegir: (f: Elegida) => void }>) {
  const [q, setQ] = useState("");
  const [resultados, setResultados] = useState<VtuberCard[]>([]);

  useEffect(() => {
    const texto = q.trim();
    if (texto.length < 2) {
      setResultados([]);
      return;
    }
    const control = new AbortController();
    const espera = setTimeout(() => {
      api
        .adminList(token, { q: texto, perPage: 8 }, control.signal)
        .then((r) => setResultados(r.items))
        .catch(() => {});
    }, 250);
    return () => {
      clearTimeout(espera);
      control.abort();
    };
  }, [q, token]);

  return (
    <div className="relative">
      <label className="block text-xs uppercase tracking-[0.14em] text-dex-muted">
        Asignar a un VTuber
        <input
          className={inputClass}
          value={q}
          onChange={(ev) => setQ(ev.target.value)}
          placeholder="Busca por nombre o #número"
        />
      </label>
      {resultados.length > 0 && (
        <ul className="absolute z-10 mt-1 w-full overflow-hidden rounded-lg border border-dex-line bg-dex-void shadow-xl">
          {resultados.map((c) => (
            <li key={c.slug}>
              <button
                type="button"
                className="w-full px-3 py-2 text-left text-sm text-dex-ink hover:bg-dex-accent/10"
                onClick={() => {
                  onElegir({ slug: c.slug, nombre: c.name, dex: c.dexNumber });
                  setQ("");
                  setResultados([]);
                }}
              >
                <span className="text-dex-muted">#{String(c.dexNumber).padStart(3, "0")}</span> {c.name}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function EditorAsignacion({
  token,
  ficha,
  actual,
  habilidades,
  etiquetaFaccion,
  notify,
  onListo,
  onCancelar,
}: Readonly<{
  token: string;
  ficha: Elegida;
  actual: AsignacionTcgAdmin | null;
  habilidades: HabilidadTcgAdmin[];
  etiquetaFaccion: (slug: string) => string;
  notify: Notify;
  onListo: () => Promise<void>;
  onCancelar: () => void;
}>) {
  const [ids, setIds] = useState<number[] | null>(actual?.habilidades ?? null);
  const [claves, setClaves] = useState<Clave[] | null>(actual?.claves ?? null);
  const [ocupado, setOcupado] = useState(false);

  const enviar = async (cuerpo: { habilidades: number[] | null; claves: Clave[] | null }, aviso: string) => {
    setOcupado(true);
    try {
      await api.asignarTcg(token, ficha.slug, cuerpo);
      notify("ok", aviso);
      await onListo();
    } catch (e) {
      notify("error", e instanceof ApiError ? e.message : "No se pudo guardar la carta.");
    } finally {
      setOcupado(false);
    }
  };

  const alternarHabilidad = (id: number) => {
    const lista = ids ?? [];
    setIds(lista.includes(id) ? lista.filter((x) => x !== id) : [...lista, id].slice(0, MAX_HABILIDADES_POR_CARTA));
  };
  const alternarClave = (id: string, numero: boolean) => {
    const lista = claves ?? [];
    setClaves(lista.some((c) => c.id === id) ? lista.filter((c) => c.id !== id) : [...lista, numero ? { id, n: 2 } : { id }]);
  };

  return (
    <div className="mt-4 space-y-4 rounded-xl border border-dex-accent/50 bg-dex-void/40 p-4">
      <h3 className="text-sm font-bold text-dex-ink">
        {ficha.dex ? `#${String(ficha.dex).padStart(3, "0")} ` : ""}
        {ficha.nombre}
      </h3>

      <fieldset className="space-y-2">
        <legend className="text-xs uppercase tracking-[0.14em] text-dex-muted">
          Habilidades (hasta {MAX_HABILIDADES_POR_CARTA}, en el orden en que las marques)
        </legend>
        <Modo generada={ids === null} onGenerada={() => setIds(null)} onElegidas={() => setIds(ids ?? [])} />
        {ids !== null &&
          (habilidades.length === 0 ? (
            <p className="text-xs text-dex-muted">Crea primero una habilidad a la izquierda.</p>
          ) : (
            <ul className="space-y-1">
              {habilidades.map((h) => (
                <li key={h.id}>
                  <label className="flex items-start gap-2 text-sm text-dex-ink">
                    <input
                      type="checkbox"
                      className="mt-1"
                      checked={ids.includes(h.id)}
                      disabled={!ids.includes(h.id) && ids.length >= MAX_HABILIDADES_POR_CARTA}
                      onChange={() => alternarHabilidad(h.id)}
                    />
                    <span>
                      <b>{h.nombre}</b>
                      {ids.includes(h.id) && ids.length > 1 ? ` (${ids.indexOf(h.id) + 1}.ª)` : ""}
                      <span className="block text-xs text-dex-ink/75">
                        {vistaPrevia(
                          borradorDe(h),
                          h.requisito.tipo === "faccion" ? etiquetaFaccion(h.requisito.faccion) : undefined,
                        )}
                      </span>
                    </span>
                  </label>
                </li>
              ))}
            </ul>
          ))}
      </fieldset>

      <fieldset className="space-y-2">
        <legend className="text-xs uppercase tracking-[0.14em] text-dex-muted">Palabras clave (hasta 3)</legend>
        <Modo generada={claves === null} onGenerada={() => setClaves(null)} onElegidas={() => setClaves(claves ?? [])} />
        {claves !== null && (
          <div className="flex flex-wrap gap-2">
            {CLAVES_ASIGNABLES.map((info) => {
              const marcada = claves.find((c) => c.id === info.id);
              return (
                <div
                  key={info.id}
                  className={`flex items-center gap-1 rounded-lg border px-2 py-1 text-sm ${
                    marcada ? "border-dex-accent text-dex-ink" : "border-dex-line text-dex-muted"
                  }`}
                >
                  <label className="flex items-center gap-1">
                    <input
                      type="checkbox"
                      checked={Boolean(marcada)}
                      disabled={!marcada && claves.length >= 3}
                      onChange={() => alternarClave(info.id, info.numero)}
                    />
                    <b>{info.etiqueta}</b>
                  </label>
                  {marcada && info.numero && (
                    <input
                      type="number"
                      min={1}
                      max={9}
                      aria-label={`Valor de ${info.etiqueta}`}
                      className="w-12 rounded border border-dex-line bg-dex-void px-1 text-dex-ink"
                      value={marcada.n ?? 1}
                      onChange={(ev) =>
                        setClaves(claves.map((c) => (c.id === info.id ? { ...c, n: Number(ev.target.value) } : c)))
                      }
                    />
                  )}
                </div>
              );
            })}
          </div>
        )}
      </fieldset>

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          className={primaryButton}
          disabled={ocupado}
          onClick={() => void enviar({ habilidades: ids, claves }, `Carta de ${ficha.nombre} guardada.`)}
        >
          Guardar carta
        </button>
        {actual && (
          <button
            type="button"
            className={ghostButton}
            disabled={ocupado}
            onClick={() =>
              void enviar({ habilidades: null, claves: null }, `${ficha.nombre} vuelve a la carta generada.`)
            }
          >
            Volver a la generada
          </button>
        )}
        <button type="button" className={ghostButton} onClick={onCancelar}>
          Cancelar
        </button>
      </div>
    </div>
  );
}

function Modo({
  generada,
  onGenerada,
  onElegidas,
}: Readonly<{ generada: boolean; onGenerada: () => void; onElegidas: () => void }>) {
  const clase = (activo: boolean) =>
    `rounded-lg border px-3 py-1 text-xs ${activo ? "border-dex-accent text-dex-ink" : "border-dex-line text-dex-muted"}`;
  return (
    <div className="flex gap-2" role="group">
      <button type="button" aria-pressed={generada} className={clase(generada)} onClick={onGenerada}>
        Generada
      </button>
      <button type="button" aria-pressed={!generada} className={clase(!generada)} onClick={onElegidas}>
        Elegidas a mano
      </button>
    </div>
  );
}
