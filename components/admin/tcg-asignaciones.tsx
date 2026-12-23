// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
"use client";
/**
 * Asignar habilidades y palabras clave a la carta de un VTuber (pestaña «Habilidades TCG»).
 *
 * Cada parte se elige por separado: «Generada» deja lo que calcula `cartas.ts` desde la ficha y
 * «Elegidas» la reemplaza por lo marcado aquí (también vacío: una carta sin habilidad o sin palabra
 * clave). «Volver a la generada» borra la asignación entera.
 *
 * También vale para las cartas de apoyo (clave `sup-h1`, ver `claveDeApoyo`): palabras clave en
 * todas, habilidades en Escenarios y Armas (los Canjes no disparan habilidades).
 * «Rareza» (solo VTubers, encima de las habilidades) convierte la carta en Normal, Rara, Épica o
 * Legendaria sin tocar el Coste; «Desde el Coste» vuelve a la de siempre (`rarezaDe`).
 * «Coste y stats» fija a mano el Coste (y la Salud, el Ataque y la Defensa de VTubers y Armas) sobre
 * los generados; avisa si pasan el presupuesto o los topes de su Coste (`avisosDeBalance`), sin bloquear.
 * Al lado se dibuja la carta tal como quedará, y se avisa si una habilidad pide una facción que el
 * VTuber no tiene.
 */
import { useEffect, useMemo, useState } from "react";

import { CLAVES_ASIGNABLES, LIMITES_DE_STATS, MAX_HABILIDADES_POR_CARTA, RAREZAS } from "@/shared/tcg-habilidades.mjs";
import { ApiError, api, type AsignacionTcgAdmin, type HabilidadTcgAdmin, type StatsTcgAdmin } from "@/lib/api";
import {
  avisosDeBalance,
  CARTAS_DE_APOYO,
  cartaDeFicha,
  cartasDeApoyo,
  claveDeApoyo,
  type AsignacionTcg,
  type FichaTcg,
} from "@/lib/tcg/cartas";
import type { DefCarta, Rareza } from "@/lib/tcg/tipos";
import type { VtuberCard } from "@/lib/types";

import { CartaPrevia } from "./tcg-carta-previa";
import { SelectorClaves, type Clave } from "./tcg-claves";
import { asignacionResuelta, borradorDe, faccionAjena, filtrarHabilidades, vistaPrevia } from "./tcg-formulario";
import { ghostButton, inputClass, primaryButton } from "./ui";

type Notify = (tipo: "ok" | "error", texto: string) => void;
/** `apoyo` = carta de apoyo (su `slug` es `claveDeApoyo(codigo)`); sin él, la ficha de un VTuber. */
type Elegida = { slug: string; nombre: string; dex: number | null; apoyo?: DefCarta };

const APOYO_POR_CLAVE = new Map(CARTAS_DE_APOYO.map((c) => [claveDeApoyo(c.codigo), c]));
const TIPO_APOYO: Record<string, string> = { arma: "Arma", escenario: "Escenario", hechizo: "Canje" };
/** Etiqueta impresa de cada rareza (la misma que la carta). */
const RAREZA_TEXTO: Record<string, string> = Object.fromEntries(RAREZAS.map((r) => [r.id, r.etiqueta]));
const sinTildes = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

function elegidaDeAsignacion(a: AsignacionTcgAdmin): Elegida {
  const apoyo = APOYO_POR_CLAVE.get(a.slug);
  return apoyo
    ? { slug: a.slug, nombre: apoyo.nombre, dex: null, apoyo }
    : { slug: a.slug, nombre: a.nombre ?? a.slug, dex: a.dex ?? null };
}

const nombreDeClave = (c: Clave) => {
  const info = CLAVES_ASIGNABLES.find((x) => x.id === c.id);
  return info ? `${info.etiqueta}${info.numero && c.n ? ` ${c.n}` : ""}` : c.id;
};

export function AsignacionesTcg({
  token,
  habilidades,
  asignaciones,
  notify,
  onCambio,
}: Readonly<{
  token: string;
  habilidades: HabilidadTcgAdmin[];
  asignaciones: AsignacionTcgAdmin[];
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
          {asignaciones.map((a) => {
            const e = elegidaDeAsignacion(a);
            return (
            <li key={a.slug} className="flex flex-wrap items-start justify-between gap-2 p-3">
              <div className="min-w-0 text-sm">
                <p className="font-semibold text-dex-ink">
                  {e.dex ? <span className="text-dex-muted">#{String(e.dex).padStart(3, "0")} </span> : null}
                  {e.apoyo ? <span className="text-dex-muted">{e.apoyo.codigo} </span> : null}
                  {e.nombre}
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
                {a.rareza && <p className="text-xs text-dex-ink/80">Rareza a mano: {RAREZA_TEXTO[a.rareza] ?? a.rareza}</p>}
                {a.stats && <p className="text-xs text-dex-ink/80">Stats a mano: {resumenDeStats(a.stats)}</p>}
              </div>
              <button type="button" className={ghostButton} onClick={() => setElegida(e)}>
                Editar
              </button>
            </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

/** Busca fichas del catálogo (incluye borradores) para elegir a cuál asignar. */
function BuscadorDeFicha({ token, onElegir }: Readonly<{ token: string; onElegir: (f: Elegida) => void }>) {
  const [q, setQ] = useState("");
  const [resultados, setResultados] = useState<VtuberCard[]>([]);
  const apoyos = useMemo(() => {
    const texto = sinTildes(q.trim());
    return texto.length < 2
      ? []
      : CARTAS_DE_APOYO.filter((c) => sinTildes(`${c.codigo} ${c.nombre} ${TIPO_APOYO[c.tipo]}`).includes(texto)).slice(0, 4);
  }, [q]);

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
        Asignar a un VTuber o carta de apoyo
        <input
          className={inputClass}
          value={q}
          onChange={(ev) => setQ(ev.target.value)}
          placeholder="Busca por nombre, #número, «Escenario» o SUP-…"
        />
      </label>
      {resultados.length + apoyos.length > 0 && (
        <ul className="absolute z-10 mt-1 w-full overflow-hidden rounded-lg border border-dex-line bg-dex-void shadow-xl">
          {apoyos.map((c) => (
            <li key={c.codigo}>
              <button
                type="button"
                className="w-full px-3 py-2 text-left text-sm text-dex-ink hover:bg-dex-accent/10"
                onClick={() => {
                  onElegir({ slug: claveDeApoyo(c.codigo), nombre: c.nombre, dex: null, apoyo: c });
                  setQ("");
                  setResultados([]);
                }}
              >
                <span className="text-dex-muted">{c.codigo}</span> {c.nombre}{" "}
                <span className="text-xs text-dex-muted">· {TIPO_APOYO[c.tipo]}</span>
              </button>
            </li>
          ))}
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
  notify,
  onListo,
  onCancelar,
}: Readonly<{
  token: string;
  ficha: Elegida;
  actual: AsignacionTcgAdmin | null;
  habilidades: HabilidadTcgAdmin[];
  notify: Notify;
  onListo: () => Promise<void>;
  onCancelar: () => void;
}>) {
  const [ids, setIds] = useState<number[] | null>(actual?.habilidades ?? null);
  const [claves, setClaves] = useState<Clave[] | null>(actual?.claves ?? null);
  const [stats, setStats] = useState<StatsTcgAdmin | null>(actual?.stats ?? null);
  /** `null` = la rareza sale del Coste. Solo en VTubers: las cartas de apoyo la tienen fija. */
  const [rareza, setRareza] = useState<Rareza | null>(actual?.rareza ?? null);
  const [ocupado, setOcupado] = useState(false);
  /** La ficha como la ve el juego; `null` mientras llega o si no hay vista previa (Express local, sin personaje). */
  const [fichaTcg, setFichaTcg] = useState<FichaTcg | null>(null);
  const [sinVista, setSinVista] = useState(false);
  /** Buscar en la lista de habilidades (con el glosario pueden ser cientos). */
  const [filtro, setFiltro] = useState("");
  const apoyo = ficha.apoyo;
  /** Los Canjes no disparan habilidades: solo se les asignan palabras clave (y Coste). */
  const usaHabilidades = !apoyo || apoyo.tipo !== "hechizo";
  /** Qué stats se pueden fijar: todos en VTubers y Armas; solo el Coste en Canjes y Escenarios. */
  const camposDeStats = (!apoyo || apoyo.tipo === "arma" ? ["coste", "salud", "ataque", "defensa"] : ["coste"]) as (keyof StatsTcgAdmin)[];

  useEffect(() => {
    if (apoyo) {
      return;
    }
    let vigente = true;
    api
      .fichaTcg(token, ficha.slug)
      .then((r) => {
        if (vigente) {
          setFichaTcg(r.ficha);
          setSinVista(!r.ficha);
        }
      })
      .catch(() => vigente && setSinVista(true));
    return () => {
      vigente = false;
    };
  }, [apoyo, ficha.slug, token]);

  const resuelta = asignacionResuelta(usaHabilidades ? ids : null, claves, habilidades, stats, apoyo ? null : rareza);
  const cartaCon = (a: AsignacionTcg): DefCarta | null =>
    apoyo
      ? (cartasDeApoyo({ asignaciones: { [ficha.slug]: a } }).find((c) => c.codigo === apoyo.codigo) ?? null)
      : fichaTcg
        ? cartaDeFicha({ ...fichaTcg, tcg: a })
        : null;
  const previa = cartaCon(resuelta);
  /** La misma carta con los stats generados: de ahí salen los números con los que arranca «A mano». */
  const sinStats = cartaCon({ ...resuelta, stats: null });
  /** La rareza que tendría sin fijarla a mano (sale del Coste, el fijado o el generado). */
  const rarezaDelCoste = apoyo ? null : (cartaCon({ ...resuelta, rareza: null })?.rareza ?? null);
  const avisos = stats && previa ? avisosDeBalance(previa) : [];
  const pasarAMano = () => {
    if (stats) {
      return;
    }
    setStats(sinStats ? Object.fromEntries(camposDeStats.map((c) => [c, sinStats[c]])) : {});
  };
  const faccionesDeLaFicha = fichaTcg?.facciones.map((f) => f.slug) ?? [];
  /** Solo se avisa con la ficha cargada: sin ella no se sabe qué facciones tiene. */
  const ajena = (h: HabilidadTcgAdmin) => Boolean(fichaTcg) && faccionAjena(h, faccionesDeLaFicha);
  const ajenasMarcadas = habilidades.filter((h) => ids?.includes(h.id) && ajena(h));

  const enviar = async (
    cuerpo: { habilidades: number[] | null; claves: Clave[] | null; stats: StatsTcgAdmin | null; rareza: Rareza | null },
    aviso: string,
  ) => {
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

  return (
    <div className="mt-4 grid gap-4 rounded-xl border border-dex-accent/50 bg-dex-void/40 p-4 sm:grid-cols-[minmax(0,1fr)_auto]">
      <div className="min-w-0 space-y-4">
        <h3 className="text-sm font-bold text-dex-ink">
          {ficha.dex ? `#${String(ficha.dex).padStart(3, "0")} ` : ""}
          {apoyo ? `${apoyo.codigo} · ` : ""}
          {ficha.nombre}
          {apoyo ? <span className="font-normal text-dex-muted"> ({TIPO_APOYO[apoyo.tipo]})</span> : null}
        </h3>

        {!apoyo && (
          <SelectorRareza rareza={rareza} delCoste={rarezaDelCoste} onCambio={setRareza} />
        )}

        {usaHabilidades ? (
          <fieldset className="space-y-2">
            <legend className="text-xs uppercase tracking-[0.14em] text-dex-muted">
              Habilidades (hasta {MAX_HABILIDADES_POR_CARTA}, en el orden en que las marques)
            </legend>
            <Modo generada={ids === null} onGenerada={() => setIds(null)} onElegidas={() => setIds(ids ?? [])} />
            {apoyo?.tipo === "escenario" && (
              <p className="text-xs text-dex-muted">
                En un Escenario solo se activan las habilidades Continuas y las de inicio de turno.
              </p>
            )}
            {apoyo?.tipo === "arma" && (
              <p className="text-xs text-dex-muted">
                Las usa quien porta el Arma; las «Al entrar» se activan al equiparla.
              </p>
            )}
            {ids !== null &&
              (habilidades.length === 0 ? (
                <p className="text-xs text-dex-muted">Crea primero una habilidad a la izquierda.</p>
              ) : (
                <>
                {habilidades.length > 8 && (
                  <input
                    className={inputClass}
                    value={filtro}
                    onChange={(ev) => setFiltro(ev.target.value)}
                    placeholder="Buscar habilidad por nombre o texto"
                    aria-label="Buscar habilidad"
                  />
                )}
                <ul className="max-h-80 space-y-1 overflow-y-auto pr-1">
                  {filtrarHabilidades(habilidades, filtro, ids, (h) => vistaPrevia(borradorDe(h)) ?? "").map((h) => (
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
                            {vistaPrevia(borradorDe(h))}
                          </span>
                          {ajena(h) && (
                            <span className="block text-xs text-amber-300">
                              ⚠ Es de Facción y este VTuber no tiene facciones: nunca se activará.
                            </span>
                          )}
                        </span>
                      </label>
                    </li>
                  ))}
                </ul>
                </>
              ))}
          </fieldset>
        ) : (
          <p className="text-xs text-dex-muted">
            Los Canjes no usan habilidades (resuelven su efecto al jugarse): aquí solo se cambian sus palabras clave y
            su Coste.
          </p>
        )}

        <fieldset className="space-y-2">
          <legend className="text-xs uppercase tracking-[0.14em] text-dex-muted">Palabras clave (hasta 3)</legend>
          <Modo generada={claves === null} onGenerada={() => setClaves(null)} onElegidas={() => setClaves(claves ?? [])} />
          {claves !== null && <SelectorClaves claves={claves} onCambio={setClaves} />}
        </fieldset>

        <fieldset className="space-y-2">
          <legend className="text-xs uppercase tracking-[0.14em] text-dex-muted">
            Coste{camposDeStats.length > 1 ? (apoyo ? " y bonus del Arma" : " y stats") : ""}
          </legend>
          <Modo
            generada={stats === null}
            onGenerada={() => setStats(null)}
            onElegidas={pasarAMano}
            etiquetas={["Generados", "A mano"]}
          />
          {stats !== null && (
            <div className="flex flex-wrap gap-2">
              {camposDeStats.map((campo) => {
                const { max, etiqueta } = LIMITES_DE_STATS[campo];
                const min = campo === "salud" && !apoyo ? 1 : 0;
                return (
                  <label key={campo} className="w-20 text-[11px] text-dex-muted">
                    {etiqueta}
                    <input
                      type="number"
                      min={min}
                      max={max}
                      className={inputClass}
                      value={stats[campo] ?? ""}
                      placeholder={sinStats ? String(sinStats[campo]) : ""}
                      onChange={(ev) => {
                        const resto = { ...stats };
                        if (ev.target.value === "") {
                          delete resto[campo];
                        } else {
                          resto[campo] = Number(ev.target.value);
                        }
                        setStats(resto);
                      }}
                    />
                  </label>
                );
              })}
            </div>
          )}
          {stats !== null && (
            <p className="text-xs text-dex-muted">
              Un campo vacío sigue saliendo generado.
              {!apoyo &&
                ` Cambiar el Coste${rareza ? "" : " cambia la rareza (sale del Coste), pero"} no vuelve a repartir los stats.`}
            </p>
          )}
          {avisos.length > 0 && (
            <ul role="status" className="space-y-1 rounded-lg border border-amber-400/50 bg-amber-400/10 p-2 text-xs text-amber-200">
              {avisos.map((a) => (
                <li key={a}>⚠ {a}</li>
              ))}
              <li>Puedes guardar igual: es solo un aviso de balance.</li>
            </ul>
          )}
        </fieldset>

        {ajenasMarcadas.length > 0 && (
          <p role="status" className="rounded-lg border border-amber-400/50 bg-amber-400/10 p-2 text-xs text-amber-200">
            {ajenasMarcadas.map((h) => `«${h.nombre}»`).join(", ")}{" "}
            {ajenasMarcadas.length === 1 ? "pide una facción" : "piden facciones"} que este VTuber no tiene: solo se
            {ajenasMarcadas.length === 1 ? " activará" : " activarán"} con otros VTubers de esa facción en mesa. Puedes
            guardar igual.
          </p>
        )}

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className={primaryButton}
            disabled={ocupado}
            onClick={() =>
              void enviar(
                {
                  habilidades: usaHabilidades ? ids : null,
                  claves,
                  stats: stats && Object.keys(stats).length ? stats : null,
                  rareza: apoyo ? null : rareza,
                },
                `Carta de ${ficha.nombre} guardada.`,
              )
            }
          >
            Guardar carta
          </button>
          {actual && (
            <button
              type="button"
              className={ghostButton}
              disabled={ocupado}
              onClick={() =>
                void enviar(
                  { habilidades: null, claves: null, stats: null, rareza: null },
                  `${ficha.nombre} vuelve a la carta generada.`,
                )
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

      <div className="flex flex-col items-center gap-2">
        <p className="text-[11px] uppercase tracking-[0.14em] text-dex-muted">Así quedará</p>
        {previa ? (
          <CartaPrevia def={previa} />
        ) : (
          <p className="max-w-[270px] text-center text-xs text-dex-muted">
            {sinVista ? "Esta ficha no entra al juego (sin personaje) o la vista previa no está disponible aquí." : "Cargando carta…"}
          </p>
        )}
      </div>
    </div>
  );
}

/** «Coste 5 · 4/3/2» (Salud/Ataque/Defensa; «–» = generado). */
function resumenDeStats(s: StatsTcgAdmin): string {
  const partes = [s.coste !== undefined ? `Coste ${s.coste}` : ""];
  if (s.salud !== undefined || s.ataque !== undefined || s.defensa !== undefined) {
    partes.push([s.salud, s.ataque, s.defensa].map((v) => v ?? "–").join("/"));
  }
  return partes.filter(Boolean).join(" · ");
}

/**
 * Convierte la carta de un VTuber en Normal, Rara, Épica o Legendaria (mad, 2026-12-23). «Desde el
 * Coste» la deja como siempre. La Legendaria arrastra sus reglas de siempre: 1 copia por mazo y su
 * Insignia (arma que solo ella porta).
 */
export function SelectorRareza({
  rareza,
  delCoste,
  onCambio,
}: Readonly<{ rareza: Rareza | null; delCoste: Rareza | null; onCambio: (r: Rareza | null) => void }>) {
  const clase = (activo: boolean) =>
    `rounded-lg border px-3 py-1 text-xs ${activo ? "border-dex-accent text-dex-ink" : "border-dex-line text-dex-muted"}`;
  return (
    <fieldset className="space-y-2">
      <legend className="text-xs uppercase tracking-[0.14em] text-dex-muted">Rareza</legend>
      <div className="flex flex-wrap gap-2" role="group" aria-label="Rareza de la carta">
        <button type="button" aria-pressed={rareza === null} className={clase(rareza === null)} onClick={() => onCambio(null)}>
          Desde el Coste{delCoste ? ` (${RAREZA_TEXTO[delCoste] ?? delCoste})` : ""}
        </button>
        {RAREZAS.map((r) => (
          <button
            key={r.id}
            type="button"
            aria-pressed={rareza === r.id}
            className={clase(rareza === r.id)}
            onClick={() => onCambio(r.id as Rareza)}
          >
            {r.etiqueta}
          </button>
        ))}
      </div>
      {rareza === "legendaria" && (
        <p className="text-xs text-dex-muted">Legendaria: menos copias por mazo (hoy 1) y trae su Insignia, un arma que solo este VTuber porta.</p>
      )}
    </fieldset>
  );
}

function Modo({
  generada,
  onGenerada,
  onElegidas,
  etiquetas = ["Generada", "Elegidas a mano"],
}: Readonly<{ generada: boolean; onGenerada: () => void; onElegidas: () => void; etiquetas?: [string, string] }>) {
  const clase = (activo: boolean) =>
    `rounded-lg border px-3 py-1 text-xs ${activo ? "border-dex-accent text-dex-ink" : "border-dex-line text-dex-muted"}`;
  return (
    <div className="flex gap-2" role="group">
      <button type="button" aria-pressed={generada} className={clase(generada)} onClick={onGenerada}>
        {etiquetas[0]}
      </button>
      <button type="button" aria-pressed={!generada} className={clase(!generada)} onClick={onElegidas}>
        {etiquetas[1]}
      </button>
    </div>
  );
}
