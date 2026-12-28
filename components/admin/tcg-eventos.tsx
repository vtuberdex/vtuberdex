// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
"use client";
/**
 * Eventos de la semana y misiones diarias del TCG. Se elige qué hay que hacer y cuánto; el texto que lee el jugador sale
 * de ahí (`shared/tcg-metas.mjs`), así que no puede prometer algo distinto de lo que se cuenta.
 *
 * Lo que ya empezó no se edita: el evento de esta semana está cerrado y las misiones nuevas valen desde mañana.
 */
import { useEffect, useState } from "react";

import { api, ApiError, type EventoTcgAdmin, type MetasTcgAdmin } from "@/lib/api";
import { DIARIAS, eventoDe, type EventoSemanal, type Meta } from "@/lib/tcg/misiones";
import { lunesDe, sumarDias } from "@/shared/tcg-dias.mjs";
import { MAX_NOMBRE_DE_EVENTO, MAX_SOBRES_POR_EVENTO, maximoDeMeta, METRICAS, MISIONES_POR_DIA, partidasDeMeta, textoDeMeta, validarEvento, validarMisiones, type MetricaDeMeta } from "@/shared/tcg-metas.mjs";

import { Field, ghostButton, inputClass, primaryButton } from "./ui";

type Notify = (tipo: "ok" | "error", texto: string) => void;
export const SEMANAS_A_LA_VISTA = 8;

const corto = new Intl.DateTimeFormat("es-CL", { day: "numeric", month: "short", timeZone: "UTC" });
export const fecha = (dia: string) => corto.format(Date.parse(`${dia}T00:00:00Z`));
const sobres = (n: number) => (n === 1 ? "1 sobre" : `${n} sobres`);
const partidas = (m: Meta) => {
  const n = partidasDeMeta(m.metrica, m.meta);
  return n === 1 ? "Una partida, más o menos" : `Unas ${n} partidas`;
};

function FormularioDeEvento({ evento, propio, ocupado, onGuardar, onQuitar, onCerrar }: Readonly<{ evento: EventoSemanal; propio: boolean; ocupado: boolean; onGuardar: (e: EventoSemanal) => void; onQuitar: () => void; onCerrar: () => void }>) {
  const [b, setB] = useState<EventoSemanal>(evento);
  const r = validarEvento(b);
  const problema = "problema" in r ? r.problema : null;
  return (
    <form
      className="mt-3 grid gap-3 rounded-xl border border-dex-line bg-dex-void/40 p-3 sm:grid-cols-[2fr_1.4fr_0.8fr_0.8fr]"
      onSubmit={(e) => {
        e.preventDefault();
        if (!problema) {
          onGuardar(b);
        }
      }}
    >
      <Field label="Nombre">
        <input className={inputClass} value={b.nombre} maxLength={MAX_NOMBRE_DE_EVENTO} onChange={(e) => setB({ ...b, nombre: e.target.value })} />
      </Field>
      <Field label="Qué hay que hacer">
        <select className={inputClass} value={b.metrica} onChange={(e) => setB({ ...b, metrica: e.target.value as MetricaDeMeta })}>
          {METRICAS.map((m) => (
            <option key={m.id} value={m.id}>
              {m.etiqueta}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Cuánto">
        <input className={inputClass} type="number" min={1} max={maximoDeMeta(b.metrica, "semana")} value={b.meta || ""} onChange={(e) => setB({ ...b, meta: Number(e.target.value) })} />
      </Field>
      <Field label="Sobres">
        <select className={inputClass} value={b.sobres} onChange={(e) => setB({ ...b, sobres: Number(e.target.value) })}>
          {Array.from({ length: MAX_SOBRES_POR_EVENTO }, (_, i) => (
            <option key={i} value={i + 1}>
              {i + 1}
            </option>
          ))}
        </select>
      </Field>
      <p className={`text-sm sm:col-span-4 ${problema ? "text-amber-200" : "text-dex-ink"}`} role="status">
        {problema ?? `${textoDeMeta(b.metrica, b.meta)}. ${partidas(b)}.`}
      </p>
      <div className="flex flex-wrap gap-2 sm:col-span-4">
        <button type="submit" className={primaryButton} disabled={ocupado || Boolean(problema)}>
          Guardar evento
        </button>
        {propio ? (
          <button type="button" className={ghostButton} disabled={ocupado} onClick={onQuitar}>
            Volver al de siempre
          </button>
        ) : null}
        <button type="button" className={ghostButton} onClick={onCerrar}>
          Cancelar
        </button>
      </div>
    </form>
  );
}

function Semanas({ datos, ocupado, onGuardar, onQuitar }: Readonly<{ datos: MetasTcgAdmin; ocupado: boolean; onGuardar: (semana: string, e: EventoSemanal) => Promise<boolean>; onQuitar: (semana: string) => Promise<boolean> }>) {
  const [abierta, setAbierta] = useState<string | null>(null);
  const esta = lunesDe(datos.hoy);
  const propios = new Map(datos.eventos.map((e): [string, EventoTcgAdmin] => [e.semana, e]));
  const cerrarSi = (bien: boolean) => {
    if (bien) {
      setAbierta(null);
    }
  };
  return (
    <ul className="mt-3 divide-y divide-dex-line">
      {Array.from({ length: SEMANAS_A_LA_VISTA }, (_, i) => sumarDias(esta, i * 7)).map((semana) => {
        const propio = propios.get(semana);
        const evento = propio ?? eventoDe(semana);
        return (
          <li key={semana} className="py-3" data-semana={semana}>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
              <span className="w-36 shrink-0 text-sm text-dex-muted">{semana === esta ? "Esta semana" : `${fecha(semana)} al ${fecha(sumarDias(semana, 6))}`}</span>
              <span className="min-w-0 flex-1 basis-60 text-sm text-dex-muted">
                <strong className="text-dex-ink">{evento.nombre}</strong>
                <br />
                {textoDeMeta(evento.metrica, evento.meta)}, {sobres(evento.sobres)}
              </span>
              {semana === esta ? (
                <span className="text-xs text-dex-muted">En curso</span>
              ) : (
                <button type="button" className={ghostButton} aria-expanded={abierta === semana} aria-label={`Cambiar la semana del ${fecha(semana)}`} onClick={() => setAbierta(abierta === semana ? null : semana)}>
                  Cambiar
                </button>
              )}
            </div>
            {abierta === semana ? (
              <FormularioDeEvento
                evento={{ nombre: evento.nombre, metrica: evento.metrica, meta: evento.meta, sobres: evento.sobres }}
                propio={Boolean(propio)}
                ocupado={ocupado}
                onGuardar={(e) => void onGuardar(semana, e).then(cerrarSi)}
                onQuitar={() => void onQuitar(semana).then(cerrarSi)}
                onCerrar={() => setAbierta(null)}
              />
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}

type FilaDeMision = { metrica: MetricaDeMeta; meta: number; sale: boolean };
const filasDe = (lista: readonly Meta[]): FilaDeMision[] =>
  METRICAS.map(({ id }) => {
    const puesta = lista.find((m) => m.metrica === id);
    return { metrica: id, meta: puesta?.meta ?? DIARIAS.find((m) => m.metrica === id)?.meta ?? 1, sale: Boolean(puesta) };
  });

function Misiones({ datos, ocupado, onGuardar }: Readonly<{ datos: MetasTcgAdmin; ocupado: boolean; onGuardar: (lista: Meta[]) => void }>) {
  const guardadas = filasDe(datos.misiones ?? DIARIAS);
  const [filas, setFilas] = useState(guardadas);
  const lista = (de: FilaDeMision[]) => de.filter((f) => f.sale).map(({ metrica, meta }) => ({ metrica, meta }));
  const cambiar = (metrica: MetricaDeMeta, cambio: Partial<FilaDeMision>) => setFilas(filas.map((f) => (f.metrica === metrica ? { ...f, ...cambio } : f)));
  const r = validarMisiones(lista(filas));
  const problema = "problema" in r ? r.problema : null;
  const igual = JSON.stringify(lista(filas)) === JSON.stringify(lista(guardadas));
  const deFabrica = JSON.stringify(lista(filas)) === JSON.stringify(lista(filasDe(DIARIAS)));
  return (
    <>
      <ul className="mt-3 grid gap-x-8 md:grid-cols-2">
        {filas.map((f) => {
          const etiqueta = METRICAS.find((m) => m.id === f.metrica)?.etiqueta ?? f.metrica;
          return (
            <li key={f.metrica} className="flex items-center gap-3 border-t border-dex-line py-2 text-sm">
              <label className="flex min-w-0 flex-1 items-center gap-2 text-dex-ink">
                <input type="checkbox" className="h-4 w-4 accent-dex-accent" checked={f.sale} onChange={(e) => cambiar(f.metrica, { sale: e.target.checked })} />
                <span>
                  {etiqueta}
                  {f.sale && f.meta > 0 ? <small className="block text-xs text-dex-muted">{partidas(f)}</small> : null}
                </span>
              </label>
              <input
                className={`${inputClass} mt-0 max-w-24`}
                type="number"
                min={1}
                max={maximoDeMeta(f.metrica, "dia")}
                disabled={!f.sale}
                value={f.meta || ""}
                aria-label={`Meta de ${etiqueta.toLowerCase()}`}
                onChange={(e) => cambiar(f.metrica, { meta: Number(e.target.value) })}
              />
            </li>
          );
        })}
      </ul>
      {problema ? (
        <p role="status" className="mt-2 text-sm text-amber-200">
          {problema}
        </p>
      ) : null}
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" className={primaryButton} disabled={ocupado || igual || Boolean(problema)} onClick={() => onGuardar(lista(filas))}>
          Guardar misiones
        </button>
        <button type="button" className={ghostButton} disabled={deFabrica} onClick={() => setFilas(filasDe(DIARIAS))}>
          Poner las de siempre
        </button>
      </div>
    </>
  );
}

export function EventosTcg({ token, notify }: Readonly<{ token: string; notify: Notify }>) {
  const [datos, setDatos] = useState<MetasTcgAdmin | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  useEffect(() => {
    let vivo = true;
    api
      .metasTcg(token)
      .then((r) => vivo && setDatos(r))
      .catch((e: unknown) => vivo && setError(e instanceof ApiError ? e.message : "No se pudieron leer los eventos."));
    return () => {
      vivo = false;
    };
  }, [token]);

  const hacer = async (trabajo: Promise<MetasTcgAdmin>, listo: string) => {
    setOcupado(true);
    try {
      setDatos(await trabajo);
      notify("ok", listo);
      return true;
    } catch (e) {
      notify("error", e instanceof ApiError ? e.message : "No se pudo guardar.");
      return false;
    } finally {
      setOcupado(false);
    }
  };

  return (
    <section aria-labelledby="tcg-eventos-titulo" className="rounded-2xl border border-dex-line bg-dex-panel/60 p-4">
      <h2 id="tcg-eventos-titulo" className="text-lg font-bold text-dex-ink">
        Eventos y misiones
      </h2>
      {error ? (
        <p role="alert" className="mt-3 text-sm text-red-300">
          {error}
        </p>
      ) : !datos ? (
        <p className="mt-3 text-sm text-dex-muted">Cargando…</p>
      ) : (
        <>
          <h3 className="mt-4 font-bold text-dex-ink">Evento de cada semana</h3>
          <p className="text-sm text-dex-muted">De lunes a domingo. Se puede cambiar hasta el domingo anterior.</p>
          <Semanas
            datos={datos}
            ocupado={ocupado}
            onGuardar={(semana, e) => hacer(api.guardarEventoTcg(token, semana, e), "Evento guardado.")}
            onQuitar={(semana) => hacer(api.quitarEventoTcg(token, semana), "Esa semana vuelve al evento de siempre.")}
          />
          <h3 className="mt-6 font-bold text-dex-ink">Misiones diarias</h3>
          <p className="text-sm text-dex-muted">
            Cada día salen {MISIONES_POR_DIA} de las marcadas, las mismas para todos; completarlas da un sobre. Lo que cambies empieza mañana.
          </p>
          <Misiones key={JSON.stringify(datos.misiones)} datos={datos} ocupado={ocupado} onGuardar={(misiones) => void hacer(api.guardarMisionesTcg(token, misiones), "Misiones guardadas. Empiezan mañana.")} />
        </>
      )}
    </section>
  );
}
