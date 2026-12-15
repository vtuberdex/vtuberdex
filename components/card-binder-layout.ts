// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/**
 * Geometría del libro de cartas: dónde va cada funda, cómo gira la hoja y a qué
 * distancia se pone la cámara. Es matemática pura (sin React, WebGL ni three: las MATRICES están en
 * `card-binder-matrices.ts`, para que el DOM del libro no arrastre three al chunk del catálogo) para que
 * `card-binder-layout.test.ts` la fije sin navegador: jsdom no puede ver la escena,
 * pero sí puede comprobar que una carta de la hoja derecha ATERRIZA exactamente en su
 * funda de la izquierda al terminar el giro.
 *
 * Convenciones:
 *   · El lomo es la recta x = 0, z = 0; la hoja izquierda ocupa x < 0 y la derecha x > 0.
 *   · El plano de las hojas fijas es z = 0 y la cámara mira desde +z.
 *   · Los HUECOS (slots) van en orden de lectura: 0..3 la hoja izquierda (fila a fila),
 *     4..7 la derecha. `items[i]` del catálogo cae en el slot `i`.
 */
import { BINDER, GEOMETRY, RENDER } from "@/components/card3d-config";

export type Side = "left" | "right";
/** Sentido del paso de página: +1 avanza (la hoja derecha gira a la izquierda), -1 retrocede. */
export type FlipDir = 1 | -1;

export const CARD_W = GEOMETRY.cardWidth;
export const CARD_H = GEOMETRY.cardWidth * GEOMETRY.aspect;
/** Cartas visibles en el libro abierto (las dos hojas) con las columnas de serie. */
export const CARDS_PER_SPREAD = BINDER.cardsPerPage * 2;
/** Filas de cada hoja: fijas. Lo que cambia con el ancho es el número de columnas. */
export const FILAS = BINDER.cardsPerPage / BINDER.columns;

/** Cartas de una hoja con `columnas` columnas (4 con las de serie). */
export function cartasPorHoja(columnas: number = BINDER.columns): number {
  return columnas * FILAS;
}

export interface BookDimensions {
  pageW: number;
  pageH: number;
  /** Ancho total con las dos hojas y el lomo. */
  spreadW: number;
  /** Centro en x de la hoja derecha (la izquierda es el opuesto). */
  pageCenterX: number;
}

export function bookDimensions(
  columnas: number = BINDER.columns,
): BookDimensions {
  const rows = FILAS;
  const pageW =
    columnas * CARD_W + (columnas - 1) * BINDER.gap + 2 * BINDER.padding;
  const pageH = rows * CARD_H + (rows - 1) * BINDER.gap + 2 * BINDER.padding;
  return {
    pageW,
    pageH,
    spreadW: pageW * 2 + BINDER.spine,
    pageCenterX: BINDER.spine / 2 + pageW / 2,
  };
}

export interface SlotPosition {
  x: number;
  y: number;
}

/** Lado al que pertenece un slot (0..3 izquierda, 4..7 derecha con las columnas de serie). */
export function slotSide(
  slot: number,
  columnas: number = BINDER.columns,
): Side {
  return slot < cartasPorHoja(columnas) ? "left" : "right";
}

/**
 * Centro de la funda de un slot en el plano del libro.
 *
 * La hoja izquierda es el REFLEJO de la derecha (misma distancia al lomo), pero el
 * orden de lectura no se refleja: el slot 0 es la funda superior izquierda de la hoja
 * izquierda, por eso se calcula la columna sobre el ancho de la hoja y luego se
 * desplaza al lado que toca en vez de negar la x de la derecha.
 */
export function slotPosition(
  slot: number,
  columnas: number = BINDER.columns,
): SlotPosition {
  const { pageW, pageCenterX } = bookDimensions(columnas);
  const local = slot % cartasPorHoja(columnas);
  const col = local % columnas;
  const row = Math.floor(local / columnas);
  const rows = FILAS;
  // Columna medida desde el borde izquierdo de la hoja, centrada en la funda.
  const xInPage =
    -pageW / 2 + BINDER.padding + CARD_W / 2 + col * (CARD_W + BINDER.gap);
  const yTop = ((rows - 1) * (CARD_H + BINDER.gap)) / 2;
  const y = yTop - row * (CARD_H + BINDER.gap);
  const centerX =
    slotSide(slot, columnas) === "left" ? -pageCenterX : pageCenterX;
  return { x: centerX + xInPage, y };
}

/** Las posiciones del libro abierto (8 con las columnas de serie), en orden de slot. */
export function allSlotPositions(
  columnas: number = BINDER.columns,
): SlotPosition[] {
  return Array.from({ length: cartasPorHoja(columnas) * 2 }, (_, slot) =>
    slotPosition(slot, columnas),
  );
}

/** Proporción ancho/alto del libro abierto con `columnas` columnas por hoja. */
export function proporcionDelLibro(columnas: number = BINDER.columns): number {
  const { spreadW, pageH } = bookDimensions(columnas);
  return spreadW / pageH;
}

/**
 * Cuántas columnas por hoja caben en un hueco de proporción `aspecto` (ancho / alto) sin que el
 * libro se encoja: la mayor entre `BINDER.columns` y `BINDER.maxColumns` cuyo libro abierto no es
 * más ancho que el hueco. Con un hueco estrecho o desconocido quedan las de serie.
 */
export function columnasParaProporcion(aspecto: number): number {
  let columnas: number = BINDER.columns;
  for (let c = BINDER.columns + 1; c <= BINDER.maxColumns; c += 1) {
    if (proporcionDelLibro(c) <= aspecto) {
      columnas = c;
    }
  }
  return columnas;
}

/**
 * Curva del giro: arranque y frenada suaves (cúbica), sin rebote. Una hoja de cartón
 * con fundas no vibra al caer, y el rebote haría que las cartas del dorso parecieran
 * «hundirse» en la hoja de destino al final.
 */
export function easeFlip(progress: number): number {
  const p = Math.min(1, Math.max(0, progress));
  return p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
}

/**
 * Ángulo de la hoja (rad) para un progreso y un sentido.
 *
 * El signo importa: con una rotación alrededor de y, la hoja derecha (x > 0) sube hacia
 * la cámara (z > 0) solo si el ángulo es NEGATIVO (z' = -x·sin θ). Con el signo contrario
 * la hoja se hunde en la tapa y el giro se ve «por dentro» del libro. Al retroceder gira
 * la hoja izquierda (x < 0) y el signo se invierte por la misma razón.
 */
export function sheetAngle(dir: FlipDir, progress: number): number {
  return -dir * Math.PI * easeFlip(progress);
}

/**
 * Qué cartas FIJAS tienen que esconderse mientras la hoja gira.
 *
 *   · `uncover`: la carta estaba tapada por la hoja de origen y aparece cuando la hoja
 *     se ha levantado lo bastante (`revealAngle`).
 *   · `cover`: la carta vive en la hoja de destino y la va a tapar la hoja que cae; se
 *     esconde cuando a la hoja le falta menos de `revealAngle` para aterrizar.
 *
 * Sin esto la cara (~0.16 sobre la hoja) atravesaría una hoja casi plana cerca del lomo.
 */
export type RevealRule = "none" | "uncover" | "cover";

export function isStaticCardVisible(rule: RevealRule, theta: number): boolean {
  const turned = Math.abs(theta);
  if (rule === "uncover") {
    return turned > BINDER.revealAngle;
  }
  if (rule === "cover") {
    return Math.PI - turned > BINDER.revealAngle;
  }
  return true;
}

/**
 * Distancia de cámara para que el libro abierto entre COMPLETO en un contenedor de la
 * proporción dada (contain): se calcula la distancia que exige el alto y la que exige
 * el ancho y gana la mayor.
 */
export function fitCameraZ(
  aspect: number,
  fovDeg = GEOMETRY.cameraFov,
  fill = BINDER.cameraFill,
  columnas: number = BINDER.columns,
): number {
  const { spreadW, pageH } = bookDimensions(columnas);
  const halfFov = (fovDeg * Math.PI) / 180 / 2;
  const tan = Math.tan(halfFov);
  const safeAspect = Math.max(0.2, aspect || 1);
  const byHeight = pageH / 2 / tan;
  const byWidth = spreadW / 2 / (tan * safeAspect);
  return Math.max(byHeight, byWidth) / fill;
}

/**
 * Avance del giro en un frame. Devuelve el nuevo progreso. Si la página siguiente aún
 * no está (`ready = false`) se detiene en `holdProgress` con la hoja en pie: cuando
 * lleguen los datos sigue desde ahí, sin salto, porque el progreso se integra por
 * tiempo transcurrido y no por marca de inicio.
 */
export function advanceFlip(
  progress: number,
  deltaSeconds: number,
  ready: boolean,
  /** `prefers-reduced-motion`: la hoja llega de una vez a su tope, sin recorrido. */
  instantaneo = false,
): number {
  const ceiling = ready ? 1 : BINDER.holdProgress;
  if (instantaneo) {
    return ceiling;
  }
  // El delta se recorta: tras un frame de reposo (50 ms) o un hipo del hilo la hoja no debe saltar.
  const next =
    progress + Math.min(deltaSeconds * 1000, RENDER.maxDeltaMs) / BINDER.flipMs;
  return Math.min(ceiling, next);
}

/* ----------------------------------------------------------------------------
 * Reparto de cartas entre hojas durante el giro.
 * ------------------------------------------------------------------------- */

export type CardRole = "static" | "sheet-front" | "sheet-back";

export interface Placement<T> {
  card: T;
  slot: number;
  role: CardRole;
  reveal: RevealRule;
}

interface Identified {
  id: number;
}

/**
 * Qué carta va en qué hoja mientras se pasa de página.
 *
 * Al AVANZAR gira la hoja derecha: su cara lleva las cartas salientes de la derecha y su
 * dorso las entrantes de la izquierda; las salientes de la izquierda se quedan fijas
 * hasta que la hoja cae encima (`cover`) y las entrantes de la derecha esperan debajo
 * de la hoja hasta que se levanta (`uncover`). Al RETROCEDER es el espejo exacto.
 *
 * Las cartas se identifican por `id`, y si una misma carta está en la página saliente
 * y en la entrante (puede pasar al cambiar filtros y página a la vez) gana la entrante:
 * una `key` duplicada en React montaría dos veces la misma carta y sus texturas.
 */
export interface PlacementOptions {
  /**
   * Modo de UNA hoja (celular): las 4 cartas de la página van todas en la hoja DERECHA
   * (slots 4..7) y la izquierda queda vacía. Al avanzar, la hoja derecha gira con las
   * cartas salientes en su cara y deja ver las entrantes debajo; al retroceder, la hoja
   * izquierda (vacía) vuelve con las entrantes en su dorso. Es la misma mecánica del
   * libro de 8 con la mitad izquierda sin cartas.
   */
  singleSheet?: boolean;
  /** Columnas de cada hoja (ver `BINDER.maxColumns`). En una hoja siempre son las de serie. */
  columnas?: number;
}

export function planPlacements<T extends Identified>(
  incoming: readonly T[],
  flip: { dir: FlipDir; outgoing: readonly T[] } | null,
  options: PlacementOptions = {},
): Placement<T>[] {
  const single = options.singleSheet === true;
  const half = cartasPorHoja(single ? BINDER.columns : options.columnas);
  const spread = half * 2;
  const splitLeft = (cards: readonly T[]) =>
    single ? [] : cards.slice(0, half);
  const splitRight = (cards: readonly T[]) =>
    single ? cards.slice(0, half) : cards.slice(half, spread);
  const incomingLeft = splitLeft(incoming);
  const incomingRight = splitRight(incoming);
  if (!flip) {
    return [
      ...incomingLeft.map((card, i) => ({
        card,
        slot: i,
        role: "static" as const,
        reveal: "none" as const,
      })),
      ...incomingRight.map((card, i) => ({
        card,
        slot: half + i,
        role: "static" as const,
        reveal: "none" as const,
      })),
    ];
  }
  const incomingIds = new Set(incoming.map((card) => card.id));
  const outgoing = new Set(
    flip.outgoing.filter((card) => !incomingIds.has(card.id)),
  );
  const outgoingLeft = splitLeft(flip.outgoing).filter((card) =>
    outgoing.has(card),
  );
  const outgoingRight = splitRight(flip.outgoing).filter((card) =>
    outgoing.has(card),
  );

  const place = <U>(
    cards: readonly U[],
    firstSlot: number,
    role: CardRole,
    reveal: RevealRule,
  ): Placement<U>[] =>
    cards.map((card, i) => ({ card, slot: firstSlot + i, role, reveal }));

  if (flip.dir === 1) {
    return [
      ...place(outgoingLeft, 0, "static", "cover"),
      ...place(outgoingRight, half, "sheet-front", "none"),
      ...place(incomingLeft, 0, "sheet-back", "none"),
      ...place(incomingRight, half, "static", "uncover"),
    ];
  }
  return [
    ...place(outgoingRight, half, "static", "cover"),
    ...place(outgoingLeft, 0, "sheet-front", "none"),
    ...place(incomingRight, half, "sheet-back", "none"),
    ...place(incomingLeft, 0, "static", "uncover"),
  ];
}

/** Lado de la hoja que gira para un sentido: avanzar levanta la derecha. */
export function turningSide(dir: FlipDir): Side {
  return dir === 1 ? "right" : "left";
}
