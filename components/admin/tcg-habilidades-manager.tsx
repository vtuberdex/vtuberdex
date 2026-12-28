// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
"use client";
/**
 * Pestaña «Habilidades TCG» del mantenedor: crear, editar y eliminar habilidades del juego de cartas y
 * asignarlas (con palabras clave) a la carta de un VTuber.
 *
 * Los EFECTOS se arman con menús (activador, requisito, efectos con número y alcance) porque el motor
 * los ejecuta tal cual. Lo que se LEE en la carta sale de ellos y se ve mientras se escribe, y desde
 * 2026-12-16 se puede redactar a mano («Texto de la carta»): Ritcher Code no podía escribir nada. Las piezas válidas salen de `shared/tcg-habilidades.mjs`, que también valida en el servidor.
 */
import { useCallback, useEffect, useMemo, useState } from "react";

import { ACTIVADORES, EFECTOS_DE_COSTE, GRUPOS_DE_ACTIVADOR, MAX_EFECTOS, MAX_TEXTO_PROPIO } from "@/shared/tcg-habilidades.mjs";
import { ApiError, api, type ArmaTcgAdmin, type AsignacionTcgAdmin, type HabilidadTcgAdmin } from "@/lib/api";
import type { HabilidadDeGlosario } from "@/lib/tcg/glosario";
import type { FactionRow } from "@/lib/types";

import { ArmasTcg } from "./tcg-armas";
import { AsignacionesTcg } from "./tcg-asignaciones";
import { BalanceTcg } from "./tcg-balance";
import { FilaEfecto } from "./tcg-fila-efecto";
import { SelectorGlosario } from "./tcg-glosario";
import {
  BORRADOR_VACIO,
  borradorDe,
  efectoDeTipo,
  habilidadesBaseQueFaltan,
  usosPorHabilidad,
  vistaPrevia,
  type Borrador,
  type EfectoBorrador,
} from "./tcg-formulario";
import { Field, ghostButton, inputClass, primaryButton } from "./ui";

type Notify = (tipo: "ok" | "error", texto: string) => void;

const motivo = (e: unknown, porDefecto: string) => (e instanceof ApiError ? e.message : porDefecto);

export function TcgHabilidadesManager({
  token,
  factions,
  notify,
}: Readonly<{ token: string; factions: FactionRow[]; notify: Notify }>) {
  const [habilidades, setHabilidades] = useState<HabilidadTcgAdmin[] | null>(null);
  const [asignaciones, setAsignaciones] = useState<AsignacionTcgAdmin[]>([]);
  const [armas, setArmas] = useState<ArmaTcgAdmin[]>([]);
  const [error, setError] = useState<string | null>(null);
  /** `null` = sin formulario abierto; `"nueva"` o el id que se edita. */
  const [editando, setEditando] = useState<number | "nueva" | null>(null);
  const [borrador, setBorrador] = useState<Borrador>(BORRADOR_VACIO);
  const [confirmarBorrar, setConfirmarBorrar] = useState<number | null>(null);
  const [ocupado, setOcupado] = useState(false);

  const cargar = useCallback(async () => {
    try {
      const datos = await api.tcg(token);
      setHabilidades(datos.habilidades);
      setAsignaciones(datos.asignaciones);
      setArmas(datos.armas ?? []);
      setError(null);
    } catch (e) {
      setError(motivo(e, "No se pudieron leer las habilidades."));
    }
  }, [token]);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  const usos = useMemo(() => usosPorHabilidad(asignaciones), [asignaciones]);
  const faltanDelGlosario = useMemo(() => habilidadesBaseQueFaltan(habilidades ?? []), [habilidades]);

  const abrir = (h: HabilidadTcgAdmin | null) => {
    setEditando(h ? h.id : "nueva");
    setBorrador(h ? borradorDe(h) : BORRADOR_VACIO);
    setConfirmarBorrar(null);
  };

  const guardar = async () => {
    setOcupado(true);
    try {
      const id = editando === "nueva" ? undefined : (editando ?? undefined);
      const h = await api.guardarHabilidadTcg(token, borrador, id);
      notify("ok", id ? `«${h.nombre}» actualizada.` : `«${h.nombre}» creada.`);
      setEditando(null);
      await cargar();
    } catch (e) {
      notify("error", motivo(e, "No se pudo guardar la habilidad."));
    } finally {
      setOcupado(false);
    }
  };

  /**
   * Guarda en el catálogo habilidades del glosario tal cual (una, las dos de una combinación o todas
   * las base que faltan), una tras otra. Si una falla, avisa y deja las ya creadas.
   */
  const crearDelGlosario = async (lista: HabilidadDeGlosario[]) => {
    setOcupado(true);
    let creadas = 0;
    try {
      for (const h of lista) {
        await api.guardarHabilidadTcg(token, { ...h, textoPropio: "" } as unknown as Borrador);
        creadas += 1;
      }
      notify("ok", creadas === 1 ? `«${lista[0].nombre}» creada.` : `${creadas} habilidades creadas.`);
    } catch (e) {
      notify("error", `${creadas ? `Se crearon ${creadas}; ` : ""}${motivo(e, "no se pudo crear la habilidad.")}`);
    } finally {
      setOcupado(false);
      await cargar();
    }
  };

  const borrar = async (h: HabilidadTcgAdmin) => {
    setOcupado(true);
    try {
      const r = await api.eliminarHabilidadTcg(token, h.id);
      const n = r.cartasAfectadas.length;
      notify("ok", n ? `«${h.nombre}» eliminada y quitada de ${n} carta${n === 1 ? "" : "s"}.` : `«${h.nombre}» eliminada.`);
      setConfirmarBorrar(null);
      if (editando === h.id) {
        setEditando(null);
      }
      await cargar();
    } catch (e) {
      notify("error", motivo(e, "No se pudo eliminar."));
    } finally {
      setOcupado(false);
    }
  };

  if (error) {
    return (
      <div className="rounded-xl border border-red-500/40 p-4 text-sm text-red-300">
        {error}{" "}
        <button type="button" className={ghostButton} onClick={() => void cargar()}>
          Reintentar
        </button>
      </div>
    );
  }
  if (!habilidades) {
    return <p className="text-sm opacity-70">Cargando…</p>;
  }

  return (
    <div className="space-y-10">
    <BalanceTcg token={token} />
    <div className="grid gap-8 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <section aria-labelledby="tcg-habilidades-titulo">
        <div className="mb-3 flex items-center justify-between gap-3">
          <h2 id="tcg-habilidades-titulo" className="text-lg font-bold text-dex-ink">
            Habilidades del juego de cartas
          </h2>
          <button type="button" className={primaryButton} onClick={() => abrir(null)}>
            + Nueva habilidad
          </button>
        </div>
        <p className="mb-4 text-xs text-dex-muted">
          Se arman con menús porque el motor las ejecuta. Sin asignar a ninguna carta no cambian nada: las cartas sin
          asignación siguen con su habilidad generada.
        </p>
        <div className="mb-4 space-y-2">
          <SelectorGlosario
            onUsar={(b) => {
              setEditando("nueva");
              setBorrador(b);
            }}
            onCrear={crearDelGlosario}
            ocupado={ocupado}
          />
          {faltanDelGlosario.length > 0 && (
            <button type="button" className={ghostButton} disabled={ocupado} onClick={() => void crearDelGlosario(faltanDelGlosario)}>
              Crear las {faltanDelGlosario.length} habilidades base del glosario que faltan
            </button>
          )}
        </div>

        {editando !== null && (
          <EditorHabilidad
            borrador={borrador}
            onCambio={setBorrador}
            factions={factions}
            nueva={editando === "nueva"}
            ocupado={ocupado}
            onGuardar={() => void guardar()}
            onCancelar={() => setEditando(null)}
          />
        )}

        {habilidades.length === 0 ? (
          <p className="rounded-xl border border-dashed border-dex-line p-6 text-center text-sm text-dex-muted">
            Aún no hay habilidades. Crea la primera con «+ Nueva habilidad».
          </p>
        ) : (
          <ul className="divide-y divide-dex-line rounded-xl border border-dex-line">
            {habilidades.map((h) => (
              <li key={h.id} className="p-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-semibold text-dex-ink">{h.nombre}</p>
                    <p className="text-xs text-dex-ink/80">
                      {vistaPrevia(borradorDe(h))}
                    </p>
                    <p className="mt-1 text-[11px] text-dex-muted">
                      {usos.get(h.id) ? `En ${usos.get(h.id)} carta${usos.get(h.id) === 1 ? "" : "s"}` : "Sin asignar"}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <button type="button" className={ghostButton} onClick={() => abrir(h)}>
                      Editar
                    </button>
                    <button
                      type="button"
                      className={ghostButton}
                      onClick={() => setConfirmarBorrar(h.id)}
                      aria-label={`Eliminar ${h.nombre}`}
                    >
                      Eliminar
                    </button>
                  </div>
                </div>
                {confirmarBorrar === h.id && (
                  <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
                    <span className="text-dex-ink/85">
                      ¿Eliminar «{h.nombre}»?
                      {usos.get(h.id) ? ` Se quitará de ${usos.get(h.id)} carta${usos.get(h.id) === 1 ? "" : "s"}.` : ""}
                    </span>
                    <button
                      type="button"
                      disabled={ocupado}
                      onClick={() => void borrar(h)}
                      className="rounded-lg border border-red-500/60 px-3 py-1 text-red-300 hover:bg-red-500/10"
                    >
                      Sí, eliminar
                    </button>
                    <button type="button" className={ghostButton} onClick={() => setConfirmarBorrar(null)}>
                      Cancelar
                    </button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <AsignacionesTcg
        token={token}
        habilidades={habilidades}
        asignaciones={asignaciones}
        notify={notify}
        onCambio={cargar}
      />
    </div>

    <ArmasTcg
      token={token}
      armas={armas}
      habilidades={habilidades}
      asignaciones={asignaciones}
      factions={factions}
      notify={notify}
      onCambio={cargar}
    />
    </div>
  );
}

function EditorHabilidad({
  borrador,
  onCambio,
  factions,
  nueva,
  ocupado,
  onGuardar,
  onCancelar,
}: Readonly<{
  borrador: Borrador;
  onCambio: (b: Borrador) => void;
  factions: FactionRow[];
  nueva: boolean;
  ocupado: boolean;
  onGuardar: () => void;
  onCancelar: () => void;
}>) {
  const req = borrador.requisito;
  const cambiarEfecto = (i: number, e: EfectoBorrador) =>
    onCambio({ ...borrador, efectos: borrador.efectos.map((x, j) => (j === i ? e : x)) });
  const texto = vistaPrevia(borrador);
  const generado = vistaPrevia({ ...borrador, textoPropio: "" });
  const sugerencia = generado ? generado.slice(generado.indexOf(": ") + 2) : "";

  return (
    <form
      className="mb-5 space-y-4 rounded-xl border border-dex-accent/50 bg-dex-void/40 p-4"
      onSubmit={(ev) => {
        ev.preventDefault();
        onGuardar();
      }}
    >
      <h3 className="text-sm font-bold text-dex-ink">{nueva ? "Nueva habilidad" : "Editar habilidad"}</h3>
      {/* Llena nombre, activador y efectos desde la planilla; el texto propio se conserva. */}
      <SelectorGlosario onUsar={(b) => onCambio({ ...b, requisito: borrador.requisito, textoPropio: borrador.textoPropio })} />
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Nombre">
          <input
            className={inputClass}
            value={borrador.nombre}
            maxLength={40}
            onChange={(ev) => onCambio({ ...borrador, nombre: ev.target.value })}
            placeholder="Colab improvisada"
          />
        </Field>
        <Field label="Se activa">
          <select
            className={inputClass}
            value={borrador.activador}
            onChange={(ev) => onCambio({ ...borrador, activador: ev.target.value })}
          >
            {GRUPOS_DE_ACTIVADOR.map((g) => (
              <optgroup key={g} label={g}>
                {ACTIVADORES.filter((a) => a.grupo === g).map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.etiqueta}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </Field>
        <Field label="Requisito">
          <select
            className={inputClass}
            value={req.tipo}
            onChange={(ev) =>
              onCambio({
                ...borrador,
                requisito:
                  ev.target.value === "faccion"
                    ? { tipo: "faccion" }
                    : ev.target.value === "insignia"
                      ? { tipo: "insignia" }
                      : { tipo: "indie" },
              })
            }
          >
            <option value="indie">Indie (sin requisito)</option>
            <option value="faccion">Facción (con un aliado que comparta facción)</option>
            <option value="insignia">Insignia (con tu VTuber insignia en mesa)</option>
          </select>
        </Field>
        {req.tipo === "faccion" && (
          <p className="self-end text-xs text-dex-muted sm:pb-2">
            Se activa si hay otro VTuber tuyo en mesa que comparta alguna de las facciones (hasta 2) de quien
            la tiene. Una subfacción cuenta como su facción madre.
          </p>
        )}
        {req.tipo === "insignia" && (
          <p className="self-end text-xs text-dex-muted sm:pb-2">
            Se activa si la VTuber insignia de tu mazo de Facción está en tu mesa. En un mazo Indie no se activa.
          </p>
        )}
      </div>

      <fieldset className="space-y-2">
        <legend className="text-xs uppercase tracking-[0.14em] text-dex-muted">Efectos</legend>
        {borrador.efectos.map((e, i) => (
          <FilaEfecto
            key={i}
            indice={i}
            efecto={e}
            factions={factions}
            onCambio={(nuevo) => cambiarEfecto(i, nuevo)}
            onQuitar={
              borrador.efectos.length > 1
                ? () => onCambio({ ...borrador, efectos: borrador.efectos.filter((_, j) => j !== i) })
                : undefined
            }
          />
        ))}
        {/* Un coste al principio (Sacrificio, Pagar Viewers) no cuenta para el máximo. */}
        {borrador.efectos.length < MAX_EFECTOS + (EFECTOS_DE_COSTE.has(borrador.efectos[0]?.tipo ?? "") ? 1 : 0) && (
          <button
            type="button"
            className={ghostButton}
            onClick={() => onCambio({ ...borrador, efectos: [...borrador.efectos, efectoDeTipo("robar")] })}
          >
            + Añadir efecto
          </button>
        )}
      </fieldset>

      <Field label={`Texto de la carta (opcional, hasta ${MAX_TEXTO_PROPIO})`}>
        <textarea
          className={`${inputClass} min-h-[4.5rem]`}
          value={borrador.textoPropio}
          maxLength={MAX_TEXTO_PROPIO}
          onChange={(ev) => onCambio({ ...borrador, textoPropio: ev.target.value })}
          placeholder={sugerencia || "Describe el efecto como quieres que se lea"}
        />
      </Field>
      <p className="-mt-2 text-xs text-dex-muted">
        Cambia solo cómo se lee el efecto: lo que hace en la partida sigue saliendo de los menús de arriba. Vacío =
        el texto generado.
      </p>

      <div className="rounded-lg border border-dex-line p-3">
        <p className="text-[11px] uppercase tracking-[0.14em] text-dex-muted">Así se lee en la carta</p>
        <p className="mt-1 text-sm text-dex-ink">
          <b>{borrador.nombre || "Sin nombre"}</b> · {texto ?? "…"}
        </p>
      </div>

      <div className="flex gap-2">
        <button type="submit" className={primaryButton} disabled={ocupado}>
          {nueva ? "Crear habilidad" : "Guardar cambios"}
        </button>
        <button type="button" className={ghostButton} onClick={onCancelar}>
          Cancelar
        </button>
      </div>
    </form>
  );
}
