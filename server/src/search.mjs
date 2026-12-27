// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/**
 * Motor de búsqueda y facetas sobre SQLite.
 *
 * Reemplaza el buscador del origen (que hacía `scrollIntoView` a la primera
 * coincidencia del DOM y avisaba con un `alert`) por:
 *   · consultas paginadas con total real,
 *   · coincidencia difusa por tokens (FTS5) + LIKE como respaldo,
 *   · orden configurable (dex, A-Z, poder),
 *   · conteos de facetas calculados en la base, no recorriendo 785 divs.
 */
import { valorEquilibrado } from "./equilibrio.mjs";
import { GRADOS, GRADO_DE_BAJA, numeroDeCertificado } from "../../shared/premium.mjs";
import { ocultarFichaDeteriorada } from "../../shared/ficha-deteriorada.mjs";
import { cadenaDeMadres, familiaDe, mapaDeMadres } from "../../shared/facciones-madre.mjs";
import { encuadreDeTexto } from "../../shared/encuadre.mjs";
import { normalizeText } from "./text.mjs";

const SORT_SQL = {
  dex: "v.dex_number ASC",
  "dex-desc": "v.dex_number DESC",
  name: "v.search_name ASC",
  power: "v.power_score DESC NULLS LAST, v.dex_number ASC",
};

/**
 * Columnas y unión del premium. Sin la tabla (base empaquetada anterior a esta función, abierta
 * en SOLO LECTURA y por tanto sin el esquema nuevo) se devuelven NULL: la carta sale normal en
 * vez de que la consulta entera falle con `no such table: premium`.
 */
const PREMIUM_COLUMNAS = `, pr.grade AS premiumGrade, pr.since AS premiumSince, pr.graded_at AS premiumGradedAt, pr.origin AS premiumOrigin`;
const PREMIUM_UNION = `LEFT JOIN premium pr ON pr.vtuber_id = v.id`;
const SIN_PREMIUM_COLUMNAS = `, NULL AS premiumGrade, NULL AS premiumSince, NULL AS premiumGradedAt, NULL AS premiumOrigin`;

/**
 * ¿Tiene esta base la tabla `premium`? Solo se recuerda el SÍ: una base escribible la crea al
 * abrirse y a partir de ahí no vuelve a preguntarse, pero un NO puede cambiar (otro proceso
 * aplica el esquema) y cachearlo dejaría la función apagada hasta reiniciar.
 */
const conPremium = new WeakSet();
export function tienePremium(db) {
  if (conPremium.has(db)) {
    return true;
  }
  const hay = Boolean(
    db
      .prepare(
        `SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'premium'`,
      )
      .get(),
  );
  if (hay) {
    conPremium.add(db);
  }
  return hay;
}

/** Las fichas que tienen uno de esos grados, con su slug y nombre REALES: es para el servidor, no para el público. */
export function fichasConGrado(db, grados) {
  if (!tienePremium(db)) {
    return [];
  }
  return db
    .prepare(
      `SELECT v.id, v.slug, v.name FROM premium p JOIN vtuber v ON v.id = p.vtuber_id
        WHERE p.grade IN (${grados.map(() => "?").join(",")})`,
    )
    .all(...grados)
    .map((f) => ({ id: Number(f.id), slug: String(f.slug), name: String(f.name) }));
}

/**
 * ¿Tiene esta base esa columna de `vtuber`? Una base empaquetada anterior se abre en SOLO LECTURA y no recibe
 * la migración: sin esta pregunta, el `SELECT` fallaría con `no such column` y se caería el catálogo entero.
 * Como `tienePremium`, solo se recuerda el SÍ.
 */
function detectorDeColumna(columna) {
  const conColumna = new WeakSet();
  return (db) => {
    if (conColumna.has(db)) {
      return true;
    }
    const hay = Boolean(
      db
        .prepare("SELECT 1 FROM pragma_table_info('vtuber') WHERE name = ?")
        .get(columna),
    );
    if (hay) {
      conColumna.add(db);
    }
    return hay;
  };
}

/** Encuadre del dibujo (`shared/encuadre.mjs`). */
export const tieneEncuadre = detectorDeColumna("art_frame");
/** Quién hizo la ilustración (`leerIlustrador`). */
const tieneIlustrador = detectorDeColumna("illustrator_id");

/** Expresión SQL que arma el objeto VTuber de la vista de carta. */
const armarSelect = (premium, encuadre) => `
  SELECT
    v.id, v.dex_number AS dexNumber, v.slug, v.name, v.phrase,
    v.card_text AS cardText, v.card_text_confidence AS cardTextConfidence,
    v.theme_color AS themeColor, v.secondary_color AS secondaryColor,
    v.palette AS paletteJson, ${encuadre ? "v.art_frame" : "NULL"} AS artFrameJson,
    v.level, v.power_score AS powerScore,
    v.exp_current AS expCurrent, v.exp_max AS expMax,
    v.has_detail AS hasDetail, v.status, v.created_at AS createdAt,
    v.birthday, v.height, v.hashtag, v.favorite_color AS favoriteColor,
    a_card.path  AS cardImage,
    a_thumb.path AS thumbImage,
    a_logo.path  AS logoImage,
    a_character.path AS characterImage,
    a_background.path AS backgroundImage,
    a_radar.path AS radarImage,
    (SELECT json_group_array(json_object('slug', c.slug, 'name', c.name, 'flag', c.flag))
       FROM (SELECT country_id FROM vtuber_country WHERE vtuber_id = v.id ORDER BY position) vc
       JOIN country c ON c.id = vc.country_id) AS countriesJson,
    (SELECT json_group_array(t.label)
       FROM (SELECT tag_id FROM vtuber_tag WHERE vtuber_id = v.id AND position >= 0 ORDER BY position) vt
       JOIN tag t ON t.id = vt.tag_id AND t.kind = 'group') AS groupsJson,
    (SELECT json_group_array(t.label)
       FROM (SELECT tag_id FROM vtuber_tag WHERE vtuber_id = v.id AND position >= 0 ORDER BY position) vt
       JOIN tag t ON t.id = vt.tag_id AND t.kind = 'artist') AS artistsJson,
    (SELECT json_group_array(f.label)
       FROM (SELECT faction_id FROM vtuber_faction WHERE vtuber_id = v.id ORDER BY position) vf
       JOIN faction f ON f.id = vf.faction_id) AS factionsJson,
    /* Facciones con su emblema: la carta 3D lo superpone como holograma. */
    (SELECT json_group_array(json_object('label', f.label, 'slug', f.slug, 'icon', f.icon))
       FROM (SELECT faction_id FROM vtuber_faction WHERE vtuber_id = v.id ORDER BY position) vf
       JOIN faction f ON f.id = vf.faction_id) AS factionIconsJson,
    (SELECT json_group_array(code) FROM vtuber_language WHERE vtuber_id = v.id) AS languagesJson,
    (SELECT json_group_array(json_object('slug', slug, 'value', value)) FROM (
        SELECT slug, value FROM stat WHERE vtuber_id = v.id AND value IS NOT NULL AND slug NOT IN ('level', 'exp')
        ORDER BY position LIMIT 5)) AS statsPreviewJson,
    (SELECT COUNT(*) FROM social WHERE vtuber_id = v.id) AS socialCount
    ${premium ? PREMIUM_COLUMNAS : SIN_PREMIUM_COLUMNAS}
  FROM vtuber v
  LEFT JOIN asset a_card   ON a_card.vtuber_id = v.id AND a_card.kind = 'card'
  LEFT JOIN asset a_thumb  ON a_thumb.vtuber_id = v.id AND a_thumb.kind = 'thumb'
  LEFT JOIN asset a_logo   ON a_logo.vtuber_id = v.id AND a_logo.kind = 'logo'
  LEFT JOIN asset a_character ON a_character.vtuber_id = v.id AND a_character.kind = 'character'
  LEFT JOIN asset a_background ON a_background.vtuber_id = v.id AND a_background.kind = 'background'
  LEFT JOIN asset a_radar  ON a_radar.vtuber_id = v.id AND a_radar.kind = 'radar'
  ${premium ? PREMIUM_UNION : ""}
`;

// Se arman UNA vez: el texto no depende de la consulta, solo de si la base conoce el premium y el encuadre.
const SELECTS = new Map(
  [true, false].flatMap((premium) =>
    [true, false].map((encuadre) => [
      `${premium}|${encuadre}`,
      armarSelect(premium, encuadre),
    ]),
  ),
);
const cardSelect = (db) =>
  SELECTS.get(`${tienePremium(db)}|${tieneEncuadre(db)}`);

const parseJsonArray = (value) => {
  if (!value) {
    return [];
  }
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

/**
 * `node:sqlite` devuelve objetos sin prototipo. Se normalizan a objetos planos
 * para que el resto del código (y los consumidores de la API) trabajen con
 * estructuras corrientes, comparables con `deepEqual`.
 */
const plain = (row) => (row ? { ...row } : row);

/**
 * Las rutas de assets se sirven desde la raíz del sitio (`/images/...`): una
 * ruta relativa se rompería en rutas anidadas del SPA (`/v/:slug/images/...`).
 */
const toPublicPath = (value) =>
  value && !value.startsWith("/") && !/^https?:/.test(value)
    ? `/${value}`
    : value;

/** Fila SQL -> objeto JSON que consume la app. */
export function mapCard(row) {
  if (!row) {
    return null;
  }
  return {
    id: row.id,
    dexNumber: row.dexNumber,
    slug: row.slug,
    name: row.name,
    phrase: row.phrase,
    /** Texto personalizado impreso en la carta (OCR). */
    cardText: row.cardText ?? null,
    cardTextConfidence: row.cardTextConfidence ?? null,
    themeColor: row.themeColor,
    secondaryColor: row.secondaryColor,
    palette: parseJsonArray(row.paletteJson),
    /** Encuadre del dibujo en la carta (`shared/encuadre.mjs`); `null` = como siempre. */
    artFrame: encuadreDeTexto(row.artFrameJson),
    level: row.level,
    powerScore: row.powerScore,
    hasDetail: Boolean(row.hasDetail),
    status: row.status,
    /** Alta de la ficha en el sitio: de ahí se cuenta la antigüedad de su experiencia. */
    createdAt: row.createdAt ?? null,
    birthday: row.birthday,
    height: row.height,
    hashtag: row.hashtag,
    favoriteColor: row.favoriteColor,
    countries: parseJsonArray(row.countriesJson),
    groups: parseJsonArray(row.groupsJson),
    artists: parseJsonArray(row.artistsJson),
    factions: parseJsonArray(row.factionsJson),
    /** Facciones con emblema, para superponerlo como holograma en la carta. */
    factionIcons: parseJsonArray(row.factionIconsJson)
      .map((f) => ({
        label: f?.label ?? null,
        slug: f?.slug ?? null,
        icon: f?.icon ? toPublicPath(f.icon) : null,
      }))
      .filter((f) => f.label),
    languages: parseJsonArray(row.languagesJson),
    // Sin nivel/EXP y con cada valor limitado por el equilibrio: la barra de la carta no la domina una ficha inflada.
    statsPreview: parseJsonArray(row.statsPreviewJson)
      .filter((s) => typeof s?.value === "number")
      .map((s) => valorEquilibrado(s.slug, s.value)),
    socialCount: row.socialCount ?? 0,
    /**
     * Carta premium: `null` en una carta normal (la inmensa mayoría). El certificado se DERIVA
     * del número de dex (`numeroDeCertificado`): un dato recalculable no se guarda.
     */
    premium: row.premiumGrade
      ? {
          grade: row.premiumGrade,
          since: row.premiumSince,
          gradedAt: row.premiumGradedAt,
          origin: row.premiumOrigin ?? "donacion",
          cert: numeroDeCertificado(row.dexNumber),
        }
      : null,
    images: {
      /**
       * El PERSONAJE normalizado al lienzo de carta. Es lo que deben usar las
       * vistas que dibujan al VTuber (la carta 3D, el listado): ya viene en la
       * proporción correcta, así que estirarla a un marco no lo deforma.
       */
      character: toPublicPath(row.characterImage),
      /**
       * El FONDO: capa opcional que la carta 3D pinta POR DETRÁS del personaje.
       * Puede ser `null` —hoy lo es en las 785 fichas, porque el tipo acaba de
       * nacer y nadie ha subido ninguna— y la carta se dibuja igual que antes.
       */
      background: toPublicPath(row.backgroundImage),
      /** La FICHA apaisada del sitio (legacy): respaldo si no hay personaje. */
      card: toPublicPath(row.cardImage),
      thumb: toPublicPath(row.thumbImage),
      logo: toPublicPath(row.logoImage),
      radar: toPublicPath(row.radarImage),
    },
  };
}

/**
 * Traduce el término de búsqueda a una expresión segura para FTS5.
 * "mizuno ark" -> `mizuno* AND ark*` (prefijos, sin sintaxis del usuario).
 */
export function buildFtsQuery(term) {
  const tokens = normalizeText(term)
    .split(/[^\p{L}\p{N}]+/u)
    .filter((token) => token.length > 0)
    .slice(0, 8);
  if (tokens.length === 0) {
    return null;
  }
  return tokens.map((token) => `"${token}"*`).join(" AND ");
}

/** Normaliza la lista de países pedida (acepta slug o nombre). */
function normalizeCountryFilters(values) {
  return values
    .flatMap((value) => String(value).split(","))
    .map((value) => value.trim())
    .filter(Boolean)
    .map((value) => value.toLowerCase());
}

/** Una lista de filtro (`a,b` o varias) limpia y, si se pide, en minúsculas. */
function listaDeFiltro(values, { minusculas = false } = {}) {
  return values
    .flatMap((value) => String(value).split(","))
    .map((v) => (minusculas ? v.trim().toLowerCase() : v.trim()))
    .filter(Boolean);
}

function filtroDeEstado(f, includeHidden, status) {
  if (!includeHidden) {
    f.where.push(`v.status = 'published'`);
  } else if (status) {
    f.where.push("v.status = ?");
    f.args.push(status);
  } else {
    // El mantenedor sin estado concreto: todas (publicadas, borradores y ocultas).
  }
}

function filtroPremium(db, f, premium) {
  if (!premium) {
    return;
  }
  // Sin la tabla no hay ninguna premium: el filtro devuelve vacío en vez de fallar.
  if (!tienePremium(db)) {
    f.where.push("0");
  } else if (premium === "todas") {
    f.where.push("EXISTS (SELECT 1 FROM premium p WHERE p.vtuber_id = v.id)");
  } else {
    f.where.push(
      `EXISTS (SELECT 1 FROM premium p WHERE p.vtuber_id = v.id AND p.grade IN (${GRADOS.map(() => "?").join(",")}))`,
    );
    f.args.push(...GRADOS);
  }
}

function filtroDeTexto(db, f, q, includeHidden) {
  const term = String(q).trim();
  if (!term) {
    return;
  }
  const ftsQuery = buildFtsQuery(term);
  const like = `%${normalizeText(term)}%`;
  if (ftsQuery) {
    f.where.push(`(
        v.id IN (SELECT rowid FROM vtuber_fts WHERE vtuber_fts MATCH ?)
        OR v.search_name LIKE ?
        OR v.card_text LIKE ?
        OR v.dex_number = ?
      )`);
    f.args.push(ftsQuery, like, like, Number(term) || -1);
  } else {
    f.where.push(
      "(v.search_name LIKE ? OR v.card_text LIKE ? OR v.dex_number = ?)",
    );
    f.args.push(like, like, Number(term) || -1);
  }
  // Buscar por texto no puede revelar a quien se dio de baja: una ficha deteriorada no sale por su nombre.
  if (!includeHidden && tienePremium(db)) {
    f.where.push(
      "NOT EXISTS (SELECT 1 FROM premium pb WHERE pb.vtuber_id = v.id AND pb.grade = ?)",
    );
    f.args.push(GRADO_DE_BAJA);
  }
}

function filtroDePaises(f, countries) {
  const countryList = normalizeCountryFilters(countries);
  if (countryList.length === 0) {
    return;
  }
  f.where.push(`EXISTS (
      SELECT 1 FROM vtuber_country vc JOIN country c ON c.id = vc.country_id
      WHERE vc.vtuber_id = v.id AND (c.slug IN (${countryList.map(() => "?").join(",")})
        OR lower(c.name) IN (${countryList.map(() => "?").join(",")}))
    )`);
  f.args.push(...countryList, ...countryList);
}

function filtroDeIdiomas(f, languages) {
  if (languages.length === 0) {
    return;
  }
  const langList = listaDeFiltro(languages);
  if (langList.length === 0) {
    return;
  }
  f.where.push(`EXISTS (
        SELECT 1 FROM vtuber_language vl
        WHERE vl.vtuber_id = v.id AND vl.code IN (${langList.map(() => "?").join(",")})
      )`);
  f.args.push(...langList);
}

function filtroDeEtiquetas(f, kind, values) {
  const list = listaDeFiltro(values, { minusculas: true });
  if (list.length === 0) {
    return;
  }
  f.where.push(`EXISTS (
      SELECT 1 FROM vtuber_tag vt JOIN tag t ON t.id = vt.tag_id
      WHERE vt.vtuber_id = v.id AND t.kind = ?
        AND (t.slug IN (${list.map(() => "?").join(",")}) OR lower(t.label) IN (${list.map(() => "?").join(",")}))
    )`);
  f.args.push(kind, ...list, ...list);
}

/**
 * ¿Tiene esta base la columna `faction.parent_id` (subfacciones)? La crea una migración: la base
 * empaquetada abierta en solo lectura puede no tenerla. Como `tienePremium`, solo se recuerda el SÍ.
 */
const conMadres = new WeakSet();
function tieneSubfacciones(db) {
  if (conMadres.has(db)) {
    return true;
  }
  const hay = db
    .prepare("PRAGMA table_info(faction)")
    .all()
    .some((columna) => columna.name === "parent_id");
  if (hay) {
    conMadres.add(db);
  }
  return hay;
}

/**
 * Filtro por facción. Una SUBFACCIÓN cuenta como su madre (la misma regla que `tieneFaccion` y el
 * TCG): filtrar por la madre trae también a las fichas de sus subfacciones, a cualquier profundidad;
 * filtrar por una hija trae solo a la hija y a sus propias subfacciones. La madre sale de
 * `parent_id` y, si falta, del NOMBRE («Netherbane (Oni)» → Netherbane; `mapaDeMadres`).
 * Las facciones son unas pocas decenas: se resuelve la familia en JS y el SQL solo compara ids.
 */
function filtroDeFacciones(db, f, factions) {
  if (factions.length === 0) {
    return;
  }
  const list = listaDeFiltro(factions, { minusculas: true });
  if (list.length === 0) {
    return;
  }
  const todas = filasDeFacciones(db);
  const pedidas = new Set(list);
  const elegidas = todas
    .filter((x) => pedidas.has(String(x.slug).toLowerCase()) || pedidas.has(String(x.label).trim().toLowerCase()))
    .map((x) => x.slug);
  const familia = new Set(familiaDe(elegidas, todas, mapaDeMadres(todas)));
  const ids = todas.filter((x) => familia.has(x.slug)).map((x) => Number(x.id));
  if (ids.length === 0) {
    f.where.push("0");
    return;
  }
  f.where.push(`EXISTS (
        SELECT 1 FROM vtuber_faction vf
        WHERE vf.vtuber_id = v.id AND vf.faction_id IN (${ids.map(() => "?").join(",")})
      )`);
  f.args.push(...ids);
}

/** Todas las facciones con el slug de su madre guardada (sin la columna, ninguna tiene). */
export function filasDeFacciones(db) {
  return tieneSubfacciones(db)
    ? db
        .prepare(
          `SELECT f.id, f.slug, f.label, madre.slug AS parentSlug
             FROM faction f LEFT JOIN faction madre ON madre.id = f.parent_id`,
        )
        .all()
    : db.prepare("SELECT id, slug, label, NULL AS parentSlug FROM faction").all();
}

/**
 * Busca cartas con filtros facetados.
 * @param {import('node:sqlite').DatabaseSync} db
 * @param {object} params
 */
export function searchVtubers(db, params = {}) {
  const {
    q = "",
    countries = [],
    languages = [],
    groups = [],
    artists = [],
    factions = [],
    sort = "dex",
    page = 1,
    perPage = 24,
    includeHidden = false,
    /** Filtra por un estado concreto (solo tiene sentido con `includeHidden`: lo usa el mantenedor). */
    status = null,
    minPower = null,
    theme = null,
    /**
     * Solo las cartas premium (gradeadas): `true` = las de la escala premium (8…BL), que es lo que
     * ve el público; `'todas'` suma las DEGRADADAS (7…1), que solo lista el mantenedor.
     */
    premium = false,
    /** Solo estas fichas (por slug vigente): lo usa el juego de cartas para traer un mazo guardado. */
    slugs = null,
    /** Solo fichas con alguna facción: candidatas a carta insignia del mazo de Facción del juego. */
    withFaction = false,
  } = params;

  // Cada filtro añade su condición y sus `?` en ESTE orden: el de `args` tiene que seguir al de `where`.
  const f = { where: [], args: [] };
  filtroDeEstado(f, includeHidden, status);
  filtroPremium(db, f, premium);
  if (theme) {
    f.where.push("v.theme_color = ?");
    f.args.push(theme);
  }
  if (minPower !== null) {
    f.where.push("v.power_score >= ?");
    f.args.push(minPower);
  }
  filtroDeTexto(db, f, q, includeHidden);
  filtroDePaises(f, countries);
  filtroDeIdiomas(f, languages);
  filtroDeEtiquetas(f, "group", groups);
  filtroDeEtiquetas(f, "artist", artists);
  filtroDeFacciones(db, f, factions);
  if (withFaction) {
    f.where.push("EXISTS (SELECT 1 FROM vtuber_faction vf WHERE vf.vtuber_id = v.id)");
  }
  if (Array.isArray(slugs)) {
    const lista = slugs.filter((x) => typeof x === "string").slice(0, 100);
    f.where.push(lista.length ? `v.slug IN (${lista.map(() => "?").join(",")})` : "0");
    f.args.push(...lista);
  }
  const { where, args } = f;

  const whereSql = where.length > 0 ? `WHERE ${where.join(" AND ")}` : "";
  const orderSql = SORT_SQL[sort] ?? SORT_SQL.dex;
  const safePerPage = Math.min(Math.max(Number(perPage) || 24, 1), 100);
  const safePage = Math.max(Number(page) || 1, 1);
  const offset = (safePage - 1) * safePerPage;

  const total = db
    .prepare(`SELECT COUNT(*) AS total FROM vtuber v ${whereSql}`)
    .get(...args).total;
  const rows = db
    .prepare(
      `${cardSelect(db)} ${whereSql} ORDER BY ${orderSql} LIMIT ? OFFSET ?`,
    )
    .all(...args, safePerPage, offset);

  return {
    // El público no ve los datos de una ficha deteriorada; el mantenedor (`includeHidden`) sí.
    items: includeHidden
      ? rows.map(mapCard)
      : rows.map((row) => ocultarFichaDeteriorada(mapCard(row))),
    total,
    page: safePage,
    perPage: safePerPage,
    pageCount: Math.max(Math.ceil(total / safePerPage), 1),
  };
}

/**
 * Conteos de facetas para los filtros ya aplicados, respetando el idioma
 * seleccionado (así solo se ofrecen países que existen en ese idioma).
 */
export function facetCounts(db, params = {}) {
  const { language = null, q = "", includeHidden = false } = params;
  const baseArgs = [];
  const baseWhere = [];
  if (!includeHidden) {
    baseWhere.push(`v.status = 'published'`);
  }
  if (language) {
    baseWhere.push(
      `EXISTS (SELECT 1 FROM vtuber_language vl WHERE vl.vtuber_id = v.id AND vl.code = ?)`,
    );
    baseArgs.push(language);
  }
  const term = String(q).trim();
  if (term) {
    const ftsQuery = buildFtsQuery(term);
    const like = `%${normalizeText(term)}%`;
    if (ftsQuery) {
      baseWhere.push(
        `(v.id IN (SELECT rowid FROM vtuber_fts WHERE vtuber_fts MATCH ?) OR v.search_name LIKE ?)`,
      );
      baseArgs.push(ftsQuery, like);
    } else {
      baseWhere.push("v.search_name LIKE ?");
      baseArgs.push(like);
    }
  }
  const baseSql = baseWhere.length ? `WHERE ${baseWhere.join(" AND ")}` : "";

  const countries = db
    .prepare(
      `SELECT c.slug, c.name, c.flag, COUNT(DISTINCT v.id) AS count
         FROM vtuber v
         JOIN vtuber_country vc ON vc.vtuber_id = v.id
         JOIN country c ON c.id = vc.country_id
         ${baseSql}
        GROUP BY c.id ORDER BY count DESC, c.name ASC`,
    )
    .all(...baseArgs);

  const languages = db
    .prepare(
      `SELECT vl.code AS code, COALESCE(l.name, vl.code) AS name, COUNT(DISTINCT v.id) AS count
         FROM vtuber v JOIN vtuber_language vl ON vl.vtuber_id = v.id
         LEFT JOIN language l ON l.code = vl.code
         ${baseSql}
        GROUP BY vl.code ORDER BY count DESC`,
    )
    .all(...baseArgs);

  const groups = db
    .prepare(
      `SELECT t.slug, t.label AS name, COUNT(DISTINCT v.id) AS count
         FROM vtuber v JOIN vtuber_tag vt ON vt.vtuber_id = v.id
         JOIN tag t ON t.id = vt.tag_id AND t.kind = 'group'
         ${baseSql}
        GROUP BY t.id ORDER BY count DESC, t.label ASC`,
    )
    .all(...baseArgs);

  const artists = db
    .prepare(
      `SELECT t.slug, t.label AS name, COUNT(DISTINCT v.id) AS count
         FROM vtuber v JOIN vtuber_tag vt ON vt.vtuber_id = v.id
         JOIN tag t ON t.id = vt.tag_id AND t.kind = 'artist'
         ${baseSql}
        GROUP BY t.id ORDER BY count DESC, t.label ASC`,
    )
    .all(...baseArgs);

  // Una subfacción cuenta también para su madre (como el filtro): el contador de la madre es lo que
  // trae filtrar por ella. El linaje (facción → ella y sus madres) se resuelve en JS porque la madre
  // puede salir del nombre, pero se pasa como tabla VALUES y el CONTEO sigue en SQLite.
  const filasFaccion = filasDeFacciones(db);
  const madres = mapaDeMadres(filasFaccion);
  const linaje = filasFaccion.flatMap((f) =>
    [f.slug, ...cadenaDeMadres(f.slug, madres)].map((ancestro) => [f.slug, ancestro]),
  );
  const factions = linaje.length
    ? db
        .prepare(
          `WITH linaje(slug, ancestro) AS (VALUES ${linaje.map(() => "(?, ?)").join(", ")})
           SELECT fa.slug, fa.label AS name, COUNT(DISTINCT v.id) AS count
             FROM vtuber v JOIN vtuber_faction vf ON vf.vtuber_id = v.id
             JOIN faction f ON f.id = vf.faction_id
             JOIN linaje l ON l.slug = f.slug
             JOIN faction fa ON fa.slug = l.ancestro
             ${baseSql}
            GROUP BY fa.id ORDER BY count DESC, fa.label ASC`,
        )
        .all(...linaje.flat(), ...baseArgs)
    : [];

  const totals = db
    .prepare(
      `SELECT COUNT(*) AS total,
                     SUM(CASE WHEN v.has_detail = 1 THEN 1 ELSE 0 END) AS withDetail,
                     COUNT(DISTINCT v.theme_color) AS themes
                FROM vtuber v ${baseSql}`,
    )
    .get(...baseArgs);

  return { countries, languages, groups, artists, factions, totals };
}

/**
 * El id de la ficha a la que apuntaba un slug anterior, o `null`.
 *
 * Tolera la ausencia de la tabla: la base empaquetada se abre en SOLO LECTURA y no aplica el
 * esquema, así que una base anterior a esta función no la tiene y no debe tumbar el detalle.
 */
function buscarAlias(db, slug) {
  try {
    return (
      db
        .prepare("SELECT vtuber_id AS id FROM slug_alias WHERE slug = ?")
        .get(slug)?.id ?? null
    );
  } catch {
    return null;
  }
}

/**
 * Quién hizo la ilustración de una ficha: `{ name, slug }` (`slug: null` = texto libre, sin enlace) o `null`.
 *
 * El nombre y la dirección de una ficha enlazada se leen de ELLA, no se copian: si cambia de nombre o de URL,
 * el crédito la sigue. Por lo mismo, si no es pública (borrador, oculta o dada de baja) el público no recibe
 * nada: nombrarla aquí delataría justo lo que el resto del sitio oculta. El mantenedor sí la recibe, con su id
 * y `visible: false` para poder avisarlo.
 */
function leerIlustrador(db, vtuberId, includeHidden) {
  if (!tieneIlustrador(db)) {
    return null;
  }
  const fila = db
    .prepare(
      `SELECT v.illustrator_name AS texto, i.id, i.name, i.slug, i.dex_number AS dexNumber, i.status,
              ${tienePremium(db) ? "(SELECT grade FROM premium WHERE vtuber_id = i.id)" : "NULL"} AS grado
         FROM vtuber v LEFT JOIN vtuber i ON i.id = v.illustrator_id
        WHERE v.id = ?`,
    )
    .get(vtuberId);
  const enlazado = fila.id !== null;
  if (!enlazado && !fila.texto) {
    return null;
  }
  const visible =
    !enlazado || (fila.status === "published" && fila.grado !== GRADO_DE_BAJA);
  const publico = { name: fila.name ?? fila.texto, slug: fila.slug };
  if (includeHidden) {
    return { ...publico, vtuberId: fila.id, dexNumber: fila.dexNumber, visible };
  }
  return visible ? publico : null;
}

/** Detalle completo de una carta (perfil, stats, skills, socials, assets). */
export function getVtuberBySlug(db, slug, { includeHidden = false } = {}) {
  const where = includeHidden ? "" : `AND v.status = 'published'`;
  let row = db.prepare(`${cardSelect(db)} WHERE v.slug = ? ${where}`).get(slug);
  if (!row) {
    // Un slug que la ficha ya no usa (se le cambió la URL) sigue resolviendo: el detalle devuelve
    // la ficha con su slug ACTUAL y el cliente redirige. Sin esto, renombrar una página rompería
    // todos los enlaces compartidos.
    const alias = buscarAlias(db, slug);
    if (alias) {
      row = db.prepare(`${cardSelect(db)} WHERE v.id = ? ${where}`).get(alias);
    }
  }
  if (!row) {
    return null;
  }
  // Una ficha deteriorada (baja) no tiene página pública: es un 404, igual que un borrador. Así ni el
  // nombre ni nada de la ficha se puede leer por la URL, ni por la API, ni por un alias antiguo.
  if (!includeHidden && row.premiumGrade === GRADO_DE_BAJA) {
    return null;
  }
  const card = mapCard(row);

  card.profile = db
    .prepare(
      "SELECT label, value FROM profile_field WHERE vtuber_id = ? ORDER BY position",
    )
    .all(row.id);
  card.stats = db
    .prepare(
      "SELECT label, slug, value, value_text AS valueText, max, position FROM stat WHERE vtuber_id = ? ORDER BY position",
    )
    .all(row.id);
  card.skills = db
    .prepare(
      "SELECT category, section, type, name, effect, effect_html AS effectHtml, factions AS factionsJson, position FROM skill WHERE vtuber_id = ? ORDER BY position",
    )
    .all(row.id)
    .map((skill) => ({
      ...skill,
      factions: parseJsonArray(skill.factionsJson),
    }));
  card.socials = db
    .prepare(
      "SELECT platform, label, url, icon FROM social WHERE vtuber_id = ? ORDER BY position",
    )
    .all(row.id);
  card.illustrator = leerIlustrador(db, row.id, includeHidden);
  card.assets = db
    .prepare(
      "SELECT kind, path, source_url AS sourceUrl, width, height, bytes FROM asset WHERE vtuber_id = ?",
    )
    .all(row.id)
    .map((asset) => ({ ...asset, path: toPublicPath(asset.path) }));
  card.experience =
    row.expCurrent === null && row.expMax === null
      ? null
      : { current: row.expCurrent, max: row.expMax };
  return card;
}

/** Vecinos de dex de una carta (para navegar sin volver al catálogo). */
export function getNeighbors(db, dexNumber) {
  // Los vecinos son enlaces a fichas: una deteriorada no tiene página, así que se salta.
  const sinBajas = tienePremium(db)
    ? `AND NOT EXISTS (SELECT 1 FROM premium p WHERE p.vtuber_id = vtuber.id AND p.grade = '${GRADO_DE_BAJA}')`
    : "";
  const prev = db
    .prepare(
      `SELECT dex_number AS dexNumber, slug, name FROM vtuber WHERE dex_number < ? AND status = 'published' ${sinBajas} ORDER BY dex_number DESC LIMIT 1`,
    )
    .get(dexNumber);
  const next = db
    .prepare(
      `SELECT dex_number AS dexNumber, slug, name FROM vtuber WHERE dex_number > ? AND status = 'published' ${sinBajas} ORDER BY dex_number ASC LIMIT 1`,
    )
    .get(dexNumber);
  return { prev: plain(prev ?? null), next: plain(next ?? null) };
}
