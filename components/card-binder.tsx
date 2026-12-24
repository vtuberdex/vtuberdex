// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
"use client";
/**
 * El libro de cartas del catálogo: las 8 cartas de la página en UNA escena WebGL, como
 * un álbum abierto con dos hojas de 4 fundas, y el paso de página como una hoja que
 * gira alrededor del lomo.
 *
 * POR QUÉ UN SOLO CANVAS (y no la grilla de 8 `HoloCard`)
 * -----------------------------------------------------
 * Cada `HoloCard` creaba su propio contexto WebGL con renderer, framebuffers a DPR 1.8,
 * PMREM del entorno y copia del `metal-env.webp`; la memoria crecía por carta y el
 * navegador destruye contextos al pasar de 16. Aquí hay un contexto para las ocho: un
 * renderer, un entorno prefiltrado (`useSharedCardEnv`), una geometría del cuerpo, un
 * programa de shader (three lo cachea por fuente). Las cartas son `CardMeshes` con sus
 * propios uniforms, igual que en la ficha, así que el holograma es el mismo.
 *
 * CÓMO SE PASA DE PÁGINA
 * ----------------------
 * El estado de la página sigue siendo la URL (`?page=`): el libro solo pide `onPage`.
 * Cuando `page` cambia, se guarda qué cartas se estaban viendo (`outgoing`) y se arma
 * un giro: la hoja del lado de origen se levanta con esas cartas en su cara y las
 * entrantes en su dorso (`planPlacements`), y las hojas fijas muestran lo que queda
 * destapado. Las cartas entrantes ya se montan DURANTE el giro, en el dorso, con la
 * misma `key` que tendrán después en su funda fija: al terminar solo cambia qué matriz
 * las coloca, no se remontan ni regeneran texturas. Si la API aún no respondió, la hoja
 * se queda en pie (`holdProgress`) y sigue cuando llegan los datos.
 *
 * CELULAR (`single`, lo decide el catálogo por viewport): cada página son 4 cartas que
 * viven en la hoja DERECHA, la cámara encuadra solo esa hoja y la izquierda queda vacía.
 * Avanzar gira la hoja derecha con las cartas salientes en su cara (se va por la
 * izquierda) y destapa las entrantes; retroceder trae la hoja izquierda de vuelta con las
 * entrantes en su dorso. Es la misma escena y la misma mecánica del libro de 8.
 *
 * ENTRADA: flechas del teclado, botones a los lados y gesto horizontal (toque o
 * arrastre) sobre el libro. Un toque corto sobre una carta abre su ficha (lo decide
 * `delta` del evento de R3F: si el puntero se movió más de `tapSlopPx`, fue un gesto).
 *
 * SIN WEBGL (GPU apagada o bloqueada en el navegador) el libro se ve en 2D: `libro-plano.tsx`, con las
 * mismas cartas en los mismos huecos. No se detecta de antemano: se intenta la escena y, si no se puede
 * crear, se baja el respaldo en su propio chunk, así quien tiene GPU no paga nada por él. Si el contexto
 * se PIERDE, el canvas se remonta (`webgl-recovery.ts`) y solo tras varios intentos se pasa al 2D.
 *
 * ACCESIBILIDAD: el canvas no expone las cartas al lector de pantalla, así que se añade una lista
 * `sr-only` de enlaces (también es lo que ve un rastreador sin JS).
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";

import { marcarAbriendo } from "@/lib/abriendo-detalle";
import { useI18n } from "@/lib/i18n";
import type { VtuberCard } from "@/lib/types";
import * as CFG from "@/components/card3d-config";
import { BINDER } from "@/components/card3d-config";
import { loadImage } from "@/components/card-texture/imagen";
import { METAL_ENV_URL } from "@/components/metal-env-url";
import { WebGLBoundary } from "@/components/webgl-boundary";
import { esFichaDeteriorada } from "@/lib/premium";
import { useWebGLRecovery } from "@/components/webgl-recovery";
import {
  bookDimensions,
  planPlacements,
  type FlipDir,
  type Side,
} from "@/components/card-binder-layout";

/**
 * La escena 3D (three + R3F, ~230 KB comprimidos) va en su PROPIO chunk. Antes el libro la importaba
 * directo y three entraba en el JS de la ruta `/`: cualquier página con un enlace al catálogo lo bajaba
 * al precargarlo (medido 2026-11-19: `/terminos` bajaba 572 KB de JS en vez de ~225). Aquí no hay
 * nada que adelantar en el servidor (el canvas se monta tras hidratar), así que `ssr: false`; mientras
 * llega, se ve la misma caja vacía con la proporción del libro que antes de hidratar.
 */
const importarEscena = () => import("@/components/card-binder-escena");
const BinderLienzo = dynamic(importarEscena, { ssr: false });
const LibroPlano = dynamic(() => import("@/components/libro-plano"), { ssr: false });

/**
 * Pide la escena y el reflejo del metal en el PRIMER render del navegador. Antes la escena salía al montar el
 * lienzo, detrás de las imágenes de las cartas, y el reflejo no se pedía hasta que la escena arrancaba: en un
 * celular con red lenta las cartas ya estaban bajadas y el libro seguía vacío (`docs/rendimiento-movil.md`).
 * Un fallo aquí no importa: el lienzo repite la petición y ahí sí se ve el error.
 */
function adelantarEscena(): null {
  if (typeof window !== "undefined") {
    importarEscena().catch(() => undefined);
    loadImage(METAL_ENV_URL).catch(() => undefined);
  }
  return null;
}

export interface CardBinderProps {
  items: VtuberCard[];
  /** Página actual según la URL (cambia ANTES de que lleguen los datos). */
  page: number;
  pageCount: number;
  /** Hay una petición en vuelo: durante un giro, la hoja espera; sin giro, el libro se atenúa. */
  loading: boolean;
  onPage: (page: number) => void;
  /** Modo de una hoja (celular): `items` son 4 cartas y van en la hoja derecha. */
  single?: boolean;
  /**
   * Columnas de cada hoja (las decide el catálogo por el hueco disponible, ver
   * `columnasParaProporcion`): con 3 o 4 el libro llena el ancho en vez de dejar franjas vacías.
   */
  columnas?: number;
}

/** Hoja que encuadra la cámara: `null` es el libro abierto entero. */
export type Focus = Side | null;

export interface Flip {
  dir: FlipDir;
  outgoing: VtuberCard[];
  /**
   * El array de `items` que había al empezar: la página entrante «ha llegado» cuando
   * `items` es OTRO array. No sirve mirar `loading`: en el render en que cambia la URL
   * el hook aún no puso `loading = true`, así que por un render las cartas viejas se
   * leían como entrantes y la hoja arrancaba con las cartas equivocadas.
   */
  pending: VtuberCard[];
  token: number;
}

/* ----------------------------------------------------------------------------
 * Componente público.
 * ------------------------------------------------------------------------- */

const isTypingTarget = (target: EventTarget | null) => {
  const el = target as HTMLElement | null;
  if (!el || typeof el.tagName !== "string") {
    return false;
  }
  const tag = el.tagName.toUpperCase();
  return (
    tag === "INPUT" ||
    tag === "TEXTAREA" ||
    tag === "SELECT" ||
    el.isContentEditable === true
  );
};

/**
 * ¿Ya se puede mostrar la página entrante? Sin giro, siempre; durante uno, solo cuando llegó
 * OTRO array de `items` (el de la página nueva) y no queda una carga en vuelo.
 */
function paginaEntranteLista(
  flip: Flip | null,
  items: VtuberCard[],
  loading: boolean,
): boolean {
  if (!flip) {
    return true;
  }
  return items !== flip.pending && !loading;
}

export function CardBinder({
  items,
  page,
  pageCount,
  loading,
  onPage,
  single = false,
  columnas: columnasPedidas = BINDER.columns,
}: Readonly<CardBinderProps>) {
  const { t } = useI18n();
  const router = useRouter();
  /**
   * El canvas se monta tras la hidratación: el HTML del servidor (y el primer render del
   * cliente) tienen que coincidir y en el servidor no hay GPU. Ese primer instante es la caja
   * vacía con la proporción del libro, sin nada de respaldo.
   */
  useState(adelantarEscena);
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const recovery = useWebGLRecovery();
  // Calidad FIJA: ancho de textura constante y `dpr={[1, RENDER.dprMax]}` (el DPR del dispositivo, acotado). Sin medición.
  const textureWidth = CFG.TEXTURAS.ancho;
  /** No se pudo crear la escena: el navegador no da WebGL. */
  const [sinWebgl, setSinWebgl] = useState(false);
  const plano = sinWebgl || recovery.failed;
  const threeD = mounted && recovery.canRender && !plano;

  // En una hoja, la cámara mira siempre la derecha: ahí viven las 4 cartas de la página.
  const focus: Focus = single ? "right" : null;
  // En una hoja (celular) no hay ancho que llenar: siempre las columnas de serie.
  const columnas = single ? BINDER.columns : columnasPedidas;

  const [flip, setFlip] = useState<Flip | null>(null);
  const previousPage = useRef(page);
  const shown = useRef(items);
  const tokens = useRef(0);

  // Lo que el usuario está VIENDO: solo se actualiza con datos completos, así que al
  // cambiar de página sigue valiendo como «cartas salientes» aunque haya una carga a medias.
  useEffect(() => {
    if (!loading) {
      shown.current = items;
    }
  }, [items, loading]);

  useEffect(() => {
    if (page === previousPage.current) {
      return;
    }
    const dir: FlipDir = page > previousPage.current ? 1 : -1;
    previousPage.current = page;
    if (!threeD) {
      return;
    }
    tokens.current += 1;
    setFlip({
      dir,
      outgoing: shown.current,
      pending: items,
      token: tokens.current,
    });
  }, [page, threeD, items]);

  useEffect(() => {
    if (!threeD && flip) {
      setFlip(null);
    }
  }, [threeD, flip]);

  const onFlipEnd = useCallback((token: number) => {
    setFlip((current) => (current?.token === token ? null : current));
  }, []);

  /** ¿Se puede avanzar/retroceder? (botones y teclas lo comparten). */
  const canGo = useCallback(
    (dir: FlipDir) => {
      const next = page + dir;
      return next >= 1 && next <= pageCount;
    },
    [page, pageCount],
  );

  const go = useCallback(
    (dir: FlipDir) => {
      if (flip || !canGo(dir)) {
        return false;
      }
      onPage(page + dir);
      return true;
    },
    [flip, canGo, page, onPage],
  );

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (
        event.defaultPrevented ||
        event.altKey ||
        event.ctrlKey ||
        event.metaKey
      ) {
        return;
      }
      if (isTypingTarget(event.target)) {
        return;
      }
      // `go` solo se llama con la flecha que toca: el cortocircuito evita girar en el otro sentido.
      const avanzo =
        (event.key === "ArrowRight" && go(1)) ||
        (event.key === "ArrowLeft" && go(-1));
      if (avanzo) {
        event.preventDefault();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [go]);

  const gesture = useRef<{ x: number; y: number; id: number } | null>(null);
  const onPointerDown = (event: React.PointerEvent) => {
    if (event.button !== 0) {
      return;
    }
    gesture.current = {
      x: event.clientX,
      y: event.clientY,
      id: event.pointerId,
    };
  };
  /** El último gesto pasó de página: el `click` que el navegador manda detrás no abre la carta (solo en 2D). */
  const pasoPagina = useRef(false);
  const onPointerUp = (event: React.PointerEvent) => {
    const start = gesture.current;
    gesture.current = null;
    pasoPagina.current = false;
    if (start?.id !== event.pointerId) {
      return;
    }
    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    if (
      Math.abs(dx) < BINDER.swipeMinPx ||
      Math.abs(dx) <= Math.abs(dy) * 1.2
    ) {
      return;
    }
    pasoPagina.current = true;
    go(dx < 0 ? 1 : -1);
  };
  const onPointerCancel = () => {
    gesture.current = null;
  };

  // Una ficha deteriorada (baja) no tiene página: tocarla no lleva a ninguna parte.
  // Al abrir una carta se levanta «Accediendo al detalle» (`components/abriendo-detalle.tsx`, en el
  // layout: este libro se desmonta al navegar y se llevaría el aviso consigo).
  const onOpen = useCallback(
    (card: VtuberCard) => {
      if (esFichaDeteriorada(card)) {
        return;
      }
      marcarAbriendo();
      router.push(`/v/${card.slug}`);
    },
    [router],
  );

  // Durante un giro, la página entrante no se muestra hasta que sus datos llegan (otro
  // array de `items` y sin carga en vuelo); sin giro (cambio de filtros) se mantiene lo
  // visible, atenuado, para no parpadear.
  const arrived = paginaEntranteLista(flip, items, loading);
  const placements = useMemo(
    () =>
      planPlacements(arrived ? items : [], flip, {
        singleSheet: single,
        columnas,
      }),
    [arrived, items, flip, single, columnas],
  );
  const { spreadW, pageW, pageH } = bookDimensions(columnas);
  const frameW = focus ? pageW : spreadW;
  // La hoja del celular lleva siempre las columnas de serie, sean cuales sean las del libro abierto.
  const hoja = bookDimensions(BINDER.columns);

  const arrowClass =
    "absolute top-1/2 z-10 -translate-y-1/2 rounded-full border border-dex-line bg-dex-void/70 p-2 text-xl leading-none text-dex-muted backdrop-blur transition-colors hover:border-dex-accent/60 hover:text-dex-ink disabled:cursor-not-allowed disabled:opacity-30";

  return (
    <section
      aria-label={t("libro.etiqueta", { page, total: pageCount })}
      data-testid="card-binder"
      data-flipping={String(flip !== null)}
      data-single={String(single)}
      data-columnas={columnas}
    >
      <div
        className="caja-libro relative mx-auto select-none"
        style={
          {
            // La caja (`.caja-libro`, globals.css) elige entre las dos proporciones por ancho de pantalla: así
            // el HTML del servidor ya reserva la del celular y la página no salta al hidratar.
            "--proporcion-libro": spreadW / pageH,
            "--proporcion-hoja": hoja.pageW / hoja.pageH,
            touchAction: "pan-y",
            opacity: loading && !flip ? 0.6 : 1,
            transition: "opacity 200ms",
          } as React.CSSProperties
        }
        onPointerDown={onPointerDown}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerCancel}
      >
        {plano ? (
          <LibroPlano
            items={items}
            single={single}
            columnas={columnas}
            seAbre={() => {
              if (pasoPagina.current) {
                return false;
              }
              marcarAbriendo();
              return true;
            }}
          />
        ) : (
          <WebGLBoundary fallback={null} alFallar={() => setSinWebgl(true)}>
            {threeD && (
              <BinderLienzo
                key={recovery.canvasKey}
                alCrear={recovery.attach}
                aspecto={frameW / pageH}
                placements={placements}
                flip={flip}
                ready={arrived}
                focus={focus}
                textureWidth={textureWidth}
                columnas={columnas}
                onFlipEnd={onFlipEnd}
                onOpen={onOpen}
              />
            )}
          </WebGLBoundary>
        )}
        {/* En 2D las cartas ya son enlaces: la lista los anunciaría dos veces. */}
        {plano ? null : (
          <ul className="sr-only">
            {items
              .filter((card) => !esFichaDeteriorada(card))
              .map((card) => (
                <li key={card.id}>
                  <Link
                    href={`/v/${card.slug}`}
                    data-testid="binder-link"
                    data-dex={card.dexNumber}
                  >
                    {card.name}, VTuber número {card.dexNumber}
                  </Link>
                </li>
              ))}
          </ul>
        )}

        <button
          type="button"
          className={`${arrowClass} left-1`}
          onClick={() => go(-1)}
          disabled={!canGo(-1)}
          aria-label={t("libro.anterior")}
        >
          ‹
        </button>
        <button
          type="button"
          className={`${arrowClass} right-1`}
          onClick={() => go(1)}
          disabled={!canGo(1)}
          aria-label={t("libro.siguiente")}
        >
          ›
        </button>
      </div>
      <p className="mt-1 text-center font-mono text-xs text-dex-muted">
        {t("libro.pagina", { page, total: pageCount })}
        <span className="hidden sm:inline">
          {" "}
          · ← → o desliza para pasar de página
        </span>
      </p>
      {plano ? (
        <p role="status" className="mt-1 text-center text-xs text-dex-muted">
          {t("libro.plano")}{" "}
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="text-dex-ink underline underline-offset-2 hover:text-dex-accent"
          >
            {t("libro.recargar")}
          </button>
        </p>
      ) : null}
    </section>
  );
}

export default CardBinder;
