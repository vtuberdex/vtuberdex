// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
"use client";
/**
 * Armas (Accesorios) creadas en el mantenedor (mad, 2026-12-16: «crear nuevas armas con imágenes y
 * efectos»). Cada una entra al juego como carta de apoyo `ARM-<id>`: aparece en el constructor de mazos,
 * en los mazos al azar (IA y salas) y la IA sabe jugarla.
 *
 *  - Bonus de Salud/Ataque/Defensa al equiparla y Coste.
 *  - Efectos al equiparla (los del catálogo, sin continuos): «Este VTuber» = quien la porta.
 *  - Habilidades del catálogo: las usa quien la porta (al atacar, al recibir daño, auras…).
 *  - Portador: si se elige un VTuber, solo él la puede equipar (las legendarias «de» alguien).
 *  - Arte: archivo o URL; el navegador lo convierte a WebP 720×1008 (el lienzo de la carta), como los
 *    formularios públicos, y se sirve desde la propia web (la mesa 3D no puede usar imágenes sin CORS).
 */
import { useEffect, useMemo, useState } from "react";

import { MAX_EFECTOS, MAX_HABILIDADES_POR_CARTA, RAREZAS } from "@/shared/tcg-habilidades.mjs";
import { ApiError, api, type ArmaTcgAdmin, type ArmaTcgBorrador, type HabilidadTcgAdmin } from "@/lib/api";
import { ErrorDeImagen, normalizarImagenDeSolicitud } from "@/lib/imagen-cliente";
import { avisosDeBalance, cartaDeArmaCreada, type ArmaCreada } from "@/lib/tcg/cartas";
import type { DefCarta, Efecto, Habilidad, Rareza } from "@/lib/tcg/tipos";
import type { FactionRow, VtuberCard } from "@/lib/types";

import { CartaPrevia } from "./tcg-carta-previa";
import { SelectorClaves } from "./tcg-claves";
import { FilaEfecto } from "./tcg-fila-efecto";
import { borradorDe, efectoDeTipo, vistaPrevia } from "./tcg-formulario";
import { Field, ghostButton, inputClass, primaryButton } from "./ui";

type Notify = (tipo: "ok" | "error", texto: string) => void;

/** El arte en edición: el guardado, uno nuevo sin subir todavía o ninguno. */
type Arte = { tipo: "actual"; url: string } | { tipo: "nueva"; blob: Blob; url: string } | { tipo: "ninguna" };

export const ARMA_VACIA: ArmaTcgBorrador = {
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
};

const RAREZA_TEXTO: Record<string, string> = Object.fromEntries(RAREZAS.map((r) => [r.id, r.etiqueta]));

const borradorDeArma = (a: ArmaTcgAdmin): ArmaTcgBorrador => ({
  nombre: a.nombre,
  rareza: a.rareza,
  coste: a.coste,
  salud: a.salud,
  ataque: a.ataque,
  defensa: a.defensa,
  efectos: a.efectos,
  habilidades: a.habilidades,
  claves: a.claves,
  portador: a.portador,
  portadorNombre: a.portadorNombre,
});

/** La carta tal como saldrá en el juego (mismo `cartaDeArmaCreada`), o `null` si el borrador no se puede leer. */
export function cartaDeBorrador(
  b: ArmaTcgBorrador,
  habilidades: HabilidadTcgAdmin[],
  codigo: string,
  imagen: string | null,
): DefCarta | null {
  const porId = new Map(habilidades.map((h) => [h.id, h]));
  try {
    return cartaDeArmaCreada({
      ...b,
      id: 0,
      codigo,
      nombre: b.nombre.trim() || "Arma sin nombre",
      rareza: b.rareza as Rareza,
      efectos: b.efectos as Efecto[],
      habilidades: b.habilidades
        .map((id) => porId.get(id))
        .filter((h): h is HabilidadTcgAdmin => Boolean(h))
        .map((h) => borradorDe(h) as unknown as Omit<Habilidad, "texto">),
      claves: b.claves as ArmaCreada["claves"],
      imagen,
    });
  } catch {
    return null;
  }
}

const MENSAJE_DE_IMAGEN: Record<string, string> = {
  tipo: "Ese archivo no es una imagen que el navegador sepa abrir.",
  peso: "La imagen pesa más de 15 MB.",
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
  factions,
  notify,
  onCambio,
}: Readonly<{
  token: string;
  armas: ArmaTcgAdmin[];
  habilidades: HabilidadTcgAdmin[];
  factions: FactionRow[];
  notify: Notify;
  onCambio: () => Promise<void>;
}>) {
  /** `null` = sin editor; `"nueva"` o el id del Arma que se edita. */
  const [editando, setEditando] = useState<number | "nueva" | null>(null);
  const [confirmarBorrar, setConfirmarBorrar] = useState<number | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const arma = typeof editando === "number" ? (armas.find((a) => a.id === editando) ?? null) : null;

  const borrar = async (a: ArmaTcgAdmin) => {
    setOcupado(true);
    try {
      await api.eliminarArmaTcg(token, a.id);
      notify("ok", `«${a.nombre}» eliminada.`);
      setConfirmarBorrar(null);
      if (editando === a.id) {
        setEditando(null);
      }
      await onCambio();
    } catch (e) {
      notify("error", e instanceof ApiError ? e.message : "No se pudo eliminar el Arma.");
    } finally {
      setOcupado(false);
    }
  };

  return (
    <section aria-labelledby="tcg-armas-titulo">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 id="tcg-armas-titulo" className="text-lg font-bold text-dex-ink">
          Armas creadas
        </h2>
        <button type="button" className={primaryButton} onClick={() => setEditando("nueva")}>
          + Nueva Arma
        </button>
      </div>
      <p className="mb-4 text-xs text-dex-muted">
        Entran al juego como cartas de apoyo: se pueden poner en el mazo y salen en las partidas al azar. Las que
        tienen portador solo las equipa ese VTuber (y solo entran al azar si él está en el mazo).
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
          onListo={async (id) => {
            await onCambio();
            setEditando(id);
          }}
          onCerrar={() => setEditando(null)}
        />
      )}

      {armas.length === 0 ? (
        <p className="rounded-xl border border-dashed border-dex-line p-6 text-center text-sm text-dex-muted">
          Aún no hay Armas creadas. Crea la primera con «+ Nueva Arma».
        </p>
      ) : (
        <ul className="divide-y divide-dex-line rounded-xl border border-dex-line">
          {armas.map((a) => (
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
                    <p className="text-xs text-dex-ink/80">
                      {RAREZA_TEXTO[a.rareza] ?? a.rareza} · Coste {a.coste} · +{a.salud}/+{a.ataque}/+{a.defensa}
                      {a.efectos.length ? ` · ${a.efectos.length} efecto${a.efectos.length === 1 ? "" : "s"}` : ""}
                      {a.habilidades.length ? ` · ${a.habilidades.length} habilidad${a.habilidades.length === 1 ? "" : "es"}` : ""}
                    </p>
                    {a.portador && (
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
    </section>
  );
}

function EditorArma({
  token,
  arma,
  habilidades,
  factions,
  notify,
  ocupado,
  setOcupado,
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
  onListo: (id: number) => Promise<void>;
  onCerrar: () => void;
}>) {
  const [b, setB] = useState<ArmaTcgBorrador>(arma ? borradorDeArma(arma) : ARMA_VACIA);
  const [arte, setArte] = useState<Arte>(arma?.imagen ? { tipo: "actual", url: arma.imagen } : { tipo: "ninguna" });
  const [urlArte, setUrlArte] = useState("");
  const [cargandoArte, setCargandoArte] = useState(false);
  const [errorArte, setErrorArte] = useState<string | null>(null);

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
    () => cartaDeBorrador(b, habilidades, arma?.codigo ?? "ARM-?", arte.tipo === "ninguna" ? null : arte.url),
    [b, habilidades, arma?.codigo, arte],
  );
  const avisos = previa ? avisosDeBalance(previa) : [];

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

  const numero = (campo: "coste" | "salud" | "ataque" | "defensa", etiqueta: string) => (
    <label className="w-20 text-[11px] text-dex-muted">
      {etiqueta}
      <input
        type="number"
        min={0}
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
      const guardada = await api.guardarArmaTcg(token, b, id);
      id = guardada.id;
      if (arte.tipo === "nueva") {
        await api.subirImagenArmaTcg(token, guardada.id, arte.blob);
      } else if (arte.tipo === "ninguna" && arma?.imagen) {
        await api.quitarImagenArmaTcg(token, guardada.id);
      }
      notify("ok", arma ? `«${guardada.nombre}» actualizada.` : `«${guardada.nombre}» creada (${guardada.codigo}).`);
      await onListo(guardada.id);
      onCerrar();
    } catch (e) {
      const texto = e instanceof ApiError ? e.message : "No se pudo guardar el Arma.";
      // Creada pero sin arte: el editor sigue abierto sobre ella para reintentar la imagen.
      notify("error", id && !arma ? `El Arma se creó, pero el arte no se subió: ${texto}` : texto);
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

  return (
    <form
      className="mb-5 grid gap-4 rounded-xl border border-dex-accent/50 bg-dex-void/40 p-4 lg:grid-cols-[minmax(0,1fr)_auto]"
      onSubmit={(ev) => {
        ev.preventDefault();
        void guardar();
      }}
    >
      <div className="min-w-0 space-y-4">
        <h3 className="text-sm font-bold text-dex-ink">{arma ? `Editar ${arma.codigo}` : "Nueva Arma"}</h3>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Nombre">
            <input
              className={inputClass}
              value={b.nombre}
              maxLength={40}
              onChange={(ev) => setB({ ...b, nombre: ev.target.value })}
              placeholder="Micrófono dorado"
            />
          </Field>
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
        </div>

        <fieldset className="space-y-2">
          <legend className="text-xs uppercase tracking-[0.14em] text-dex-muted">Coste y bonus al equiparla</legend>
          <div className="flex flex-wrap gap-2">
            {numero("coste", "Coste")}
            {numero("salud", "+Salud")}
            {numero("ataque", "+Ataque")}
            {numero("defensa", "+Defensa")}
          </div>
          {avisos.length > 0 && (
            <ul role="status" className="space-y-1 rounded-lg border border-amber-400/50 bg-amber-400/10 p-2 text-xs text-amber-200">
              {avisos.map((a) => (
                <li key={a}>⚠ {a}</li>
              ))}
              <li>Puedes guardar igual: es solo un aviso de balance (no cuenta efectos ni habilidades).</li>
            </ul>
          )}
        </fieldset>

        <fieldset className="space-y-2">
          <legend className="text-xs uppercase tracking-[0.14em] text-dex-muted">
            Efectos al equiparla (hasta {MAX_EFECTOS})
          </legend>
          <p className="text-xs text-dex-muted">Se resuelven una vez. «Este VTuber» es quien la porta.</p>
          {b.efectos.map((e, i) => (
            <FilaEfecto
              key={i}
              indice={i}
              efecto={e}
              factions={factions}
              sinContinuos
              onCambio={(nuevo) => setB({ ...b, efectos: b.efectos.map((x, j) => (j === i ? nuevo : x)) })}
              onQuitar={() => setB({ ...b, efectos: b.efectos.filter((_, j) => j !== i) })}
            />
          ))}
          {b.efectos.length < MAX_EFECTOS && (
            <button
              type="button"
              className={ghostButton}
              onClick={() => setB({ ...b, efectos: [...b.efectos, efectoDeTipo("curar")] })}
            >
              + Añadir efecto
            </button>
          )}
        </fieldset>

        <fieldset className="space-y-2">
          <legend className="text-xs uppercase tracking-[0.14em] text-dex-muted">
            Habilidades de quien la porta (hasta {MAX_HABILIDADES_POR_CARTA})
          </legend>
          <p className="text-xs text-dex-muted">
            Del catálogo de arriba. Las «Al entrar» se activan al equiparla; «Al atacar», «Al recibir daño» y «Siempre»
            funcionan mientras la lleve.
          </p>
          {habilidades.length === 0 ? (
            <p className="text-xs text-dex-muted">Aún no hay habilidades creadas.</p>
          ) : (
            <ul className="max-h-56 space-y-1 overflow-y-auto pr-1">
              {habilidades.map((h) => (
                <li key={h.id}>
                  <label className="flex items-start gap-2 text-sm text-dex-ink">
                    <input
                      type="checkbox"
                      className="mt-1"
                      checked={b.habilidades.includes(h.id)}
                      disabled={!b.habilidades.includes(h.id) && b.habilidades.length >= MAX_HABILIDADES_POR_CARTA}
                      onChange={() => alternarHabilidad(h.id)}
                    />
                    <span>
                      <b>{h.nombre}</b>
                      <span className="block text-xs text-dex-ink/75">{vistaPrevia(borradorDe(h))}</span>
                    </span>
                  </label>
                </li>
              ))}
            </ul>
          )}
        </fieldset>

        <fieldset className="space-y-2">
          <legend className="text-xs uppercase tracking-[0.14em] text-dex-muted">Palabras clave (hasta 3)</legend>
          <SelectorClaves claves={b.claves} onCambio={(claves) => setB({ ...b, claves })} />
        </fieldset>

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

        <fieldset className="space-y-2">
          <legend className="text-xs uppercase tracking-[0.14em] text-dex-muted">Arte</legend>
          <p className="text-xs text-dex-muted">
            Se recorta a la carta (720×1008, anclado arriba) y se guarda como WebP. Sin arte se dibuja el icono de Arma.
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
        </fieldset>

        <div className="flex flex-wrap gap-2">
          <button type="submit" className={primaryButton} disabled={ocupado || cargandoArte}>
            {arma ? "Guardar cambios" : "Crear Arma"}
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
