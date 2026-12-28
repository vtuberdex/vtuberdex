// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
"use client";
/**
 * Quién hizo la ilustración de la ficha: otro VTuber de la dex (el crédito enlaza a su página) o, si no tiene
 * ficha, su nombre en texto libre (mad, 2026-12-27).
 *
 * Los dos campos están siempre a la vista, en vez de un selector de modo: así se ve de entrada que el segundo
 * existe. Elegir una ficha vacía el texto y lo bloquea, porque el servidor guarda una cosa o la otra.
 */
import { useEffect, useState } from "react";

import type { IlustradorForm } from "@/components/admin/form-model";
import { Field, Reason, ghostButton, inputClass } from "@/components/admin/ui";
import { api } from "@/lib/api";
import type { VtuberCard } from "@/lib/types";
import { esFichaDeteriorada } from "@/shared/ficha-deteriorada.mjs";

/** El mismo tope que `illustratorSchema` (server/src/validation.mjs). */
const MAX_NOMBRE = 80;
const MIN_BUSQUEDA = 2;

const numeroDex = (n: number | null) =>
  n === null ? "" : `#${String(n).padStart(3, "0")}`;

type Busqueda =
  | { estado: "quieta" | "buscando" | "fallo" }
  | { estado: "lista"; fichas: VtuberCard[] };

/** Fichas que coinciden con `texto`, borradores incluidos; espera a que se deje de teclear. */
function useBusquedaDeFichas(token: string, texto: string): Busqueda {
  const [busqueda, setBusqueda] = useState<Busqueda>({ estado: "quieta" });
  useEffect(() => {
    const q = texto.trim();
    if (q.length < MIN_BUSQUEDA) {
      setBusqueda({ estado: "quieta" });
      return undefined;
    }
    setBusqueda({ estado: "buscando" });
    const control = new AbortController();
    const espera = setTimeout(() => {
      api
        .adminList(token, { q, perPage: 8 }, control.signal)
        .then((r) => setBusqueda({ estado: "lista", fichas: r.items }))
        .catch(() => {
          // Una búsqueda cancelada no es un fallo: ya hay otra en camino.
          if (!control.signal.aborted) {
            setBusqueda({ estado: "fallo" });
          }
        });
    }, 250);
    return () => {
      clearTimeout(espera);
      control.abort();
    };
  }, [texto, token]);
  return busqueda;
}

function Resultados({
  busqueda,
  texto,
  onElegir,
  onUsarTexto,
}: Readonly<{
  busqueda: Busqueda;
  texto: string;
  onElegir: (ficha: VtuberCard) => void;
  onUsarTexto: () => void;
}>) {
  if (busqueda.estado === "quieta") {
    return null;
  }
  if (busqueda.estado !== "lista") {
    return (
      <output className="mt-2 block text-xs text-dex-muted">
        {busqueda.estado === "buscando"
          ? "Buscando…"
          : "No se pudo buscar. Escribe otra vez para reintentar."}
      </output>
    );
  }
  if (busqueda.fichas.length === 0) {
    return (
      <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-dex-muted">
        <output>Ninguna ficha coincide.</output>
        <button type="button" className={ghostButton} onClick={onUsarTexto}>
          Usar «{texto}» como texto libre
        </button>
      </div>
    );
  }
  return (
    <ul
      aria-label="Fichas que coinciden"
      className="mt-2 divide-y divide-dex-line/50 overflow-hidden rounded-lg border border-dex-line"
    >
      {busqueda.fichas.map((ficha) => (
        <li key={ficha.id}>
          <button
            type="button"
            className="w-full px-3 py-2 text-left text-sm text-dex-ink hover:bg-dex-accent/10"
            onClick={() => onElegir(ficha)}
          >
            <span className="font-mono text-xs text-dex-muted">
              {numeroDex(ficha.dexNumber)}
            </span>{" "}
            {ficha.name}
            {ficha.status !== "published" && (
              <span className="text-xs text-amber-200">
                {" "}
                · {ficha.status === "draft" ? "borrador" : "oculta"}
              </span>
            )}
          </button>
        </li>
      ))}
    </ul>
  );
}

export function IlustradorCampo({
  token,
  valor,
  onCambio,
}: Readonly<{
  token: string;
  valor: IlustradorForm;
  onCambio: (ilustrador: IlustradorForm) => void;
}>) {
  const [consulta, setConsulta] = useState("");
  const busqueda = useBusquedaDeFichas(token, consulta);
  const { ficha, texto } = valor;

  const elegir = (elegida: VtuberCard) => {
    setConsulta("");
    onCambio({
      ficha: {
        vtuberId: elegida.id,
        name: elegida.name,
        dexNumber: elegida.dexNumber,
        visible:
          elegida.status === "published" && !esFichaDeteriorada(elegida),
      },
      texto: "",
    });
  };
  const usarTexto = () => {
    onCambio({ ficha: null, texto: consulta.trim().slice(0, MAX_NOMBRE) });
    setConsulta("");
  };

  return (
    <section
      className="space-y-3 rounded-xl border border-dex-line p-4"
      data-testid="ilustrador-campo"
    >
      <div>
        <h3 className="text-sm font-bold text-dex-ink">
          ¿Quién hizo la ilustración?
        </h3>
        <p className="mt-1 text-xs text-dex-muted">
          Sale como crédito debajo de la carta. Se guarda con «Guardar», como el
          resto de la ficha.
        </p>
      </div>
      <div className="grid items-start gap-4 sm:grid-cols-2">
        {ficha ? (
          <div className="space-y-2">
            <p className="text-xs uppercase tracking-[0.14em] text-dex-muted">
              VTuber de la dex
            </p>
            <p
              className="flex flex-wrap items-center gap-2 text-sm text-dex-ink"
              data-testid="ilustrador-elegido"
            >
              <span className="font-mono text-xs text-dex-muted">
                {numeroDex(ficha.dexNumber)}
              </span>
              <strong>{ficha.name}</strong>
              <button
                type="button"
                className={ghostButton}
                aria-label={`Quitar a ${ficha.name} como ilustrador`}
                onClick={() => onCambio({ ficha: null, texto: "" })}
              >
                Quitar
              </button>
            </p>
            {!ficha.visible && (
              <Reason>
                Su ficha no es pública: el crédito queda guardado, pero no se
                mostrará hasta que lo sea.
              </Reason>
            )}
          </div>
        ) : (
          <div>
            <Field
              label="VTuber de la dex"
              hint="El crédito enlazará a su ficha."
            >
              <input
                type="search"
                className={inputClass}
                value={consulta}
                onChange={(event) => setConsulta(event.target.value)}
                placeholder="Busca por nombre o número"
              />
            </Field>
            <Resultados
              busqueda={busqueda}
              texto={consulta.trim()}
              onElegir={elegir}
              onUsarTexto={usarTexto}
            />
          </div>
        )}
        <Field
          label="O texto libre"
          hint={
            ficha
              ? "Quita la ficha elegida para escribir un nombre."
              : "Si no tiene ficha en la dex: su nombre, sin enlace."
          }
        >
          <input
            className={`${inputClass} disabled:opacity-40`}
            value={texto}
            disabled={ficha !== null}
            maxLength={MAX_NOMBRE}
            onChange={(event) =>
              onCambio({ ficha: null, texto: event.target.value })
            }
            placeholder="Nombre de quien ilustró"
          />
        </Field>
      </div>
    </section>
  );
}
