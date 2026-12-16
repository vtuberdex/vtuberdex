// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/**
 * Madre de cada SUBFACCIÓN, para el juego de cartas y el filtro del catálogo.
 *
 * Manda la relación guardada (`faction.parent_id`). Pero una facción creada en el mantenedor sin marcar
 * su madre queda «huérfana» aunque su nombre diga de quién es («Netherbane (Oni)» sin `parent_id`): el
 * mantenedor ya la avisa (`esSubfaccionHuerfana`), y mientras nadie la arregle el juego la trataba como
 * una facción distinta de Netherbane (mad, 2026-12-16). Aquí, SOLO para las que no tienen madre
 * guardada, se deduce con la misma regla con la que la migración `2026-11-faccion-madre` sembró las
 * existentes (`madreSembrada`):
 *   1. lo que va antes del paréntesis o corchete en la etiqueta, si es la etiqueta de otra facción;
 *   2. si no, el prefijo más largo del slug entre las facciones raíz (`netherbane-oni` → `netherbane`).
 *
 * Puro (sin base ni Node): lo usan el servidor (`search.mjs`) y el TCG (`app/game/_servidor`).
 */

/**
 * @param {Array<{ slug: string, label?: string | null, parentSlug?: string | null }>} facciones
 * @returns {Record<string, string>} `{ slug de la hija: slug de la madre }`
 */
export function mapaDeMadres(facciones) {
  const lista = (facciones ?? []).filter((f) => f && f.slug);
  const porEtiqueta = new Map(
    lista.map((f) => [String(f.label ?? "").trim().toLowerCase(), f.slug]),
  );
  const raices = lista.filter((f) => !f.parentSlug);
  /** @type {Record<string, string>} */
  const mapa = {};
  for (const f of lista) {
    const madre = f.parentSlug || madreDeducida(f, porEtiqueta, raices);
    if (madre && madre !== f.slug) {
      mapa[f.slug] = madre;
    }
  }
  return mapa;
}

/**
 * La cadena de madres de `slug` según `mapa` (de la más cercana a la más lejana). Con tope y sin
 * repetir: un ciclo en los datos no la cuelga.
 * @param {string} slug
 * @param {Record<string, string>} mapa
 * @returns {string[]}
 */
export function cadenaDeMadres(slug, mapa) {
  const cadena = [];
  const vistas = new Set([slug]);
  let actual = mapa[slug];
  while (actual && !vistas.has(actual) && cadena.length < 32) {
    cadena.push(actual);
    vistas.add(actual);
    actual = mapa[actual];
  }
  return cadena;
}

/**
 * Slugs de las facciones de `facciones` que pertenecen a la familia de alguna de `elegidas`: ellas y
 * todas sus subfacciones (a cualquier profundidad). Es el filtro «por facción» del catálogo y del TCG.
 * @param {string[]} elegidas slugs
 * @param {Array<{ slug: string }>} facciones
 * @param {Record<string, string>} mapa `{hija: madre}`
 */
export function familiaDe(elegidas, facciones, mapa) {
  const raiz = new Set(elegidas);
  return facciones
    .map((f) => f.slug)
    .filter((slug) => raiz.has(slug) || cadenaDeMadres(slug, mapa).some((m) => raiz.has(m)));
}

/** La madre que dice el NOMBRE de una facción sin madre guardada, o `undefined`. */
function madreDeducida(faccion, porEtiqueta, raices) {
  const etiqueta = String(faccion.label ?? "").trim();
  // Sin regex: el nombre lo escribe el mantenedor y una expresión con grupos puede retroceder de más.
  const corte = [etiqueta.indexOf("("), etiqueta.indexOf("[")]
    .filter((i) => i > 0)
    .sort((a, b) => a - b)[0];
  if (corte !== undefined) {
    const madre = porEtiqueta.get(etiqueta.slice(0, corte).trim().toLowerCase());
    if (madre && madre !== faccion.slug) {
      return madre;
    }
  }
  return raices
    .filter((otra) => otra.slug !== faccion.slug && faccion.slug.startsWith(`${otra.slug}-`))
    .sort((a, b) => b.slug.length - a.slug.length)[0]?.slug;
}
