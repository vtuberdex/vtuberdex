// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/**
 * Rutas del mantenedor de producción para las habilidades del TCG (`server/src/tcg-habilidades.mjs`).
 * Las enruta `route.js`, siempre con sesión. Las reglas viven en el módulo del servidor (las comparte
 * el Express local); aquí solo está el pegamento HTTP.
 */
import { NextResponse } from "next/server";

import { dbConDiario } from "../../../../lib/diario.mjs";
import { ejecutorDeSolicitudes } from "../../../../lib/solicitudes.mjs";
import {
  TcgError,
  asignarACarta,
  crearArma,
  crearHabilidad,
  editarArma,
  editarHabilidad,
  eliminarArma,
  eliminarHabilidad,
  guardarArteDeFicha,
  guardarFondoDeFicha,
  guardarImagenDeArma,
  listarTcg,
  quitarArteDeFicha,
  quitarFondoDeFicha,
  quitarImagenDeArma,
} from "../../../../server/src/tcg-habilidades.mjs";

import { balanceTcg } from "../../../../server/src/tcg-balance.mjs";

import { actividadTcg } from "../../../../server/src/tcg-actividad.mjs";
import { cerrarCodigo, crearCodigo, listarCodigos } from "../../../../server/src/tcg-codigos.mjs";
import { destacadasParaAdmin, ponerDestacada } from "../../../../server/src/tcg-destacada.mjs";
import { comprasParaAdmin, deshacerCompra, leerCompra, registrarPago } from "../../../../server/src/tcg-fragmentos.mjs";
import { metasParaAdmin, ponerEvento, ponerMisiones, quitarEvento } from "../../../../server/src/tcg-metas.mjs";

import { cargarFichasTcg } from "../../../game/_servidor/fichas";
import { pasarela, venta } from "../../../game/_servidor/paypal";
import { revisarCompra } from "../../../game/_servidor/tienda";

import { respuestaInterna } from "./respuestas.js";

async function responder(trabajo, contexto) {
  try {
    return NextResponse.json(await trabajo(await ejecutorDeSolicitudes()));
  } catch (error) {
    if (error instanceof TcgError) {
      return NextResponse.json(
        { error: error.code, detail: error.detail, issues: error.issues },
        { status: error.status },
      );
    }
    console.error(`[admin] habilidades TCG: ${contexto}`, error);
    return respuestaInterna("tcg_no_disponible", 503);
  }
}

/** Nombre y dex de las fichas con asignación, para que la lista no muestre solo slugs. */
async function conNombres(datos) {
  const slugs = datos.asignaciones.map((a) => a.slug);
  if (!slugs.length) {
    return datos;
  }
  const db = await dbConDiario();
  const marcas = slugs.map(() => "?").join(",");
  const filas = db
    .prepare(`SELECT slug, name, dex_number AS dex FROM vtuber WHERE slug IN (${marcas})`)
    .all(...slugs);
  const porSlug = new Map(filas.map((f) => [String(f.slug), f]));
  return {
    ...datos,
    asignaciones: datos.asignaciones.map((a) => {
      const f = porSlug.get(a.slug);
      return { ...a, nombre: f ? String(f.name) : null, dex: f ? Number(f.dex) : null };
    }),
  };
}

/** `GET /api/admin/tcg` — habilidades y asignaciones. */
export const listarTcgRuta = () =>
  responder(async (e) => conNombres(await listarTcg(e)), "listar");

/** `GET /api/admin/tcg/balance?dias=30` — cuánto se juega y gana cada carta; `dias=0` = desde siempre. */
export const balanceTcgRuta = (request) =>
  responder(async (e) => balanceTcg(e, await dbConDiario(), { dias: new URL(request.url).searchParams.get("dias") ?? undefined }), "balance");

/** `GET /api/admin/tcg/metas` — eventos de la semana preparados y misiones diarias. */
export const metasTcgRuta = () => responder((e) => metasParaAdmin(e), "metas");

/** `PUT /api/admin/tcg/metas/evento/:semana` */
export async function ponerEventoRuta(request, semana, usuario) {
  const cuerpo = await request.json().catch(() => null);
  return responder((e) => ponerEvento(e, semana, cuerpo, usuario.username), "poner evento");
}

/** `DELETE /api/admin/tcg/metas/evento/:semana` */
export const quitarEventoRuta = (semana) => responder((e) => quitarEvento(e, semana), "quitar evento");

/** `PUT /api/admin/tcg/metas/misiones` */
export async function ponerMisionesRuta(request, usuario) {
  const cuerpo = await request.json().catch(() => null);
  return responder((e) => ponerMisiones(e, cuerpo, usuario.username), "poner misiones");
}

/** `GET /api/admin/tcg/codigos` — los códigos que regalan sobres. */
export const codigosTcgRuta = () => responder((e) => listarCodigos(e), "codigos");

/** `POST /api/admin/tcg/codigos` */
export async function crearCodigoRuta(request, usuario) {
  const cuerpo = await request.json().catch(() => null);
  return responder(async (e) => crearCodigo(e, await dbConDiario(), cuerpo, usuario.username), "crear codigo");
}

/** `DELETE /api/admin/tcg/codigos/:codigo` — deja de valer; lo canjeado se queda. */
export const cerrarCodigoRuta = (codigo) => responder((e) => cerrarCodigo(e, codigo), "cerrar codigo");

const conVenta = async (datos) => ({ ...(await datos), venta: pasarela(), cerrada: venta() === "apagada" });

/** `GET /api/admin/tcg/tienda` — las compras de fragmentos solares. */
export const tiendaTcgRuta = () => responder(async (e) => conVenta(comprasParaAdmin(e, await dbConDiario())), "tienda");

/** `POST /api/admin/tcg/tienda` — entrega un pago que llegó por otro lado: `{ slug, centavos, id }`. */
export async function registrarPagoRuta(request, usuario) {
  const cuerpo = await request.json().catch(() => null);
  return responder(async (e) => conVenta(registrarPago(e, await dbConDiario(), cuerpo, usuario.username)), "registrar pago");
}

/** `POST /api/admin/tcg/tienda/:orden/revisar` — le pregunta a PayPal cómo va esa compra. */
export const revisarCompraRuta = (orden) =>
  responder(async (e) => {
    const compra = await leerCompra(e, orden);
    if (!compra) {
      throw new TcgError("compra_no_encontrada", 404, "Esa compra ya no está.");
    }
    try {
      await revisarCompra(compra);
    } catch (error) {
      console.error(`[admin] tienda: no se pudo revisar ${compra.orden}`, error);
      throw new TcgError("paypal", 503, "PayPal no contestó. Inténtalo de nuevo en unos minutos.");
    }
    return conVenta(comprasParaAdmin(e, await dbConDiario()));
  }, "revisar compra");

/** `DELETE /api/admin/tcg/tienda/:orden` — quita lo entregado; el dinero se devuelve en PayPal. */
export const deshacerCompraRuta = (orden) => responder(async (e) => conVenta(deshacerCompra(e, await dbConDiario(), orden)), "deshacer compra");

/** `GET /api/admin/tcg/destacadas` — la carta destacada de cada semana. */
export const destacadasTcgRuta = () => responder(async (e) => destacadasParaAdmin(e, await dbConDiario()), "destacadas");

/** `PUT /api/admin/tcg/destacadas/:semana` — `{ slug }`, o `null` para que salga al azar. */
export async function ponerDestacadaRuta(request, semana, usuario) {
  const cuerpo = await request.json().catch(() => null);
  return responder(async (e) => ponerDestacada(e, await dbConDiario(), semana, cuerpo, usuario.username), "poner destacada");
}

/** `GET /api/admin/tcg/actividad?dias=30` — jugadores por día, quién vuelve y sobres abiertos. */
export const actividadTcgRuta = (request) =>
  responder(async (e) => actividadTcg(e, await dbConDiario(), { dias: new URL(request.url).searchParams.get("dias") ?? undefined }), "actividad");

/** `POST /api/admin/tcg/habilidades` */
export async function crearHabilidadRuta(request, usuario) {
  const cuerpo = await request.json().catch(() => null);
  return responder((e) => crearHabilidad(e, cuerpo, usuario.username), "crear");
}

/** `PATCH /api/admin/tcg/habilidades/:id` */
export async function editarHabilidadRuta(request, id, usuario) {
  const cuerpo = await request.json().catch(() => null);
  return responder((e) => editarHabilidad(e, id, cuerpo, usuario.username), "editar");
}

/** `DELETE /api/admin/tcg/habilidades/:id` */
export const eliminarHabilidadRuta = (id) =>
  responder((e) => eliminarHabilidad(e, id), "eliminar");

/**
 * `POST /api/admin/tcg/armas` — crea una carta (`validarCartaCreada`): Arma, VTuber, Escenario o Canje según
 * `tipo` (sin él, un Arma). La ruta se quedó con el nombre de cuando solo había Armas.
 */
export async function crearArmaRuta(request, usuario) {
  const cuerpo = await request.json().catch(() => null);
  return responder((e) => crearArma(e, cuerpo, usuario.username), "crear arma");
}

/** `PATCH /api/admin/tcg/armas/:id` — el tipo no cambia (ver `editarArma`). */
export async function editarArmaRuta(request, id, usuario) {
  const cuerpo = await request.json().catch(() => null);
  return responder((e) => editarArma(e, id, cuerpo, usuario.username), "editar arma");
}

/** `DELETE /api/admin/tcg/armas/:id` */
export const eliminarArmaRuta = (id) => responder((e) => eliminarArma(e, id), "eliminar arma");

/** Tope del cuerpo de la imagen: el WebP que arma el navegador pesa hasta 900 KB (nginx corta en 1 MB). */
const MAX_BYTES_IMAGEN = 1024 * 1024;

/** `PUT /api/admin/tcg/armas/:id/imagen` — el arte (WebP) en el cuerpo, tal cual. */
export async function subirImagenArmaRuta(request, id) {
  const bytes = Buffer.from(await request.arrayBuffer());
  if (bytes.length > MAX_BYTES_IMAGEN) {
    return NextResponse.json({ error: "imagen_invalida", detail: "La imagen pesa más de 1 MB." }, { status: 400 });
  }
  return responder((e) => guardarImagenDeArma(e, id, bytes), "imagen de arma");
}

/** `DELETE /api/admin/tcg/armas/:id/imagen` */
export const quitarImagenArmaRuta = (id) => responder((e) => quitarImagenDeArma(e, id), "quitar imagen de arma");

/** `PUT /api/admin/tcg/arte/:slug` — el arte propio de la carta del TCG de una ficha (WebP en el cuerpo, tal cual). */
export async function subirArteDeFichaRuta(request, slug, usuario) {
  const bytes = Buffer.from(await request.arrayBuffer());
  if (bytes.length > MAX_BYTES_IMAGEN) {
    return NextResponse.json({ error: "imagen_invalida", detail: "La imagen pesa más de 1 MB." }, { status: 400 });
  }
  return responder((e) => guardarArteDeFicha(e, slug, bytes, usuario.username), "arte TCG de ficha");
}

/** `DELETE /api/admin/tcg/arte/:slug` — la carta vuelve a usar la imagen del catálogo. */
export const quitarArteDeFichaRuta = (slug) => responder((e) => quitarArteDeFicha(e, slug), "quitar arte TCG de ficha");

/** `PUT /api/admin/tcg/fondo/:slug` — el fondo propio de la carta del TCG de una ficha (WebP en el cuerpo, tal cual). */
export async function subirFondoDeFichaRuta(request, slug, usuario) {
  const bytes = Buffer.from(await request.arrayBuffer());
  if (bytes.length > MAX_BYTES_IMAGEN) {
    return NextResponse.json({ error: "imagen_invalida", detail: "La imagen pesa más de 1 MB." }, { status: 400 });
  }
  return responder((e) => guardarFondoDeFicha(e, slug, bytes, usuario.username), "fondo TCG de ficha");
}

/** `DELETE /api/admin/tcg/fondo/:slug` — la carta vuelve al fondo del catálogo. */
export const quitarFondoDeFichaRuta = (slug) => responder((e) => quitarFondoDeFicha(e, slug), "quitar fondo TCG de ficha");

/**
 * `PUT /api/admin/tcg/asignaciones/:slug` — `{ habilidades: number[] | null, claves: [...] | null,
 * stats: { coste?, salud?, ataque?, defensa? } | null }`.
 */
export async function asignarRuta(request, slug, usuario) {
  const cuerpo = await request.json().catch(() => null);
  return responder(
    async (e) => ({ asignacion: await asignarACarta(e, slug, cuerpo, usuario.username) }),
    "asignar",
  );
}

/**
 * `GET /api/admin/tcg/ficha/:slug` — la ficha tal como la ve el juego (`FichaTcg`), para que el mantenedor
 * dibuje la carta con lo que se está asignando y avise si una habilidad pide una facción que no tiene.
 * No gasta el cupo anti-scraping (es para visitantes). `ficha: null` si no entra al juego (sin personaje, baja).
 */
export async function fichaTcgRuta(slug) {
  try {
    const r = await cargarFichasTcg(null, { tipo: "slugs", slugs: [String(slug).slice(0, 120)] });
    return NextResponse.json({ ficha: r.fichas[0] ?? null });
  } catch (error) {
    console.error("[admin] habilidades TCG: ficha", error);
    return respuestaInterna("tcg_no_disponible", 503);
  }
}
