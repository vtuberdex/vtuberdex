// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/**
 * Los cosméticos de la tienda, lo único que compran los fragmentos solares (decidido por mad, 2026-12-27): cambian cómo se
 * ve algo, tienen precio fijo, no salen al azar ni dan ventaja, y ninguno lleva la imagen de un VTuber.
 *
 * Cuatro colecciones con las mismas cuatro piezas. El id es `<tipo>:<colección>`; los slugs no llevan `:`, así que no se
 * confunde con el logro o la facción que también se guardan en `tcg_adorno`. Una colección que ya se vendió no se borra.
 *
 * JS puro: lo usan el servidor y la tienda. El dibujo de cada una está en `components/game/cosmeticos.ts`.
 */

/** @typedef {"marco" | "reverso" | "tablero" | "titulo"} TipoDeCosmetico */
/** @typedef {"eclipse" | "luna" | "directo" | "cerezo"} Coleccion */
/** @typedef {{ id: string, tipo: TipoDeCosmetico, coleccion: Coleccion, nombre: string, precio: number }} Cosmetico */

/**
 * En solares. 500 son el paquete más pequeño (5 USD): ninguna combinación de marcos, reversos y tableros deja un resto
 * que no alcance para nada.
 * @type {Readonly<Record<TipoDeCosmetico, number>>}
 */
export const PRECIO_DE_COSMETICO = Object.freeze({ marco: 500, reverso: 500, tablero: 500, titulo: 250 });

/** @type {readonly TipoDeCosmetico[]} */
export const TIPOS_DE_COSMETICO = Object.freeze(["marco", "reverso", "tablero", "titulo"]);

/** `titulo` se lleva junto al nombre: sin género, como los de los logros. @type {readonly { id: Coleccion, nombre: string, titulo: string }[]} */
export const COLECCIONES = Object.freeze([
  { id: "eclipse", nombre: "Eclipse", titulo: "Modo eclipse" },
  { id: "luna", nombre: "Luna llena", titulo: "Luz de medianoche" },
  { id: "directo", nombre: "Al aire", titulo: "Micrófono abierto" },
  { id: "cerezo", nombre: "Cerezos", titulo: "Flor de madrugada" },
]);

const NOMBRE = Object.freeze({ marco: "Marco", reverso: "Reverso", tablero: "Tablero" });

/** El cosmético de ese id, o `null` si no existe. @param {unknown} id @returns {Cosmetico | null} */
export function cosmeticoPorId(id) {
  const tipo = TIPOS_DE_COSMETICO.find((t) => String(id).startsWith(`${t}:`));
  const coleccion = COLECCIONES.find((c) => id === `${tipo}:${c.id}`);
  return tipo && coleccion
    ? {
        id: `${tipo}:${coleccion.id}`,
        tipo,
        coleccion: coleccion.id,
        nombre: tipo === "titulo" ? coleccion.titulo : `${NOMBRE[tipo]} ${coleccion.nombre}`,
        precio: PRECIO_DE_COSMETICO[tipo],
      }
    : null;
}
