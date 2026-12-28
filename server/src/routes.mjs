// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/**
 * Rutas de la API del VTuberDex.
 *
 * Todas las escrituras pasan por `replaceChildren`-like helpers centralizados
 * para que el panel de administración no pueda dejar datos huérfanos.
 */
import express from "express";
import { rateLimit } from "express-rate-limit";

import {
  facetCounts,
  getNeighbors,
  getVtuberBySlug,
  searchVtubers,
} from "./search.mjs";
import { verifyPassword } from "./auth.mjs";
import {
  adminListQuerySchema,
  fichaCorreoSchema,
  bulkStatusSchema,
  factionCreateSchema,
  factionUpdateSchema,
  formatIssues,
  listQuerySchema,
  loginSchema,
  vtuberCreateSchema,
  vtuberUpdateSchema,
} from "./validation.mjs";
import {
  MutationError,
  aplicarParche,
  crearFaccion,
  crearFicha,
  editarFaccion,
  eliminarFaccion,
  listarFacciones,
  refreshFacetCounters,
  ultimoDex,
} from "./mutations.mjs";
import {
  SolicitudError,
  fichaDesdeInscripcion,
  leerSolicitud,
  correosDeFichas,
  fijarCorreoDeFicha,
  listarSolicitudes,
  resolverSolicitud,
} from "./solicitudes.mjs";
import {
  aplicarImagenesDeSolicitud,
  imagenesDeSolicitud,
  imagenesParaAplicar,
  purgarCaducadas,
} from "./imagenes-solicitud.mjs";
import { listarConCorreo } from "./correo-fichas.mjs";
import { estadisticasDelMantenedor } from "./estadisticas-admin.mjs";
import { resumenDeFormularios } from "./embudo-inscripcion.mjs";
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
} from "./tcg-habilidades.mjs";
import { balanceTcg } from "./tcg-balance.mjs";
import { actividadTcg } from "./tcg-actividad.mjs";
import { cerrarCodigo, crearCodigo, listarCodigos } from "./tcg-codigos.mjs";
import { destacadasParaAdmin, ponerDestacada } from "./tcg-destacada.mjs";
import { comprasParaAdmin, deshacerCompra, registrarPago } from "./tcg-fragmentos.mjs";
import { metasParaAdmin, ponerEvento, ponerMisiones, quitarEvento } from "./tcg-metas.mjs";
import { prepararModificacion } from "./modificacion.mjs";
import {
  UPLOADABLE_KINDS,
  MAX_UPLOAD_BYTES,
  specDeKind,
  saveUploadedImage,
  saveFactionEmblem,
  removeUploadedImage,
} from "./uploads.mjs";
import { responderErrorInterno } from "./http-errores.mjs";

/**
 * Deja la fila `asset` de un VTuber al día tras guardar su imagen en disco. La ruta es canónica
 * (`data/images/<carpeta>/<slug>.webp`), así que se actualiza la fila existente o se crea. La usan la
 * subida del mantenedor y la copia de las imágenes de una solicitud aprobada.
 * @returns {boolean} si ya existía (la imagen se reemplazó)
 */
function registrarAsset(db, vtuberId, kind, saved) {
  const existing = db
    .prepare("SELECT id FROM asset WHERE vtuber_id = ? AND kind = ?")
    .get(vtuberId, kind);
  if (existing) {
    db.prepare(
      "UPDATE asset SET path = ?, width = ?, height = ?, bytes = ? WHERE id = ?",
    ).run(saved.path, saved.width, saved.height, saved.bytes, existing.id);
  } else {
    db.prepare(
      "INSERT INTO asset (vtuber_id, kind, path, source_url, width, height, bytes) VALUES (?, ?, ?, ?, ?, ?, ?)",
    ).run(
      vtuberId,
      kind,
      saved.path,
      null,
      saved.width,
      saved.height,
      saved.bytes,
    );
  }
  return Boolean(existing);
}

const SQL_FICHA_POR_ID = "SELECT id, slug FROM vtuber WHERE id = ?";

const splitCsv = (value) =>
  String(value ?? "")
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);

/** Registra una acción del mantenedor para poder auditar cambios. */
function audit(db, actor, entity, entityId, action, payload) {
  db.prepare(
    "INSERT INTO audit_log (actor, entity, entity_id, action, payload) VALUES (?, ?, ?, ?, ?)",
  ).run(
    actor,
    entity,
    entityId ?? null,
    action,
    payload ? JSON.stringify(payload) : null,
  );
}

/** Responde un error de mutación con el estado y el código que le corresponden. */
function responderError(res, error) {
  if (error instanceof MutationError) {
    res.status(error.status).json({ error: error.code, detail: error.detail });
    return;
  }
  responderErrorInterno(res, error, "error_al_guardar");
}

/** Ejecuta `fn` en una transacción; si lanza, deshace todo y relanza. */
function enTransaccion(db, fn) {
  db.exec("BEGIN");
  try {
    const resultado = fn();
    db.exec("COMMIT");
    return resultado;
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}

/** Estado en que queda una solicitud según la acción del mantenedor (ya validada). */
const ESTADO_TRAS_RESOLVER = {
  aprobar: "aprobada",
  procesar: "procesada",
  rechazar: "rechazada",
};

/**
 * Aprueba una solicitud pendiente: una MODIFICACIÓN aplica el parche a la ficha existente (avatar y logo
 * se copian de lo subido tras resolver) y una INSCRIPCIÓN crea la ficha en borrador. Devuelve la ficha
 * tocada, o `rechazo` con el cuerpo del 400 si los datos no pasan o el tipo no se aprueba.
 */
function aprobarSolicitud(db, solicitud, actor) {
  if (solicitud.tipo === "modificacion") {
    const { id, slug, patch } = prepararModificacion(db, solicitud);
    const parche = vtuberUpdateSchema.safeParse(patch);
    if (!parche.success) {
      return {
        rechazo: { error: "payload_invalido", issues: formatIssues(parche.error) },
      };
    }
    let vtuberSlug = slug;
    if (Object.keys(parche.data).length) {
      vtuberSlug = enTransaccion(db, () => {
        const resultado = aplicarParche(db, id, parche.data);
        audit(db, actor, "vtuber", id, "update", parche.data);
        return resultado;
      });
    }
    return { vtuberSlug, fichaId: id };
  }
  if (solicitud.tipo !== "inscripcion") {
    return {
      rechazo: {
        error: "estado_invalido",
        detail: "solo se aprueban inscripciones y modificaciones",
      },
    };
  }
  const datos = vtuberCreateSchema.safeParse(fichaDesdeInscripcion(solicitud));
  if (!datos.success) {
    return {
      rechazo: { error: "payload_invalido", issues: formatIssues(datos.error) },
    };
  }
  const creada = enTransaccion(db, () => {
    const resultado = crearFicha(db, datos.data);
    audit(db, actor, "vtuber", resultado.id, "create", datos.data);
    return resultado;
  });
  return { vtuberSlug: creada.slug, fichaId: creada.id };
}

/** Copia a la ficha aprobada las imágenes que se subieron con el formulario. */
async function copiarImagenesAprobadas(
  { db, solicitudes, imageRoot },
  { id, fichaId, vtuberSlug, actor },
) {
  const sharp = await import("sharp").then((m) => m.default);
  return aplicarImagenesDeSolicitud(solicitudes, id, async ({ tipo, bytes }) => {
    const saved = await saveUploadedImage({
      buffer: bytes,
      kind: tipo,
      slug: vtuberSlug,
      imageRoot,
      sharp,
    });
    registrarAsset(db, fichaId, tipo, saved);
    audit(db, actor, "vtuber", fichaId, `upload-${tipo}`, {
      path: saved.path,
      desde: `solicitud ${id}`,
    });
  });
}

/** Catálogo público y facetas. */
function rutasPublicas({ router, db, sessions }) {
  // ---------------------------------------------------------------- catálogo
  router.get("/health", (_req, res) => {
    const counts = db
      .prepare(
        `SELECT COUNT(*) AS vtubers,
                SUM(CASE WHEN has_detail = 1 THEN 1 ELSE 0 END) AS withDetail
           FROM vtuber WHERE status = 'published'`,
      )
      .get();
    res.json({ status: "ok", ...counts, sessions: sessions.size });
  });

  router.get("/vtubers", (req, res) => {
    const parsed = listQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      res
        .status(400)
        .json({ error: "query_invalida", issues: formatIssues(parsed.error) });
      return;
    }
    const {
      q,
      countries,
      languages,
      groups,
      artists,
      factions,
      sort,
      page,
      perPage,
      language,
      premium,
      facet,
    } = parsed.data;
    const result = searchVtubers(db, {
      q,
      countries: splitCsv(countries),
      languages: splitCsv(languages),
      groups: splitCsv(groups),
      artists: splitCsv(artists),
      factions: splitCsv(factions),
      premium: Boolean(premium),
      sort,
      page,
      perPage,
    });
    const facets = facet ? facetCounts(db, { language, q }) : null;
    res.json({ ...result, facets });
  });

  router.get("/vtubers/:slug", (req, res) => {
    const card = getVtuberBySlug(db, req.params.slug);
    if (!card) {
      res.status(404).json({ error: "no_encontrado" });
      return;
    }
    res.json({ ...card, neighbors: getNeighbors(db, card.dexNumber) });
  });

  // --------------------------------------------------------------- facetas
  router.get("/meta", (req, res) => {
    const language =
      typeof req.query.language === "string" ? req.query.language : null;
    const q = typeof req.query.q === "string" ? req.query.q : "";
    res.json({
      ...facetCounts(db, { language, q }),
      generatedAt:
        db
          .prepare(`SELECT value FROM meta WHERE key = 'dataset_generated_at'`)
          .get()?.value ?? null,
    });
  });
}

/** Login, sesión y el guardia `requireAdmin` (lo devuelve para el resto de rutas). */
function rutasDeSesion({ router, db, sessions }) {
  // Freno a la fuerza bruta del login: de sobra para una persona, corto para un diccionario.
  const limiteLogin = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 30,
    standardHeaders: "draft-8",
    legacyHeaders: false,
  });

  // ------------------------------------------------------------ mantenedor
  router.post("/admin/login", limiteLogin, (req, res) => {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      res
        .status(400)
        .json({
          error: "payload_invalido",
          issues: formatIssues(parsed.error),
        });
      return;
    }
    const { username, password } = parsed.data;
    const user = db
      .prepare(
        "SELECT id, username, password_hash, role FROM admin_user WHERE username = ?",
      )
      .get(username);
    if (!user || !verifyPassword(password, user.password_hash)) {
      res.status(401).json({ error: "credenciales_invalidas" });
      return;
    }
    db.prepare(
      `UPDATE admin_user SET last_login_at = datetime('now') WHERE id = ?`,
    ).run(user.id);
    const token = sessions.issue({
      id: user.id,
      username: user.username,
      role: user.role,
    });
    audit(db, user.username, "admin_user", user.id, "login", null);
    res.json({ token, user: { username: user.username, role: user.role } });
  });

  router.get("/admin/session", (req, res) => {
    const header = req.get("authorization") ?? "";
    const token = header.startsWith("Bearer ") ? header.slice(7) : null;
    const user = token ? sessions.read(token) : null;
    if (!user) {
      res.status(401).json({ error: "no_autenticado" });
      return;
    }
    res.json({ user });
  });

  const requireAdmin = (req, res, next) => {
    const header = req.get("authorization") ?? "";
    const token = header.startsWith("Bearer ") ? header.slice(7) : null;
    const user = token ? sessions.read(token) : null;
    if (!user) {
      res.status(401).json({ error: "no_autenticado" });
      return;
    }
    req.user = user;
    next();
  };
  return requireAdmin;
}

/** Lectura de fichas en el mantenedor: listado con borradores, detalle, correo y siguiente dex. */
function rutasDeFichasAdmin({ router, db, solicitudes, requireAdmin }) {
  /**
   * Listado del MANTENEDOR: incluye borradores y ocultos. La ruta pública solo devuelve lo
   * publicado, así que una ficha en borrador (o una carta recién creada) no podía abrirse para
   * editarla.
   */
  router.get("/admin/vtubers", requireAdmin, async (req, res) => {
    const parsed = adminListQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      res
        .status(400)
        .json({ error: "query_invalida", issues: formatIssues(parsed.error) });
      return;
    }
    const { q, status, premium, correo, page, perPage } = parsed.data;
    try {
      res.json(
        await listarConCorreo(db, solicitudes, {
          q,
          correo,
          page,
          perPage,
          includeHidden: true,
          status: status === "all" ? null : status,
          premium: premium ? "todas" : false,
          sort: "dex",
        }),
      );
    } catch (error) {
      responderErrorInterno(res, error, "solicitudes_no_disponibles", 503);
    }
  });

  /** Detalle por id, sin filtrar por estado: es lo que el editor abre. */
  router.get("/admin/vtubers/:id", requireAdmin, async (req, res) => {
    const row = db
      .prepare(SQL_FICHA_POR_ID)
      .get(Number(req.params.id));
    const detail = row
      ? getVtuberBySlug(db, row.slug, { includeHidden: true })
      : null;
    if (!detail) {
      res.status(404).json({ error: "no_encontrado" });
      return;
    }
    // El correo va SOLO en el detalle del mantenedor; la cola puede no estar disponible y no tumba la ficha.
    let email = null;
    try {
      const correos = await correosDeFichas(solicitudes, {
        resolverFicha: (slug) =>
          getVtuberBySlug(db, slug, { includeHidden: true }),
      });
      email = correos.get(row.id) ?? null;
    } catch {
      /* sin cola, sin correo */
    }
    res.json({ ...detail, email });
  });

  /** Fija o quita el correo de una ficha (vive en la cola de solicitudes, no en la ficha). */
  router.put("/admin/vtubers/:id/correo", requireAdmin, async (req, res) => {
    const row = db
      .prepare("SELECT id FROM vtuber WHERE id = ?")
      .get(Number(req.params.id));
    if (!row) {
      res.status(404).json({ error: "no_encontrado" });
      return;
    }
    const parsed = fichaCorreoSchema.safeParse(req.body);
    if (!parsed.success) {
      res
        .status(400)
        .json({
          error: "payload_invalido",
          issues: formatIssues(parsed.error),
        });
      return;
    }
    try {
      res.json({
        email: await fijarCorreoDeFicha(solicitudes, row.id, parsed.data.email),
      });
    } catch (error) {
      if (error instanceof SolicitudError) {
        res
          .status(error.status)
          .json({ error: error.code, detail: error.detail });
      } else {
        responderErrorInterno(res, error, "solicitudes_no_disponibles", 503);
      }
    }
  });

  /** El siguiente número libre al final de la dex, para el botón "al final". */
  router.get("/admin/dex/next", requireAdmin, (_req, res) => {
    res.json({ next: ultimoDex(db) + 1 });
  });
}

/** Cola de solicitudes de los formularios públicos. */
function rutasDeSolicitudes({ router, db, imageRoot, solicitudes, requireAdmin }) {
  // ------------------------------------------------- solicitudes (formularios públicos)
  // La cola vive en `solicitudes` (un ejecutor SQLite); los formularios públicos escriben en el
  // mismo archivo desde Next. Las reglas son las de `solicitudes.mjs`, iguales a las de producción.
  router.get("/admin/solicitudes", requireAdmin, async (req, res) => {
    const estado = String(req.query.estado ?? "pendiente");
    const tipo = req.query.tipo ? String(req.query.tipo) : null;
    if (
      !["pendiente", "aprobada", "rechazada", "procesada", "todas"].includes(
        estado,
      ) ||
      (tipo && !["inscripcion", "baja", "modificacion"].includes(tipo))
    ) {
      res.status(400).json({ error: "query_invalida" });
      return;
    }
    try {
      // Aprovecha la visita para limpiar las imágenes caducadas (no hay un trabajo programado).
      await purgarCaducadas(solicitudes).catch(() => {});
      res.json(await listarSolicitudes(solicitudes, { estado, tipo }));
    } catch (error) {
      responderErrorInterno(res, error, "solicitudes_no_disponibles", 503);
    }
  });

  // Habilidades del TCG: mismas reglas que la ruta de Next (`server/src/tcg-habilidades.mjs`).
  const tcg = (trabajo) => async (req, res) => {
    try {
      res.json(await trabajo(req));
    } catch (error) {
      if (error instanceof TcgError) {
        res.status(error.status).json({ error: error.code, detail: error.detail, issues: error.issues });
        return;
      }
      responderErrorInterno(res, error, "tcg_no_disponible", 503);
    }
  };
  router.get(
    "/admin/tcg",
    requireAdmin,
    tcg(async () => {
      const datos = await listarTcg(solicitudes);
      const fila = db.prepare("SELECT name, dex_number AS dex FROM vtuber WHERE slug = ?");
      return {
        ...datos,
        asignaciones: datos.asignaciones.map((a) => {
          const f = fila.get(a.slug);
          return { ...a, nombre: f ? String(f.name) : null, dex: f ? Number(f.dex) : null };
        }),
      };
    }),
  );
  router.get("/admin/tcg/balance", requireAdmin, tcg((req) => balanceTcg(solicitudes, db, { dias: req.query.dias })));
  router.get("/admin/tcg/actividad", requireAdmin, tcg((req) => actividadTcg(solicitudes, db, { dias: req.query.dias })));
  router.get("/admin/tcg/codigos", requireAdmin, tcg(() => listarCodigos(solicitudes)));
  router.post("/admin/tcg/codigos", requireAdmin, tcg((req) => crearCodigo(solicitudes, db, req.body, req.user.username)));
  router.delete("/admin/tcg/codigos/:codigo", requireAdmin, tcg((req) => cerrarCodigo(solicitudes, req.params.codigo)));
  // PayPal solo vive en Next: desde aquí se registran y se deshacen pagos, no se revisan.
  router.get("/admin/tcg/tienda", requireAdmin, tcg(async () => ({ ...(await comprasParaAdmin(solicitudes, db)), venta: "apagada", cerrada: true })));
  router.post("/admin/tcg/tienda", requireAdmin, tcg(async (req) => ({ ...(await registrarPago(solicitudes, db, req.body, req.user.username)), venta: "apagada", cerrada: true })));
  router.delete("/admin/tcg/tienda/:orden", requireAdmin, tcg(async (req) => ({ ...(await deshacerCompra(solicitudes, db, req.params.orden)), venta: "apagada", cerrada: true })));
  router.get("/admin/tcg/destacadas", requireAdmin, tcg(() => destacadasParaAdmin(solicitudes, db)));
  router.put("/admin/tcg/destacadas/:semana", requireAdmin, tcg((req) => ponerDestacada(solicitudes, db, req.params.semana, req.body, req.user.username)));
  router.get("/admin/tcg/metas", requireAdmin, tcg(() => metasParaAdmin(solicitudes)));
  router.put("/admin/tcg/metas/evento/:semana", requireAdmin, tcg((req) => ponerEvento(solicitudes, req.params.semana, req.body, req.user.username)));
  router.delete("/admin/tcg/metas/evento/:semana", requireAdmin, tcg((req) => quitarEvento(solicitudes, req.params.semana)));
  router.put("/admin/tcg/metas/misiones", requireAdmin, tcg((req) => ponerMisiones(solicitudes, req.body, req.user.username)));
  router.post(
    "/admin/tcg/habilidades",
    requireAdmin,
    tcg((req) => crearHabilidad(solicitudes, req.body, req.user.username)),
  );
  router.patch(
    "/admin/tcg/habilidades/:id",
    requireAdmin,
    tcg((req) => editarHabilidad(solicitudes, req.params.id, req.body, req.user.username)),
  );
  router.delete(
    "/admin/tcg/habilidades/:id",
    requireAdmin,
    tcg((req) => eliminarHabilidad(solicitudes, req.params.id)),
  );
  router.put(
    "/admin/tcg/asignaciones/:slug",
    requireAdmin,
    tcg(async (req) => ({
      asignacion: await asignarACarta(solicitudes, req.params.slug, req.body, req.user.username),
    })),
  );
  // Cartas creadas en el mantenedor (Armas, VTubers, Escenarios y Canjes; mismas reglas que Next). La imagen llega como WebP crudo.
  router.post("/admin/tcg/armas", requireAdmin, tcg((req) => crearArma(solicitudes, req.body, req.user.username)));
  router.patch(
    "/admin/tcg/armas/:id",
    requireAdmin,
    tcg((req) => editarArma(solicitudes, req.params.id, req.body, req.user.username)),
  );
  router.delete("/admin/tcg/armas/:id", requireAdmin, tcg((req) => eliminarArma(solicitudes, req.params.id)));
  router.put(
    "/admin/tcg/armas/:id/imagen",
    requireAdmin,
    express.raw({ type: () => true, limit: 1024 * 1024 }),
    // `express.json` corre antes: un cuerpo JSON llega como objeto y no como Buffer.
    tcg((req) => guardarImagenDeArma(solicitudes, req.params.id, req.body instanceof Buffer ? req.body : null)),
  );
  router.delete(
    "/admin/tcg/armas/:id/imagen",
    requireAdmin,
    tcg((req) => quitarImagenDeArma(solicitudes, req.params.id)),
  );
  // Arte propio de la carta del TCG de una ficha (aparte de la imagen del catálogo): WebP crudo, como el de las cartas creadas.
  router.put(
    "/admin/tcg/arte/:slug",
    requireAdmin,
    express.raw({ type: () => true, limit: 1024 * 1024 }),
    tcg((req) =>
      guardarArteDeFicha(solicitudes, req.params.slug, req.body instanceof Buffer ? req.body : null, req.user.username),
    ),
  );
  router.delete("/admin/tcg/arte/:slug", requireAdmin, tcg((req) => quitarArteDeFicha(solicitudes, req.params.slug)));
  // Fondo propio de la carta del TCG de una ficha (2026-12-19): misma forma que el arte.
  router.put(
    "/admin/tcg/fondo/:slug",
    requireAdmin,
    express.raw({ type: () => true, limit: 1024 * 1024 }),
    tcg((req) =>
      guardarFondoDeFicha(solicitudes, req.params.slug, req.body instanceof Buffer ? req.body : null, req.user.username),
    ),
  );
  router.delete("/admin/tcg/fondo/:slug", requireAdmin, tcg((req) => quitarFondoDeFicha(solicitudes, req.params.slug)));

  router.get("/admin/solicitudes/rechazos", requireAdmin, async (req, res) => {
    const dias = Math.min(30, Math.max(1, Number(req.query.dias) || 7));
    try {
      res.json(await resumenDeFormularios(solicitudes, { dias }));
    } catch (error) {
      responderErrorInterno(res, error, "solicitudes_no_disponibles", 503);
    }
  });

  // Las imágenes que la persona subió con el formulario: la lista y los bytes de cada una, para verlas
  // antes de aprobar. Solo el mantenedor.
  router.get(
    "/admin/solicitudes/:id/imagenes",
    requireAdmin,
    async (req, res) => {
      try {
        res.json({
          imagenes: await imagenesDeSolicitud(solicitudes, req.params.id),
        });
      } catch (error) {
        responderErrorInterno(res, error, "solicitudes_no_disponibles", 503);
      }
    },
  );

  router.get(
    "/admin/solicitudes/:id/imagen/:tipo",
    requireAdmin,
    async (req, res) => {
      try {
        const imagen = (
          await imagenesParaAplicar(solicitudes, req.params.id)
        ).find((i) => i.tipo === req.params.tipo);
        if (!imagen) {
          res.status(404).json({ error: "no_encontrado" });
          return;
        }
        res
          .set({
            "content-type": "image/webp",
            "cache-control": "private, no-store",
            "x-content-type-options": "nosniff",
          })
          .send(imagen.bytes);
      } catch (error) {
        responderErrorInterno(res, error, "solicitudes_no_disponibles", 503);
      }
    },
  );

  router.post(
    "/admin/solicitudes/:id/resolver",
    requireAdmin,
    async (req, res) => {
      const accion = req.body?.accion;
      if (!["aprobar", "rechazar", "procesar"].includes(accion)) {
        res
          .status(400)
          .json({
            error: "payload_invalido",
            detail: "accion: aprobar | rechazar | procesar",
          });
        return;
      }
      const nota = typeof req.body?.nota === "string" ? req.body.nota : "";
      try {
        const solicitud = await leerSolicitud(solicitudes, req.params.id);
        if (!solicitud) {
          res.status(404).json({ error: "no_encontrado" });
          return;
        }
        if (solicitud.estado !== "pendiente") {
          res
            .status(409)
            .json({
              error: "ya_resuelta",
              detail: "esta solicitud ya fue resuelta",
            });
          return;
        }
        let vtuberSlug = null;
        let fichaId = null;
        if (accion === "aprobar") {
          const aprobada = aprobarSolicitud(db, solicitud, req.user.username);
          if (aprobada.rechazo) {
            res.status(400).json(aprobada.rechazo);
            return;
          }
          ({ vtuberSlug, fichaId } = aprobada);
        }
        const estado = ESTADO_TRAS_RESOLVER[accion];
        const resuelta = await resolverSolicitud(solicitudes, req.params.id, {
          estado,
          actor: req.user.username,
          nota,
          vtuberSlug,
        });
        // Aprobada: las imágenes subidas pasan a ser las de la ficha (con `sharp`, como la subida del
        // mantenedor). Si alguna falla la aprobación sigue en pie y se informa cuál.
        const imagenes =
          estado === "aprobada" && fichaId
            ? await copiarImagenesAprobadas(
                { db, solicitudes, imageRoot },
                { id: req.params.id, fichaId, vtuberSlug, actor: req.user.username },
              )
            : { aplicadas: [], fallidas: [] };
        res.json({ solicitud: resuelta, imagenes });
      } catch (error) {
        if (error instanceof SolicitudError) {
          res
            .status(error.status)
            .json({ error: error.code, detail: error.detail });
          return;
        }
        responderError(res, error);
      }
    },
  );
}

/** Alta y edición de fichas. */
function rutasDeEdicion({ router, db, requireAdmin }) {
  router.post("/admin/vtubers", requireAdmin, (req, res) => {
    const parsed = vtuberCreateSchema.safeParse(req.body);
    if (!parsed.success) {
      res
        .status(400)
        .json({
          error: "payload_invalido",
          issues: formatIssues(parsed.error),
        });
      return;
    }
    try {
      const creada = enTransaccion(db, () => {
        const resultado = crearFicha(db, parsed.data);
        audit(
          db,
          req.user.username,
          "vtuber",
          resultado.id,
          "create",
          parsed.data,
        );
        return resultado;
      });
      res
        .status(201)
        .json(getVtuberBySlug(db, creada.slug, { includeHidden: true }));
    } catch (error) {
      responderError(res, error);
    }
  });

  router.patch("/admin/vtubers/:id", requireAdmin, (req, res) => {
    const id = Number(req.params.id);
    const current = db.prepare("SELECT id FROM vtuber WHERE id = ?").get(id);
    if (!current) {
      res.status(404).json({ error: "no_encontrado" });
      return;
    }
    const parsed = vtuberUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      res
        .status(400)
        .json({
          error: "payload_invalido",
          issues: formatIssues(parsed.error),
        });
      return;
    }
    try {
      const slug = enTransaccion(db, () => {
        const resultado = aplicarParche(db, id, parsed.data);
        audit(db, req.user.username, "vtuber", id, "update", parsed.data);
        return resultado;
      });
      res.json(getVtuberBySlug(db, slug, { includeHidden: true }));
    } catch (error) {
      responderError(res, error);
    }
  });
}

/** Catálogo de facciones. */
function rutasDeFacciones({ router, db, requireAdmin }) {
  // ------------------------------------------------------------- facciones
  router.get("/admin/factions", requireAdmin, (_req, res) => {
    res.json({ items: listarFacciones(db) });
  });

  router.post("/admin/factions", requireAdmin, (req, res) => {
    const parsed = factionCreateSchema.safeParse(req.body);
    if (!parsed.success) {
      res
        .status(400)
        .json({
          error: "payload_invalido",
          issues: formatIssues(parsed.error),
        });
      return;
    }
    try {
      const faccion = enTransaccion(db, () => {
        const creada = crearFaccion(db, parsed.data);
        audit(
          db,
          req.user.username,
          "faction",
          creada.id,
          "create",
          parsed.data,
        );
        return creada;
      });
      res.status(201).json({ faction: faccion, items: listarFacciones(db) });
    } catch (error) {
      responderError(res, error);
    }
  });

  router.patch("/admin/factions/:id", requireAdmin, (req, res) => {
    const parsed = factionUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      res
        .status(400)
        .json({
          error: "payload_invalido",
          issues: formatIssues(parsed.error),
        });
      return;
    }
    try {
      const id = Number(req.params.id);
      const faccion = enTransaccion(db, () => {
        const editada = editarFaccion(db, id, parsed.data);
        audit(db, req.user.username, "faction", id, "update", parsed.data);
        return editada;
      });
      res.json({ faction: faccion, items: listarFacciones(db) });
    } catch (error) {
      responderError(res, error);
    }
  });

  /** `DELETE /admin/factions/:id?mergeInto=<id>`: sin `mergeInto` las fichas pierden la facción. */
  router.delete("/admin/factions/:id", requireAdmin, (req, res) => {
    try {
      const id = Number(req.params.id);
      const mergeInto =
        req.query.mergeInto === undefined ? null : Number(req.query.mergeInto);
      if (mergeInto !== null && !Number.isInteger(mergeInto)) {
        res
          .status(400)
          .json({
            error: "fusion_invalida",
            detail: "mergeInto debe ser un id",
          });
        return;
      }
      enTransaccion(db, () => {
        eliminarFaccion(db, id, { fusionarEn: mergeInto });
        audit(
          db,
          req.user.username,
          "faction",
          id,
          mergeInto === null ? "delete" : "merge",
          { mergeInto },
        );
      });
      res.json({ ok: true, items: listarFacciones(db) });
    } catch (error) {
      responderError(res, error);
    }
  });
}

/** Subida y borrado de imágenes (fichas y emblemas). */
function rutasDeImagenes({ router, db, imageRoot, requireAdmin }) {
  // ------------------------------------------------- subida de imágenes (admin)
  // El cuerpo llega como binario crudo (`express.raw`), así que hay que subir el
  // límite SOLO en estas rutas: el JSON global está en 1 MB y una imagen lo
  // supera. El tipo se valida por contenido con `sharp` dentro de `saveUploadedImage`.
  const rawImage = express.raw({
    type: () => true,
    limit: MAX_UPLOAD_BYTES,
  });

  /**
   * Emblema de una facción. La ruta guardada en `faction.icon` lleva `?v=<ms>`: el archivo es
   * canónico (`faction/<slug>.png`) y reemplazarlo no cambia su URL, así que sin versión el
   * navegador seguiría mostrando el emblema anterior (misma razón que las imágenes de las fichas).
   */
  router.post(
    "/admin/factions/:id/image",
    requireAdmin,
    rawImage,
    async (req, res) => {
      const id = Number(req.params.id);
      const faccion = db
        .prepare("SELECT id, slug FROM faction WHERE id = ?")
        .get(id);
      if (!faccion) {
        res.status(404).json({ error: "no_encontrado" });
        return;
      }
      try {
        const saved = await saveFactionEmblem({
          buffer: req.body,
          slug: faccion.slug,
          imageRoot,
          sharp: await import("sharp").then((m) => m.default),
        });
        const editada = enTransaccion(db, () => {
          const resultado = editarFaccion(db, id, {
            icon: `${saved.path}?v=${Date.now()}`,
          });
          audit(db, req.user.username, "faction", id, "upload-emblem", saved);
          return resultado;
        });
        res.json({
          faction: editada,
          items: listarFacciones(db),
          asset: saved,
        });
      } catch (error) {
        const known = [
          "no_es_imagen",
          "archivo_vacio",
          "slug_invalido",
          "archivo_demasiado_grande",
        ];
        const mensaje = String(error?.message ?? "");
        if (
          known.includes(mensaje) ||
          mensaje.startsWith("formato_no_soportado")
        ) {
          res.status(400).json({ error: mensaje });
          return;
        }
        responderErrorInterno(res, error, "error_al_subir");
      }
    },
  );

  router.post(
    "/admin/vtubers/:id/image/:kind",
    requireAdmin,
    rawImage,
    async (req, res) => {
      const id = Number(req.params.id);
      const kind = req.params.kind;
      const row = db
        .prepare(SQL_FICHA_POR_ID)
        .get(id);
      if (!row) {
        res.status(404).json({ error: "no_encontrado" });
        return;
      }
      if (!specDeKind(kind)) {
        res
          .status(400)
          .json({
            error: "kind_invalido",
            allowed: Object.keys(UPLOADABLE_KINDS),
          });
        return;
      }
      try {
        const saved = await saveUploadedImage({
          buffer: req.body,
          kind,
          slug: row.slug,
          imageRoot,
          sharp: await import("sharp").then((m) => m.default),
        });
        const replaced = registrarAsset(db, id, kind, saved);
        audit(db, req.user.username, "vtuber", id, `upload-${kind}`, {
          path: saved.path,
          width: saved.width,
          height: saved.height,
          bytes: saved.bytes,
          replaced,
        });
        const updated = getVtuberBySlug(db, row.slug, { includeHidden: true });
        res.json({ ok: true, kind, asset: saved, vtuber: updated });
      } catch (error) {
        const known = [
          "no_es_imagen",
          "archivo_vacio",
          "kind_invalido",
          "slug_invalido",
          "archivo_demasiado_grande",
        ];
        const mensaje = String(error?.message ?? "");
        if (known.includes(mensaje)) {
          res.status(400).json({ error: mensaje });
          return;
        }
        responderErrorInterno(res, error, "error_al_subir");
      }
    },
  );

  router.delete(
    "/admin/vtubers/:id/image/:kind",
    requireAdmin,
    async (req, res) => {
      const id = Number(req.params.id);
      const kind = req.params.kind;
      const row = db
        .prepare(SQL_FICHA_POR_ID)
        .get(id);
      if (!row) {
        res.status(404).json({ error: "no_encontrado" });
        return;
      }
      if (!specDeKind(kind)) {
        res
          .status(400)
          .json({
            error: "kind_invalido",
            allowed: Object.keys(UPLOADABLE_KINDS),
          });
        return;
      }
      const removed = await removeUploadedImage({
        kind,
        slug: row.slug,
        imageRoot,
      });
      db.prepare("DELETE FROM asset WHERE vtuber_id = ? AND kind = ?").run(
        id,
        kind,
      );
      audit(db, req.user.username, "vtuber", id, `remove-${kind}`, removed);
      const updated = getVtuberBySlug(db, row.slug, { includeHidden: true });
      res.json({ ok: true, kind, vtuber: updated });
    },
  );
}

/** Estado en lote, auditoría y estadísticas. */
function rutasDeAuditoria({ router, db, solicitudes, requireAdmin }) {
  router.post("/admin/vtubers/bulk-status", requireAdmin, (req, res) => {
    const parsed = bulkStatusSchema.safeParse(req.body);
    if (!parsed.success) {
      res
        .status(400)
        .json({
          error: "payload_invalido",
          issues: formatIssues(parsed.error),
        });
      return;
    }
    const { ids, status } = parsed.data;
    const update = db.prepare(
      `UPDATE vtuber SET status = ?, updated_at = datetime('now') WHERE id = ?`,
    );
    db.exec("BEGIN");
    try {
      ids.forEach((id) => update.run(status, id));
      refreshFacetCounters(db);
      audit(db, req.user.username, "vtuber", null, "bulk-status", {
        ids,
        status,
      });
      db.exec("COMMIT");
    } catch (error) {
      db.exec("ROLLBACK");
      responderErrorInterno(res, error, "error_al_guardar");
      return;
    }
    res.json({ updated: ids.length, status });
  });

  router.get("/admin/audit", requireAdmin, (_req, res) => {
    const rows = db
      .prepare(
        "SELECT id, actor, entity, entity_id AS entityId, action, payload, created_at AS createdAt FROM audit_log ORDER BY id DESC LIMIT 100",
      )
      .all();
    res.json({ items: rows });
  });

  router.get("/admin/stats", requireAdmin, async (_req, res, next) => {
    try {
      res.json(await estadisticasDelMantenedor(db, solicitudes));
    } catch (error) {
      next(error);
    }
  });
}

/**
 * Construye el router de la API. Las rutas se registran por bloques y en el MISMO orden de siempre:
 * en Express el orden decide qué ruta atiende primero.
 * @param {{db: import('node:sqlite').DatabaseSync, sessions: object, imageRoot: string}} deps
 */
export function createApiRouter({ db, sessions, imageRoot, solicitudes }) {
  const router = express.Router();
  const ctx = { router, db, sessions, imageRoot, solicitudes };
  rutasPublicas(ctx);
  ctx.requireAdmin = rutasDeSesion(ctx);
  rutasDeFichasAdmin(ctx);
  rutasDeSolicitudes(ctx);
  rutasDeEdicion(ctx);
  rutasDeFacciones(ctx);
  rutasDeImagenes(ctx);
  rutasDeAuditoria(ctx);
  return router;
}

export { hashPassword } from "./auth.mjs";
