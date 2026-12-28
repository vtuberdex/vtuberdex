// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/** Tipos compartidos con la API (contrato único para toda la app). */

/** Encuadre del dibujo en la carta: desplazamiento (fracción de la ventana) y zoom. Ver `shared/encuadre.mjs`. */
export interface Encuadre {
  x: number;
  y: number;
  zoom: number;
}

export interface CountryRef {
  slug: string;
  name: string;
  flag: string | null;
}

export interface VtuberImages {
  /**
   * El PERSONAJE recortado y normalizado al lienzo de carta (720x1008, 1.4).
   * Es la base de la carta 3D y del listado: al venir ya en la proporción
   * correcta, estirarla a un marco no la deforma.
   */
  character: string | null;
  /**
   * `card`, `thumb` y `radar` siguen en el contrato porque la API los devuelve
   * (el esquema de la base conserva las filas de `asset`), pero YA NO SE
   * PUBLICAN: sus carpetas se eliminaron por no aportar nada que el front use.
   * `character ?? card` queda como respaldo por si alguna ficha llegara sin
   * personaje; hoy los 785 lo tienen.
   */
  card: string | null;
  thumb: string | null;
  logo: string | null;
  radar: string | null;
  /**
   * FONDO opcional de la carta 3D, pintado POR DETRÁS del personaje.
   *
   * Es `null` en la inmensa mayoría de fichas: el scraper no lo produce, solo
   * existe si alguien lo sube desde el mantenedor. La carta 3D dibuja esta capa
   * únicamente cuando hay imagen, así que su ausencia no cambia nada de lo que se
   * veía antes de que este tipo existiera.
   */
  background: string | null;
}

/**
 * Tipos de imagen que el mantenedor puede subir o reemplazar. Debe coincidir con
 * las claves de `UPLOADABLE_KINDS` del servidor (más `background`, que en el
 * servidor vive en `UPLOADABLE_KINDS` y en la ruta de producción se valida aparte
 * porque allí no hay `sharp`).
 *
 * `character`, `logo`, `faction` y `background` son los que la app muestra;
 * `card`/`thumb` sobreviven aquí solo por compatibilidad con el esquema del
 * servidor.
 */
export type UploadKind =
  "character" | "card" | "thumb" | "logo" | "radar" | "background";

/** Origen del grado: Premium 8 (artistas), Misiones de Minecraft o Donación. */
export type PremiumOrigin = "premium8" | "misiones" | "donacion";

/** Un grado de la escala premium. Es texto: `'BL'` no es un número (ver `shared/premium.mjs`). */
/** Escala premium (8…BL) y de deterioro (7…1): ver `shared/premium.mjs`. */
export type PremiumGrade =
  | "1"
  | "2"
  | "3"
  | "4"
  | "5"
  | "6"
  | "6.5"
  | "7"
  | "7.5"
  | "8"
  | "8.5"
  | "9"
  | "9.5"
  | "10"
  | "BL";

/**
 * Datos de una carta PREMIUM (gradeada, dentro de una placa de acrílico). `null`/ausente en una
 * carta normal, que es la inmensa mayoría.
 */
export interface PremiumInfo {
  grade: PremiumGrade;
  /** Alta como premium (AAAA-MM-DD). */
  since: string;
  /** Último cambio de grado (AAAA-MM-DD). */
  gradedAt: string;
  /** Cómo se obtuvo el grado: decide el marco de la carta (ver `ORIGENES` en `shared/premium.mjs`). */
  origin?: PremiumOrigin;
  /** Número de certificado y código de donación, derivado del número de dex (`VTD-016` para la carta `#016`). */
  cert: string;
}

export interface VtuberCard {
  id: number;
  dexNumber: number;
  slug: string;
  name: string;
  phrase: string | null;
  /** Texto personalizado impreso en la carta, extraído por OCR. */
  cardText: string | null;
  /** Confianza del OCR (0-100); permite mostrar la fiabilidad del texto. */
  cardTextConfidence: number | null;
  themeColor: string | null;
  secondaryColor: string | null;
  palette: string[];
  /**
   * Encuadre del dibujo en la carta (`shared/encuadre.mjs`): mover y hacer zoom al personaje. `null` o
   * ausente = como siempre. Lo aplican la carta 3D del catálogo y la del juego.
   */
  artFrame?: Encuadre | null;
  level: number | null;
  powerScore: number | null;
  hasDetail: boolean;
  status: "published" | "draft" | "hidden";
  birthday: string | null;
  height: string | null;
  hashtag: string | null;
  favoriteColor: string | null;
  countries: CountryRef[];
  groups: string[];
  artists: string[];
  factions: string[];
  /** Facciones con su emblema; la carta lo superpone como holograma. */
  factionIcons?: Array<{
    label: string | null;
    slug?: string | null;
    icon: string | null;
  }>;
  languages: string[];
  /** Muestra de stats (máx. 5) para la barra segmentada de la carta. */
  statsPreview: number[];
  /** Cantidad de redes enlazadas, mostrada en el pie de la carta. */
  socialCount: number;
  /** Carta premium: la 3D la dibuja dentro de una placa de acrílico con su etiqueta. */
  premium?: PremiumInfo | null;
  /** La ficha no tiene correo asociado: se pinta con desgaste (grado 6) sin placa y la ficha lo avisa. */
  sinCorreo?: boolean;
  /** La persona se graduó (dejó de hacer streams). Solo una marca: no cambia la carta ni el grado. */
  graduado?: boolean;
  images: VtuberImages;
}

export interface ProfileField {
  label: string;
  value: string;
}

export interface StatRow {
  label: string;
  slug: string;
  value: number | null;
  valueText: string | null;
  max: number | null;
  position: number;
}

/** Tipo de habilidad de la ficha (las `other` son las que no encajan en el kit). */
export type SkillCategory = "active" | "passive" | "ultimate" | "other";

export interface SkillRow {
  category: SkillCategory;
  section: string | null;
  type: string | null;
  name: string | null;
  effect: string | null;
  effectHtml: string | null;
  factions: Array<{ src: string | null; name: string | null }>;
  position: number;
  /** Rango que su titular le dio con los puntos de nivel (0 o ausente = sin subir). */
  rank?: number;
}

export interface SocialRow {
  platform: string;
  label: string | null;
  url: string;
  icon: string | null;
}

export interface AssetRow {
  kind: UploadKind;
  path: string;
  sourceUrl: string | null;
  width: number | null;
  height: number | null;
  bytes: number | null;
}

/** Quién hizo la ilustración: otra ficha de la dex (`slug` la enlaza) o un nombre suelto (`slug: null`). */
export interface Ilustrador {
  name: string;
  slug: string | null;
  /** Solo en el detalle del mantenedor: la ficha enlazada, o `null` si es texto libre. */
  vtuberId?: number | null;
  dexNumber?: number | null;
  /** Solo en el mantenedor: `false` = su ficha no es pública y el crédito no se muestra. */
  visible?: boolean;
}

export interface VtuberDetail extends VtuberCard {
  /** Solo en el listado del mantenedor: si la ficha tiene un correo asociado (el correo mismo nunca sale ahí). */
  hasEmail?: boolean;
  /** Solo en el detalle del mantenedor: el correo asociado, o `null`. Nunca en la API pública. */
  email?: string | null;
  profile: ProfileField[];
  stats: StatRow[];
  skills: SkillRow[];
  socials: SocialRow[];
  assets: AssetRow[];
  /** `total` es la experiencia ACUMULADA de siempre: la barra se vacía al subir de nivel, el total no. */
  experience: {
    current: number | null;
    max: number | null;
    total?: number;
  } | null;
  /** Quién hizo la ilustración; `null` o ausente = sin crédito. */
  illustrator?: Ilustrador | null;
  /** Likes recibidos. La experiencia y el nivel ya vienen calculados con ellos (`shared/experiencia.mjs`). */
  likes?: number;
}

export interface FacetBucket {
  /** Identificador para filtrar (los idiomas usan el código: 'es', 'ja'…). */
  slug?: string;
  /** Código de idioma; las facetas de idiomas lo traen en lugar de `slug`. */
  code?: string;
  name: string;
  flag?: string | null;
  count: number;
}

/** Valor con el que se filtra una faceta (idiomas: `code`; el resto: `slug`). */
export function facetValue(bucket: FacetBucket): string {
  return bucket.slug ?? bucket.code ?? bucket.name;
}

export interface Facets {
  countries: FacetBucket[];
  languages: FacetBucket[];
  groups: FacetBucket[];
  artists: FacetBucket[];
  factions: FacetBucket[];
  totals: { total: number; withDetail: number; themes: number };
}

export interface ApiListResponse {
  items: VtuberCard[];
  total: number;
  page: number;
  perPage: number;
  pageCount: number;
  facets: Facets | null;
}

export interface Neighbors {
  /** Vecinos de dex para navegar sin volver al catálogo. */
  prev: { dexNumber: number; slug: string; name: string } | null;
  next: { dexNumber: number; slug: string; name: string } | null;
}

export type SortKey = "dex" | "dex-desc" | "name" | "power";

export interface SearchParams {
  q: string;
  countries: string[];
  languages: string[];
  groups: string[];
  artists: string[];
  factions: string[];
  language: string | null;
  sort: SortKey;
  /** Solo las cartas premium (gradeadas). */
  premium: boolean;
  page: number;
  perPage: number;
}

/* ───────────── Mantenedor ───────────── */

export type VtuberStatus = VtuberCard["status"];

/** Filtro de estado del listado del mantenedor (`all` incluye borradores y ocultos). */
export type AdminStatusFilter = "all" | VtuberStatus;

/** Filtro por correo asociado del listado del mantenedor (`todos` = sin filtrar). */
export type AdminCorreoFilter = "todos" | "con" | "sin";

/** `GET /api/admin/stats` (`server/src/estadisticas-admin.mjs`). `correo`/`solicitudes` son nulos sin cola. */
export interface AdminStats {
  totals: {
    total: number;
    withDetail: number;
    notPublished: number;
    sinProblemas: number;
  };
  estados: { published: number; draft: number; hidden: number };
  themes: number;
  quality: Array<{ flags: string[]; count: number }>;
  paises: Array<{ name: string; flag: string | null; count: number }>;
  facciones: Array<{ name: string; count: number }>;
  grados: Array<{ grade: string; count: number }>;
  correo: { con: number; sin: number } | null;
  solicitudes: {
    pendientes: { inscripcion: number; baja: number; modificacion: number };
  } | null;
  /** EXP de editor del perfil (diario, +10 por acción); no es la EXP de las fichas. Ausente si falló la consulta. */
  expEditor?: { actor?: string; total: number } | null;
}

/** Fila del catálogo cerrado de facciones, con su uso (`total` = fichas, `publicadas` = visibles). */
export interface FactionRow {
  id: number;
  slug: string;
  label: string;
  /** Ruta pública sin barra inicial (`images/faction/<slug>.png`); se muestra como `/${icon}`. */
  icon: string | null;
  /**
   * Facción MADRE: si la tiene, esta es una SUBFACCIÓN. Se elige como cualquier otra en la ficha,
   * pero acredita los estados exclusivos de su madre (ver `tieneFaccion`).
   */
  parentId?: number | null;
  parentSlug?: string | null;
  parentLabel?: string | null;
  total: number;
  publicadas: number;
}

export interface AdminListResponse {
  items: VtuberCard[];
  total: number;
  page: number;
  perPage: number;
  pageCount: number;
}

export interface StatInput {
  label: string;
  value: number | null;
  max: number | null;
  valueText?: string | null;
  slug?: string;
}

export interface SkillInput {
  category: SkillRow["category"];
  section?: string | null;
  type?: string | null;
  name?: string | null;
  effect?: string | null;
  /** El efecto con los estados en su color oficial (`<br>` y `<span style>`); manda sobre `effect`. */
  effectHtml?: string | null;
  /** Emblemas de la habilidad: solo se conservan al reenviar, no se crean a mano. */
  factions?: Array<{ src: string | null; name: string | null }>;
}

export interface SocialInput {
  platform: string;
  label?: string | null;
  url: string;
  icon?: string | null;
}

/**
 * Cuerpo del PATCH del mantenedor: todo es opcional y los arrays REEMPLAZAN la lista
 * completa (el servidor no mezcla). Espejo de `vtuberUpdateSchema` (server/src/validation.mjs).
 */
export interface VtuberPatch {
  name?: string;
  slug?: string;
  /** Entero libre, o `'end'` = siguiente al último. */
  dexNumber?: number | "end";
  phrase?: string | null;
  cardText?: string | null;
  themeColor?: string | null;
  secondaryColor?: string | null;
  birthday?: string | null;
  height?: string | null;
  hashtag?: string | null;
  favoriteColor?: string | null;
  level?: number | null;
  status?: VtuberStatus;
  countries?: string[];
  languages?: string[];
  groups?: string[];
  artists?: string[];
  /** Slugs de facciones existentes; máximo 2. */
  factions?: string[];
  profile?: ProfileField[];
  stats?: StatInput[];
  skills?: SkillInput[];
  socials?: SocialInput[];
  /** Carta premium: un grado de la escala, o `null` para devolverla a carta normal. */
  premium?: {
    grade: PremiumGrade;
    since?: string;
    gradedAt?: string;
    origin?: PremiumOrigin;
  } | null;
  /** Encuadre del dibujo; `null` lo devuelve al de siempre. */
  artFrame?: Encuadre | null;
  /** Ilustrador: una ficha de la dex o un nombre suelto, nunca los dos; `null` lo quita. */
  illustrator?: { vtuberId: number } | { name: string } | null;
}

/** Alta de una ficha: igual que el parche pero con `name` obligatorio. */
export type VtuberCreate = VtuberPatch & { name: string };
