// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
"use client";
/**
 * «Partir del catálogo v19» en el mantenedor de habilidades (mad, 2026-12-21): los 309 efectos de la
 * planilla, con su excepción y lo que hace el motor con cada uno. Los que existen llenan el formulario
 * (o se crean de un clic); los nuevos quedan en el roster con el motivo. Se filtra por texto,
 * categoría y por las dos mecánicas nuevas (efecto en cadena, efecto por reacción).
 */
import { useMemo, useState } from "react";

import { ACTIVADORES } from "@/shared/tcg-habilidades.mjs";

import {
  CATEGORIAS_CATALOGO,
  EXCEPCIONES_V19,
  MECANICAS,
  filtrarCatalogo,
  plantillaDeCatalogo,
  resumenCatalogo,
  type EntradaCatalogo,
  type HabilidadDeCatalogo,
  type Mecanica,
} from "@/lib/tcg/catalogo";
import { PALABRAS_CLAVE } from "@/lib/tcg/palabras-clave";

import { borradorDesdeCatalogo, type Borrador } from "./tcg-formulario";
import { Field, ghostButton, inputClass } from "./ui";

const RESUMEN = resumenCatalogo();
const ETIQUETA_ACTIVADOR = new Map(ACTIVADORES.map((a) => [a.id, a.etiqueta]));
const MAXIMO = 30;

function estadoDe(c: EntradaCatalogo): { texto: string; tono: string } {
  const r = c.resultado;
  switch (r.estado) {
    case "existe":
      return { texto: r.aproximada ? `Existe (aproximada): ${r.aproximada}` : "Existe en el motor", tono: "text-emerald-300" };
    case "clave":
      return {
        texto: `Palabra clave ${PALABRAS_CLAVE[r.clave].nombre}${r.aproximada ? `: ${r.aproximada}` : ""}`,
        tono: "text-emerald-300",
      };
    case "regla":
      return { texto: r.nota, tono: "text-dex-muted" };
    case "roster":
      return { texto: `Roster (nuevo): ${r.motivo}`, tono: "text-amber-300" };
  }
}

function Fila({
  c,
  onUsar,
  onCrear,
  ocupado,
}: Readonly<{
  c: EntradaCatalogo;
  onUsar: (id: string) => void;
  onCrear?: (h: HabilidadDeCatalogo) => void;
  ocupado: boolean;
}>) {
  const plantilla = plantillaDeCatalogo(c);
  const estado = estadoDe(c);
  return (
    <li className="rounded-lg border border-dex-line p-2 text-xs">
      <p className="text-dex-ink">
        <span className="font-mono text-dex-muted">{c.id}</span> · {c.accion}
        <span className="text-dex-muted"> · {c.alcance}</span>
      </p>
      <p className="mt-0.5 text-dex-muted">
        Excepción: {c.excepcion}
        {c.activador ? ` → «${ETIQUETA_ACTIVADOR.get(c.activador) ?? c.activador}»` : " → todavía no existe"}
        {c.mecanicas.length ? ` · ${c.mecanicas.map((m) => MECANICAS[m]).join(", ")}` : ""}
      </p>
      <p className={`mt-0.5 ${estado.tono}`}>{estado.texto}</p>
      {plantilla && (
        <div className="mt-1.5 flex flex-wrap gap-2">
          <button type="button" className={ghostButton} disabled={ocupado} onClick={() => onUsar(c.id)}>
            Llenar el formulario
          </button>
          {onCrear && (
            <button type="button" className={ghostButton} disabled={ocupado} onClick={() => onCrear(plantilla)}>
              Crear habilidad
            </button>
          )}
        </div>
      )}
    </li>
  );
}

export function SelectorCatalogo({
  onUsar,
  onCrear,
  ocupado = false,
}: Readonly<{
  onUsar: (b: Borrador) => void;
  /** Guarda la plantilla tal cual (X = 1) en el catálogo de habilidades. */
  onCrear?: (habilidades: HabilidadDeCatalogo[]) => Promise<void>;
  ocupado?: boolean;
}>) {
  const [texto, setTexto] = useState("");
  const [categoria, setCategoria] = useState("");
  const [mecanica, setMecanica] = useState<Mecanica | "">("");
  const [nota, setNota] = useState("");
  const lista = useMemo(() => filtrarCatalogo(texto, mecanica, categoria), [texto, mecanica, categoria]);

  const usar = (id: string) => {
    const r = borradorDesdeCatalogo(id);
    if (!r) {
      return;
    }
    onUsar(r.borrador);
    setNota(r.aproximada ?? "");
  };

  return (
    <details className="rounded-lg border border-dex-line p-3">
      <summary className="cursor-pointer text-xs uppercase tracking-[0.14em] text-dex-muted">
        Partir del catálogo v19 ({RESUMEN.existe + RESUMEN.claves} de {RESUMEN.total} ya existen, {RESUMEN.roster} en el roster;{" "}
        {RESUMEN.excepcionesConSoporte} de {RESUMEN.excepciones} excepciones)
      </summary>
      <p className="mt-2 text-xs text-dex-muted">
        X vale 1 en la plantilla: ajústalo en el formulario. Excepciones sin motor todavía:{" "}
        {EXCEPCIONES_V19.filter((x) => !x.activador)
          .map((x) => x.nombre)
          .join(", ")}
        .
      </p>
      <div className="mt-3 grid gap-3 sm:grid-cols-3">
        <Field label="Buscar">
          <input className={inputClass} value={texto} onChange={(ev) => setTexto(ev.target.value)} placeholder="Robar, STS-0085, Al defender…" />
        </Field>
        <Field label="Categoría">
          <select className={inputClass} value={categoria} onChange={(ev) => setCategoria(ev.target.value)}>
            <option value="">Todas</option>
            {CATEGORIAS_CATALOGO.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Mecánica">
          <select className={inputClass} value={mecanica} onChange={(ev) => setMecanica(ev.target.value as Mecanica | "")}>
            <option value="">Todas</option>
            {(Object.keys(MECANICAS) as Mecanica[]).map((m) => (
              <option key={m} value={m}>
                {MECANICAS[m]} ({RESUMEN.mecanicas[m]})
              </option>
            ))}
          </select>
        </Field>
      </div>
      {nota && <p className="mt-2 text-xs text-amber-300">{nota}</p>}
      <ul className="mt-3 max-h-96 space-y-2 overflow-y-auto">
        {lista.slice(0, MAXIMO).map((c) => (
          <Fila key={c.id} c={c} onUsar={usar} onCrear={onCrear ? (h) => void onCrear([h]) : undefined} ocupado={ocupado} />
        ))}
      </ul>
      <p className="mt-2 text-xs text-dex-muted">
        {lista.length > MAXIMO ? `Se ven ${MAXIMO} de ${lista.length}: busca para acotar.` : `${lista.length} efectos.`}
      </p>
    </details>
  );
}
