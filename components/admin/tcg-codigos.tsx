// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
"use client";
/**
 * Códigos que regalan sobres: se crean a nombre de un VTuber para que los dé en su directo. Lo importante es poder
 * copiarlo y ver cuánta gente lo lleva canjeado; las reglas están en `server/src/tcg-codigos.mjs`.
 */
import { useCallback, useEffect, useState } from "react";

import { api, ApiError, type CodigosTcgAdmin, type CodigoTcgAdmin } from "@/lib/api";
import { codigoLegible, HORAS_DE_CODIGO, MAX_PERSONAS_POR_CODIGO, MAX_SOBRES_POR_CODIGO, validarCodigo } from "@/shared/tcg-codigos.mjs";

import { BuscadorDeFicha } from "./tcg-asignaciones";
import { Field, ghostButton, inputClass, primaryButton } from "./ui";

type Notify = (tipo: "ok" | "error", texto: string) => void;
const REPASO_MS = 15_000;
const HORA_MS = 3_600_000;

const duracion = (horas: number) => (horas < 24 ? (horas === 1 ? "1 hora" : `${horas} horas`) : horas === 24 ? "1 día" : `${horas / 24} días`);
const cuando = new Intl.DateTimeFormat("es-CL", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });

/** Cuánto le queda, o por qué ya no vale. */
function estadoDe(c: CodigoTcgAdmin, ahora: number): { abierto: boolean; texto: string } {
  if (c.canjes >= c.personas) {
    return { abierto: false, texto: "Lo canjearon todos" };
  }
  const falta = c.vence - ahora;
  if (falta <= 0) {
    return { abierto: false, texto: `Cerró el ${cuando.format(c.vence)}` };
  }
  return { abierto: true, texto: falta < HORA_MS ? `Cierra en ${Math.ceil(falta / 60_000)} min` : `Cierra el ${cuando.format(c.vence)}` };
}

export function CodigosTcg({ token, notify }: Readonly<{ token: string; notify: Notify }>) {
  const [datos, setDatos] = useState<CodigosTcgAdmin | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [de, setDe] = useState<{ slug: string; nombre: string } | null>(null);
  const [b, setB] = useState({ sobres: 1, personas: 50, horas: 3 });
  const [ahora, setAhora] = useState(() => Date.now());

  const leer = useCallback(async () => {
    try {
      const r = await api.codigosTcg(token);
      setDatos((d) => ({ ...r, nuevo: d?.nuevo }));
      setError(null);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "No se pudieron leer los códigos.");
    }
    setAhora(Date.now());
  }, [token]);

  // Con el directo en marcha se mira cuántos lo canjearon: se repasa solo mientras la pestaña está a la vista.
  useEffect(() => {
    void leer();
    const reloj = setInterval(() => {
      if (document.visibilityState === "visible") {
        void leer();
      }
    }, REPASO_MS);
    return () => clearInterval(reloj);
  }, [leer]);

  const hacer = async (trabajo: Promise<CodigosTcgAdmin>, listo: string) => {
    setOcupado(true);
    try {
      setDatos(await trabajo);
      setAhora(Date.now());
      notify("ok", listo);
    } catch (e) {
      notify("error", e instanceof ApiError ? e.message : "No se pudo guardar.");
    } finally {
      setOcupado(false);
    }
  };
  const copiar = (texto: string, que: string) =>
    navigator.clipboard.writeText(texto).then(
      () => notify("ok", `${que} copiado.`),
      () => notify("error", "El navegador no dejó copiar. Selecciónalo a mano."),
    );

  const r = validarCodigo(b);
  const problema = "problema" in r ? r.problema : null;
  const nuevo = datos?.codigos.find((c) => c.codigo === datos.nuevo);
  return (
    <section aria-labelledby="tcg-codigos-titulo" className="rounded-2xl border border-dex-line bg-dex-panel/60 p-4">
      <h2 id="tcg-codigos-titulo" className="text-lg font-bold text-dex-ink">
        Códigos de regalo
      </h2>
      <p className="text-sm text-dex-muted">Un VTuber lo dice en su directo y quien lo escribe en el juego recibe sobres. Solo sirve a quien tiene ficha inscrita, una vez.</p>

      <div className="mt-4">
        {de ? (
          <p className="flex items-center gap-3 text-sm text-dex-muted">
            <span>
              Regala <strong className="text-dex-ink">{de.nombre}</strong>
            </span>
            <button type="button" className={ghostButton} onClick={() => setDe(null)}>
              Cambiar
            </button>
          </p>
        ) : (
          <BuscadorDeFicha token={token} soloFichas etiqueta="Quién regala (vacío = VTuberDex)" onElegir={({ slug, nombre }) => setDe({ slug, nombre })} />
        )}
      </div>
      <form
        className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (!problema) {
            void hacer(api.crearCodigoTcg(token, { ...b, ...(de ? { slug: de.slug } : {}) }), "Código creado.");
          }
        }}
      >
        <Field label="Sobres por persona">
          <select className={inputClass} value={b.sobres} onChange={(e) => setB({ ...b, sobres: Number(e.target.value) })}>
            {Array.from({ length: MAX_SOBRES_POR_CODIGO }, (_, i) => (
              <option key={i} value={i + 1}>
                {i + 1}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Para cuántas personas">
          <input className={inputClass} type="number" min={1} max={MAX_PERSONAS_POR_CODIGO} value={b.personas || ""} onChange={(e) => setB({ ...b, personas: Number(e.target.value) })} />
        </Field>
        <Field label="Cuánto dura">
          <select className={inputClass} value={b.horas} onChange={(e) => setB({ ...b, horas: Number(e.target.value) })}>
            {HORAS_DE_CODIGO.map((h) => (
              <option key={h} value={h}>
                {duracion(h)}
              </option>
            ))}
          </select>
        </Field>
        <button type="submit" className={`${primaryButton} self-end`} disabled={ocupado || Boolean(problema)}>
          Crear código
        </button>
        {problema ? (
          <p role="status" className="col-span-full text-sm text-amber-200">
            {problema}
          </p>
        ) : null}
      </form>

      {nuevo ? (
        <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-3 rounded-xl border border-dex-accent bg-dex-void/50 p-4">
          <strong className="select-all break-all font-mono text-2xl tracking-wide sm:text-3xl text-dex-ink">{codigoLegible(nuevo.codigo)}</strong>
          <span className="flex gap-2">
            <button type="button" className={ghostButton} onClick={() => void copiar(codigoLegible(nuevo.codigo), "Código")}>
              Copiar código
            </button>
            <button type="button" className={ghostButton} onClick={() => void copiar(`${window.location.origin}/game/sobres?codigo=${codigoLegible(nuevo.codigo)}`, "Enlace")}>
              Copiar enlace
            </button>
          </span>
        </div>
      ) : null}

      {error ? (
        <p role="alert" className="mt-3 text-sm text-red-300">
          {error}
        </p>
      ) : !datos ? (
        <p className="mt-3 text-sm text-dex-muted">Cargando…</p>
      ) : datos.codigos.length ? (
        <ul className="mt-4 divide-y divide-dex-line border-t border-dex-line">
          {datos.codigos.map((c) => {
            const { abierto, texto } = estadoDe(c, ahora);
            return (
              <li key={c.codigo} className="flex flex-wrap items-center gap-x-5 gap-y-2 py-3 text-sm" data-abierto={abierto}>
                <span className="min-w-0 flex-1 basis-56">
                  <strong className={`break-all font-mono text-base ${abierto ? "text-dex-ink" : "text-dex-muted"}`}>{codigoLegible(c.codigo)}</strong>
                  <br />
                  <span className="text-dex-muted">
                    {c.nombre}, {c.sobres === 1 ? "1 sobre" : `${c.sobres} sobres`}
                  </span>
                </span>
                <span className="basis-40 text-dex-muted">
                  <span className="text-dex-ink">
                    {c.canjes} de {c.personas}
                  </span>{" "}
                  canjes
                  <span className="mt-1 block h-1.5 overflow-hidden rounded-full bg-dex-line/50">
                    <span className="block h-full rounded-full bg-dex-accent" style={{ width: `${(100 * c.canjes) / c.personas}%` }} />
                  </span>
                </span>
                <span className="basis-40 text-dex-muted">{texto}</span>
                <span className="flex gap-2">
                  <button type="button" className={ghostButton} aria-label={`Copiar ${codigoLegible(c.codigo)}`} onClick={() => void copiar(codigoLegible(c.codigo), "Código")}>
                    Copiar
                  </button>
                  {abierto ? (
                    <button type="button" className={ghostButton} aria-label={`Cerrar ${codigoLegible(c.codigo)}`} disabled={ocupado} onClick={() => void hacer(api.cerrarCodigoTcg(token, c.codigo), "Código cerrado.")}>
                      Cerrar
                    </button>
                  ) : null}
                </span>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="mt-4 rounded-xl border border-dashed border-dex-line p-5 text-center text-sm text-dex-muted">Todavía no hay códigos. Crea uno y dáselo al VTuber antes de su directo.</p>
      )}
    </section>
  );
}
