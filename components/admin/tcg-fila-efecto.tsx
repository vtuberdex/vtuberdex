// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
"use client";
/**
 * Una fila del editor de efectos (tipo, número, a quién y los menús del catálogo ampliado). La usan el
 * editor de habilidades y el de cartas creadas (efectos al equipar un Arma, al jugar un Escenario o un
 * Canje): el mismo formato que valida `shared/tcg-habilidades.mjs` en el servidor.
 */
import {
  ALCANCES,
  ALCANCES_CON_FUENTE,
  ALCANCES_DE_REDIRECCION,
  claveDeCampo,
  ALCANCES_ELEGIDOS,
  EFECTOS_CON_FUENTE,
  OPCIONES_DE_CAMPO,
  TIPOS_DE_EFECTO,
} from "@/shared/tcg-habilidades.mjs";
import type { FactionRow } from "@/lib/types";

import { efectoDeTipo, etiquetaDelNumero, type EfectoBorrador } from "./tcg-formulario";
import { ghostButton, inputClass } from "./ui";

/** Efectos continuos: no pueden preguntar a quién (no hay momento en que el jugador elija). */
const CONTINUO = new Set(["aura_ataque", "aura_defensa", "aura_salud", "inmunidad"]);

/** Efectos agrupados para el menú: los de siempre primero y luego el catálogo ampliado por familia. */
const GRUPOS_DE_EFECTO: [string, (typeof TIPOS_DE_EFECTO)[number][]][] = agrupar(TIPOS_DE_EFECTO);

function agrupar(tipos: readonly (typeof TIPOS_DE_EFECTO)[number][]): [string, (typeof TIPOS_DE_EFECTO)[number][]][] {
  const grupos = new Map<string, (typeof TIPOS_DE_EFECTO)[number][]>();
  for (const t of tipos) {
    const g = "grupo" in t && t.grupo ? t.grupo : "Básicos";
    grupos.set(g, [...(grupos.get(g) ?? []), t]);
  }
  return [...grupos];
}

/** Sin los efectos continuos (aura, inmunidad): los de un Arma se resuelven una vez, al equiparla. */
const GRUPOS_SIN_CONTINUOS = agrupar(TIPOS_DE_EFECTO.filter((t) => !CONTINUO.has(t.id)));

/**
 * Canjes y Escenarios: sin continuos y sin los efectos que necesitan un VTuber que los cause
 * (`EFECTOS_CON_FUENTE`): se resuelven sin fuente y no harían nada.
 */
const GRUPOS_SIN_FUENTE = agrupar(
  TIPOS_DE_EFECTO.filter((t) => !CONTINUO.has(t.id) && !EFECTOS_CON_FUENTE.has(t.id)),
);

export function FilaEfecto({
  indice,
  efecto,
  factions,
  onCambio,
  onQuitar,
  sinContinuos = false,
  sinFuente = false,
}: Readonly<{
  indice: number;
  efecto: EfectoBorrador;
  factions: FactionRow[];
  onCambio: (e: EfectoBorrador) => void;
  onQuitar?: () => void;
  /** Ocultar aura e inmunidad del menú (Armas: sus efectos no son continuos). */
  sinContinuos?: boolean;
  /**
   * Canje o Escenario: además, sin «Este VTuber», «Tus otros VTubers de la facción» ni los efectos que
   * necesitan un VTuber (`motivoEfectoSinFuente`). Un efecto que nace con «Este VTuber» pasa a «a tu
   * elección».
   */
  sinFuente?: boolean;
}>) {
  const campos = TIPOS_DE_EFECTO.find((t) => t.id === efecto.tipo)?.campos ?? [];
  const grupos = sinFuente ? GRUPOS_SIN_FUENTE : sinContinuos ? GRUPOS_SIN_CONTINUOS : GRUPOS_DE_EFECTO;
  const cambiarTipo = (tipo: string) => {
    const nuevo = efectoDeTipo(tipo, efecto);
    onCambio(sinFuente && nuevo.alcance && ALCANCES_CON_FUENTE.has(nuevo.alcance) ? { ...nuevo, alcance: "propio_elegido" } : nuevo);
  };
  return (
    <div className="flex flex-wrap items-end gap-2 rounded-lg border border-dex-line p-2">
      <label className="min-w-[12rem] flex-1 text-[11px] text-dex-muted">
        Efecto {indice + 1}
        <select
          className={inputClass}
          value={efecto.tipo}
          onChange={(ev) => cambiarTipo(ev.target.value)}
        >
          {grupos.map(([grupo, tipos]) => (
            <optgroup key={grupo} label={grupo}>
              {tipos.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.etiqueta}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
      </label>
      {(campos.includes("n") || campos.includes("maxAtaque")) && (
        <label className="w-20 text-[11px] text-dex-muted">
          {etiquetaDelNumero(efecto.tipo)}
          <input
            type="number"
            min={1}
            max={9}
            className={inputClass}
            // Un 0 se muestra vacío: así se puede borrar el número y escribir otro (antes el
            // campo volvía a «0» al borrarlo y parecía que no dejaba escribir).
            value={(campos.includes("maxAtaque") ? efecto.maxAtaque : efecto.n) || ""}
            onChange={(ev) => {
              const v = Number(ev.target.value);
              onCambio(campos.includes("maxAtaque") ? { ...efecto, maxAtaque: v } : { ...efecto, n: v });
            }}
          />
        </label>
      )}
      {campos.includes("alcance") && (
        <label className="min-w-[12rem] flex-1 text-[11px] text-dex-muted">
          A quién
          <select
            className={inputClass}
            value={efecto.alcance}
            onChange={(ev) => onCambio({ ...efecto, alcance: ev.target.value })}
          >
            {ALCANCES.filter(
              (a) =>
                (!CONTINUO.has(efecto.tipo) || !ALCANCES_ELEGIDOS.includes(a.id)) &&
                (!sinFuente || !ALCANCES_CON_FUENTE.has(a.id)) &&
                // «El VTuber que lo ataca» solo existe en una habilidad de combate.
                (a.id !== "atacante" || (!sinFuente && !sinContinuos && !CONTINUO.has(efecto.tipo))) &&
                // Un ataque se desvía a un VTuber de a uno (tuyo o del lado del atacante).
                ((efecto.tipo !== "redirigir_ataque" && efecto.tipo !== "redirigir_efecto") || ALCANCES_DE_REDIRECCION.includes(a.id)),
            ).map((a) => (
              <option key={a.id} value={a.id}>
                {a.etiqueta}
              </option>
            ))}
          </select>
        </label>
      )}
      {campos
        .filter((c): c is keyof typeof OPCIONES_DE_CAMPO => c in OPCIONES_DE_CAMPO)
        .map((campo) => {
          const info = OPCIONES_DE_CAMPO[campo];
          const clave = claveDeCampo(campo);
          return (
            <label key={campo} className="min-w-[10rem] flex-1 text-[11px] text-dex-muted">
              {info.etiqueta}
              <select
                className={inputClass}
                value={String((efecto as Record<string, unknown>)[clave] ?? "")}
                onChange={(ev) => onCambio({ ...efecto, [clave]: ev.target.value })}
              >
                {info.opciones.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.etiqueta}
                  </option>
                ))}
              </select>
            </label>
          );
        })}
      {campos.includes("faccion") && (
        <label className="min-w-[12rem] flex-1 text-[11px] text-dex-muted">
          {efecto.tipo === "inmunidad"
            ? "Facción (si es inmune a una facción)"
            : efecto.tipo === "bono_faccion"
              ? "Facción que recibe el bono"
              : CONTINUO.has(efecto.tipo)
                ? "Solo a la facción (opcional)"
                : "De la facción (opcional)"}
          <select
            className={inputClass}
            value={efecto.faccion ?? ""}
            onChange={(ev) => onCambio({ ...efecto, faccion: ev.target.value || undefined })}
          >
            <option value="">{efecto.tipo === "bono_faccion" ? "Elige una facción" : "Cualquiera"}</option>
            {factions.map((f) => (
              <option key={f.slug} value={f.slug}>
                {f.label}
              </option>
            ))}
          </select>
        </label>
      )}
      {onQuitar && (
        <button type="button" className={ghostButton} onClick={onQuitar} aria-label={`Quitar efecto ${indice + 1}`}>
          Quitar
        </button>
      )}
    </div>
  );
}
