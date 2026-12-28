// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/**
 * Cliente de la API. Única puerta de salida a la red: el resto de la app
 * consume funciones tipadas y nunca arma URLs a mano.
 */
import type {
  AdminStats,
  Encuadre,
  AdminCorreoFilter,
  AdminListResponse,
  AdminStatusFilter,
  ApiListResponse,
  FactionRow,
  Neighbors,
  UploadKind,
  VtuberCreate,
  VtuberDetail,
  VtuberPatch,
  SearchParams,
  SkillCategory,
} from "@/lib/types";
import { searchParamsToQuery } from "@/lib/query";
import { asegurarSesion } from "@/lib/sesion-cliente";
import type { FichaTcg } from "@/lib/tcg/cartas";
import type { EventoSemanal, Meta } from "@/lib/tcg/misiones";

/**
 * Base de la API.
 *
 * En Vite venía de `import.meta.env.VITE_API_BASE`. Para que este cliente siga
 * siendo PORTABLE (los tests lo montan fuera de Next y el servidor Express lo
 * usa en local), se lee de `globalThis` en vez de una API del bundler: vacío por
 * defecto, que es lo correcto tanto en el navegador (la app llama a su propio
 * `/api` por ruta relativa) como en los tests.
 */
const BASE =
  (globalThis as { __VTUBERDEX_API_BASE__?: string }).__VTUBERDEX_API_BASE__ ??
  "";

/** Estado de los likes de una ficha para el visitante que consulta (ver `app/api/vtubers/[slug]/like`). */
export interface LikeResumen {
  likes: number;
  /** ¿Ya le dio like HOY? */
  liked: boolean;
  level: number;
  experience: { current: number; max: number; total?: number };
  /** Experiencia que suma cada like. */
  xpPorLike: number;
}

/** Los tres formularios públicos que llenan la cola del mantenedor. */
export type TipoDeSolicitud = "inscripcion" | "baja" | "modificacion";

/** Estado de una solicitud en la cola (las `sin_verificar` no llegan al mantenedor). */
export type EstadoDeSolicitud =
  | "pendiente"
  | "aprobada"
  | "rechazada"
  | "procesada";

/** Una solicitud de la cola del mantenedor (inscripción, baja o modificación). El contacto es confidencial: solo llega con sesión. */
export interface SolicitudAdmin {
  id: number;
  tipo: TipoDeSolicitud;
  estado: EstadoDeSolicitud;
  datos: Record<string, unknown>;
  contacto: { email?: string; realName?: string } | null;
  terminosVersion: string;
  terminosAceptadosEn: string;
  creado: string;
  resuelto: string | null;
  resueltoPor: string | null;
  nota: string | null;
  vtuberSlug: string | null;
}

/** Resumen de una ficha en la vista previa de una solicitud. */
export interface FichaResumen {
  id: number;
  slug: string;
  name: string;
  dexNumber: number;
  status: string;
  grado: string | null;
}

/** Lo que pasaría si se aprueba una solicitud (ver `server/src/solicitud-vista.mjs`). */
export interface VistaPreviaSolicitud {
  tipo: TipoDeSolicitud;
  estado: string;
  puedeAprobar: boolean;
  problema: {
    codigo: string;
    mensaje: string;
    detalles?: Array<{ path: string; message: string }>;
  } | null;
  avisos: string[];
  /** Inscripción: la ficha que nacería. */
  creara?: { name: string; slug: string; estado: string };
  /** Modificación y baja: la ficha afectada. */
  ficha?: FichaResumen | null;
  cambios?: Array<{
    campo: string;
    antes: string;
    despues: string;
    nuevo: boolean;
  }>;
  imagenes?: { imageId?: string; logoId?: string };
  /** Modificación sin ficha resuelta: fichas parecidas para elegir. */
  candidatas?: FichaResumen[];
}

/** Lo que el formulario de inscripción guarda como borrador (`server/src/borradores.mjs`): sus campos y el paso (3 a 5). */
export type BorradorDeInscripcion = Record<string, unknown> & {
  name: string;
  languages: string[];
  socials: Array<{ platform: string; url: string }>;
  paso: 3 | 4 | 5;
};

/** Lo que responde `POST /api/verificar`: `fichas` solo viene con `baja_aplicada` (las que se dieron de baja). */
export interface ResultadoDeVerificacion {
  ok: true;
  tipo: TipoDeSolicitud;
  resultado: "en_revision" | "baja_aplicada" | "sin_ficha";
  fichas?: string[];
}

export class ApiError extends Error {
  status: number;
  issues?: unknown;

  constructor(message: string, status: number, issues?: unknown) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.issues = issues;
  }
}

/**
 * Los códigos de error de la API que llegan SIN explicación (`detail`) y que la persona puede entender. Sin esto
 * la pantalla enseñaba el código crudo o, peor, el aviso genérico del formulario, que ocultaba la causa real.
 */
const EXPLICACIONES: Record<string, string> = {
  origen_no_permitido:
    "El envío se bloqueó por seguridad. Recarga la página e inténtalo de nuevo.",
  demasiados_correos:
    "Pediste códigos demasiadas veces. Espera unos minutos (o hasta mañana) antes de pedir otro.",
  correo_no_disponible:
    "No pudimos enviar el correo. Revisa la dirección e inténtalo de nuevo en unos minutos.",
  solicitudes_no_disponibles:
    "La web no pudo atender el envío. Inténtalo de nuevo en unos minutos.",
  correo_no_registrado:
    "Ese correo no tiene ninguna ficha. Si crees que es un error, habla con el mantenedor.",
  falta_verificacion:
    "Tu correo ya no está verificado. Vuelve al paso 1 y pide un código nuevo.",
  tcg_no_disponible:
    "No se pudieron leer ni guardar las habilidades del juego. Inténtalo de nuevo en unos minutos.",
};

/**
 * El mensaje que lee quien rellena un formulario cuando la API dice que no: primero lo que explica el
 * servidor (`detail`), después lo que se sabe de su código y, si la respuesta no era ni JSON (la página de
 * error del proxy), el estado. Un código técnico a pelo no se enseña nunca.
 */
export function motivoDeError(status: number, payload: unknown): string {
  const datos = (payload ?? {}) as {
    error?: string;
    detail?: string;
    issues?: unknown;
  };
  if (typeof datos.detail === "string" && datos.detail.trim()) {
    return datos.detail;
  }
  const codigo = typeof datos.error === "string" ? datos.error : "";
  const explicado = EXPLICACIONES[codigo];
  if (explicado) {
    return explicado;
  }
  if (!codigo) {
    return status >= 500
      ? "La web no pudo atender el envío. Inténtalo de nuevo en unos minutos."
      : "No se pudo completar el envío. Inténtalo de nuevo.";
  }
  return `No se pudo completar (${codigo}). Inténtalo de nuevo.${primerProblema(datos.issues)}`;
}

/**
 * Un 400 de validación traía `issues` (qué campo y por qué) y se perdía: la pantalla solo decía
 * «payload_invalido» y nadie sabía qué corregir. Se añade el primero al mensaje (o nada).
 */
function primerProblema(issues: unknown): string {
  const primero = Array.isArray(issues)
    ? (issues[0] as { path?: string; message?: string } | undefined)
    : undefined;
  return primero?.path
    ? ` (${primero.path}: ${primero.message ?? "no válido"})`
    : "";
}

/** Formularios públicos que suben imágenes y su carpeta en `/api`. */
export type FormularioConImagenes = "inscripcion" | "modificacion";
const RUTA_DE_FORMULARIO: Record<FormularioConImagenes, string> = {
  inscripcion: "inscripciones",
  modificacion: "modificaciones",
};

async function request<T>(
  path: string,
  init?: RequestInit,
  reintento = false,
): Promise<T> {
  // Los headers se COMBINAN, no se reemplazan: con `...init` después del objeto
  // de headers, pasar `headers: { authorization }` borraba el
  // `content-type: application/json` por defecto, `express.json` no parseaba el
  // cuerpo y el PATCH fallaba con "expected object, received undefined".
  // Al llamar SIEMPRE al cliente con cuerpo JSON, el valor por defecto es JSON y
  // solo lo sobreescribe un llamador que lo pida explícitamente.
  const { headers: extraHeaders, ...rest } = init ?? {};
  let response: Response;
  try {
    response = await fetch(`${BASE}${path}`, {
      ...rest,
      headers: { "content-type": "application/json", ...extraHeaders },
    });
  } catch {
    // Sin red (o la web caída) `fetch` lanza un TypeError que NO es `ApiError`: el formulario lo tapaba con su
    // aviso genérico y parecía un fallo de los datos. Aquí se dice lo que de verdad pasó.
    throw new ApiError(
      "No pudimos conectar con la web. Revisa tu conexión e inténtalo de nuevo.",
      0,
    );
  }
  const text = await response.text();
  let payload: unknown = null;
  try {
    payload = text ? (JSON.parse(text) as unknown) : null;
  } catch {
    // Una respuesta que NO es JSON (la página de error del proxy, un 502 en texto) hacía que `JSON.parse`
    // lanzara un SyntaxError, que tampoco era ApiError y se tapaba igual. Se queda `null` y el mensaje lo
    // pone `motivoDeError`, que sí sabe el estado.
    payload = null;
  }
  // La API pública del catálogo exige una sesión de visitante (prueba de trabajo): se abre sola
  // y la petición se repite UNA vez. Ver `lib/sesion-visitante.mjs`.
  if (
    response.status === 401 &&
    !reintento &&
    (payload as { error?: string } | null)?.error === "sesion_requerida"
  ) {
    await asegurarSesion();
    return request<T>(path, init, true);
  }
  if (!response.ok) {
    throw new ApiError(
      motivoDeError(response.status, payload),
      response.status,
      (payload as { issues?: unknown } | null)?.issues,
    );
  }
  return payload as T;
}

const bearer = (token: string) => ({ authorization: `Bearer ${token}` });

/** «Mi ficha»: una habilidad mejorable y su rango. */
export interface HabilidadMejorable {
  clave: string;
  name: string;
  category: SkillCategory;
  type: string | null;
  effect: string | null;
  rango: number;
}

/** «Mi ficha»: un stat que se sube gastando puntos (HP, MP, ataques, defensas). */
export interface StatMejorable {
  slug: string;
  label: string;
  base: number;
  puntos: number;
  valor: number;
  paso: number;
  tope: number | null;
  puedeSubir: boolean;
}

/** Un stat que sube solo con los niveles ganados (velocidad, evasión, precisión, crítico, suerte). */
export interface StatAutomatico {
  slug: string;
  label: string;
  base: number;
  bono: number;
  valor: number;
  cada: number;
  suma: number;
  tope: number | null;
}

export interface EstadoDeStats {
  stats: StatMejorable[];
  automaticos: StatAutomatico[];
  ganados: number;
  /** Puntos de habilidad pasados a esta bolsa (ya no cuentan en la de habilidades). */
  convertidos?: number;
  repartidos: number;
  disponibles: number;
  /** Tope de lo que se puede repartir: lo del nivel más lo pasado de habilidades. */
  gastables?: number;
  puntosPorNivel: number;
}

export interface VistaMiFicha {
  slug: string;
  name: string;
  level: number;
  levelsGained: number;
  likes: number;
  experience: { current: number; max: number; total: number };
  puntos: {
    habilidades: HabilidadMejorable[];
    ganados: number;
    repartidos: number;
    disponibles: number;
    /** Puntos que ya no caben en ninguna habilidad (todas al máximo): se pueden pasar a stats. */
    sobrantes?: number;
    /** Puntos que ya se pasaron a la bolsa de stats. */
    convertidos?: number;
    rangoMaximo: number;
    puntosPorNivel: number;
  };
  /** Puntos de stats (bolsa aparte de las habilidades). Opcional: la maqueta de /niveles no lo trae. */
  statsPuntos?: EstadoDeStats;
  /** Los seis atributos RPG y los stats que salen de ellos. Opcional: falta en la maqueta de /niveles. */
  atributos?: EstadoDeAtributos;
  /** Cuenta de Minecraft vinculada y XP traída del juego. Opcional: la maqueta de /niveles no lo trae. */
  minecraft?: EstadoMinecraft;
  /** Misiones de Minecraft con su progreso. `null` si el almacén falló; ausente en la maqueta de /niveles. */
  misiones?: MisionesDeFicha | null;
}

/** Por qué una misión de grado completada no se puede reclamar. */
export type MotivoDeReclamoNegado =
  | "ya_tiene_igual_o_mayor"
  | "ficha_deteriorada"
  | "grado_no_ganable";

/** Qué hace `repartirPuntos`: gastar o devolver puntos de habilidad o de stats. */
export type AccionDePuntos =
  | "subir"
  | "reiniciar"
  | "subir-stat"
  | "reiniciar-stats"
  | "convertir-sobrantes";

export interface MisionVista {
  id: string;
  tipo: "secundaria" | "grado";
  nombre: string;
  descripcion: string;
  xp: number;
  repetible: "diaria" | "semanal" | null;
  requisitos: Array<{ contador: string; etiqueta: string; meta: number; progreso: number }>;
  completada: boolean;
  /** El panel cambió el nombre o la descripción (o es propia): se muestra ese texto y no la traducción fija. */
  textoPropio?: boolean;
  /** Solo en las misiones de grado. */
  grado?: string;
  reclamada?: boolean;
  reclamable?: boolean;
  motivo?: MotivoDeReclamoNegado | null;
}

export interface ReclamoDeMision {
  vtuberId: number;
  misionId: string;
  mision: string;
  slug: string | null;
  name: string;
  grado: string;
  gradoPrevio: string | null;
  gradoActual: string | null;
  reclamado: string;
  revocado: string | null;
}

export interface MisionesDeFicha {
  secundarias: MisionVista[];
  grado: MisionVista[];
}

/** «Mi ficha»: el vínculo con Minecraft (el UUID no se muestra; basta el nombre de jugador). */
export interface EstadoMinecraft {
  vinculado: boolean;
  jugador: string | null;
  desde: string | null;
  xpJuego: number;
}

/** Un atributo RPG de la ficha: puntos repartidos, bono de facción y valor final (tope 100). */
export interface AtributoDeFicha {
  slug: string;
  label: string;
  puntos: number;
  bono: number;
  valor: number;
  maximo: number;
}

/** «Mi ficha»: los seis atributos (STR, DEX, CON, INT, WIS, CHA) y los stats que salen de ellos. */
export interface EstadoDeAtributos {
  catalogo: Array<{ slug: string; label: string }>;
  puntos: Record<string, number>;
  bonos: Record<string, number>;
  finales: AtributoDeFicha[];
  derivados: Array<{ slug: string; label: string; value: number }>;
  total: number;
  maximo: number;
  repartidos: number;
  disponibles: number;
  /** La ficha ya traía stats propios: no reparte atributos y sus valores no se tocan. */
  tieneStatsDeOrigen: boolean;
  puedeEditar: boolean;
  estado: "vacio" | "repartido" | "origen";
}

export interface RespuestaMiFicha {
  ok: true;
  fichas: Array<{ slug: string; name: string }>;
  ficha: VistaMiFicha;
}

/** Habilidad del TCG creada en el mantenedor (`shared/tcg-habilidades.mjs` define qué vale). */
export interface HabilidadTcgAdmin {
  id: number;
  nombre: string;
  activador: string;
  requisito: { tipo: "indie" } | { tipo: "faccion" } | { tipo: "insignia" };
  efectos: Array<{
    tipo: string;
    n?: number;
    alcance?: string;
    maxAtaque?: number;
    faccion?: string;
    /** Menús del catálogo ampliado (`OPCIONES_DE_CAMPO`). */
    tipoCarta?: string;
    lado?: string;
    destino?: string;
    origen?: string;
    contra?: string;
    que?: string;
    clave?: string;
    duracion?: string;
    hasta?: string;
    /** Catálogo v19 (2026-12-21). */
    comparador?: string;
    quien?: string;
    sentido?: string;
    modoViewers?: string;
    stat?: string;
    stats?: string;
    token?: string;
    zona?: string;
    luego?: string;
  }>;
  /** Cómo se lee el efecto en la carta, escrito a mano; sin él se genera de los efectos. */
  textoPropio?: string;
  actualizado: string;
}

/** Coste y stats fijados a mano: solo los campos presentes mandan sobre los generados. */
export type StatsTcgAdmin = Partial<Record<"coste" | "salud" | "ataque" | "defensa", number>>;

/** Lo que lleva la carta de un VTuber o de apoyo; `null` = la parte generada de siempre. */
export interface AsignacionTcgAdmin {
  slug: string;
  nombre?: string | null;
  dex?: number | null;
  habilidades: number[] | null;
  claves: Array<{ id: string; n?: number }> | null;
  stats?: StatsTcgAdmin | null;
  /** Rareza fijada a mano (solo VTubers); `null` o ausente = la que sale del Coste. */
  rareza?: "normal" | "rara" | "epica" | "legendaria" | null;
  actualizado: string;
}

/** Lo que hizo una carta en el Duelo Aleatorio (`server/src/tcg-balance.mjs`). `nombre` es `null` en las de diseño. */
export interface CartaDeBalance {
  clave: string;
  nombre: string | null;
  partidas: number;
  victorias: number;
  /** Cuántas personas distintas la jugaron. */
  jugadores: number;
  duenos: number;
  mazos: number;
}

export interface BalanceTcg {
  duelos: number;
  contraIa: number;
  /** Mediana de turnos por duelo. */
  turnos: number | null;
  jugadores: number;
  cartas: CartaDeBalance[];
}

/** Un evento de la semana preparado en el mantenedor (`server/src/tcg-metas.mjs`). `semana` es su lunes. */
export type EventoTcgAdmin = EventoSemanal & { semana: string };
/** `misiones` son las que valen mañana; `null` = las de siempre. */
export type MetasTcgAdmin = { hoy: string; eventos: EventoTcgAdmin[]; misionesHoy: Meta[] | null; misiones: Meta[] | null };

/** Un código que regala sobres (`server/src/tcg-codigos.mjs`). Las fechas van en ms. */
export type CodigoTcgAdmin = { codigo: string; nombre: string; sobres: number; personas: number; canjes: number; creado: number; vence: number };
export type CodigosTcgAdmin = { codigos: CodigoTcgAdmin[]; nuevo?: string };

/** Una compra de fragmentos solares (`server/src/tcg-fragmentos.mjs`). `autor`: quién la registró a mano; `null` = por PayPal. */
export type CompraTcgAdmin = {
  orden: string;
  nombre: string | null;
  centavos: number;
  fragmentos: number;
  carta: "epica" | "legendaria" | null;
  sobres: number;
  estado: "creada" | "cobrando" | "sin_cobrar" | "pendiente" | "pagada" | "revertida";
  captura: string | null;
  creada: number;
  pagada: number | null;
  autor: string | null;
};
/** `venta` es la conexión con PayPal; `cerrada`, si ahora no se puede comprar. Los totales van en centavos de dólar y no cuentan lo devuelto; `centavosDelMes` son los últimos 30 días. */
export type TiendaTcgAdmin = { compras: CompraTcgAdmin[]; pagadas: number; centavos: number; centavosDelMes: number; venta: "apagada" | "pruebas" | "real"; cerrada: boolean };

/** Las cartas destacadas elegidas a mano (`server/src/tcg-destacada.mjs`); las semanas que faltan salen al azar. */
export type DestacadasTcgAdmin = { hoy: string; destacadas: { semana: string; slug: string; nombre: string }[] };

export type DiaDeActividad = { dia: string; jugadores: number; nuevos: number; duelos: number; abiertos: number };
/** Cuánta gente juega y cuánta vuelve (`server/src/tcg-actividad.mjs`). */
export type ActividadTcgAdmin = {
  hoy: string;
  dias: DiaDeActividad[];
  /** Cuentas que entraron alguna vez, y cuántas terminaron un duelo. */
  cuentas: number;
  jugaron: number;
  porAbrir: number;
  semana: { jugadores: number; antes: number };
  vuelven: { de: number; n: number };
  /** Por la semana del primer duelo; `semanas[i]` son los que jugaron i + 1 semanas después. */
  cohortes: { lunes: string; entraron: number; semanas: number[] }[];
  jugadores: { nombre: string; dias: number; duelos: number; ultimo: string }[];
};

/** Tipos de carta que se crean en el mantenedor («hechizo» = Canje). */
export type TipoCartaCreada = "vtuber" | "arma" | "escenario" | "hechizo";

/**
 * Carta creada en el mantenedor (`validarCartaCreada` de `shared/tcg-habilidades.mjs`): Arma, VTuber,
 * Escenario o Canje. Lo que no aplica a su tipo llega en 0, `[]` o `null`.
 */
export interface ArmaTcgAdmin {
  id: number;
  /** No cambia al editar (el código depende de él). */
  tipo: TipoCartaCreada;
  /**
   * `ARM-<id>`, `VTC-<id>`, `ESC-<id>` o `CNJ-<id>`: el código de la carta en el juego y en los mazos
   * guardados (`codigoDeCartaCreada`).
   */
  codigo: string;
  nombre: string;
  rareza: "normal" | "rara" | "epica" | "legendaria";
  coste: number;
  salud: number;
  ataque: number;
  defensa: number;
  efectos: HabilidadTcgAdmin["efectos"];
  /** Ids de habilidades del catálogo, en orden. */
  habilidades: number[];
  claves: Array<{ id: string; n?: number }>;
  portador: string | null;
  portadorNombre: string | null;
  /** Solo VTuber: slugs de sus facciones (0 a 2). */
  facciones: string[];
  /** Posición y zoom del dibujo; `null` o ausente = el encuadre de siempre. */
  encuadre?: Encuadre | null;
  /**
   * Código de la carta de DISEÑO que esta reemplaza (`SUP-H1`): entonces `codigo` es ese mismo. Solo se
   * fija al crearla; `null` o ausente = carta nueva.
   */
  reemplaza?: string | null;
  /** Carta de evento: primer y último día (`AAAA-MM-DD`, de Chile) en que se consigue; `null` o ausente = siempre. */
  evento?: { desde: string; hasta: string; yaSalio?: boolean } | null;
  /** URL del arte (con versión) o `null`. */
  imagen: string | null;
  actualizado: string;
}

/**
 * Lo que manda el formulario. `tipo` solo cuenta al crear: al editar, el servidor usa el guardado.
 * `rareza` vacía (solo VTubers) = la que sale del Coste.
 */
export type ArmaTcgBorrador = Omit<ArmaTcgAdmin, "id" | "codigo" | "imagen" | "actualizado" | "rareza"> & {
  rareza: ArmaTcgAdmin["rareza"] | "";
};
export type CartaTcgAdmin = ArmaTcgAdmin;

/** Contadores de la inscripción, sin datos de nadie (ver `server/src/embudo-inscripcion.mjs`). */
export interface EmbudoDeInscripcion {
  pasos: Array<{ paso: number; n: number }>;
  porEnlace: number;
  enviadas: number;
  pendientes: number;
  porDispositivo: Array<{
    navegador: string;
    so: string;
    empezaron: number;
    enviaron: number;
  }>;
  faltas: Array<{ paso: number; campo: string; motivo: string; n: number }>;
  fallos: Array<{
    paso: number;
    codigo: string;
    navegador: string;
    so: string;
    n: number;
  }>;
}

export interface ResumenRechazos {
  embudo: EmbudoDeInscripcion;
  dias: number;
  total: number;
  porCodigo: Array<{
    formulario: string;
    codigo: string;
    status: number;
    n: number;
  }>;
  porCampo: Array<{ formulario: string; campo: string; n: number }>;
  ultimo: string | null;
}

/** Estado de un canal de directo (ver `app/api/vtubers/[slug]/directo` y `lib/directos.mjs`). Solo llegan los que respondieron. */
export interface CanalDirecto {
  plataforma: "twitch" | "youtube" | "kick";
  url: string;
  enVivo: boolean;
  titulo?: string;
  espectadores?: number | null;
  categoria?: string | null;
  inicio?: string | null;
  miniatura?: string | null;
  /** Enlace al directo en curso (YouTube); en las otras es el canal. */
  enlace?: string;
  estadisticas?: {
    suscriptores: number | null;
    vistas: number | null;
    videos: number | null;
  };
  videos?: Array<{
    id: string;
    titulo: string;
    publicado: string | null;
    miniatura: string | null;
    vistas: number | null;
    url: string;
  }>;
}

export const api = {
  list(params: SearchParams, signal?: AbortSignal): Promise<ApiListResponse> {
    return request<ApiListResponse>(
      `/api/vtubers?${searchParamsToQuery(params)}`,
      { signal },
    );
  },
  detail(
    slug: string,
    signal?: AbortSignal,
  ): Promise<VtuberDetail & { neighbors: Neighbors }> {
    return request(`/api/vtubers/${encodeURIComponent(slug)}`, { signal });
  },
  directo(slug: string, signal?: AbortSignal): Promise<{ canales: CanalDirecto[] }> {
    return request(`/api/vtubers/${encodeURIComponent(slug)}/directo`, {
      signal,
    });
  },
  likeEstado(slug: string, signal?: AbortSignal): Promise<LikeResumen> {
    return request<LikeResumen>(
      `/api/vtubers/${encodeURIComponent(slug)}/like`,
      { signal },
    );
  },
  /** Da el like de hoy. Un segundo intento el mismo día responde 409 (`ApiError.status`). */
  darLike(slug: string): Promise<LikeResumen> {
    return request<LikeResumen>(
      `/api/vtubers/${encodeURIComponent(slug)}/like`,
      { method: "POST" },
    );
  },
  /**
   * `GET /api/meta` se retiró (ver `app/api/health/route.js`): las facetas viajan en
   * `api.list()` con `facet=all`, que es lo que el panel de filtros consume de verdad.
   */
  /** Pide el enlace mágico del mantenedor: responde igual para cualquier correo bien formado. */
  pedirEnlaceDeAcceso(email: string) {
    return request<{ ok: true }>("/api/admin/enlace", {
      method: "POST",
      body: JSON.stringify({ email }),
    });
  },
  /** Gasta el enlace mágico (el token viaja en el fragmento de la URL, nunca en la ruta) y abre la sesión. */
  entrarConEnlace(token: string) {
    return request<{ token: string; user: { username: string; role: string } }>(
      "/api/admin/enlace/entrar",
      {
        method: "POST",
        body: JSON.stringify({ token }),
      },
    );
  },
  /** Gasta el token del correo de una solicitud. */
  verificarSolicitud(token: string) {
    return request<ResultadoDeVerificacion>("/api/verificar", {
      method: "POST",
      body: JSON.stringify({ token }),
    });
  },
  session(token: string) {
    return request<{ user: { username: string; role: string } }>(
      "/api/admin/session",
      {
        headers: { authorization: `Bearer ${token}` },
      },
    );
  },
  updateVtuber(token: string, id: number, patch: VtuberPatch) {
    return request<VtuberDetail>(`/api/admin/vtubers/${id}`, {
      method: "PATCH",
      headers: { authorization: `Bearer ${token}` },
      body: JSON.stringify(patch),
    });
  },
  /**
   * Listado del mantenedor: a diferencia de `list`, INCLUYE borradores y ocultos
   * (la ruta pública solo devuelve lo publicado).
   */
  adminList(
    token: string,
    params: {
      q?: string;
      status?: AdminStatusFilter;
      premium?: boolean;
      correo?: AdminCorreoFilter;
      page?: number;
      perPage?: number;
    },
    signal?: AbortSignal,
  ) {
    const query = new URLSearchParams();
    if (params.q) {
      query.set("q", params.q);
    }
    query.set("status", params.status ?? "all");
    if (params.premium) {
      query.set("premium", "1");
    }
    if (params.correo && params.correo !== "todos") {
      query.set("correo", params.correo);
    }
    if (params.page) {
      query.set("page", String(params.page));
    }
    if (params.perPage) {
      query.set("perPage", String(params.perPage));
    }
    return request<AdminListResponse>(`/api/admin/vtubers?${query}`, {
      headers: bearer(token),
      signal,
    });
  },
  /** Detalle por id, sin filtrar por estado: `detail(slug)` da 404 en borradores. */
  adminDetail(token: string, id: number) {
    return request<VtuberDetail>(`/api/admin/vtubers/${id}`, {
      headers: bearer(token),
    });
  },
  /** Fija (o con `null` quita) el correo de una ficha: vive en la cola de solicitudes, no en la ficha. Si es nuevo, la ficha recibe un correo de bienvenida (`bienvenida`). */
  setVtuberEmail(token: string, id: number, email: string | null) {
    return request<{
      email: string | null;
      bienvenida?: "enviada" | "fallo" | "no";
    }>(`/api/admin/vtubers/${id}/correo`, {
      method: "PUT",
      headers: bearer(token),
      body: JSON.stringify({ email }),
    });
  },
  /** Crea una ficha; nace en BORRADOR y al final de la dex. */
  createVtuber(token: string, body: VtuberCreate) {
    return request<VtuberDetail>("/api/admin/vtubers", {
      method: "POST",
      headers: bearer(token),
      body: JSON.stringify(body),
    });
  },
  /** Número que recibiría una ficha mandada «al final» de la dex. */
  dexNext(token: string) {
    return request<{ next: number }>("/api/admin/dex/next", {
      headers: bearer(token),
    });
  },
  factions(token: string) {
    return request<{ items: FactionRow[] }>("/api/admin/factions", {
      headers: bearer(token),
    });
  },
  /**
   * `parent` marca la facción como SUBFACCIÓN de otra (id, slug o etiqueta; `null` = raíz).
   * Una subfacción se elige en la ficha como cualquier otra, pero acredita los estados
   * exclusivos de su madre.
   */
  createFaction(
    token: string,
    body: { label: string; icon?: string | null; parent?: number | string | null },
  ) {
    return request<{ faction: FactionRow; items: FactionRow[] }>(
      "/api/admin/factions",
      {
        method: "POST",
        headers: bearer(token),
        body: JSON.stringify(body),
      },
    );
  },
  updateFaction(
    token: string,
    id: number,
    body: {
      label?: string;
      icon?: string | null;
      parent?: number | string | null;
    },
  ) {
    return request<{ faction: FactionRow; items: FactionRow[] }>(
      `/api/admin/factions/${id}`,
      {
        method: "PATCH",
        headers: bearer(token),
        body: JSON.stringify(body),
      },
    );
  },
  /** Con `mergeInto` las fichas pasan a esa facción; sin él pierden la facción. */
  deleteFaction(token: string, id: number, mergeInto?: number) {
    const query = mergeInto ? `?mergeInto=${mergeInto}` : "";
    return request<{ ok: boolean; items: FactionRow[] }>(
      `/api/admin/factions/${id}${query}`,
      {
        method: "DELETE",
        headers: bearer(token),
      },
    );
  },
  /**
   * Sube el emblema (PNG) de una facción. Binario crudo, como las imágenes de las fichas;
   * el servidor valida por contenido (máx. 2 MB en producción) y versiona la URL (`?v=`).
   */
  uploadFactionEmblem(token: string, id: number, file: Blob) {
    return request<{
      faction: FactionRow;
      items: FactionRow[];
      asset: unknown;
    }>(`/api/admin/factions/${id}/image`, {
      method: "POST",
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": "application/octet-stream",
      },
      body: file,
    });
  },
  /**
   * Sube o reemplaza una imagen de un VTuber. El archivo va como binario crudo
   * (el servidor lo valida por contenido y lo convierte a WebP optimizado), así
   * que NO se usa FormData: el `Content-Type` se deja genérico a propósito.
   *
   * La respuesta trae `vtuber`, el detalle ACTUALIZADO: el mantenedor lo usa como
   * ficha seleccionada (`setSelected(result.vtuber)`), así que si faltara la página
   * se quedaría con los datos del catálogo y volvería a pintar "sin imagen" sobre
   * la imagen recién subida. Los dos backends (Express y la ruta de producción)
   * devuelven esta misma forma.
   */
  uploadImage(token: string, id: number, kind: UploadKind, file: Blob) {
    return request<{
      ok: true;
      kind: UploadKind;
      asset: {
        path: string;
        width: number | null;
        height: number | null;
        bytes: number;
        format: string;
        hasAlpha: boolean;
        alphaLost: boolean;
      };
      vtuber: VtuberDetail;
    }>(`/api/admin/vtubers/${id}/image/${kind}`, {
      method: "POST",
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": "application/octet-stream",
      },
      body: file,
    });
  },
  deleteImage(token: string, id: number, kind: UploadKind) {
    return request<{
      ok: true;
      kind: UploadKind;
      slug: string;
      restaurado: string;
      vtuber: VtuberDetail;
    }>(`/api/admin/vtubers/${id}/image/${kind}`, {
      method: "DELETE",
      headers: { authorization: `Bearer ${token}` },
    });
  },
  /** Formulario público de inscripción: deja una solicitud pendiente, no crea la ficha. */
  enviarInscripcion(body: Record<string, unknown>) {
    return request<{ ok: true; estado: "pendiente" | "sin_verificar" }>(
      "/api/inscripciones",
      { method: "POST", body: JSON.stringify(body) },
    );
  },
  /** Paso 1 de la inscripción: manda un código al correo. No dice si ese correo tiene un borrador. */
  pedirCodigoDeInscripcion(email: string, website = "") {
    return request<{ ok: true }>("/api/inscripciones/codigo", {
      method: "POST",
      body: JSON.stringify({ email, website }),
    });
  },
  /** Paso 2: canjea el código por una sesión y trae el borrador que esa persona dejó a medias (o `null`). */
  verificarCodigoDeInscripcion(token: string) {
    return request<{
      ok: true;
      sesion: string;
      borrador: { datos: BorradorDeInscripcion; actualizado: string } | null;
      /** Ya hay una inscripción de este correo en espera: otra se rechazaría al enviarla. */
      pendiente?: boolean;
    }>("/api/inscripciones/verificar", {
      method: "POST",
      body: JSON.stringify({ token }),
    });
  },
  /** Guarda lo escrito hasta ahora, atado al correo de la sesión. */
  guardarBorradorDeInscripcion(sesion: string, datos: BorradorDeInscripcion) {
    return request<{ ok: true; actualizado: string }>(
      "/api/inscripciones/borrador",
      { method: "PUT", body: JSON.stringify({ sesion, datos }) },
    );
  },
  /** Formulario público de baja. Mismos términos que la inscripción. */
  enviarBaja(body: Record<string, unknown>) {
    return request<{ ok: true; estado: "sin_verificar" }>("/api/bajas", {
      method: "POST",
      body: JSON.stringify(body),
    });
  },
  /**
   * Sube el avatar (`character`) o el logo de un formulario público: un WebP ya normalizado por el navegador.
   * `credencial` es la `sesion` de la inscripción o el `permiso` de la modificación.
   */
  subirImagenDeSolicitud(
    formulario: FormularioConImagenes,
    credencial: string,
    tipo: "character" | "logo",
    imagen: Blob,
  ) {
    return request<{
      id: string;
      tipo: string;
      ancho: number;
      alto: number;
      size: number;
    }>(`/api/${RUTA_DE_FORMULARIO[formulario]}/imagen?tipo=${tipo}`, {
      method: "POST",
      headers: { "content-type": "image/webp", "x-credencial": credencial },
      body: imagen,
    });
  },
  /**
   * La vista previa de una imagen ya subida (para recuperar un borrador), o `null` si ya no está (404).
   * Cualquier otro fallo LANZA: una red cortada no significa que la imagen haya caducado.
   */
  async imagenDeSolicitud(
    formulario: FormularioConImagenes,
    credencial: string,
    id: string,
  ): Promise<Blob | null> {
    const respuesta = await fetch(
      `${BASE}/api/${RUTA_DE_FORMULARIO[formulario]}/imagen?id=${encodeURIComponent(id)}`,
      { headers: { "x-credencial": credencial } },
    );
    if (respuesta.status === 404) {
      return null;
    }
    if (!respuesta.ok) {
      throw new ApiError(motivoDeError(respuesta.status, null), respuesta.status);
    }
    return respuesta.blob();
  },
  /** Formulario público para pedir cambios en una ficha ya registrada. Mismos términos y misma cola. */
  enviarModificacion(body: Record<string, unknown>) {
    return request<{ ok: true; estado: "pendiente" | "sin_verificar" }>(
      "/api/modificaciones",
      { method: "POST", body: JSON.stringify(body) },
    );
  },
  /** Paso 1 de «actualizar ficha»: manda un código al correo. No dice si el correo tiene fichas. */
  pedirCodigoDeModificacion(email: string, website = "") {
    return request<{ ok: true }>("/api/modificaciones/codigo", {
      method: "POST",
      body: JSON.stringify({ email, website }),
    });
  },
  /** Paso 2: canjea el código por un permiso de envío y trae las fichas inscritas con ese correo. */
  verificarCodigoDeModificacion(token: string) {
    return request<{
      ok: true;
      permiso: string;
      fichas: Array<{ slug: string; name: string }>;
    }>("/api/modificaciones/verificar", {
      method: "POST",
      body: JSON.stringify({ token }),
    });
  },
  /** «Mi ficha»: el estado de la ficha de quien llega con su enlace mágico (el token no se gasta). */
  miFicha(token: string, slug?: string) {
    return request<RespuestaMiFicha>("/api/mi-ficha", {
      method: "POST",
      body: JSON.stringify({ token, slug }),
    });
  },
  /** Gasta un punto de habilidad (`subir`) o de stat (`subir-stat`, `clave` = slug), o devuelve los repartidos de esa bolsa. */
  repartirPuntos(
    token: string,
    slug: string,
    accion: AccionDePuntos,
    clave?: string,
  ) {
    return request<{ ok: true; ficha: VistaMiFicha }>("/api/mi-ficha/puntos", {
      method: "POST",
      body: JSON.stringify({ token, slug, accion, clave }),
    });
  },
  /** Guarda la distribución de los seis atributos (200 puntos) de una ficha. */
  guardarAtributosDeMiFicha(
    token: string,
    slug: string,
    puntos: Record<string, number>,
  ) {
    return request<{ ok: true; ficha: VistaMiFicha }>("/api/mi-ficha/puntos", {
      method: "POST",
      body: JSON.stringify({ token, slug, accion: "atributos", puntos }),
    });
  },
  /** Código de un uso para vincular la cuenta de Minecraft (`codigo`) o soltar el vínculo (`desvincular`). */
  minecraftDeMiFicha(
    token: string,
    slug: string,
    accion: "codigo" | "desvincular",
  ) {
    return request<{
      ok: true;
      ficha: VistaMiFicha;
      codigo?: { codigo: string; expira: string };
    }>("/api/mi-ficha/minecraft", {
      method: "POST",
      body: JSON.stringify({ token, slug, accion }),
    });
  },
  /** Reclama el grado de carta de una misión de grado completada (opcional: la persona decide). */
  reclamarGradoDeMision(token: string, slug: string, mision: string) {
    return request<{ ok: true; grado: string; ficha: VistaMiFicha }>(
      "/api/mi-ficha/misiones",
      {
        method: "POST",
        body: JSON.stringify({ token, slug, accion: "reclamar-grado", mision }),
      },
    );
  },
  /** Manda el enlace mágico a ese correo si tiene fichas; responde igual para cualquiera. */
  pedirEnlaceDeMiFicha(email: string) {
    return request<{ ok: true }>("/api/mi-ficha/enlace", {
      method: "POST",
      body: JSON.stringify({ email }),
    });
  },
  /** Mantenedor: los grados reclamados con misiones de Minecraft (para revisarlos o revocarlos). */
  reclamosDeMisiones(token: string) {
    return request<{ items: ReclamoDeMision[] }>("/api/admin/misiones/reclamos", {
      headers: bearer(token),
    });
  },
  /** Mantenedor: revoca un reclamo y devuelve la carta al grado anterior (si aún lleva el reclamado). */
  revocarReclamoDeMision(token: string, vtuberId: number, mision: string) {
    return request<{ ok: true; cartaModificada: boolean }>(
      `/api/admin/misiones/reclamos/${vtuberId}/${encodeURIComponent(mision)}/revocar`,
      { method: "POST", headers: bearer(token) },
    );
  },
  balanceTcg(token: string, dias: number) {
    return request<BalanceTcg>(`/api/admin/tcg/balance?dias=${dias}`, { headers: bearer(token) });
  },
  metasTcg(token: string) {
    return request<MetasTcgAdmin>("/api/admin/tcg/metas", { headers: bearer(token) });
  },
  guardarEventoTcg(token: string, semana: string, evento: EventoSemanal) {
    return request<MetasTcgAdmin>(`/api/admin/tcg/metas/evento/${semana}`, { method: "PUT", headers: bearer(token), body: JSON.stringify(evento) });
  },
  quitarEventoTcg(token: string, semana: string) {
    return request<MetasTcgAdmin>(`/api/admin/tcg/metas/evento/${semana}`, { method: "DELETE", headers: bearer(token) });
  },
  guardarMisionesTcg(token: string, misiones: Meta[]) {
    return request<MetasTcgAdmin>("/api/admin/tcg/metas/misiones", { method: "PUT", headers: bearer(token), body: JSON.stringify({ misiones }) });
  },
  codigosTcg(token: string) {
    return request<CodigosTcgAdmin>("/api/admin/tcg/codigos", { headers: bearer(token) });
  },
  /** `slug`: quién regala; sin él, el VTuberDex. */
  crearCodigoTcg(token: string, codigo: { slug?: string; sobres: number; personas: number; horas: number }) {
    return request<CodigosTcgAdmin>("/api/admin/tcg/codigos", { method: "POST", headers: bearer(token), body: JSON.stringify(codigo) });
  },
  tiendaTcg(token: string) {
    return request<TiendaTcgAdmin>("/api/admin/tcg/tienda", { headers: bearer(token) });
  },
  registrarPagoTcg(token: string, pago: { slug: string; centavos: number; id: string }) {
    return request<TiendaTcgAdmin>("/api/admin/tcg/tienda", { method: "POST", headers: bearer(token), body: JSON.stringify(pago) });
  },
  revisarCompraTcg(token: string, orden: string) {
    return request<TiendaTcgAdmin>(`/api/admin/tcg/tienda/${orden}/revisar`, { method: "POST", headers: bearer(token) });
  },
  deshacerCompraTcg(token: string, orden: string) {
    return request<TiendaTcgAdmin>(`/api/admin/tcg/tienda/${orden}`, { method: "DELETE", headers: bearer(token) });
  },
  cerrarCodigoTcg(token: string, codigo: string) {
    return request<CodigosTcgAdmin>(`/api/admin/tcg/codigos/${codigo}`, { method: "DELETE", headers: bearer(token) });
  },
  destacadasTcg(token: string) {
    return request<DestacadasTcgAdmin>("/api/admin/tcg/destacadas", { headers: bearer(token) });
  },
  /** `slug: null` = que esa semana salga al azar. */
  ponerDestacadaTcg(token: string, semana: string, slug: string | null) {
    return request<DestacadasTcgAdmin>(`/api/admin/tcg/destacadas/${semana}`, { method: "PUT", headers: bearer(token), body: JSON.stringify({ slug }) });
  },
  actividadTcg(token: string, dias: number) {
    return request<ActividadTcgAdmin>(`/api/admin/tcg/actividad?dias=${dias}`, { headers: bearer(token) });
  },
  /** Mantenedor: habilidades del TCG y a qué cartas están asignadas. */
  tcg(token: string) {
    return request<{ habilidades: HabilidadTcgAdmin[]; asignaciones: AsignacionTcgAdmin[]; armas?: ArmaTcgAdmin[] }>(
      "/api/admin/tcg",
      { headers: bearer(token) },
    );
  },
  guardarArmaTcg(token: string, arma: ArmaTcgBorrador, id?: number) {
    return request<ArmaTcgAdmin>(id ? `/api/admin/tcg/armas/${id}` : "/api/admin/tcg/armas", {
      method: id ? "PATCH" : "POST",
      headers: bearer(token),
      body: JSON.stringify(arma),
    });
  },
  eliminarArmaTcg(token: string, id: number) {
    return request<{ id: number }>(`/api/admin/tcg/armas/${id}`, { method: "DELETE", headers: bearer(token) });
  },
  /** El arte del Arma: un WebP ya convertido en el navegador (`normalizarImagenDeSolicitud`). */
  subirImagenArmaTcg(token: string, id: number, webp: Blob) {
    return request<ArmaTcgAdmin>(`/api/admin/tcg/armas/${id}/imagen`, {
      method: "PUT",
      headers: { ...bearer(token), "content-type": "image/webp" },
      body: webp,
    });
  },
  quitarImagenArmaTcg(token: string, id: number) {
    return request<ArmaTcgAdmin>(`/api/admin/tcg/armas/${id}/imagen`, { method: "DELETE", headers: bearer(token) });
  },
  guardarHabilidadTcg(token: string, habilidad: Omit<HabilidadTcgAdmin, "id" | "actualizado">, id?: number) {
    return request<HabilidadTcgAdmin>(id ? `/api/admin/tcg/habilidades/${id}` : "/api/admin/tcg/habilidades", {
      method: id ? "PATCH" : "POST",
      headers: bearer(token),
      body: JSON.stringify(habilidad),
    });
  },
  /** La ficha como la ve el juego (para la vista previa de la carta). Sin Next (Express local) da 404. */
  /** Arte propio de la carta del TCG de una ficha (WebP, aparte de la imagen del catálogo). */
  subirArteTcg(token: string, slug: string, imagen: Blob) {
    return request<{ slug: string; imagen: string }>(`/api/admin/tcg/arte/${encodeURIComponent(slug)}`, {
      method: "PUT",
      headers: { ...bearer(token), "content-type": "image/webp" },
      body: imagen,
    });
  },
  /** Fondo propio de la carta del TCG de una ficha (WebP, va detrás del VTuber). */
  subirFondoTcg(token: string, slug: string, imagen: Blob) {
    return request<{ slug: string; imagen: string }>(`/api/admin/tcg/fondo/${encodeURIComponent(slug)}`, {
      method: "PUT",
      headers: { ...bearer(token), "content-type": "image/webp" },
      body: imagen,
    });
  },
  quitarFondoTcg(token: string, slug: string) {
    return request<{ slug: string; imagen: null }>(`/api/admin/tcg/fondo/${encodeURIComponent(slug)}`, {
      method: "DELETE",
      headers: bearer(token),
    });
  },
  quitarArteTcg(token: string, slug: string) {
    return request<{ slug: string; imagen: null }>(`/api/admin/tcg/arte/${encodeURIComponent(slug)}`, {
      method: "DELETE",
      headers: bearer(token),
    });
  },
  fichaTcg(token: string, slug: string) {
    return request<{ ficha: FichaTcg | null }>(`/api/admin/tcg/ficha/${encodeURIComponent(slug)}`, {
      headers: bearer(token),
    });
  },
  eliminarHabilidadTcg(token: string, id: number) {
    return request<{ id: number; cartasAfectadas: string[] }>(`/api/admin/tcg/habilidades/${id}`, {
      method: "DELETE",
      headers: bearer(token),
    });
  },
  /** Con `habilidades`, `claves` y `stats` en `null` la carta vuelve a ser la generada. */
  asignarTcg(token: string, slug: string, asignacion: Pick<AsignacionTcgAdmin, "habilidades" | "claves" | "stats" | "rareza">) {
    return request<{ asignacion: AsignacionTcgAdmin | null }>(
      `/api/admin/tcg/asignaciones/${encodeURIComponent(slug)}`,
      { method: "PUT", headers: bearer(token), body: JSON.stringify(asignacion) },
    );
  },
  /** Rechazos de los formularios públicos en los últimos días (sin correos ni contenido). */
  rechazosDeSolicitudes(token: string, dias = 7) {
    return request<ResumenRechazos>(
      `/api/admin/solicitudes/rechazos?dias=${dias}`,
      { headers: bearer(token) },
    );
  },
  solicitudes(
    token: string,
    estado: string = "pendiente",
    tipo?: TipoDeSolicitud,
  ) {
    const query = new URLSearchParams({ estado, ...(tipo ? { tipo } : {}) });
    return request<{
      items: SolicitudAdmin[];
      pendientes: { inscripcion: number; baja: number; modificacion: number };
    }>(`/api/admin/solicitudes?${query}`, {
      headers: bearer(token),
    });
  },
  resolverSolicitud(
    token: string,
    id: number,
    accion: "aprobar" | "rechazar" | "procesar",
    nota = "",
    fichaSlug?: string,
  ) {
    return request<{
      solicitud: SolicitudAdmin;
      /** Solo al aprobar: qué imágenes subidas pasaron a la ficha y cuáles no se pudieron copiar. */
      imagenes?: {
        aplicadas: string[];
        fallidas: Array<{ tipo: string; error: string }>;
      };
    }>(
      `/api/admin/solicitudes/${id}/resolver`,
      {
        method: "POST",
        headers: bearer(token),
        body: JSON.stringify({
          accion,
          nota,
          ...(fichaSlug ? { fichaSlug } : {}),
        }),
      },
    );
  },
  /** Las imágenes que la persona subió con el formulario (sin bytes). */
  imagenesDeSolicitud(token: string, id: number) {
    return request<{
      imagenes: Array<{
        id: string;
        tipo: "character" | "logo";
        ancho: number;
        alto: number;
        size: number;
      }>;
    }>(`/api/admin/solicitudes/${id}/imagenes`, { headers: bearer(token) });
  },
  /** Los bytes de una de esas imágenes (el `<img>` no puede mandar la cabecera de sesión), o `null`. */
  async imagenSubidaDeSolicitud(
    token: string,
    id: number,
    tipo: string,
  ): Promise<Blob | null> {
    const respuesta = await fetch(
      `${BASE}/api/admin/solicitudes/${id}/imagen/${tipo}`,
      { headers: bearer(token) },
    ).catch(() => null);
    return respuesta?.ok ? respuesta.blob() : null;
  },
  /** Qué pasaría al aprobar (sin escribir nada). `ficha` elige a mano la ficha de una modificación. */
  vistaPreviaSolicitud(token: string, id: number, ficha?: string) {
    const query = ficha ? `?${new URLSearchParams({ ficha })}` : "";
    return request<VistaPreviaSolicitud>(
      `/api/admin/solicitudes/${id}/vista-previa${query}`,
      { headers: bearer(token) },
    );
  },
  adminStats(token: string) {
    return request<AdminStats>("/api/admin/stats", {
      headers: { authorization: `Bearer ${token}` },
    });
  },
  audit(token: string) {
    return request<{
      items: Array<{
        id: number;
        actor: string;
        entity: string;
        entityId: number | null;
        action: string;
        payload: string | null;
        createdAt: string;
      }>;
    }>("/api/admin/audit", { headers: { authorization: `Bearer ${token}` } });
  },
};
