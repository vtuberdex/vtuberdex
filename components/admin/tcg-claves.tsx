// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
"use client";
/**
 * Selector de palabras clave (hasta 3, con su número donde lo piden: Raid 2). Lo usan la asignación a
 * cartas y el editor de Armas creadas; las válidas salen de `CLAVES_ASIGNABLES`.
 */
import { CLAVES_ASIGNABLES } from "@/shared/tcg-habilidades.mjs";

export type Clave = { id: string; n?: number };

export function SelectorClaves({ claves, onCambio }: Readonly<{ claves: Clave[]; onCambio: (c: Clave[]) => void }>) {
  const alternar = (id: string, numero: boolean) =>
    onCambio(claves.some((c) => c.id === id) ? claves.filter((c) => c.id !== id) : [...claves, numero ? { id, n: 2 } : { id }]);
  return (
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
                onChange={() => alternar(info.id, info.numero)}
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
                // 0 (campo borrado) se muestra vacío para poder escribir otro número.
                value={marcada.n === undefined ? 1 : marcada.n || ""}
                onChange={(ev) => onCambio(claves.map((c) => (c.id === info.id ? { ...c, n: Number(ev.target.value) } : c)))}
              />
            )}
          </div>
        );
      })}
    </div>
  );
}
