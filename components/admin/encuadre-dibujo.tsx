// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
"use client";
/**
 * ENCUADRE del dibujo en el mantenedor: mover el personaje en horizontal y vertical y hacerle zoom,
 * con la carta dibujada al lado (Ritcher Code vía mad, 2026-12-18: «modificar las imágenes de las
 * cartas para alinear los dibujos»).
 *
 * - `ControlesDeEncuadre`: los tres deslizadores y «Restablecer». Los usan las fichas del catálogo
 *   (paso «Imágenes» del asistente) y las cartas creadas (pestaña de cartas del TCG).
 * - `PreviaDelCatalogo`: la cara de la carta del catálogo con el MISMO dibujo que su textura 3D
 *   (`drawCardFront`), así lo que se ve aquí es lo que se verá en la ficha.
 * - `EncuadreDeFicha`: el panel del asistente, con las dos vistas (catálogo y juego) y el arte PROPIO de
 *   la carta del juego: el VTuber (`ArteTcgDeFicha`) y el fondo (`FondoTcgDeFicha`).
 *
 * Nada se guarda al mover un deslizador: el encuadre vive en el formulario y viaja con «Guardar», como
 * cualquier otro campo de la ficha (o de la carta creada).
 */
import { useEffect, useRef, useState } from "react";

import { drawCardFront, loadImage } from "@/components/card-texture";
import { ApiError, api } from "@/lib/api";
import { ErrorDeImagen, normalizarImagenDeSolicitud } from "@/lib/imagen-cliente";
import { cartaDeFicha, type FichaTcg } from "@/lib/tcg/cartas";
import type { Encuadre, VtuberCard } from "@/lib/types";
import { urlDelLibro } from "@/lib/variante-libro.mjs";
import { ENCUADRE_NEUTRO, LIMITES_DE_ENCUADRE, esEncuadreNeutro } from "@/shared/encuadre.mjs";

import { CartaPrevia } from "./tcg-carta-previa";
import { ghostButton } from "./ui";

const CAMPOS = ["x", "y", "zoom"] as const;

/** Cómo se lee cada valor junto a su deslizador: desplazamiento en % y zoom como multiplicador. */
function textoDe(campo: (typeof CAMPOS)[number], valor: number): string {
  if (campo === "zoom") {
    return `×${valor.toFixed(2)}`;
  }
  const pct = Math.round(valor * 1000) / 10;
  return `${pct > 0 ? "+" : ""}${pct} %`;
}

const AYUDA: Record<(typeof CAMPOS)[number], string> = {
  x: "Negativo lo lleva a la izquierda; positivo, a la derecha.",
  y: "Negativo lo sube; positivo lo baja.",
  zoom: "Menos de 1 lo achica; más de 1 lo acerca.",
};

/**
 * Los tres deslizadores. `valor` `null` = el encuadre de siempre. Devuelve `null` cuando se vuelve al
 * neutro, así un formulario sin cambios no manda nada al guardar.
 */
export function ControlesDeEncuadre({
  valor,
  onCambio,
  deshabilitado = false,
}: Readonly<{
  valor: Encuadre | null;
  onCambio: (encuadre: Encuadre | null) => void;
  deshabilitado?: boolean;
}>) {
  const actual = valor ?? ENCUADRE_NEUTRO;
  const cambiar = (campo: (typeof CAMPOS)[number], n: number) => {
    const siguiente = { ...actual, [campo]: n };
    onCambio(esEncuadreNeutro(siguiente) ? null : siguiente);
  };
  return (
    <fieldset className="space-y-3" disabled={deshabilitado}>
      <legend className="text-xs uppercase tracking-[0.14em] text-dex-muted">Encuadre del dibujo</legend>
      {CAMPOS.map((campo) => {
        const { min, max, paso, etiqueta } = LIMITES_DE_ENCUADRE[campo];
        const id = `encuadre-${campo}`;
        return (
          <div key={campo}>
            <div className="flex items-baseline justify-between text-sm">
              <label htmlFor={id} className="font-semibold">
                {etiqueta}
              </label>
              <output htmlFor={id} className="tabular-nums text-dex-muted" data-testid={`${id}-valor`}>
                {textoDe(campo, actual[campo])}
              </output>
            </div>
            <input
              id={id}
              type="range"
              min={min}
              max={max}
              step={paso}
              value={actual[campo]}
              onChange={(ev) => cambiar(campo, Number(ev.target.value))}
              className="w-full accent-[var(--color-dex-accent,#f0c24b)]"
              aria-describedby={`${id}-ayuda`}
            />
            <p id={`${id}-ayuda`} className="text-xs text-dex-muted">
              {AYUDA[campo]}
            </p>
          </div>
        );
      })}
      <button
        type="button"
        className={ghostButton}
        onClick={() => onCambio(null)}
        disabled={deshabilitado || esEncuadreNeutro(valor)}
      >
        Restablecer
      </button>
    </fieldset>
  );
}

const ANCHO_PREVIA = 360;

/**
 * La cara de la carta del catálogo (superficie, personaje, título y marca) con el encuadre dado. Las
 * imágenes se cargan una vez por URL; mover un deslizador solo vuelve a dibujar.
 */
export function PreviaDelCatalogo({ card }: Readonly<{ card: VtuberCard }>) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [fuentes, setFuentes] = useState<{
    art: HTMLImageElement | null;
    logo: HTMLImageElement | null;
    background: HTMLImageElement | null;
  } | null>(null);
  const urlArte = card.images.character ?? card.images.card ?? "";
  const urlLogo = card.images.logo ?? "";
  const urlFondo = card.images.background ?? "";

  useEffect(() => {
    let vigente = true;
    // La variante del libro (512): esta vista mide 360 de ancho, el original sería bajar de más.
    void Promise.all([urlArte, urlLogo, urlFondo].map((u) => loadImage(u ? urlDelLibro(u) : ""))).then(
      ([art, logo, background]) => {
        if (vigente) {
          setFuentes({ art, logo, background });
        }
      },
    );
    return () => {
      vigente = false;
    };
  }, [urlArte, urlLogo, urlFondo]);

  useEffect(() => {
    const destino = ref.current;
    const ctx = destino?.getContext("2d");
    if (!destino || !ctx || !fuentes) {
      return;
    }
    // Un cuadro por animación: arrastrar el deslizador dispara muchos cambios seguidos.
    const cuadro = requestAnimationFrame(() => {
      const cara = drawCardFront({ card, ...fuentes, width: ANCHO_PREVIA });
      destino.width = cara.width;
      destino.height = cara.height;
      ctx.drawImage(cara, 0, 0);
    });
    return () => cancelAnimationFrame(cuadro);
  }, [card, fuentes]);

  return (
    <canvas
      ref={ref}
      width={ANCHO_PREVIA}
      height={Math.round(ANCHO_PREVIA * 1.4)}
      className="h-auto w-full max-w-[270px] rounded-xl bg-black/30"
      role="img"
      aria-label={`Vista previa en el catálogo: ${card.name}`}
    />
  );
}

/**
 * El panel del paso «Imágenes»: deslizadores y las dos vistas. La del juego sale de la ficha como la ve
 * el juego (`api.fichaTcg`, con sus stats y habilidades) y el encuadre del formulario encima; si esa
 * vista no está (Express local, ficha sin personaje), se muestra solo la del catálogo.
 */
export function EncuadreDeFicha({
  token,
  card,
  valor,
  onCambio,
}: Readonly<{
  token: string;
  /** La ficha cargada; su `artFrame` se reemplaza por `valor` en las vistas. */
  card: VtuberCard;
  valor: Encuadre | null;
  onCambio: (encuadre: Encuadre | null) => void;
}>) {
  const [fichaTcg, setFichaTcg] = useState<FichaTcg | null>(null);
  /** Sube al cambiar el arte del TCG: vuelve a pedir la ficha como la ve el juego. */
  const [version, setVersion] = useState(0);
  useEffect(() => {
    let vigente = true;
    api
      .fichaTcg(token, card.slug)
      .then((r) => vigente && setFichaTcg(r.ficha))
      .catch(() => vigente && setFichaTcg(null));
    return () => {
      vigente = false;
    };
  }, [token, card.slug, card.images.character, version]);

  if (!card.images.character) {
    return null;
  }
  const conEncuadre: VtuberCard = { ...card, artFrame: valor };
  // Con arte propio del TCG el juego lo dibuja tal cual: el encuadre es de la imagen del catálogo.
  const arteTcg = fichaTcg?.arteTcg ?? null;
  const fondoTcg = fichaTcg?.fondoTcg ?? null;
  const enJuego = fichaTcg ? cartaDeFicha({ ...fichaTcg, encuadre: arteTcg ? null : valor }) : null;
  return (
    <section
      className="space-y-3 rounded-2xl border border-white/10 bg-white/[0.03] p-4"
      data-testid="encuadre-dibujo"
    >
      <p className="text-sm text-dex-muted">
        Alinea el personaje dentro de la carta. Se aplica a la carta del catálogo y a la del juego (salvo que
        la del juego tenga arte propio), y se guarda con el resto de la ficha.
      </p>
      <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_auto_auto]">
        <ControlesDeEncuadre valor={valor} onCambio={onCambio} />
        <figure className="space-y-1">
          <PreviaDelCatalogo card={conEncuadre} />
          <figcaption className="text-center text-xs text-dex-muted">Catálogo</figcaption>
        </figure>
        {enJuego ? (
          <figure className="space-y-1">
            <CartaPrevia def={enJuego} />
            <figcaption className="text-center text-xs text-dex-muted">{arteTcg || fondoTcg ? `Juego (${[arteTcg && "VTuber propio", fondoTcg && "fondo propio"].filter(Boolean).join(" y ")})` : "Juego"}</figcaption>
          </figure>
        ) : null}
      </div>
      {fichaTcg ? (
        <>
          <ArteTcgDeFicha token={token} slug={card.slug} actual={arteTcg} onCambio={() => setVersion((v) => v + 1)} />
          <FondoTcgDeFicha token={token} slug={card.slug} actual={fondoTcg} onCambio={() => setVersion((v) => v + 1)} />
        </>
      ) : null}
    </section>
  );
}

const MENSAJE_DE_IMAGEN: Record<string, string> = {
  tipo: "Ese archivo no es una imagen que el navegador sepa abrir.",
  peso: "La imagen pesa más de 40 MB.",
  chica: "La imagen es muy chica: necesita al menos 300 px de lado.",
  grande: "La imagen no cabe en 900 KB ni comprimida. Prueba con otra.",
  navegador: "Este navegador no puede convertir la imagen. Prueba con otro.",
};

/** Textos y llamadas de cada capa propia de la carta del juego: el VTuber (arte) y el fondo. */
const CAPAS_TCG = {
  vtuber: {
    testid: "arte-tcg",
    titulo: "Arte propio para la carta del juego",
    ayuda:
      "Sube un PNG diseñado para la carta del TCG: proporción de carta (ideal 720×1008), con el personaje arriba, porque la parte de abajo la cubre el texto. Se respeta la transparencia y solo cambia la carta del juego. Se guarda al subirlo.",
    subir: "Subir arte del juego",
    cambiar: "Cambiar arte del juego",
    quitar: "Quitar arte del juego",
    guardado: "Arte del juego guardado.",
    quitado: "La carta del juego vuelve a usar la imagen del catálogo.",
    fallo: "No se pudo guardar el arte.",
    subirApi: (token: string, slug: string, imagen: Blob) => api.subirArteTcg(token, slug, imagen),
    quitarApi: (token: string, slug: string) => api.quitarArteTcg(token, slug),
  },
  fondo: {
    testid: "fondo-tcg",
    titulo: "Fondo propio para la carta del juego",
    ayuda:
      "Sube una imagen para el fondo de la carta del TCG (ideal 720×1008): va detrás del VTuber, así que un VTuber con transparencia la deja ver. Solo cambia la carta del juego. Se guarda al subirlo.",
    subir: "Subir fondo del juego",
    cambiar: "Cambiar fondo del juego",
    quitar: "Quitar fondo del juego",
    guardado: "Fondo del juego guardado.",
    quitado: "La carta del juego vuelve al fondo del catálogo.",
    fallo: "No se pudo guardar el fondo.",
    subirApi: (token: string, slug: string, imagen: Blob) => api.subirFondoTcg(token, slug, imagen),
    quitarApi: (token: string, slug: string) => api.quitarFondoTcg(token, slug),
  },
} as const;

type PropsDeCapa = Readonly<{ token: string; slug: string; actual: string | null; onCambio: () => void }>;

/**
 * Arte PROPIO de la carta del juego (mad, 2026-12-18): en la carta del TCG el texto ocupa la parte de
 * abajo y el personaje del catálogo queda tapado, así que se puede subir un PNG diseñado para ella. Solo
 * cambia la carta del juego (la del catálogo sigue con su imagen). Se guarda al subirlo, aparte de la ficha
 * (es dato del juego): el navegador lo deja en WebP 720×1008 como el arte de las cartas creadas, con su
 * transparencia.
 */
export const ArteTcgDeFicha = (props: PropsDeCapa) => <CapaTcgDeFicha capa="vtuber" {...props} />;

/**
 * Fondo PROPIO de la carta del juego (mad, 2026-12-19: «poder modificar el VTuber y el fondo»): va
 * detrás del VTuber y reemplaza, solo en el juego, el fondo de la ficha.
 */
export const FondoTcgDeFicha = (props: PropsDeCapa) => <CapaTcgDeFicha capa="fondo" {...props} />;

function CapaTcgDeFicha({ capa, token, slug, actual, onCambio }: PropsDeCapa & { capa: keyof typeof CAPAS_TCG }) {
  const t = CAPAS_TCG[capa];
  const [ocupado, setOcupado] = useState(false);
  const [mensaje, setMensaje] = useState<{ tipo: "ok" | "error"; texto: string } | null>(null);

  const trabajar = async (trabajo: () => Promise<unknown>, ok: string) => {
    setOcupado(true);
    setMensaje(null);
    try {
      await trabajo();
      setMensaje({ tipo: "ok", texto: ok });
      onCambio();
    } catch (e) {
      const texto =
        e instanceof ErrorDeImagen
          ? (MENSAJE_DE_IMAGEN[e.codigo] ?? e.message)
          : e instanceof ApiError
            ? e.message
            : t.fallo;
      setMensaje({ tipo: "error", texto });
    } finally {
      setOcupado(false);
    }
  };

  return (
    <div className="space-y-2 border-t border-white/10 pt-3" data-testid={t.testid}>
      <p className="text-sm font-semibold text-dex-ink">{t.titulo}</p>
      <p className="text-xs text-dex-muted">{t.ayuda}</p>
      <div className="flex flex-wrap items-center gap-2">
        <label className={`${ghostButton} ${ocupado ? "pointer-events-none opacity-60" : "cursor-pointer"}`}>
          {actual ? t.cambiar : t.subir}
          <input
            type="file"
            accept="image/png,image/webp,image/*"
            className="sr-only"
            disabled={ocupado}
            aria-label={t.titulo}
            onChange={(ev) => {
              const file = ev.target.files?.[0];
              ev.target.value = "";
              if (file) {
                void trabajar(async () => t.subirApi(token, slug, await normalizarImagenDeSolicitud(file, "character")), t.guardado);
              }
            }}
          />
        </label>
        {actual && (
          <button type="button" className={ghostButton} disabled={ocupado} onClick={() => void trabajar(() => t.quitarApi(token, slug), t.quitado)}>
            {t.quitar}
          </button>
        )}
      </div>
      {ocupado && <p className="text-xs text-dex-muted">Guardando…</p>}
      {mensaje && (
        <p role="status" className={`text-xs ${mensaje.tipo === "ok" ? "text-emerald-300" : "text-red-300"}`}>
          {mensaje.texto}
        </p>
      )}
    </div>
  );
}
