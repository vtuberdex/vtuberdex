// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/**
 * ENCUADRE del dibujo de una carta: mover el arte en horizontal y vertical y hacerle zoom dentro de su
 * ventana. Lo pidió Ritcher Code vía mad (2026-12-18: «modificar las imágenes de las cartas para alinear
 * los dibujos»): hay personajes que quedan cortados por la cabeza o corridos a un lado, y la única salida
 * era volver a recortar la imagen fuera del sitio y subirla de nuevo.
 *
 * QUÉ SE GUARDA
 * -------------
 * `{ x, y, zoom }`, RELATIVO a la ventana del arte, no en píxeles:
 *  - `x`, `y`: desplazamiento como fracción del ancho y del alto de la ventana (0,1 = un 10 % a la
 *    derecha / hacia abajo).
 *  - `zoom`: escala sobre el encaje de siempre (1 = como se veía antes), alrededor del centro de la ventana.
 * Así el MISMO valor sirve para la carta del catálogo (lienzo de 512 o 1024 de ancho) y para la del juego
 * (360×504 con marco), que dibujan el personaje a tamaños distintos. Sin encuadre (o el neutro, que se
 * guarda como `null`) cada vista dibuja exactamente lo que dibujaba antes: nada cambia para las 785 fichas.
 *
 * POR QUÉ UN MÓDULO EN `shared/`
 * ------------------------------
 * Lo necesitan la validación del mantenedor (`validation.mjs`, `validarCartaCreada`), la regla que lo
 * guarda (`mutations.mjs`, `tcg-habilidades.mjs`), la búsqueda que lo devuelve (`search.mjs`) y los dos
 * dibujos (`capa-personaje.ts`, `dibujar-carta.ts`). Una sola definición de los límites y de la cuenta:
 * si cada vista hiciera la suya, el catálogo y el juego dejarían de coincidir con el mismo valor.
 */

/** Límites y paso de cada control. El paso es el del deslizador; lo guardado se redondea a 3 decimales. */
export const LIMITES_DE_ENCUADRE = Object.freeze({
  x: Object.freeze({ min: -0.5, max: 0.5, paso: 0.005, etiqueta: "Horizontal" }),
  y: Object.freeze({ min: -0.5, max: 0.5, paso: 0.005, etiqueta: "Vertical" }),
  zoom: Object.freeze({ min: 0.5, max: 3, paso: 0.01, etiqueta: "Zoom" }),
});

/** @typedef {{ x: number, y: number, zoom: number }} Encuadre */

/** El encuadre de siempre: lo que dibujaban las vistas antes de que existiera. */
export const ENCUADRE_NEUTRO = Object.freeze({ x: 0, y: 0, zoom: 1 });

const redondear = (n) => Math.round(n * 1000) / 1000;

/** ¿Es el neutro (o tan cerca que no se nota)? Se guarda como `null` para no ensuciar la fila. */
export function esEncuadreNeutro(e) {
  return !e || (redondear(e.x) === 0 && redondear(e.y) === 0 && redondear(e.zoom) === 1);
}

/**
 * Valida lo que llega del mantenedor. `null`/`undefined` = sin encuadre. Devuelve el encuadre redondeado,
 * o `null` si es el neutro: la columna solo guarda los que de verdad mueven el dibujo.
 *
 * @param {unknown} crudo
 * @returns {{ ok: true, encuadre: Encuadre | null } | { ok: false, mensaje: string }}
 */
export function validarEncuadre(crudo) {
  if (crudo === null || crudo === undefined) {
    return { ok: true, encuadre: null };
  }
  if (typeof crudo !== "object" || Array.isArray(crudo)) {
    return { ok: false, mensaje: "El encuadre debe ser { x, y, zoom }." };
  }
  const salida = {};
  for (const [campo, { min, max, etiqueta }] of Object.entries(LIMITES_DE_ENCUADRE)) {
    const valor = crudo[campo] ?? ENCUADRE_NEUTRO[campo];
    if (typeof valor !== "number" || !Number.isFinite(valor) || valor < min || valor > max) {
      return { ok: false, mensaje: `${etiqueta} del encuadre va de ${min} a ${max}.` };
    }
    salida[campo] = redondear(valor);
  }
  return { ok: true, encuadre: esEncuadreNeutro(salida) ? null : /** @type {Encuadre} */ (salida) };
}

/**
 * Lee el encuadre guardado (texto JSON de la base). Tolerante: un valor roto o fuera de rango se trata
 * como «sin encuadre» en vez de romper la carta, que se sigue viendo como siempre.
 *
 * @param {unknown} texto
 * @returns {Encuadre | null}
 */
export function encuadreDeTexto(texto) {
  if (texto === null || texto === undefined || texto === "") {
    return null;
  }
  let crudo = texto;
  if (typeof texto === "string") {
    try {
      crudo = JSON.parse(texto);
    } catch {
      return null;
    }
  }
  const r = validarEncuadre(crudo);
  return r.ok ? r.encuadre : null;
}

/** Texto para la columna: `null` si no hay encuadre (o es el neutro). */
export function textoDeEncuadre(encuadre) {
  return encuadre && !esEncuadreNeutro(encuadre) ? JSON.stringify(encuadre) : null;
}

/**
 * Rectángulo donde se dibuja el arte con el encuadre aplicado.
 *
 * `base` es donde cada vista lo dibujaba hasta ahora (el catálogo encaja por el alto y centra; el juego
 * cubre y ancla arriba): el encuadre se aplica ENCIMA de ese encaje, así que el neutro devuelve `base`
 * tal cual. El zoom escala alrededor del centro de la `ventana` (no del dibujo): con el personaje anclado
 * arriba, escalar desde su propio centro lo haría «caer» al acercarlo. El desplazamiento es una fracción
 * de la ventana, que es lo que ve quien encuadra.
 *
 * @param {{ x: number, y: number, w: number, h: number }} base
 * @param {{ x: number, y: number, w: number, h: number }} ventana
 * @param {Encuadre | null | undefined} encuadre
 */
export function rectanguloConEncuadre(base, ventana, encuadre) {
  if (!encuadre || esEncuadreNeutro(encuadre)) {
    return base;
  }
  const cx = ventana.x + ventana.w / 2;
  const cy = ventana.y + ventana.h / 2;
  const z = encuadre.zoom;
  return {
    x: cx + (base.x - cx) * z + encuadre.x * ventana.w,
    y: cy + (base.y - cy) * z + encuadre.y * ventana.h,
    w: base.w * z,
    h: base.h * z,
  };
}

/** Clave corta para cachés de texturas: cambia el encuadre ⇒ cambia la textura. */
export function claveDeEncuadre(encuadre) {
  return encuadre && !esEncuadreNeutro(encuadre) ? `${encuadre.x},${encuadre.y},${encuadre.zoom}` : "";
}
