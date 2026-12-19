// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
"use client";
/**
 * «Partir del glosario» en el editor de habilidades: elige una habilidad de la planilla de mad
 * (H-01…H-56) y, si quieres, otra para combinarla (la P-xxxx de la planilla), y el formulario se llena
 * con los efectos del motor que la hacen. Después se ajusta como cualquier habilidad. Las que el motor
 * no soporta salen en el menú pero deshabilitadas, con el motivo.
 */
import { useState } from "react";

import { COMBINACIONES, GLOSARIO, coberturaDelGlosario, combinacionDe, entradaGlosario } from "@/lib/tcg/glosario";

import { borradorDesdeGlosario, type Borrador } from "./tcg-formulario";
import { Field, ghostButton, inputClass } from "./ui";

const CATEGORIAS = [...new Set(GLOSARIO.map((g) => g.categoria))];
const COBERTURA = coberturaDelGlosario();

function OpcionesGlosario({ excepto }: Readonly<{ excepto?: string }>) {
  return (
    <>
      {CATEGORIAS.map((cat) => (
        <optgroup key={cat} label={cat}>
          {GLOSARIO.filter((g) => g.categoria === cat && g.id !== excepto).map((g) => (
            <option key={g.id} value={g.id} disabled={!g.plantilla}>
              {g.ids.join("/")} · {g.nombre}
              {g.plantilla ? (g.aproximada ? " (aproximada)" : "") : " (sin soporte)"}
            </option>
          ))}
        </optgroup>
      ))}
    </>
  );
}

export function SelectorGlosario({ onUsar }: Readonly<{ onUsar: (b: Borrador) => void }>) {
  const [a, setA] = useState("");
  const [b, setB] = useState("");
  const [codigo, setCodigo] = useState("");
  const [nota, setNota] = useState<string[]>([]);
  const entradaA = a ? entradaGlosario(a) : undefined;
  const comb = a && b ? combinacionDe(a, b) : undefined;

  /** Escribir la P-xxxx de la planilla elige las dos habilidades. */
  const porCodigo = (texto: string) => {
    setCodigo(texto);
    const id = texto.trim().toUpperCase().replace(/^P-?(\d+)$/, (_, n: string) => `P-${n.padStart(4, "0")}`);
    const c = COMBINACIONES.find((x) => x.id === id);
    if (c) {
      setA(c.a.id);
      setB(c.b.id);
    }
  };

  const usar = () => {
    const r = borradorDesdeGlosario(a, b || undefined);
    if (!r) {
      setNota(["Esa habilidad o combinación todavía no tiene soporte en el motor."]);
      return;
    }
    onUsar(r.borrador);
    setNota([...(r.aviso ? [r.aviso] : []), ...(r.aproximada ?? [])]);
  };

  return (
    <details className="rounded-lg border border-dex-line p-3">
      <summary className="cursor-pointer text-xs uppercase tracking-[0.14em] text-dex-muted">
        Partir del glosario ({COBERTURA.conSoporte} de {COBERTURA.total} habilidades y {COBERTURA.combinaciones} de{" "}
        {COBERTURA.totalCombinaciones} combinaciones)
      </summary>
      <div className="mt-3 grid gap-3 sm:grid-cols-3">
        <Field label="Habilidad">
          <select className={inputClass} value={a} onChange={(ev) => setA(ev.target.value)}>
            <option value="">Elige una…</option>
            <OpcionesGlosario />
          </select>
        </Field>
        <Field label="Combinar con (opcional)">
          <select className={inputClass} value={b} onChange={(ev) => setB(ev.target.value)} disabled={!a}>
            <option value="">Sola</option>
            <OpcionesGlosario excepto={entradaA?.id} />
          </select>
        </Field>
        <Field label="O escribe la combinación">
          <input className={inputClass} value={codigo} onChange={(ev) => porCodigo(ev.target.value)} placeholder="P-0123" />
        </Field>
      </div>
      {entradaA && <p className="mt-2 text-xs text-dex-muted">{entradaA.descripcion}</p>}
      {comb && <p className="mt-1 text-xs text-dex-muted">Combinación {comb.id} de la planilla.</p>}
      <button type="button" className={`${ghostButton} mt-3`} disabled={!entradaA?.plantilla} onClick={usar}>
        Llenar el formulario
      </button>
      {nota.map((t) => (
        <p key={t} className="mt-2 text-xs text-dex-muted">
          {t}
        </p>
      ))}
    </details>
  );
}
