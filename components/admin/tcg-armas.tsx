// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
"use client";
/**
 * Cartas creadas en el mantenedor. Empezó con las Armas (mad, 2026-12-16: «crear nuevas armas con
 * imágenes y efectos») y desde 2026-12-17 crea también VTubers, Escenarios y Canjes (Ritcher Code vía
 * mad: «dame la opción de crear nuevas cartas: VTubers, escenarios y cartas de canjes»). Cada una entra
 * al juego como carta de apoyo (`ARM-`, `VTC-`, `ESC-` o `CNJ-<id>`): aparece en el constructor de
 * mazos, en los mazos al azar (IA y salas) y la IA sabe jugarla. El tipo se elige al crearla y no cambia
 * (el código depende de él y los mazos guardados lo usan).
 *
 *  - VTuber: Coste, Salud, Ataque y Defensa impresos (la rareza sale del Coste, como en el catálogo, o
 *    se fija a mano: mad, 2026-12-23),
 *    hasta 2 facciones, habilidades del catálogo y palabras clave.
 *  - Arma: bonus de Salud/Ataque/Defensa al equiparla, efectos al equiparla («Este VTuber» = quien la
 *    porta), habilidades que usa quien la porta y portador opcional (las legendarias «de» alguien).
 *  - Escenario: habilidades del catálogo que se disparen en un Escenario (al entrar, al inicio del turno o
 *    siempre, Indie) y efectos al jugarlo.
 *  - Canje: efectos al jugarlo y palabras clave (Clipped para jugarlo al defender). Para elegir objetivo,
 *    los alcances «a tu elección».
 *  - Arte: archivo o URL; el navegador lo convierte a WebP 720×1008 (el lienzo de la carta), como los
 *    formularios públicos, y se sirve desde la propia web (la mesa 3D no puede usar imágenes sin CORS).
 *
 * Cartas de DISEÑO (mad, 2026-12-18: «necesito crear y editar las cartas antiguas de canjes y
 * escenario»): las Armas, Escenarios y Canjes que vienen con el juego (`SUP-…`) se editan con este mismo
 * formulario. Al guardar se crea una carta con `reemplaza` = su código, que ocupa su lugar en el juego con
 * el MISMO código (los mazos guardados la siguen teniendo). «Volver a la original» borra la editada.
 */
import { useEffect, useMemo, useState } from "react";

import {
  MAX_EFECTOS,
  MAX_FACCIONES,
  MAX_HABILIDADES_POR_CARTA,
  RAREZAS,
  TIPOS_CREABLES,
  motivoHabilidadDeEscenario,
} from "@/shared/tcg-habilidades.mjs";
import { diaDe, fechaLarga, sumarDias } from "@/shared/tcg-dias.mjs";
import {
  ApiError,
  api,
  type ArmaTcgAdmin,
  type ArmaTcgBorrador,
  type AsignacionTcgAdmin,
  type HabilidadTcgAdmin,
  type TipoCartaCreada,
} from "@/lib/api";
import { ErrorDeImagen, normalizarImagenDeSolicitud } from "@/lib/imagen-cliente";
import {
  avisosDeBalance,
  borradorDeDiseno,
  cartaDeCartaCreada,
  cartasDeApoyo,
  rarezaDe,
  type BorradorDeDiseno,
  type CartaCreada,
  type FichaTcg,
} from "@/lib/tcg/cartas";
import { PARTE_DE_EVENTO } from "@/lib/tcg/coleccion";
import { madresDe } from "@/lib/tcg/facciones";
import type { DefCarta, Efecto, FechasDeEvento, Habilidad } from "@/lib/tcg/tipos";
import type { FactionRow, VtuberCard } from "@/lib/types";

import { ControlesDeEncuadre } from "./encuadre-dibujo";
import { CartaPrevia } from "./tcg-carta-previa";
import { SelectorClaves } from "./tcg-claves";
import { FilaEfecto } from "./tcg-fila-efecto";
import { asignacionResuelta, borradorDe, efectoDeTipo, filtrarHabilidades, vistaPrevia } from "./tcg-formulario";
import { Field, ghostButton, inputClass, primaryButton } from "./ui";

type Notify = (tipo: "ok" | "error", texto: string) => void;

/** El arte en edición: el guardado, uno nuevo sin subir todavía o ninguno. */
type Arte = { tipo: "actual"; url: string } | { tipo: "nueva"; blob: Blob; url: string } | { tipo: "ninguna" };

export const ARMA_VACIA: ArmaTcgBorrador = {
  tipo: "arma",
  nombre: "",
  rareza: "rara",
  coste: 2,
  salud: 0,
  ataque: 2,
  defensa: 0,
  efectos: [],
  habilidades: [],
  claves: [],
  portador: null,
  portadorNombre: null,
  facciones: [],
  encuadre: null,
  evento: null,
};

/** Con qué nace cada tipo: lo mínimo para que la vista previa ya muestre una carta jugable. */
export const VACIA_POR_TIPO: Record<TipoCartaCreada, ArmaTcgBorrador> = {
  arma: ARMA_VACIA,
  vtuber: { ...ARMA_VACIA, tipo: "vtuber", rareza: "", coste: 3, salud: 3, ataque: 3, defensa: 2 },
  escenario: { ...ARMA_VACIA, tipo: "escenario", ataque: 0, efectos: [{ tipo: "robar", n: 1 }] },
  hechizo: { ...ARMA_VACIA, tipo: "hechizo", ataque: 0, efectos: [{ tipo: "danar", n: 2, alcance: "rival_elegido" }] },
};

const RAREZA_TEXTO: Record<string, string> = Object.fromEntries(RAREZAS.map((r) => [r.id, r.etiqueta]));
const TIPO_TEXTO: Record<string, string> = Object.fromEntries(TIPOS_CREABLES.map((t) => [t.id, t.etiqueta]));
const tipoDe = (a: { tipo?: TipoCartaCreada }): TipoCartaCreada => a.tipo ?? "arma";

/**
 * Lo que se manda al guardar: lo que no aplica al tipo, vacío (al cambiar de tipo en una carta nueva
 * quedan restos del anterior). El servidor lo limpia igual (`validarCartaCreada`), pero así lo guardado
 * es exactamente lo que se vio en la vista previa.
 */
export function paraGuardar(b: ArmaTcgBorrador): ArmaTcgBorrador {
  const t = tipoDe(b);
  return {
    ...b,
    salud: t === "arma" || t === "vtuber" ? b.salud : 0,
    ataque: t === "arma" || t === "vtuber" ? b.ataque : 0,
    defensa: t === "arma" || t === "vtuber" ? b.defensa : 0,
    efectos: t === "vtuber" ? [] : b.efectos,
    habilidades: t === "hechizo" ? [] : b.habilidades,
    portador: t === "arma" ? b.portador : null,
    portadorNombre: t === "arma" ? b.portadorNombre : null,
    // Escenario: 0 (para todas) o 1 facción (Ritcher, 2026-12-21).
    facciones: t === "vtuber" ? b.facciones : t === "escenario" ? b.facciones.slice(0, 1) : [],
  };
}

/**
 * Rareza del borrador de un VTuber: vacía («Desde el Coste») si la guardada es la que da su Coste. Antes
 * de poder fijarla a mano todas eran así, y guardarla vacía la deja seguir al Coste si este cambia.
 */
export const rarezaDeBorrador = (a: Pick<ArmaTcgAdmin, "tipo" | "rareza" | "coste">): ArmaTcgBorrador["rareza"] =>
  tipoDe(a) === "vtuber" && a.rareza === rarezaDe(a.coste, null) ? "" : a.rareza;

const borradorDeArma = (a: ArmaTcgAdmin): ArmaTcgBorrador => ({
  tipo: tipoDe(a),
  nombre: a.nombre,
  rareza: rarezaDeBorrador(a),
  coste: a.coste,
  salud: a.salud,
  ataque: a.ataque,
  defensa: a.defensa,
  efectos: a.efectos,
  habilidades: a.habilidades,
  claves: a.claves,
  portador: a.portador,
  portadorNombre: a.portadorNombre,
  facciones: a.facciones ?? [],
  encuadre: a.encuadre ?? null,
  evento: a.evento ?? null,
  reemplaza: a.reemplaza ?? null,
});

/** Misma habilidad: mismo nombre, activador, requisito y efectos (el texto propio no cuenta). */
const mismaHabilidad = (a: Omit<Habilidad, "texto">, b: HabilidadTcgAdmin) =>
  a.nombre === b.nombre &&
  a.activador === b.activador &&
  a.requisito.tipo === b.requisito.tipo &&
  JSON.stringify(a.efectos) === JSON.stringify(b.efectos);

/** Una carta de diseño lista para el formulario: el borrador y las habilidades que aún no están en el catálogo. */
export type EdicionDeDiseno = { codigo: string; borrador: ArmaTcgBorrador; pendientes: HabilidadTcgAdmin[] };

/**
 * El borrador para editar una carta de diseño (`borradorDeDiseno`). Las cartas creadas guardan sus
 * habilidades como ids del catálogo: las de la carta de diseño que ya estén en él se marcan; las que no,
 * quedan PENDIENTES (con id negativo) y se agregan al catálogo al guardar, así cancelar no deja nada.
 */
export function edicionDeDiseno(d: BorradorDeDiseno, catalogo: HabilidadTcgAdmin[]): EdicionDeDiseno {
  const pendientes: HabilidadTcgAdmin[] = [];
  const ids = d.habilidades.map((h) => {
    const existente = catalogo.find((c) => mismaHabilidad(h, c));
    if (existente) {
      return existente.id;
    }
    const id = -(pendientes.length + 1);
    pendientes.push({ ...(h as unknown as Omit<HabilidadTcgAdmin, "id" | "actualizado">), id, actualizado: "" });
    return id;
  });
  return {
    codigo: d.reemplaza,
    pendientes,
    borrador: {
      ...ARMA_VACIA,
      tipo: d.tipo,
      reemplaza: d.reemplaza,
      nombre: d.nombre,
      rareza: d.rareza,
      coste: d.coste,
      salud: d.salud,
      ataque: d.ataque,
      defensa: d.defensa,
      efectos: d.efectos as ArmaTcgBorrador["efectos"],
      habilidades: ids,
      claves: d.claves,
    },
  };
}

/** Las cartas de diseño con lo asignado en el mantenedor (lo mismo que ve el juego mientras no se editan). */
export function cartasDeDisenoConAsignaciones(
  asignaciones: AsignacionTcgAdmin[],
  habilidades: HabilidadTcgAdmin[],
): DefCarta[] {
  const resueltas = Object.fromEntries(
    asignaciones.map((a) => [a.slug, asignacionResuelta(a.habilidades, a.claves, habilidades, a.stats ?? null)]),
  );
  return cartasDeApoyo({ asignaciones: resueltas });
}

/**
 * Las facciones de un VTuber creado como las de una ficha (nombre, emblema y madres), con la lista de
 * facciones del mantenedor: lo mismo que hace `cargarApoyoTcg` para el juego.
 */
export function faccionesDeSlugs(slugs: string[], factions: FactionRow[]): FichaTcg["facciones"] {
  const madreDe = Object.fromEntries(
    factions.filter((f) => f.parentSlug).map((f) => [f.slug, f.parentSlug as string]),
  );
  const porSlug = new Map(factions.map((f) => [f.slug, f]));
  return slugs.map((slug) => {
    const f = porSlug.get(slug);
    const madres = madresDe(slug, madreDe);
    return {
      slug,
      label: f?.label ?? slug,
      icono: f?.icon ? (f.icon.startsWith("/") || /^https?:/.test(f.icon) ? f.icon : `/${f.icon}`) : null,
      ...(madres.length ? { madres, madreLabel: f?.parentLabel ?? madres[0] } : {}),
    };
  });
}

/** La carta tal como saldrá en el juego (mismo `cartaDeCartaCreada`), o `null` si el borrador no se puede leer. */
export function cartaDeBorrador(
  b: ArmaTcgBorrador,
  habilidades: HabilidadTcgAdmin[],
  codigo: string,
  imagen: string | null,
  factions: FactionRow[] = [],
): DefCarta | null {
  const porId = new Map(habilidades.map((h) => [h.id, h]));
  const tipo = tipoDe(b);
  const limpio = paraGuardar(b);
  try {
    return cartaDeCartaCreada({
      ...limpio,
      id: 0,
      tipo,
      codigo,
      nombre: b.nombre.trim() || `${TIPO_TEXTO[tipo] ?? "Carta"} sin nombre`,
      // Vacía (solo VTubers) = la que sale del Coste (como el servidor, `validarCartaCreada`).
      rareza: b.rareza || rarezaDe(Number.isFinite(b.coste) ? b.coste : 0, null),
      facciones: faccionesDeSlugs(limpio.facciones, factions),
      efectos: limpio.efectos as Efecto[],
      habilidades: limpio.habilidades
        .map((id) => porId.get(id))
        .filter((h): h is HabilidadTcgAdmin => Boolean(h))
        .map((h) => borradorDe(h) as unknown as Omit<Habilidad, "texto">),
      claves: b.claves as CartaCreada["claves"],
      imagen,
    });
  } catch {
    return null;
  }
}

const MENSAJE_DE_IMAGEN: Record<string, string> = {
  tipo: "Ese archivo no es una imagen que el navegador sepa abrir.",
  peso: "La imagen pesa más de 40 MB.",
  chica: "La imagen es muy chica: necesita al menos 300 px de lado.",
  grande: "La imagen no cabe en 900 KB ni comprimida. Prueba con otra.",
  navegador: "Este navegador no puede convertir la imagen. Prueba con otro.",
};

/** Convierte lo elegido al WebP de la carta (720×1008, encuadre del personaje). Lanza con un texto legible. */
async function arteDeArchivo(file: File): Promise<Blob> {
  try {
    return await normalizarImagenDeSolicitud(file, "character");
  } catch (e) {
    throw new Error(e instanceof ErrorDeImagen ? (MENSAJE_DE_IMAGEN[e.codigo] ?? e.message) : "No se pudo leer la imagen.");
  }
}

async function arteDeUrl(url: string): Promise<Blob> {
  let blob: Blob;
  try {
    const r = await fetch(url, { mode: "cors" });
    if (!r.ok) {
      throw new Error(String(r.status));
    }
    blob = await r.blob();
  } catch {
    throw new Error("Ese sitio no deja descargar la imagen desde aquí: guárdala y súbela como archivo.");
  }
  return arteDeArchivo(new File([blob], "arte", { type: blob.type || "image/png" }));
}

export function ArmasTcg({
  token,
  armas,
  habilidades,
  asignaciones = [],
  factions,
  notify,
  onCambio,
}: Readonly<{
  token: string;
  armas: ArmaTcgAdmin[];
  habilidades: HabilidadTcgAdmin[];
  /** Lo asignado a las cartas de diseño: editar una parte de lo que el juego ya muestra de ella. */
  asignaciones?: AsignacionTcgAdmin[];
  factions: FactionRow[];
  notify: Notify;
  onCambio: () => Promise<void>;
}>) {
  /** `null` = sin editor; `"nueva"`, el id de la carta creada que se edita o el código de una de diseño sin editar. */
  const [editando, setEditando] = useState<number | string | null>(null);
  const [confirmarBorrar, setConfirmarBorrar] = useState<number | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const arma = typeof editando === "number" ? (armas.find((a) => a.id === editando) ?? null) : null;
  const disenos = useMemo(() => cartasDeDisenoConAsignaciones(asignaciones, habilidades), [asignaciones, habilidades]);
  const editadaDe = useMemo(
    () => new Map(armas.filter((a) => a.reemplaza).map((a) => [a.reemplaza as string, a])),
    [armas],
  );
  const nuevas = armas.filter((a) => !a.reemplaza);
  const diseno = useMemo(() => {
    if (typeof editando !== "string" || editando === "nueva") {
      return null;
    }
    const def = disenos.find((d) => d.codigo === editando);
    const b = def ? borradorDeDiseno(def) : null;
    // El editor toma el borrador solo al abrirse (`useState`): recalcularlo después no pisa lo escrito.
    return b ? edicionDeDiseno(b, habilidades) : null;
  }, [editando, disenos, habilidades]);

  const borrar = async (a: ArmaTcgAdmin) => {
    setOcupado(true);
    try {
      await api.eliminarArmaTcg(token, a.id);
      notify("ok", a.reemplaza ? `${a.reemplaza} volvió a la carta original.` : `«${a.nombre}» eliminada.`);
      setConfirmarBorrar(null);
      if (editando === a.id) {
        setEditando(null);
      }
      await onCambio();
    } catch (e) {
      notify("error", e instanceof ApiError ? e.message : "No se pudo eliminar la carta.");
    } finally {
      setOcupado(false);
    }
  };

  return (
    <section aria-labelledby="tcg-armas-titulo">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 id="tcg-armas-titulo" className="text-lg font-bold text-dex-ink">
          Cartas creadas
        </h2>
        <button type="button" className={primaryButton} onClick={() => setEditando("nueva")}>
          + Nueva carta
        </button>
      </div>
      <p className="mb-4 text-xs text-dex-muted">
        VTubers, Armas, Escenarios y Canjes nuevos. Entran al juego como las demás cartas: se pueden poner en el
        mazo y, salvo las de evento, salen en las partidas al azar. Las Armas con portador solo las equipa ese VTuber (y solo entran al
        azar si él está en el mazo). Los VTubers creados cuentan como VTubers del mazo.
      </p>

      {editando !== null && (
        <EditorArma
          key={editando}
          token={token}
          arma={arma}
          habilidades={habilidades}
          factions={factions}
          notify={notify}
          ocupado={ocupado}
          setOcupado={setOcupado}
          diseno={diseno}
          onListo={async (id) => {
            await onCambio();
            setEditando(id);
          }}
          onCerrar={() => setEditando(null)}
        />
      )}

      {nuevas.length === 0 ? (
        <p className="rounded-xl border border-dashed border-dex-line p-6 text-center text-sm text-dex-muted">
          Aún no hay cartas creadas. Crea la primera con «+ Nueva carta».
        </p>
      ) : (
        <ul className="divide-y divide-dex-line rounded-xl border border-dex-line">
          {nuevas.map((a) => (
            <li key={a.id} className="p-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="flex min-w-0 items-start gap-3">
                  {a.imagen ? (
                    <img src={a.imagen} alt="" className="h-14 w-10 shrink-0 rounded object-cover" />
                  ) : (
                    <span className="flex h-14 w-10 shrink-0 items-center justify-center rounded border border-dex-line text-[10px] text-dex-muted">
                      sin arte
                    </span>
                  )}
                  <div className="min-w-0 text-sm">
                    <p className="font-semibold text-dex-ink">
                      <span className="text-dex-muted">{a.codigo} </span>
                      {a.nombre}
                    </p>
                    <p className="text-xs text-dex-ink/80">{resumenDe(a, factions)}</p>
                    {a.evento && <p className="text-xs font-semibold text-red-300">{estadoDelEvento(a.evento)}</p>}
                    {tipoDe(a) === "arma" && a.portador && (
                      <p className="text-xs text-dex-muted">Solo para {a.portadorNombre ?? a.portador}</p>
                    )}
                  </div>
                </div>
                <div className="flex gap-2">
                  <button type="button" className={ghostButton} onClick={() => setEditando(a.id)}>
                    Editar
                  </button>
                  <button
                    type="button"
                    className={ghostButton}
                    onClick={() => setConfirmarBorrar(a.id)}
                    aria-label={`Eliminar ${a.nombre}`}
                  >
                    Eliminar
                  </button>
                </div>
              </div>
              {confirmarBorrar === a.id && (
                <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
                  <span className="text-dex-ink/85">
                    ¿Eliminar «{a.nombre}»? Los mazos guardados que la tengan la perderán.
                  </span>
                  <button
                    type="button"
                    disabled={ocupado}
                    onClick={() => void borrar(a)}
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

      <h3 className="mb-2 mt-6 text-base font-bold text-dex-ink">Cartas de diseño</h3>
      <p className="mb-3 text-xs text-dex-muted">
        Las Armas, Escenarios y Canjes que vienen con el juego. Al editar una se guarda una versión tuya que la
        reemplaza en el juego con el mismo código, así los mazos guardados la siguen teniendo. Lo que tenga asignado
        más arriba (habilidades, palabras clave, Coste) pasa a la versión editada. «Volver a la original» la deja como
        venía.
      </p>
      <ul className="divide-y divide-dex-line rounded-xl border border-dex-line" aria-label="Cartas de diseño">
        {disenos.map((d) => {
          const editada = editadaDe.get(d.codigo) ?? null;
          return (
            <li key={d.codigo} className="p-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="flex min-w-0 items-start gap-3">
                  {editada?.imagen ? (
                    <img src={editada.imagen} alt="" className="h-14 w-10 shrink-0 rounded object-cover" />
                  ) : (
                    <span className="flex h-14 w-10 shrink-0 items-center justify-center rounded border border-dex-line text-[10px] text-dex-muted">
                      sin arte
                    </span>
                  )}
                  <div className="min-w-0 text-sm">
                    <p className="font-semibold text-dex-ink">
                      <span className="text-dex-muted">{d.codigo} </span>
                      {editada?.nombre ?? d.nombre}
                      {editada && <span className="ml-2 text-xs font-normal text-dex-accent">Editada</span>}
                    </p>
                    <p className="text-xs text-dex-ink/80">
                      {editada
                        ? resumenDe(editada, factions)
                        : [TIPO_TEXTO[d.tipo] ?? d.tipo, RAREZA_TEXTO[d.rareza] ?? d.rareza, `Coste ${d.coste}`].join(" · ")}
                    </p>
                  </div>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    className={ghostButton}
                    onClick={() => setEditando(editada ? editada.id : d.codigo)}
                    aria-label={`Editar ${d.codigo}`}
                  >
                    Editar
                  </button>
                  {editada && (
                    <button
                      type="button"
                      className={ghostButton}
                      onClick={() => setConfirmarBorrar(editada.id)}
                      aria-label={`Volver a la original ${d.codigo}`}
                    >
                      Volver a la original
                    </button>
                  )}
                </div>
              </div>
              {editada && confirmarBorrar === editada.id && (
                <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
                  <span className="text-dex-ink/85">
                    ¿Volver a «{d.nombre}» como venía? Se pierden lo editado y su arte.
                  </span>
                  <button
                    type="button"
                    disabled={ocupado}
                    onClick={() => void borrar(editada)}
                    className="rounded-lg border border-red-500/60 px-3 py-1 text-red-300 hover:bg-red-500/10"
                  >
                    Sí, volver a la original
                  </button>
                  <button type="button" className={ghostButton} onClick={() => setConfirmarBorrar(null)}>
                    Cancelar
                  </button>
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** Si una carta de evento ya se puede conseguir hoy. */
export function estadoDelEvento({ desde, hasta }: FechasDeEvento, hoy = diaDe(Date.now())): string {
  if (hoy < desde) {
    return `Evento: empieza el ${fechaLarga(desde)}`;
  }
  return hoy > hasta ? `Evento: terminó el ${fechaLarga(hasta)}` : `Evento: se consigue hasta el ${fechaLarga(hasta)}`;
}

/** Una línea con lo que hace la carta, según su tipo. */
function resumenDe(a: ArmaTcgAdmin, factions: FactionRow[]): string {
  const tipo = tipoDe(a);
  const partes = [TIPO_TEXTO[tipo] ?? tipo, RAREZA_TEXTO[a.rareza] ?? a.rareza, `Coste ${a.coste}`];
  if (tipo === "vtuber") {
    partes.push(`${a.salud}/${a.ataque}/${a.defensa}`);
    const nombres = faccionesDeSlugs(a.facciones ?? [], factions).map((f) => f.label);
    partes.push(nombres.length ? nombres.join(" y ") : "Sin facción");
  } else if (tipo === "arma") {
    partes.push(`+${a.salud}/+${a.ataque}/+${a.defensa}`);
  } else if (tipo === "escenario") {
    const nombres = faccionesDeSlugs(a.facciones ?? [], factions).map((f) => f.label);
    partes.push(nombres.length ? `Solo ${nombres[0]}` : "Todas las facciones");
  }
  if (a.efectos.length) {
    partes.push(`${a.efectos.length} efecto${a.efectos.length === 1 ? "" : "s"}`);
  }
  if (a.habilidades.length) {
    partes.push(`${a.habilidades.length} habilidad${a.habilidades.length === 1 ? "" : "es"}`);
  }
  return partes.join(" · ");
}

function EditorArma({
  token,
  arma,
  habilidades: catalogo,
  factions,
  notify,
  ocupado,
  setOcupado,
  diseno = null,
  onListo,
  onCerrar,
}: Readonly<{
  token: string;
  arma: ArmaTcgAdmin | null;
  habilidades: HabilidadTcgAdmin[];
  factions: FactionRow[];
  notify: Notify;
  ocupado: boolean;
  setOcupado: (v: boolean) => void;
  /** Carta de diseño sin editar todavía: el formulario parte de ella y al guardar la reemplaza. */
  diseno?: EdicionDeDiseno | null;
  onListo: (id: number) => Promise<void>;
  onCerrar: () => void;
}>) {
  const [b, setB] = useState<ArmaTcgBorrador>(arma ? borradorDeArma(arma) : (diseno?.borrador ?? ARMA_VACIA));
  // Las habilidades de la carta de diseño que no están en el catálogo se muestran (y se pueden quitar)
  // como las demás; se crean en el catálogo al guardar.
  const [pendientes] = useState<HabilidadTcgAdmin[]>(arma ? [] : (diseno?.pendientes ?? []));
  const habilidades = useMemo(() => [...pendientes, ...catalogo], [pendientes, catalogo]);
  const codigo = arma?.codigo ?? diseno?.codigo ?? null;
  const [arte, setArte] = useState<Arte>(arma?.imagen ? { tipo: "actual", url: arma.imagen } : { tipo: "ninguna" });
  const [urlArte, setUrlArte] = useState("");
  const [cargandoArte, setCargandoArte] = useState(false);
  const [errorArte, setErrorArte] = useState<string | null>(null);
  /** Buscar en la lista de habilidades (con el glosario pueden ser cientos). */
  const [filtro, setFiltro] = useState("");
  const tipo = tipoDe(b);
  const nombreTipo = TIPO_TEXTO[tipo] ?? "Carta";
  // `avisosDeBalance` solo mira stats: en Escenarios y Canjes no hay nada que avisar.
  const conBonus = tipo === "arma" || tipo === "vtuber";

  // La URL local del arte nuevo se libera al cambiarlo o al cerrar.
  useEffect(() => {
    const url = arte.tipo === "nueva" ? arte.url : null;
    return () => {
      if (url) {
        URL.revokeObjectURL(url);
      }
    };
  }, [arte]);

  const previa = useMemo(
    () =>
      cartaDeBorrador(
        b,
        habilidades,
        codigo ?? "NUEVA",
        arte.tipo === "ninguna" ? null : arte.url,
        factions,
      ),
    [b, habilidades, codigo, arte, factions],
  );
  const avisos = previa ? avisosDeBalance(previa) : [];

  /** Al cambiar de tipo (solo en una carta nueva) se conserva lo común: nombre, Coste, rareza y fechas de evento. */
  const cambiarTipo = (nuevo: TipoCartaCreada) => {
    const base = VACIA_POR_TIPO[nuevo];
    setB({ ...base, nombre: b.nombre, coste: b.coste, rareza: nuevo === "vtuber" ? base.rareza : b.rareza || base.rareza, claves: b.claves, evento: b.evento });
  };

  const ponerArte = async (obtener: () => Promise<Blob>) => {
    setCargandoArte(true);
    setErrorArte(null);
    try {
      const blob = await obtener();
      setArte({ tipo: "nueva", blob, url: URL.createObjectURL(blob) });
      setUrlArte("");
    } catch (e) {
      setErrorArte((e as Error).message);
    } finally {
      setCargandoArte(false);
    }
  };

  const numero = (campo: "coste" | "salud" | "ataque" | "defensa", etiqueta: string, min = 0) => (
    <label className="w-20 text-[11px] text-dex-muted">
      {etiqueta}
      <input
        type="number"
        min={min}
        max={9}
        className={inputClass}
        value={Number.isFinite(b[campo]) ? b[campo] : ""}
        onChange={(ev) => setB({ ...b, [campo]: ev.target.value === "" ? Number.NaN : Number(ev.target.value) })}
      />
    </label>
  );

  const guardar = async () => {
    setOcupado(true);
    let id = arma?.id;
    try {
      // Primero, al catálogo las habilidades de la carta de diseño que aún no estaban (id negativo).
      const reales = new Map<number, number>();
      for (const h of pendientes.filter((p) => b.habilidades.includes(p.id))) {
        const { id: _id, actualizado: _a, ...datos } = h;
        reales.set(h.id, (await api.guardarHabilidadTcg(token, datos)).id);
      }
      const cuerpo = { ...paraGuardar(b), habilidades: b.habilidades.map((x) => reales.get(x) ?? x) };
      const guardada = await api.guardarArmaTcg(token, cuerpo, id);
      id = guardada.id;
      if (arte.tipo === "nueva") {
        await api.subirImagenArmaTcg(token, guardada.id, arte.blob);
      } else if (arte.tipo === "ninguna" && arma?.imagen) {
        await api.quitarImagenArmaTcg(token, guardada.id);
      }
      notify(
        "ok",
        arma
          ? `«${guardada.nombre}» actualizada.`
          : diseno
            ? `${guardada.codigo} editada: el juego ya usa «${guardada.nombre}».`
            : `«${guardada.nombre}» creada (${guardada.codigo}).`,
      );
      await onListo(guardada.id);
      onCerrar();
    } catch (e) {
      const texto = e instanceof ApiError ? e.message : "No se pudo guardar la carta.";
      // Creada pero sin arte: el editor sigue abierto sobre ella para reintentar la imagen.
      notify("error", id && !arma ? `La carta se creó, pero el arte no se subió: ${texto}` : texto);
      if (id && !arma) {
        await onListo(id);
      }
    } finally {
      setOcupado(false);
    }
  };

  const alternarHabilidad = (id: number) =>
    setB({
      ...b,
      habilidades: b.habilidades.includes(id)
        ? b.habilidades.filter((x) => x !== id)
        : [...b.habilidades, id].slice(0, MAX_HABILIDADES_POR_CARTA),
    });

  const faccion = (i: number) => (
    <label className="min-w-[12rem] flex-1 text-[11px] text-dex-muted">
      Facción {i + 1}
      <select
        className={inputClass}
        value={b.facciones[i] ?? ""}
        disabled={i > 0 && !b.facciones[0]}
        onChange={(ev) => {
          const lista = [...b.facciones];
          if (ev.target.value) {
            lista[i] = ev.target.value;
          } else {
            lista.splice(i, 1);
          }
          setB({ ...b, facciones: [...new Set(lista.filter(Boolean))].slice(0, MAX_FACCIONES) });
        }}
      >
        <option value="">Sin facción</option>
        {factions.map((f) => (
          <option key={f.slug} value={f.slug} disabled={b.facciones.includes(f.slug) && b.facciones[i] !== f.slug}>
            {f.parentLabel ? `${f.parentLabel} › ${f.label}` : f.label}
          </option>
        ))}
      </select>
    </label>
  );

  const textoHabilidades: Record<TipoCartaCreada, { titulo: string; ayuda: string }> = {
    vtuber: {
      titulo: "Habilidades",
      ayuda: "Del catálogo de arriba: las usa este VTuber como las de cualquier ficha (las de Facción piden un aliado que comparta facción).",
    },
    arma: {
      titulo: "Habilidades de quien la porta",
      ayuda:
        "Del catálogo de arriba. Las «Al entrar» se activan al equiparla; «Al atacar», «Al recibir daño» y «Siempre» funcionan mientras la lleve.",
    },
    escenario: {
      titulo: "Habilidades del Escenario",
      ayuda:
        "Del catálogo de arriba. Un Escenario solo dispara habilidades Indie «Al entrar», «Al inicio de tu turno», «Al final del turno» o «Siempre»: las demás salen bloqueadas.",
    },
    hechizo: { titulo: "", ayuda: "" },
  };

  return (
    <form
      className="mb-5 grid gap-4 rounded-xl border border-dex-accent/50 bg-dex-void/40 p-4 lg:grid-cols-[minmax(0,1fr)_auto]"
      onSubmit={(ev) => {
        ev.preventDefault();
        void guardar();
      }}
    >
      <div className="min-w-0 space-y-4">
        <h3 className="text-sm font-bold text-dex-ink">
          {codigo ? `Editar ${codigo}${b.reemplaza ? " (carta de diseño)" : ""}` : "Nueva carta"}
        </h3>
        {arma || diseno ? (
          <p className="text-xs text-dex-muted">
            Tipo: <b className="text-dex-ink">{nombreTipo}</b>. El tipo no se cambia: el código de la carta depende de
            él y los mazos guardados lo usan.
          </p>
        ) : (
          <fieldset>
            <legend className="mb-1 text-xs uppercase tracking-[0.14em] text-dex-muted">Tipo de carta</legend>
            <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Tipo de carta">
              {TIPOS_CREABLES.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  role="radio"
                  aria-checked={tipo === t.id}
                  className={
                    tipo === t.id
                      ? "rounded-lg border border-dex-accent bg-dex-accent/15 px-3 py-1.5 text-sm font-bold text-dex-ink"
                      : ghostButton
                  }
                  onClick={() => cambiarTipo(t.id as TipoCartaCreada)}
                >
                  {t.etiqueta}
                </button>
              ))}
            </div>
          </fieldset>
        )}
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Nombre">
            <input
              className={inputClass}
              value={b.nombre}
              maxLength={40}
              onChange={(ev) => setB({ ...b, nombre: ev.target.value })}
              placeholder={{ vtuber: "Neo Kat", arma: "Micrófono dorado", escenario: "Plaza del chat", hechizo: "Baneo masivo" }[tipo]}
            />
          </Field>
          {tipo === "vtuber" ? (
            <Field label="Rareza">
              <select
                className={inputClass}
                value={b.rareza}
                onChange={(ev) => setB({ ...b, rareza: ev.target.value as ArmaTcgBorrador["rareza"] })}
              >
                <option value="">
                  Desde el Coste ({RAREZA_TEXTO[rarezaDe(Number.isFinite(b.coste) ? b.coste : 0, null)]})
                </option>
                {RAREZAS.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.etiqueta}
                  </option>
                ))}
              </select>
            </Field>
          ) : (
            <Field label="Rareza">
              <select
                className={inputClass}
                value={b.rareza}
                onChange={(ev) => setB({ ...b, rareza: ev.target.value as ArmaTcgBorrador["rareza"] })}
              >
                {RAREZAS.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.etiqueta}
                  </option>
                ))}
              </select>
            </Field>
          )}
        </div>

        <fieldset className="space-y-2">
          <legend className="text-xs uppercase tracking-[0.14em] text-dex-muted">
            {tipo === "arma" ? "Coste y bonus al equiparla" : tipo === "vtuber" ? "Coste y stats" : "Coste"}
          </legend>
          <div className="flex flex-wrap gap-2">
            {numero("coste", "Coste")}
            {tipo === "arma" && (
              <>
                {numero("salud", "+Salud")}
                {numero("ataque", "+Ataque")}
                {numero("defensa", "+Defensa")}
              </>
            )}
            {tipo === "vtuber" && (
              <>
                {numero("salud", "Salud", 1)}
                {numero("ataque", "Ataque")}
                {numero("defensa", "Defensa")}
              </>
            )}
          </div>
          {conBonus && avisos.length > 0 && (
            <ul role="status" className="space-y-1 rounded-lg border border-amber-400/50 bg-amber-400/10 p-2 text-xs text-amber-200">
              {avisos.map((a) => (
                <li key={a}>⚠ {a}</li>
              ))}
              <li>Puedes guardar igual: es solo un aviso de balance (no cuenta efectos ni habilidades).</li>
            </ul>
          )}
        </fieldset>

        {!b.reemplaza && (
          <fieldset className="space-y-2">
            <legend className="text-xs uppercase tracking-[0.14em] text-dex-muted">Evento</legend>
            <label className="flex items-center gap-2 text-sm text-dex-ink">
              <input
                type="checkbox"
                checked={Boolean(b.evento)}
                onChange={(ev) => {
                  const hoy = diaDe(Date.now());
                  setB({ ...b, evento: ev.target.checked ? { desde: hoy, hasta: sumarDias(hoy, 13) } : null });
                }}
              />
              Es una carta de evento
            </label>
            {b.evento && (
              <>
                <div className="flex flex-wrap gap-2">
                  {(["desde", "hasta"] as const).map((campo) => (
                    <label key={campo} className="text-[11px] text-dex-muted">
                      {campo === "desde" ? "Primer día" : "Último día"}
                      <input
                        type="date"
                        required
                        className={inputClass}
                        min={campo === "hasta" ? b.evento?.desde : undefined}
                        value={b.evento?.[campo]}
                        onChange={(ev) => setB({ ...b, evento: { ...(b.evento as FechasDeEvento), [campo]: ev.target.value } })}
                      />
                    </label>
                  ))}
                </div>
                <p className="text-xs text-dex-muted">
                  Lleva el marco negro y rojo. Solo se consigue esos días, en los sobres o fabricándola (hora de Chile), y dentro de su rareza sale una de
                  cada {1 / PARTE_DE_EVENTO} veces. Hasta su primer evento nadie la ve y nunca sale en los mazos al azar ni prestados. Quien la consiga se la queda y la juega siempre, también si después repites el evento con otras fechas.
                </p>
              </>
            )}
          </fieldset>
        )}

        {tipo === "vtuber" && (
          <fieldset className="space-y-2">
            <legend className="text-xs uppercase tracking-[0.14em] text-dex-muted">Facciones (hasta {MAX_FACCIONES})</legend>
            <p className="text-xs text-dex-muted">
              Como las de una ficha: activan sus habilidades de Facción y deciden si entra en un mazo de Facción. Una
              subfacción cuenta como su madre.
            </p>
            <div className="flex flex-wrap gap-2">
              {faccion(0)}
              {faccion(1)}
            </div>
          </fieldset>
        )}

        {tipo === "escenario" && (
          <fieldset className="space-y-2">
            <legend className="text-xs uppercase tracking-[0.14em] text-dex-muted">Para qué facción</legend>
            <p className="text-xs text-dex-muted">
              Sin facción, el Escenario es para todas las cartas. Con una, sus efectos y habilidades solo tocan a tus
              VTubers de esa facción (una subfacción cuenta como su madre). Lo que hace al jugador (robar, Viewers, PV) y
              a los rivales no cambia.
            </p>
            <label className="block max-w-sm text-[11px] text-dex-muted">
              Facción del Escenario
              <select
                className={inputClass}
                value={b.facciones[0] ?? ""}
                onChange={(ev) => setB({ ...b, facciones: ev.target.value ? [ev.target.value] : [] })}
              >
                <option value="">Todas las facciones</option>
                {factions.map((f) => (
                  <option key={f.slug} value={f.slug}>
                    {f.parentLabel ? `${f.parentLabel} › ${f.label}` : f.label}
                  </option>
                ))}
              </select>
            </label>
          </fieldset>
        )}

        {tipo !== "vtuber" && (
          <fieldset className="space-y-2">
            <legend className="text-xs uppercase tracking-[0.14em] text-dex-muted">
              {tipo === "arma" ? "Efectos al equiparla" : "Efectos al jugarla"} (hasta {MAX_EFECTOS})
            </legend>
            <p className="text-xs text-dex-muted">
              {tipo === "arma"
                ? "Se resuelven una vez. «Este VTuber» es quien la porta."
                : tipo === "hechizo"
                  ? "Se resuelven al jugarlo y el Canje va al Hiatus. Para que el jugador elija el objetivo, usa «que elija el jugador». Sin efectos, necesita Donación o Resub."
                  : "Se resuelven una vez, al ponerlo en juego. Lo que dura mientras está en juego va en una habilidad «Siempre»."}
            </p>
            {b.efectos.map((e, i) => (
              <FilaEfecto
                key={i}
                indice={i}
                efecto={e}
                factions={factions}
                sinContinuos
                sinFuente={tipo !== "arma"}
                onCambio={(nuevo) => setB({ ...b, efectos: b.efectos.map((x, j) => (j === i ? nuevo : x)) })}
                onQuitar={() => setB({ ...b, efectos: b.efectos.filter((_, j) => j !== i) })}
              />
            ))}
            {b.efectos.length < MAX_EFECTOS && (
              <button
                type="button"
                className={ghostButton}
                onClick={() =>
                  setB({ ...b, efectos: [...b.efectos, tipo === "arma" ? efectoDeTipo("curar") : efectoDeTipo("robar")] })
                }
              >
                + Añadir efecto
              </button>
            )}
          </fieldset>
        )}

        {tipo !== "hechizo" && (
          <fieldset className="space-y-2">
            <legend className="text-xs uppercase tracking-[0.14em] text-dex-muted">
              {textoHabilidades[tipo].titulo} (hasta {MAX_HABILIDADES_POR_CARTA})
            </legend>
            <p className="text-xs text-dex-muted">{textoHabilidades[tipo].ayuda}</p>
            {habilidades.length === 0 ? (
              <p className="text-xs text-dex-muted">Aún no hay habilidades creadas.</p>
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
              <ul className="max-h-56 space-y-1 overflow-y-auto pr-1">
                {filtrarHabilidades(habilidades, filtro, b.habilidades, (h) => vistaPrevia(borradorDe(h)) ?? "").map((h) => {
                  const marcada = b.habilidades.includes(h.id);
                  const motivo = tipo === "escenario" ? motivoHabilidadDeEscenario(h) : null;
                  return (
                    <li key={h.id}>
                      <label className="flex items-start gap-2 text-sm text-dex-ink">
                        <input
                          type="checkbox"
                          className="mt-1"
                          checked={marcada}
                          disabled={!marcada && (Boolean(motivo) || b.habilidades.length >= MAX_HABILIDADES_POR_CARTA)}
                          onChange={() => alternarHabilidad(h.id)}
                        />
                        <span className={motivo && !marcada ? "opacity-60" : undefined}>
                          <b>{h.nombre}</b>
                          {h.id < 0 && (
                            <span className="ml-1 text-xs text-dex-accent">(de la carta: se agrega al catálogo al guardar)</span>
                          )}
                          <span className="block text-xs text-dex-ink/75">{vistaPrevia(borradorDe(h))}</span>
                          {motivo && <span className="block text-xs text-amber-200">{motivo}</span>}
                        </span>
                      </label>
                    </li>
                  );
                })}
              </ul>
              </>
            )}
          </fieldset>
        )}

        <fieldset className="space-y-2">
          <legend className="text-xs uppercase tracking-[0.14em] text-dex-muted">Palabras clave (hasta 3)</legend>
          {tipo === "hechizo" && (
            <p className="text-xs text-dex-muted">
              Clipped deja jugar el Canje al defender, antes de decidir el bloqueo. Contra-efecto deja descartarlo desde
              la mano para anular lo que active el rival (sirve aunque el Canje no tenga efectos).
            </p>
          )}
          <SelectorClaves claves={b.claves} onCambio={(claves) => setB({ ...b, claves })} />
        </fieldset>

        {tipo === "arma" && (
          <fieldset className="space-y-2">
            <legend className="text-xs uppercase tracking-[0.14em] text-dex-muted">Portador</legend>
            {b.portador ? (
              <p className="flex flex-wrap items-center gap-2 text-sm text-dex-ink">
                Solo la equipa <b>{b.portadorNombre ?? b.portador}</b>
                <button
                  type="button"
                  className={ghostButton}
                  onClick={() => setB({ ...b, portador: null, portadorNombre: null })}
                >
                  Cualquier VTuber
                </button>
              </p>
            ) : (
              <>
                <p className="text-xs text-dex-muted">
                  Cualquier VTuber la puede equipar. Elige uno para que sea solo suya (como las Insignias legendarias).
                </p>
                <BuscadorDePortador token={token} onElegir={(slug, nombre) => setB({ ...b, portador: slug, portadorNombre: nombre })} />
              </>
            )}
          </fieldset>
        )}

        <fieldset className="space-y-2">
          <legend className="text-xs uppercase tracking-[0.14em] text-dex-muted">Arte</legend>
          <p className="text-xs text-dex-muted">
            Se recorta a la carta (720×1008, anclado arriba) y se guarda como WebP.{" "}
            {tipo === "vtuber" ? "Sin arte se dibuja la inicial del nombre." : `Sin arte se dibuja el icono de ${nombreTipo}.`}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <label className={`${ghostButton} cursor-pointer`}>
              Subir archivo
              <input
                type="file"
                accept="image/*"
                className="sr-only"
                disabled={cargandoArte}
                onChange={(ev) => {
                  const file = ev.target.files?.[0];
                  ev.target.value = "";
                  if (file) {
                    void ponerArte(() => arteDeArchivo(file));
                  }
                }}
              />
            </label>
            {arte.tipo !== "ninguna" && (
              <button type="button" className={ghostButton} onClick={() => setArte({ tipo: "ninguna" })}>
                Quitar arte
              </button>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            <input
              className={`${inputClass} min-w-[14rem] flex-1`}
              value={urlArte}
              onChange={(ev) => setUrlArte(ev.target.value)}
              placeholder="…o pega la URL de una imagen"
              aria-label="URL del arte"
            />
            <button
              type="button"
              className={ghostButton}
              disabled={cargandoArte || !/^https?:\/\/|^\//.test(urlArte.trim())}
              onClick={() => void ponerArte(() => arteDeUrl(urlArte.trim()))}
            >
              Usar URL
            </button>
          </div>
          {cargandoArte && <p className="text-xs text-dex-muted">Convirtiendo la imagen…</p>}
          {errorArte && <p className="text-xs text-red-300">{errorArte}</p>}
          {arte.tipo === "nueva" && <p className="text-xs text-dex-muted">El arte nuevo se sube al guardar.</p>}
          {arte.tipo !== "ninguna" && (
            <ControlesDeEncuadre valor={b.encuadre ?? null} onCambio={(encuadre) => setB({ ...b, encuadre })} />
          )}
        </fieldset>

        <div className="flex flex-wrap gap-2">
          <button type="submit" className={primaryButton} disabled={ocupado || cargandoArte}>
            {arma || diseno ? "Guardar cambios" : `Crear ${nombreTipo}`}
          </button>
          <button type="button" className={ghostButton} onClick={onCerrar}>
            Cancelar
          </button>
        </div>
      </div>

      <div className="flex flex-col items-center gap-2">
        <p className="text-[11px] uppercase tracking-[0.14em] text-dex-muted">Así quedará</p>
        {previa ? <CartaPrevia def={previa} /> : <p className="text-xs text-dex-muted">Completa los efectos…</p>}
      </div>
    </form>
  );
}

/** Busca una ficha del catálogo para dejarla como única portadora del Arma. */
function BuscadorDePortador({
  token,
  onElegir,
}: Readonly<{ token: string; onElegir: (slug: string, nombre: string) => void }>) {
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
        .adminList(token, { q: texto, perPage: 6 }, control.signal)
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
      <input
        className={inputClass}
        value={q}
        onChange={(ev) => setQ(ev.target.value)}
        placeholder="Busca el VTuber portador por nombre o #número"
        aria-label="Buscar portador"
      />
      {resultados.length > 0 && (
        <ul className="absolute z-10 mt-1 w-full overflow-hidden rounded-lg border border-dex-line bg-dex-void shadow-xl">
          {resultados.map((c) => (
            <li key={c.slug}>
              <button
                type="button"
                className="w-full px-3 py-2 text-left text-sm text-dex-ink hover:bg-dex-accent/10"
                onClick={() => {
                  onElegir(c.slug, c.name);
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
