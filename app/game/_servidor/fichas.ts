// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/**
 * Fichas del catálogo para el TCG (solo servidor: lee la base y gasta el cupo anti-scraping).
 *
 * Lo comparten la página `/game`, la colección (`coleccion.ts`) y las salas online: UNA forma de
 * pasar de fila del catálogo a `FichaTcg`, así que una VTuber es la misma carta en todas partes.
 * Cada consulta gasta el MISMO cupo de fichas por red que el libro (`gastarFichas`): el juego no
 * abre una puerta al scraping. Las fichas de baja (grado 1, `deteriorada-*`) no entran al juego, ni
 * las Black Label: es el grado de los VTubers fallecidos y mad pidió sacarlas del juego (2026-12-15).
 */
import { gastarFichas } from "@/lib/anti-scraping.mjs";
import { dbConDiario } from "@/lib/diario.mjs";
import { aplicarReemplazosALista } from "@/lib/ediciones.mjs";
import { ejecutorDeSolicitudes } from "@/lib/solicitudes.mjs";
import { asignacionConMatriz } from "@/lib/tcg/asignacion-matriz";
import {
  CARTAS_DE_APOYO,
  claveDeApoyo,
  filasJugables,
  GRADOS_FUERA_DEL_JUEGO,
  type ApoyoTcg,
  type AsignacionTcg,
  type CartaCreada,
  type FichaTcg,
} from "@/lib/tcg/cartas";
import { madresDe } from "@/lib/tcg/facciones";
import { urlDelLibro } from "@/lib/variante-libro.mjs";
import { mapaDeMadres } from "@/shared/facciones-madre.mjs";
import { diaDe } from "@/shared/tcg-dias.mjs";
import { sinEstrenar } from "@/shared/tcg-habilidades.mjs";
import type { Encuadre } from "@/lib/types";
import { fichasConGrado, filasDeFacciones, searchVtubers } from "@/server/src/search.mjs";
import { normalizeText } from "@/server/src/text.mjs";
import { armasParaJuego, artesParaJuego, asignacionesParaJuego, fondosParaJuego } from "@/server/src/tcg-habilidades.mjs";

type Item = {
  id: number;
  dexNumber: number;
  slug: string;
  name: string;
  themeColor: string | null;
  secondaryColor: string | null;
  powerScore: number | null;
  premium: { grade: string } | null;
  factionIcons: { label: string; slug: string; icon: string | null }[];
  images: { character: string | null; background: string | null };
  artFrame?: Encuadre | null;
};

export type PedidoFichas =
  | { tipo: "azar"; cantidad: number }
  | {
      tipo: "pagina";
      q: string;
      page: number;
      perPage: number;
    }
  | { tipo: "slugs"; slugs: string[] };

/** `ids`: el id de cada ficha, en el mismo orden (no viaja al navegador). */
export type RespuestaFichas = { fichas: FichaTcg[]; ids: number[]; total: number; esperaS: number | null };

/**
 * `red` en `null` = no gasta el cupo anti-scraping, que es para visitantes: el mantenedor (vista previa de una
 * carta), el mazo de la IA del Duelo Aleatorio (el jugador solo ve las que ella baja) y las cartas propias.
 */
export async function cargarFichasTcg(red: string | null, pedido: PedidoFichas): Promise<RespuestaFichas> {
  const db = await dbConDiario({ ttlMs: 2000 });
  const { madreDe, nombreDeMadre } = mapaDeFacciones(db);
  let items: Item[];
  let total: number;
  if (pedido.tipo === "azar") {
    const conteo = searchVtubers(db, { perPage: 1 });
    const paginas = Math.max(1, Math.ceil(Number(conteo.total) / pedido.cantidad));
    const page = 1 + Math.floor(Math.random() * paginas);
    const r = searchVtubers(db, { perPage: pedido.cantidad, page, sort: "dex" });
    items = r.items as Item[];
    total = Number(r.total);
  } else if (pedido.tipo === "pagina") {
    const r = searchVtubers(db, {
      q: pedido.q,
      perPage: pedido.perPage,
      page: pedido.page,
      sort: "dex",
    });
    items = r.items as Item[];
    total = Number(r.total);
  } else {
    const unicos = [...new Set(pedido.slugs)].slice(0, 50);
    const r = searchVtubers(db, { slugs: unicos, perPage: 100 });
    items = r.items as Item[];
    total = Number(r.total);
  }
  // El arte del mantenedor se pone ANTES de mirar si la ficha tiene arte: las creadas en el admin
  // solo lo tienen ahí (ver `filasJugables`). El cupo se gasta solo en las que se van a mostrar.
  const conImagenes = await filasJugables(items, async (lista) => (await aplicarReemplazosALista(lista)) as Item[]);
  const cupo =
    red === null
      ? { permitido: true, reintentarEnS: null }
      : gastarFichas(
          red,
          conImagenes.map((c) => c.id),
        );
  if (!cupo.permitido) {
    return { fichas: [], ids: [], total, esperaS: cupo.reintentarEnS ?? 60 };
  }
  const ids = conImagenes.map((c) => c.id);
  const marcas = ids.map(() => "?").join(",");
  const stats = new Map<number, Record<string, number>>();
  const habilidades = new Map<number, string[]>();
  if (ids.length) {
    for (const fila of db
      .prepare(
        `SELECT vtuber_id AS id, slug, value FROM stat
          WHERE vtuber_id IN (${marcas}) AND slug IN ('hp','attack','defense') AND value IS NOT NULL`,
      )
      .all(...ids)) {
      const id = Number(fila.id);
      stats.set(id, { ...stats.get(id), [String(fila.slug)]: Number(fila.value) });
    }
    for (const fila of db
      .prepare(`SELECT vtuber_id AS id, name FROM skill WHERE vtuber_id IN (${marcas}) ORDER BY position`)
      .all(...ids)) {
      const id = Number(fila.id);
      habilidades.set(id, [...(habilidades.get(id) ?? []), String(fila.name)]);
    }
  }
  const asignaciones = await asignacionesDe(conImagenes.map((c) => c.slug));
  const artes = await capasDe(artesParaJuego, conImagenes.map((c) => c.slug), "arte");
  const fondos = await capasDe(fondosParaJuego, conImagenes.map((c) => c.slug), "fondo");
  const fichas: FichaTcg[] = conImagenes.map((c) => {
    const s = stats.get(c.id);
    return {
      slug: c.slug,
      nombre: c.name,
      dex: c.dexNumber,
      color: c.themeColor,
      colorSecundario: c.secondaryColor ?? null,
      // El arte propio del TCG manda sobre la imagen del catálogo. Viene diseñado para la carta del
      // juego, así que se dibuja tal cual: el encuadre de la ficha es para la imagen del catálogo.
      imagen: artes.get(c.slug) ?? urlDelLibro(c.images.character),
      arteTcg: artes.get(c.slug) ?? null,
      encuadre: artes.has(c.slug) ? null : (c.artFrame ?? null),
      // Igual con el fondo: el propio del TCG manda sobre el de la ficha (detrás del VTuber).
      fondo: fondos.get(c.slug) ?? (c.images.background ? urlDelLibro(c.images.background) : null),
      fondoTcg: fondos.get(c.slug) ?? null,
      facciones: (c.factionIcons ?? []).map((f) => {
        const madres = madresDe(f.slug, madreDe);
        return {
          slug: f.slug,
          label: f.label,
          icono: f.icon,
          ...(madres.length ? { madres, madreLabel: nombreDeMadre[f.slug] } : {}),
        };
      }),
      stats: s?.hp && s.attack && s.defense ? { hp: s.hp, attack: s.attack, defense: s.defense } : null,
      powerScore: c.powerScore,
      premium: c.premium?.grade ?? null,
      habilidades: habilidades.get(c.id) ?? [],
      // Lo del mantenedor manda; si no asignó habilidades, las de la matriz de Ritcher (2026-12-17).
      tcg: asignacionConMatriz(c.slug, (asignaciones.get(c.slug) as AsignacionTcg | undefined) ?? null),
    };
  });
  return { fichas, ids, total, esperaS: null };
}

/**
 * Mapa `{subfacción: madre}` del catálogo y el nombre visible de cada madre (la carta escribe
 * «Madre › Hija»). La madre sale de `parent_id` y, si falta, del NOMBRE: «Netherbane (Oni)» sin madre
 * guardada sigue siendo de Netherbane (`mapaDeMadres`, la misma regla que el filtro del catálogo).
 */
function mapaDeFacciones(db: unknown): { madreDe: Record<string, string>; nombreDeMadre: Record<string, string> } {
  const filas = filasDeFacciones(db) as { slug: string; label: string; parentSlug: string | null }[];
  const madreDe = mapaDeMadres(filas);
  const etiqueta = new Map(filas.map((f) => [f.slug, f.label]));
  const nombreDeMadre = Object.fromEntries(
    Object.entries(madreDe).map(([hija, madre]) => [hija, etiqueta.get(madre) ?? madre]),
  );
  return { madreDe, nombreDeMadre };
}

/**
 * Habilidades y palabras clave que el mantenedor asignó (`tcg_asignacion`). Dos consultas por página.
 * Si el almacén falla, la partida sigue con las cartas generadas: perder la personalización es mejor
 * que dejar a alguien sin jugar.
 */
async function asignacionesDe(slugs: string[]): Promise<Map<string, unknown>> {
  try {
    return await asignacionesParaJuego(await ejecutorDeSolicitudes(), slugs);
  } catch (error) {
    console.error(`[game] sin habilidades del mantenedor: ${(error as Error).message}`);
    return new Map();
  }
}

/**
 * VTuber (`tcg_arte`) o fondo (`tcg_fondo`) propios de la carta del TCG de cada ficha. Una consulta por
 * página y capa. Si el almacén falla, las cartas salen con las imágenes del catálogo (la partida sigue).
 */
async function capasDe(
  leer: (ejecutor: unknown, slugs: string[]) => Promise<Map<string, string>>,
  slugs: string[],
  que: string,
): Promise<Map<string, string>> {
  try {
    return await leer(await ejecutorDeSolicitudes(), slugs);
  } catch (error) {
    console.error(`[game] sin ${que} TCG del mantenedor: ${(error as Error).message}`);
    return new Map();
  }
}

/** Las fichas de grado 1 y Black Label, leídas al momento: el grado puede cambiar después de repartir la carta. */
export async function fichasRetiradas(): Promise<{ ids: Set<number>; slugs: Set<string>; nombres: Set<string> }> {
  const filas = fichasConGrado(await dbConDiario({ ttlMs: 2000 }), GRADOS_FUERA_DEL_JUEGO) as { id: number; slug: string; name: string }[];
  return {
    ids: new Set(filas.map((f) => f.id)),
    slugs: new Set(filas.map((f) => f.slug)),
    nombres: new Set(filas.map((f) => normalizeText(f.name))),
  };
}

/** Una carta creada como la manda `armasParaJuego`: en los VTubers y Escenarios, las facciones solo como slugs. */
type CartaCreadaGuardada = Omit<CartaCreada, "facciones"> & { facciones?: string[] };

/**
 * Lo del mantenedor para las cartas de apoyo (para `cartasDeApoyo`): lo asignado a las de diseño, por
 * `claveDeApoyo`, y las cartas creadas (Armas, VTubers, Escenarios y Canjes). Si el almacén falla, la
 * partida sigue con las de diseño.
 */
export async function cargarApoyoTcg(): Promise<ApoyoTcg> {
  const mapa = await asignacionesDe(CARTAS_DE_APOYO.map((c) => claveDeApoyo(c.codigo)));
  let guardadas: CartaCreadaGuardada[] = [];
  try {
    // Viene del servidor en JS (efectos como `object`): se confía en `validarCartaCreada`, que ya los validó.
    guardadas = (await armasParaJuego(await ejecutorDeSolicitudes())) as unknown as CartaCreadaGuardada[];
  } catch (error) {
    console.error(`[game] sin cartas creadas del mantenedor: ${(error as Error).message}`);
  }
  const { slugs, nombres } = await fichasRetiradas();
  // Tampoco entran por la puerta de atrás: ni el Arma que solo porta una de ellas ni su VTuber creado a mano.
  // Y una carta de evento sin estrenar no existe para el juego: de aquí sale también lo que recibe el navegador.
  const hoy = diaDe(Date.now());
  const jugables = guardadas.filter(
    (c) => !(c.portador && slugs.has(c.portador)) && !(c.tipo === "vtuber" && nombres.has(normalizeText(c.nombre))) && !sinEstrenar(c.evento, hoy),
  );
  const armas = await conFacciones(jugables);
  return { asignaciones: Object.fromEntries(mapa) as Record<string, AsignacionTcg>, armas };
}

/**
 * Las facciones de los VTubers creados (y la de los Escenarios de una facción), completas como las de una ficha (`FichaTcg["facciones"]`):
 * nombre, emblema y MADRES. Sin las madres, un VTuber creado de una subfacción no compartiría facción
 * con su madre (la regla de `lib/tcg/facciones.ts`). Una consulta y solo si hay VTubers con facción; si
 * la base falla, quedan con el slug como nombre (la partida sigue).
 */
async function conFacciones(cartas: CartaCreadaGuardada[]): Promise<CartaCreada[]> {
  const slugs = [...new Set(cartas.flatMap((c) => (conFaccion(c) ? (c.facciones ?? []) : [])))];
  let completa = (slug: string): FichaTcg["facciones"][number] => ({ slug, label: slug, icono: null });
  if (slugs.length) {
    try {
      const db = await dbConDiario({ ttlMs: 2000 });
      const { madreDe, nombreDeMadre } = mapaDeFacciones(db);
      const marcas = slugs.map(() => "?").join(",");
      const filas = db
        .prepare(`SELECT slug, label, icon FROM faction WHERE slug IN (${marcas})`)
        .all(...slugs) as { slug: unknown; label: unknown; icon: unknown }[];
      const porSlug = new Map(filas.map((f) => [String(f.slug), f]));
      completa = (slug) => {
        const f = porSlug.get(slug);
        const madres = madresDe(slug, madreDe);
        const icono = f?.icon ? String(f.icon) : null;
        return {
          slug,
          label: f ? String(f.label) : slug,
          // Misma ruta pública que los emblemas de las fichas (`toPublicPath` de `search.mjs`).
          icono: icono && !icono.startsWith("/") && !/^https?:/.test(icono) ? `/${icono}` : icono,
          ...(madres.length ? { madres, madreLabel: nombreDeMadre[slug] } : {}),
        };
      };
    } catch (error) {
      console.error(`[game] facciones de las cartas creadas: ${(error as Error).message}`);
    }
  }
  return cartas.map((c) => ({ ...c, facciones: conFaccion(c) ? (c.facciones ?? []).map(completa) : [] }));
}

/** Llevan facción los VTubers creados y los Escenarios de una facción (Ritcher, 2026-12-21). */
const conFaccion = (c: CartaCreadaGuardada) => c.tipo === "vtuber" || c.tipo === "escenario";
