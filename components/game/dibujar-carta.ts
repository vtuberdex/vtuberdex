// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/**
 * Cara y dorso de las cartas del TCG en un lienzo 2D (luego textura de three.js y vista ampliada).
 *
 * Maqueta (reglamento + referencia de mad, 2026-12-15): arte a sangre; Salud, Ataque y Defensa en
 * columna arriba a la izquierda (1 dígito); Coste sobre el icono de Viewers arriba a la derecha,
 * emblemas de facción debajo; nombre sobre placa horizontal; caja abajo con las palabras
 * clave en negrita (solo el nombre: la explicación va en la ayuda) y la habilidad; pie con tipo,
 * facción, código y rareza.
 *
 * Marco por rareza (decidido por mad, propuestas del design system): Común (id `normal`) = 05 Grimorio Arcano,
 * Rara = 07 Aurora Glass, Épica = 04 Neón Stream, Legendaria = 01 Prisma Holo. Los colores salen
 * de esas propuestas; el fondo del arte se tiñe con el color de la ficha (regla 8 del repo).
 *
 * Una carta de evento lleva marco negro y rojo sea cual sea su rareza (Ritcher Code, 2026-12-26), que se lee en el pie.
 * Una mejorada conserva el suyo, con un laminado iridiscente y una gema arriba.
 */
import { cardPalette, mixHex } from "@/lib/color";
import { etiquetaClave, lineaDeClaves } from "@/lib/tcg/palabras-clave";
import { NOMBRE_TIPO, type DefCarta, type Rareza } from "@/lib/tcg/tipos";
import { rectanguloConEncuadre } from "@/shared/encuadre.mjs";

import { reversoPorId } from "./cosmeticos";
import { tonoDeArte, tonoDeSlug } from "./tono-de-arte";

export const ANCHO = 360;
export const ALTO = 504;

type Marco = {
  nombre: string;
  fondo: [string, string];
  borde: string[];
  tinta: string;
  tintaSuave: string;
  acento: string;
  caja: string;
  fuenteTitulo: string;
  fuenteTexto: string;
  grosor: number;
  brillo: string | null;
};

export const MARCOS: Record<Rareza, Marco> = {
  normal: {
    nombre: "Común",
    fondo: ["#211a14", "#15110d"],
    borde: ["#f0d08f", "#9a6b2c", "#e7c27a", "#7a5220"],
    tinta: "#f3e8d2",
    tintaSuave: "#c2b18f",
    acento: "#d4a24c",
    caja: "rgba(29,22,16,0.92)",
    fuenteTitulo: "700 {px}px Georgia, 'Times New Roman', serif",
    fuenteTexto: "500 {px}px Georgia, 'Times New Roman', serif",
    grosor: 10,
    brillo: null,
  },
  rara: {
    nombre: "Rara",
    fondo: ["#1b2436", "#0b1220"],
    borde: ["rgba(234,242,255,0.75)", "rgba(124,245,200,0.6)", "rgba(245,154,211,0.6)", "rgba(234,242,255,0.5)"],
    tinta: "#eaf2ff",
    tintaSuave: "#a9b6ce",
    acento: "#7cf5c8",
    caja: "rgba(22,32,58,0.82)",
    fuenteTitulo: "700 {px}px system-ui, 'Segoe UI', sans-serif",
    fuenteTexto: "500 {px}px system-ui, 'Segoe UI', sans-serif",
    grosor: 9,
    brillo: "rgba(124,245,200,0.55)",
  },
  epica: {
    nombre: "Épica",
    fondo: ["#1a0f33", "#0e0620"],
    borde: ["#ff3ea5", "#b03ef0", "#22e4ff"],
    tinta: "#f6ecff",
    tintaSuave: "#b9a7da",
    acento: "#22e4ff",
    caja: "rgba(19,10,41,0.9)",
    fuenteTitulo: "800 {px}px 'Trebuchet MS', system-ui, sans-serif",
    fuenteTexto: "600 {px}px 'Trebuchet MS', system-ui, sans-serif",
    grosor: 8,
    brillo: "rgba(255,62,165,0.8)",
  },
  legendaria: {
    nombre: "Legendaria",
    fondo: ["#141a2e", "#0a0d18"],
    borde: ["#5eead4", "#a78bfa", "#f0abfc", "#fde68a", "#5eead4"],
    tinta: "#eef1f8",
    tintaSuave: "#9aa3b8",
    acento: "#5eead4",
    caja: "rgba(16,19,29,0.88)",
    fuenteTitulo: "800 {px}px system-ui, 'Segoe UI', sans-serif",
    fuenteTexto: "500 {px}px system-ui, 'Segoe UI', sans-serif",
    grosor: 11,
    brillo: "rgba(167,139,250,0.7)",
  },
};

const MARCO_EVENTO: Marco = {
  nombre: "Evento",
  fondo: ["#24070b", "#080203"],
  borde: ["#3a0c11", "#0a0304", "#1c0609", "#050102", "#33090e"],
  tinta: "#fff0ec",
  tintaSuave: "#d3a5a0",
  acento: "#ff4d4d",
  caja: "rgba(14,4,6,0.93)",
  fuenteTitulo: "800 {px}px 'Trebuchet MS', system-ui, sans-serif",
  fuenteTexto: "600 {px}px 'Trebuchet MS', system-ui, sans-serif",
  grosor: 14,
  brillo: "rgba(255,38,56,0.95)",
};

const marcoDe = (def: DefCarta): Marco => (def.evento ? MARCO_EVENTO : MARCOS[def.rareza]);

const PLACA_ORO = { tonos: ["#9e5939", "#ffdfa2", "#fff0cd", "#edba78", "#754233"], filo: "#ffeabf", tinta: "#28172a" };
const PLACA_EVENTO = { tonos: ["#5c0a12", "#d3182b", "#f03a45", "#b01020", "#3a060b"], filo: "#ff8a80", tinta: "#fff6f2" };

/** Arcoíris suave de las mejoradas. */
const IRIS = ["#ff7ab8", "#ffd86b", "#7dffb0", "#6bd8ff", "#c18bff", "#ff7ab8"];

const fuente = (plantilla: string, px: number) => plantilla.replace("{px}", String(px));

export type Vivo = {
  salud: number;
  ataque: number;
  defensa: number;
  /** Para colorear: rojo si bajó del impreso, verde si subió. */
  base?: { salud: number; ataque: number; defensa: number };
  /** En mesa: ya atacó este turno, o acaba de entrar y aún no puede atacar. */
  reposo?: "agotado" | "preparando" | null;
  /**
   * Bloqueo (mad: «no se entiende qué cartas defienden o bloquean»):
   * `elegible` = te atacan y esta puede bloquear; `no` = te atacan y esta no puede;
   * `listo`/`sin` = fuera de ese momento, si podrá bloquear el próximo ataque o no.
   */
  bloqueo?: "elegible" | "no" | "listo" | "sin" | null;
  /** Estados visibles en mesa: «Sellada», «Parálisis», «Prestado», «Copia»… */
  estados?: string[];
};

export type Imagenes = {
  arte?: HTMLImageElement | null;
  /** Imagen de fondo asignada en la ficha (se pinta detrás del personaje). */
  fondo?: HTMLImageElement | null;
  emblemas?: (HTMLImageElement | null)[];
};

function rectRedondo(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function gradienteBorde(ctx: CanvasRenderingContext2D, colores: string[]) {
  const g = ctx.createLinearGradient(0, 0, ANCHO, ALTO);
  colores.forEach((c, i) => g.addColorStop(i / Math.max(1, colores.length - 1), c));
  return g;
}

/** Mismos valores que la superficie de la carta del catálogo (`capa-superficie.ts`). */
const FONDO_PROFUNDO = "#080a10";
const MEZCLA_ACENTO = 0.55;

function colorValido(c: string | undefined, respaldo: string) {
  return c && /^#[0-9a-f]{6}$/i.test(c) ? c : respaldo;
}

/** Icono propio de Viewers: silueta con dos ondas de emisión (no es el glifo de Twitch). */
export function dibujarIconoViewers(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, color: string) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s / 24, s / 24);
  ctx.fillStyle = color;
  ctx.strokeStyle = color;
  ctx.beginPath();
  ctx.arc(9, 8, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(2, 21);
  ctx.quadraticCurveTo(2, 13.5, 9, 13.5);
  ctx.quadraticCurveTo(16, 13.5, 16, 21);
  ctx.closePath();
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.arc(9, 8, 9, -0.7, 0.7);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(9, 8, 13, -0.6, 0.6);
  ctx.stroke();
  ctx.restore();
}

function corazon(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(cx, cy + r * 0.95);
  ctx.bezierCurveTo(cx - r * 1.5, cy - r * 0.1, cx - r * 0.8, cy - r * 1.2, cx, cy - r * 0.45);
  ctx.bezierCurveTo(cx + r * 0.8, cy - r * 1.2, cx + r * 1.5, cy - r * 0.1, cx, cy + r * 0.95);
  ctx.closePath();
}

function espada(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(cx - r * 0.95, cy + r * 0.95);
  ctx.lineTo(cx - r * 0.65, cy + r * 0.35);
  ctx.lineTo(cx + r * 0.75, cy - r * 1.05);
  ctx.lineTo(cx + r * 1.05, cy - r * 0.75);
  ctx.lineTo(cx - r * 0.35, cy + r * 0.65);
  ctx.closePath();
}

function escudo(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(cx, cy - r);
  ctx.lineTo(cx + r * 0.9, cy - r * 0.6);
  ctx.quadraticCurveTo(cx + r * 0.85, cy + r * 0.55, cx, cy + r);
  ctx.quadraticCurveTo(cx - r * 0.85, cy + r * 0.55, cx - r * 0.9, cy - r * 0.6);
  ctx.closePath();
}

const STATS = [
  { clave: "salud", color: "#f43f5e", forma: corazon },
  { clave: "ataque", color: "#f59e0b", forma: espada },
  { clave: "defensa", color: "#38bdf8", forma: escudo },
] as const;

function dibujarStat(
  ctx: CanvasRenderingContext2D,
  y: number,
  valor: number,
  base: number,
  color: string,
  forma: (ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number) => void,
) {
  const cx = 44;
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.6)";
  ctx.shadowBlur = 8;
  ctx.fillStyle = "rgba(8,10,18,0.9)";
  ctx.beginPath();
  ctx.arc(cx, y, 27, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  ctx.strokeStyle = color;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(cx, y, 27, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = valor < base ? "#fca5a5" : valor > base ? "#86efac" : "#ffffff";
  ctx.font = "900 34px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.lineWidth = 4;
  ctx.strokeStyle = "rgba(0,0,0,0.75)";
  ctx.strokeText(String(valor), cx, y + 1);
  ctx.fillText(String(valor), cx, y + 1);
  // Icono sólido pegado al círculo (corazón = Vida, espada = Ataque, escudo = Defensa): con el
  // icono a 30 % de opacidad detrás de la cifra nadie sabía cuál era cada número.
  iconoDeStat(ctx, cx + 25, y - 19, 12, color, forma);
}

/** Icono de stat sólido con borde oscuro, para que se lea sobre cualquier arte. */
function iconoDeStat(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  color: string,
  forma: (ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number) => void,
) {
  ctx.save();
  forma(ctx, x, y, r);
  ctx.lineJoin = "round";
  ctx.lineWidth = Math.max(3, r * 0.35);
  ctx.strokeStyle = "rgba(6,4,16,0.95)";
  ctx.stroke();
  ctx.fillStyle = color;
  ctx.fill();
  ctx.restore();
}

function partirTexto(ctx: CanvasRenderingContext2D, texto: string, ancho: number): string[] {
  const lineas: string[] = [];
  for (const parrafo of texto.split("\n")) {
    let actual = "";
    for (const palabra of parrafo.split(" ")) {
      const prueba = actual ? `${actual} ${palabra}` : palabra;
      if (ctx.measureText(prueba).width > ancho && actual) {
        lineas.push(actual);
        actual = palabra;
      } else {
        actual = prueba;
      }
    }
    if (actual) {
      lineas.push(actual);
    }
  }
  return lineas;
}

function textoAjustado(ctx: CanvasRenderingContext2D, texto: string, ancho: number, plantilla: string, max: number, min: number) {
  let px = max;
  ctx.font = fuente(plantilla, px);
  while (px > min && ctx.measureText(texto).width > ancho) {
    px -= 1;
    ctx.font = fuente(plantilla, px);
  }
  return px;
}

function iconoDeTipo(ctx: CanvasRenderingContext2D, tipo: DefCarta["tipo"], cx: number, cy: number, color: string) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 7;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  if (tipo === "arma") {
    // micrófono de estudio
    rectRedondo(ctx, cx - 26, cy - 70, 52, 86, 26);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy - 8, 46, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx, cy + 38);
    ctx.lineTo(cx, cy + 66);
    ctx.moveTo(cx - 30, cy + 66);
    ctx.lineTo(cx + 30, cy + 66);
    ctx.stroke();
  } else if (tipo === "escenario") {
    // escenario con focos
    ctx.beginPath();
    ctx.moveTo(cx - 90, cy + 50);
    ctx.lineTo(cx + 90, cy + 50);
    ctx.stroke();
    ctx.globalAlpha = 0.35;
    for (const dx of [-60, 0, 60]) {
      ctx.beginPath();
      ctx.moveTo(cx + dx, cy - 60);
      ctx.lineTo(cx + dx - 30, cy + 46);
      ctx.lineTo(cx + dx + 30, cy + 46);
      ctx.closePath();
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    for (const dx of [-60, 0, 60]) {
      ctx.beginPath();
      ctx.arc(cx + dx, cy - 64, 9, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    // estallido (hechizo)
    ctx.beginPath();
    for (let i = 0; i < 16; i++) {
      const r = i % 2 ? 30 : 74;
      const a = (i / 16) * Math.PI * 2 - Math.PI / 2;
      ctx.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
    }
    ctx.closePath();
    ctx.globalAlpha = 0.8;
    ctx.fill();
  }
  ctx.restore();
}

/** Lo que se lee en la carta: «Canje» para el id interno `hechizo` (ver `NOMBRE_TIPO`). */
const TIPO_TEXTO: Record<DefCarta["tipo"], string> = { ...NOMBRE_TIPO, arma: "Arma" };

/** Pinta la cara de una carta. `escala` multiplica la resolución (1 = 360×504). */
export function dibujarCarta(
  ctx: CanvasRenderingContext2D,
  def: DefCarta,
  imagenes: Imagenes = {},
  vivo?: Vivo,
  escala = 1,
  modo: "completa" | "mesa" = "completa",
) {
  const m = marcoDe(def);
  const tema = colorValido(def.color, def.evento ? "#8c0a17" : m.acento);
  ctx.save();
  ctx.setTransform(escala, 0, 0, escala, 0, 0);
  ctx.clearRect(0, 0, ANCHO, ALTO);

  // Marco
  rectRedondo(ctx, 0, 0, ANCHO, ALTO, 22);
  ctx.fillStyle = gradienteBorde(ctx, m.borde);
  ctx.fill();
  if (def.mejorada) {
    ctx.save();
    // Sobre el negro del marco de evento, `overlay` no se vería.
    ctx.globalCompositeOperation = def.evento ? "screen" : "overlay";
    ctx.globalAlpha = def.evento ? 0.45 : 0.9;
    ctx.fillStyle = gradienteBorde(ctx, [...IRIS, ...IRIS]);
    ctx.fill();
    ctx.restore();
  }
  ctx.save();
  rectRedondo(ctx, m.grosor, m.grosor, ANCHO - 2 * m.grosor, ALTO - 2 * m.grosor, 15);
  ctx.clip();
  const fondo = ctx.createLinearGradient(0, 0, 0, ALTO);
  fondo.addColorStop(0, m.fondo[0]);
  fondo.addColorStop(1, m.fondo[1]);
  ctx.fillStyle = fondo;
  ctx.fillRect(0, 0, ANCHO, ALTO);
  if (m === MARCOS.rara) {
    for (const [x, y, c] of [[60, 80, "rgba(124,245,200,0.35)"], [300, 380, "rgba(245,154,211,0.32)"]] as const) {
      const g = ctx.createRadialGradient(x, y, 0, x, y, 260);
      g.addColorStop(0, c);
      g.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, ANCHO, ALTO);
    }
  }
  if (m === MARCOS.epica) {
    ctx.fillStyle = "rgba(34,228,255,0.07)";
    for (let y = 0; y < ALTO; y += 9) {
      ctx.fillRect(0, y, ANCHO, 1);
    }
  }

  // Arte a sangre: ocupa todo el interior del marco; lo demás se superpone (stats, Coste, nombre
  // y la caja de abajo), como en los TCG clásicos de arte completo.
  const ax = m.grosor;
  const ay = m.grosor;
  const aw = ANCHO - 2 * m.grosor;
  const ah = ALTO - 2 * m.grosor;
  const pie = 26; // franja inferior: tipo/facción a la izquierda, código y rareza a la derecha
  const caja = { x: ax + 10, w: aw - 20, h: 116 };
  const cajaY = ALTO - m.grosor - pie - caja.h - 4;
  const g = ctx.createLinearGradient(0, ay, 0, ay + ah);
  if (def.tipo === "vtuber" && def.slug) {
    // El fondo ASIGNADO en la ficha, igual que su carta del catálogo (capa-superficie.ts): degradado
    // de su color secundario hacia su color de tema y, si la ficha tiene imagen de fondo, encima.
    // Sin colores en la ficha: tono predominante de su arte (o, sin arte, uno estable por slug).
    const propio = def.color && /^#?[0-9a-f]{3,6}$/i.test(def.color) ? def.color : (tonoDeArte(imagenes.arte) ?? tonoDeSlug(def.slug));
    const { accent, secondary } = cardPalette(propio, def.color ? (def.colorSecundario ?? null) : null);
    g.addColorStop(0, mixHex(secondary, accent, MEZCLA_ACENTO));
    g.addColorStop(1, mixHex(secondary, FONDO_PROFUNDO, MEZCLA_ACENTO));
  } else {
    g.addColorStop(0, tema);
    g.addColorStop(0.75, m.fondo[1]);
  }
  ctx.fillStyle = g;
  ctx.fillRect(ax, ay, aw, ah);
  const imgFondo = imagenes.fondo;
  if (imgFondo && imgFondo.naturalWidth) {
    const s = Math.max(aw / imgFondo.naturalWidth, ah / imgFondo.naturalHeight);
    const w = imgFondo.naturalWidth * s;
    const h = imgFondo.naturalHeight * s;
    ctx.drawImage(imgFondo, ax + (aw - w) / 2, ay + (ah - h) / 2, w, h);
  }
  const arte = imagenes.arte;
  if (arte && arte.naturalWidth) {
    // Cubre el ancho y se ancla arriba (el personaje es 720×1008, misma proporción que la carta).
    const escalaArte = Math.max(aw / arte.naturalWidth, ah / arte.naturalHeight);
    const w = arte.naturalWidth * escalaArte;
    // El encuadre del mantenedor mueve y escala el dibujo respecto de este ajuste base (sin
    // encuadre, el mismo rectángulo de siempre). El recorte al interior del marco ya está puesto.
    const r = rectanguloConEncuadre(
      { x: ax + (aw - w) / 2, y: ay, w, h: arte.naturalHeight * escalaArte },
      { x: ax, y: ay, w: aw, h: ah },
      def.encuadre,
    );
    ctx.drawImage(arte, r.x, r.y, r.w, r.h);
  } else if (def.tipo === "vtuber") {
    ctx.fillStyle = "rgba(255,255,255,0.85)";
    ctx.font = fuente(m.fuenteTitulo, 130);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(def.nombre.charAt(0).toUpperCase(), ANCHO / 2 + 18, ay + 150);
  } else {
    const centroY = ay + 150;
    ctx.save();
    ctx.translate(ANCHO / 2, centroY);
    ctx.fillStyle = "#0e1025ad";
    ctx.beginPath();
    ctx.arc(0, 0, 99, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#ffdd9f";
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = "#ffedc2";
    for (let i = 0; i < 48; i++) {
      ctx.rotate(Math.PI / 24);
      ctx.fillRect(-1, 104, 2, i % 6 === 5 ? 17 : 5);
    }
    ctx.restore();
    iconoDeTipo(ctx, def.tipo, ANCHO / 2, centroY, "#fff2cb");
  }
  if (def.mejorada) {
    laminado(ctx, ax, ay, aw, ah);
  }
  if (modo === "mesa" && def.tipo === "vtuber") {
    capaDeMesa(ctx, def, m, vivo, ax, ay, aw, ah);
    ctx.restore(); // clip interior
    rematarMarco(ctx, def, m);
    ctx.restore();
    return;
  }
  const abajo = ctx.createLinearGradient(0, cajaY - 60, 0, ALTO);
  abajo.addColorStop(0, "rgba(0,0,0,0)");
  abajo.addColorStop(0.45, "rgba(0,0,0,0.6)");
  abajo.addColorStop(1, "rgba(0,0,0,0.85)");
  ctx.fillStyle = abajo;
  ctx.fillRect(ax, cajaY - 60, aw, ALTO - cajaY + 60);

  // Stats (solo VTuber): columna arriba a la izquierda, Salud / Ataque / Defensa.
  const yStats = ay + 34;
  const pasoStats = 62;
  if (def.tipo === "vtuber") {
    const v = vivo ?? { salud: def.salud, ataque: def.ataque, defensa: def.defensa };
    const base = vivo?.base ?? { salud: def.salud, ataque: def.ataque, defensa: def.defensa };
    STATS.forEach((st, i) => {
      dibujarStat(ctx, yStats + i * pasoStats, v[st.clave], base[st.clave], st.color, st.forma);
    });
  }

  // Coste con icono de Viewers
  const cx = ANCHO - 50;
  const cy = ay + 38;
  ctx.save();
  ctx.shadowColor = m.brillo ?? "rgba(0,0,0,0.6)";
  ctx.shadowBlur = 12;
  ctx.fillStyle = "#0b1020";
  ctx.beginPath();
  ctx.arc(cx, cy, 32, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  // Mismo violeta que el contador de Viewers del HUD: el Coste se paga con ese contador.
  ctx.strokeStyle = "#b98cff";
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(cx, cy, 32, 0, Math.PI * 2);
  ctx.stroke();
  dibujarIconoViewers(ctx, cx - 9, cy - 26, 18, "#b98cff");
  ctx.fillStyle = "#ffffff";
  ctx.font = "900 32px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(String(def.coste), cx, cy + 9);

  // Emblemas de facción bajo el Coste
  (imagenes.emblemas ?? []).forEach((img, i) => {
    const ex = cx;
    const ey = cy + 68 + i * 52;
    ctx.fillStyle = "rgba(8,10,18,0.85)";
    ctx.beginPath();
    ctx.arc(ex, ey, 21, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = m.acento;
    ctx.lineWidth = 2;
    ctx.stroke();
    if (img && img.naturalWidth) {
      const k = 32 / Math.max(img.naturalWidth, img.naturalHeight);
      ctx.drawImage(img, ex - (img.naturalWidth * k) / 2, ey - (img.naturalHeight * k) / 2, img.naturalWidth * k, img.naturalHeight * k);
    }
  });

  // La placa ocupa la base del retrato para no reducir el espacio de las habilidades.
  ctx.save();
  const placa = ctx.createLinearGradient(0, cajaY - 50, 0, cajaY);
  const metal = def.evento ? PLACA_EVENTO : PLACA_ORO;
  metal.tonos.forEach((tono, i) => placa.addColorStop(i / 4, tono));
  ctx.fillStyle = placa;
  ctx.shadowColor = "#09051f";
  ctx.shadowBlur = 8;
  rectRedondo(ctx, caja.x, cajaY - 50, caja.w, 47, 16);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = metal.filo;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = metal.tinta;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const largo = caja.w - 24;
  const px = textoAjustado(ctx, def.nombre, largo, m.fuenteTitulo, 29, 15);
  ctx.font = fuente(m.fuenteTitulo, px);
  ctx.fillText(recortarAncho(ctx, def.nombre, largo), ANCHO / 2, cajaY - 25);
  ctx.restore();

  // Caja de abajo: palabras clave en NEGRITA (solo el nombre) y debajo la habilidad.
  ctx.fillStyle = m.caja;
  rectRedondo(ctx, caja.x, cajaY, caja.w, caja.h, 10);
  ctx.fill();
  ctx.strokeStyle = m.acento;
  ctx.globalAlpha = 0.55;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.globalAlpha = 1;
  const claves = lineaDeClaves(def);
  const cuerpo = def.texto || (claves ? "" : "Sin habilidad: solo stats.");
  const anchoTexto = caja.w - 22;
  let tam = 15;
  let lineasClave: string[] = [];
  let lineas: string[] = [];
  const negrita = (px2: number) => fuente(m.fuenteTexto.replace(/^\d+/, "800"), px2);
  do {
    ctx.font = negrita(tam + 1);
    lineasClave = claves ? partirTexto(ctx, claves, anchoTexto) : [];
    ctx.font = fuente(m.fuenteTexto, tam);
    lineas = cuerpo ? partirTexto(ctx, cuerpo, anchoTexto) : [];
    tam -= 1;
  } while ((lineasClave.length + lineas.length) * (tam + 6) + (claves && cuerpo ? 4 : 0) > caja.h - 16 && tam > 9);
  tam += 1;
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  let y = cajaY + 9;
  ctx.fillStyle = m.acento;
  ctx.font = negrita(tam + 1);
  for (const l of lineasClave) {
    ctx.fillText(l, caja.x + 11, y);
    y += tam + 5;
  }
  if (lineasClave.length && lineas.length) {
    y += 4;
  }
  ctx.fillStyle = m.tinta;
  ctx.font = fuente(m.fuenteTexto, tam);
  for (const l of lineas) {
    ctx.fillText(l, caja.x + 11, y);
    y += tam + 5;
  }

  // Pie: tipo y facción a la izquierda; código y rareza a la derecha.
  const piey = ALTO - m.grosor - 9;
  ctx.textBaseline = "alphabetic";
  ctx.font = "600 12px system-ui, sans-serif";
  ctx.fillStyle = m.tintaSuave;
  ctx.textAlign = "left";
  // Todas sus facciones (también las que no tienen emblema), con las subfacciones como «Madre › Hija».
  const etiquetaFaccion = (def.nombresFaccion ?? def.emblemas?.map((e) => e.faccion))?.join(" · ");
  const tipo = `${TIPO_TEXTO[def.tipo]}${etiquetaFaccion ? ` · ${etiquetaFaccion}` : def.tipo === "vtuber" ? " · Indie" : ""}`;
  const rareza = def.evento ? `${m.nombre} · ${MARCOS[def.rareza].nombre}` : m.nombre;
  const derecha = `${def.codigo}  ✦ ${rareza.toUpperCase()}`;
  ctx.font = "700 12px system-ui, sans-serif";
  // Se recorta por ANCHO medido, no por letras: «Glovecaller › Elfs · Abyssal» cabe o no según la fuente.
  const libre = caja.w - 4 - ctx.measureText(derecha).width - 10;
  ctx.font = "600 12px system-ui, sans-serif";
  ctx.fillText(recortarAncho(ctx, tipo, libre), caja.x + 2, piey);
  ctx.textAlign = "right";
  ctx.font = "700 12px system-ui, sans-serif";
  ctx.fillStyle = m.acento;
  ctx.fillText(derecha, caja.x + caja.w - 2, piey);
  ctx.restore(); // clip interior
  rematarMarco(ctx, def, m);
  ctx.restore();
}

/** Lo que va encima del borde, ya fuera del recorte del dibujo. */
function rematarMarco(ctx: CanvasRenderingContext2D, def: DefCarta, m: Marco) {
  if (def.evento) {
    esquinasDeEvento(ctx, m);
  }
  brilloDeMarco(ctx, m);
  if (def.mejorada) {
    gemaDeMejorada(ctx);
  }
}

/** Filo rojo por dentro del marco negro y una cantonera en cada esquina, gruesas para que se vean también en la mesa. */
function esquinasDeEvento(ctx: CanvasRenderingContext2D, m: Marco) {
  ctx.save();
  const rojo = gradienteBorde(ctx, ["#ff5a5f", "#c60f22", "#ff3340", "#8c0a17", "#ff5a5f"]);
  ctx.strokeStyle = rojo;
  ctx.lineWidth = 3.5;
  rectRedondo(ctx, m.grosor, m.grosor, ANCHO - 2 * m.grosor, ALTO - 2 * m.grosor, 15);
  ctx.stroke();
  ctx.fillStyle = rojo;
  ctx.shadowColor = "rgba(0,0,0,0.7)";
  ctx.shadowBlur = 6;
  for (const [sx, sy] of [[1, 1], [-1, 1], [1, -1], [-1, -1]] as const) {
    ctx.save();
    ctx.translate(sx > 0 ? 0 : ANCHO, sy > 0 ? 0 : ALTO);
    ctx.scale(sx, sy);
    ctx.beginPath();
    ctx.moveTo(6, 74);
    ctx.lineTo(6, 24);
    ctx.quadraticCurveTo(6, 6, 24, 6);
    ctx.lineTo(74, 6);
    ctx.lineTo(56, 15);
    ctx.lineTo(28, 17);
    ctx.quadraticCurveTo(17, 17, 17, 28);
    ctx.lineTo(15, 56);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();
}

/** Laminado de las mejoradas: franjas iridiscentes en diagonal sobre el dibujo, debajo de los textos. */
function laminado(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) {
  ctx.save();
  const iris = ctx.createLinearGradient(x, y, x + w, y + h);
  const vueltas = [...IRIS.slice(0, -1), ...IRIS];
  vueltas.forEach((c, i) => iris.addColorStop(i / (vueltas.length - 1), c));
  ctx.globalCompositeOperation = "soft-light";
  ctx.globalAlpha = 0.75;
  ctx.fillStyle = iris;
  ctx.fillRect(x, y, w, h);
  // Reflejos: bandas estrechas y anchas alternas, como el papel de una carta laminada.
  ctx.globalCompositeOperation = "screen";
  ctx.transform(1, 0, -0.55, 1, 0, 0);
  ([[40, 26, 0.2], [92, 8, 0.3], [196, 54, 0.15], [270, 12, 0.3], [352, 34, 0.2], [430, 10, 0.26], [500, 40, 0.16]] as const).forEach(([bx, ancho, fuerza], i) => {
    const b = ctx.createLinearGradient(x + bx, 0, x + bx + ancho, 0);
    b.addColorStop(0, "rgba(255,255,255,0)");
    b.addColorStop(0.5, IRIS[i % IRIS.length]);
    b.addColorStop(1, "rgba(255,255,255,0)");
    ctx.globalAlpha = fuerza;
    ctx.fillStyle = b;
    ctx.fillRect(x + bx, y, ancho, h);
  });
  ctx.restore();
}

/** La marca de una mejorada: una gema tallada en el centro del borde de arriba. */
function gemaDeMejorada(ctx: CanvasRenderingContext2D) {
  const cx = ANCHO / 2;
  const cy = 17;
  const punta = (dx: number, dy: number) => [cx + dx, cy + dy] as const;
  const [izq, arriba, der, abajo] = [punta(-23, 0), punta(0, -14), punta(23, 0), punta(0, 14)];
  ctx.save();
  ctx.shadowColor = "rgba(8,4,20,0.85)";
  ctx.shadowBlur = 8;
  ctx.beginPath();
  for (const [px, py] of [izq, arriba, der, abajo]) {
    ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fillStyle = "#1a0f33";
  ctx.fill();
  ctx.shadowBlur = 0;
  ([[izq, arriba, "#ffd0ea"], [arriba, der, "#bff3ff"], [der, abajo, "#a98bff"], [abajo, izq, "#7dffcf"]] as const).forEach(([a, b, c]) => {
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(...a);
    ctx.lineTo(...b);
    ctx.closePath();
    ctx.fillStyle = c;
    ctx.fill();
  });
  ctx.beginPath();
  for (const [px, py] of [izq, arriba, der, abajo]) {
    ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();
}

/** El texto entero si cabe en `ancho`; si no, recortado con «…». */
function recortarAncho(ctx: CanvasRenderingContext2D, texto: string, ancho: number): string {
  if (ctx.measureText(texto).width <= ancho) {
    return texto;
  }
  let fin = texto.length;
  while (fin > 1 && ctx.measureText(`${texto.slice(0, fin)}…`).width > ancho) {
    fin -= 1;
  }
  return `${texto.slice(0, fin).trimEnd()}…`;
}

function brilloDeMarco(ctx: CanvasRenderingContext2D, m: Marco) {
  if (m.brillo) {
    ctx.save();
    rectRedondo(ctx, 2, 2, ANCHO - 4, ALTO - 4, 21);
    ctx.strokeStyle = m.brillo;
    ctx.lineWidth = 2;
    ctx.shadowColor = m.brillo;
    ctx.shadowBlur = 10;
    ctx.stroke();
    ctx.restore();
  }
}

/**
 * Cara de MESA de un VTuber (mad: «que todo sea legible»). En la mesa la carta se ve a 60-120 px
 * de ancho: el texto de la caja no se puede leer ahí, así que se cambia por lo que importa para
 * jugar, en GRANDE: nombre horizontal, palabras clave como fichas y los tres stats en una fila
 * (Ataque · Defensa · Salud) con cifras de ~50 px. El texto completo sigue a un toque (ampliada).
 */
function capaDeMesa(
  ctx: CanvasRenderingContext2D,
  def: DefCarta,
  m: Marco,
  vivo: Vivo | undefined,
  ax: number,
  ay: number,
  aw: number,
  ah: number,
) {
  const sombra = ctx.createLinearGradient(0, ay + ah * 0.38, 0, ay + ah);
  sombra.addColorStop(0, "rgba(0,0,0,0)");
  sombra.addColorStop(0.45, "rgba(6,4,16,0.72)");
  sombra.addColorStop(1, "rgba(6,4,16,0.96)");
  ctx.fillStyle = sombra;
  ctx.fillRect(ax, ay + ah * 0.38, aw, ah * 0.62);

  // Abajo, de lo más importante a lo menos (mad: «no se entiende cuál es la vida de la carta»):
  // la VIDA es una barra roja a lo ancho con un corazón y la cifra, imposible de confundir; encima,
  // Ataque (espada) y Defensa (escudo) como fichas con su icono sólido y la palabra.
  const v = vivo ?? { salud: def.salud, ataque: def.ataque, defensa: def.defensa };
  const base = vivo?.base ?? { salud: def.salud, ataque: def.ataque, defensa: def.defensa };
  const colorCifra = (clave: "salud" | "ataque" | "defensa") =>
    v[clave] < base[clave] ? "#ffb3c0" : v[clave] > base[clave] ? "#9dffc4" : "#ffffff";

  const barra = { x: ax + 10, y: ay + ah - 96, w: aw - 20, h: 86 };
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.7)";
  ctx.shadowBlur = 12;
  ctx.fillStyle = "#12060c";
  rectRedondo(ctx, barra.x, barra.y, barra.w, barra.h, 43);
  ctx.fill();
  ctx.restore();
  const maxVida = Math.max(base.salud, v.salud, 1);
  const lleno = Math.max(0, Math.min(1, v.salud / maxVida));
  const inicioBarra = barra.x + 84;
  const anchoBarra = barra.x + barra.w - 8 - inicioBarra;
  ctx.fillStyle = "rgba(244,63,94,0.18)";
  rectRedondo(ctx, inicioBarra, barra.y + 16, anchoBarra, barra.h - 32, 27);
  ctx.fill();
  if (lleno > 0) {
    const g = ctx.createLinearGradient(0, barra.y, 0, barra.y + barra.h);
    g.addColorStop(0, "#ff6b86");
    g.addColorStop(1, "#c81e45");
    ctx.fillStyle = g;
    rectRedondo(ctx, inicioBarra, barra.y + 16, Math.max(54, anchoBarra * lleno), barra.h - 32, 27);
    ctx.fill();
  }
  ctx.strokeStyle = "#f43f5e";
  ctx.lineWidth = 5;
  rectRedondo(ctx, barra.x, barra.y, barra.w, barra.h, 43);
  ctx.stroke();
  // Corazón grande con la cifra de Vida dentro.
  const corX = barra.x + 46;
  const corY = barra.y + barra.h / 2 + 2;
  corazon(ctx, corX, corY, 52);
  ctx.fillStyle = "#f43f5e";
  ctx.fill();
  ctx.lineWidth = 5;
  ctx.strokeStyle = "#12060c";
  ctx.stroke();
  ctx.font = "900 60px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.lineJoin = "round";
  ctx.lineWidth = 6;
  ctx.strokeStyle = "rgba(0,0,0,0.85)";
  ctx.strokeText(String(v.salud), corX, corY - 4);
  ctx.fillStyle = colorCifra("salud");
  ctx.fillText(String(v.salud), corX, corY - 4);

  // Ataque y Defensa: dos fichas sobre la barra.
  const yFichas = barra.y - 82;
  const anchoFicha = (barra.w - 12) / 2;
  const fichas = [
    { clave: "ataque", x: barra.x, color: "#f59e0b", forma: espada },
    { clave: "defensa", x: barra.x + anchoFicha + 12, color: "#38bdf8", forma: escudo },
  ] as const;
  for (const f of fichas) {
    ctx.save();
    ctx.shadowColor = "rgba(0,0,0,0.7)";
    ctx.shadowBlur = 10;
    ctx.fillStyle = "#0b0716";
    rectRedondo(ctx, f.x, yFichas, anchoFicha, 72, 36);
    ctx.fill();
    ctx.restore();
    ctx.strokeStyle = f.color;
    ctx.lineWidth = 5;
    rectRedondo(ctx, f.x, yFichas, anchoFicha, 72, 36);
    ctx.stroke();
    iconoDeStat(ctx, f.x + 40, yFichas + 36, 24, f.color, f.forma);
    ctx.font = "900 62px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.lineWidth = 6;
    ctx.strokeStyle = "rgba(0,0,0,0.85)";
    ctx.strokeText(String(v[f.clave]), f.x + anchoFicha / 2 + 24, yFichas + 39);
    ctx.fillStyle = colorCifra(f.clave);
    ctx.fillText(String(v[f.clave]), f.x + anchoFicha / 2 + 24, yFichas + 39);
  }

  // Nombre horizontal, grande, sobre los stats.
  const yNombre = yFichas - 36;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const px = textoAjustado(ctx, def.nombre, aw - 36, m.fuenteTitulo, 44, 22);
  ctx.font = fuente(m.fuenteTitulo, px);
  let nombre = def.nombre;
  while (nombre.length > 4 && ctx.measureText(nombre).width > aw - 36) {
    nombre = `${nombre.slice(0, -2)}…`;
  }
  ctx.lineJoin = "round";
  ctx.lineWidth = 7;
  ctx.strokeStyle = "rgba(0,0,0,0.9)";
  ctx.strokeText(nombre, ANCHO / 2, yNombre);
  ctx.fillStyle = "#ffffff";
  ctx.fillText(nombre, ANCHO / 2, yNombre);

  // Palabras clave como fichas (máx. 2 y «+N»), encima del nombre.
  const claves = def.palabrasClave.map((p) => etiquetaClave(def, p));
  if (claves.length) {
    const visibles = claves.slice(0, 2);
    if (claves.length > 2) {
      visibles.push(`+${claves.length - 2}`);
    }
    ctx.font = "800 26px system-ui, sans-serif";
    const anchos = visibles.map((t) => ctx.measureText(t).width + 26);
    const total = anchos.reduce((a, b) => a + b, 0) + (visibles.length - 1) * 8;
    let x = ANCHO / 2 - Math.min(total, aw - 20) / 2;
    const yChip = yNombre - 50;
    visibles.forEach((t, i) => {
      ctx.fillStyle = m.acento;
      rectRedondo(ctx, x, yChip - 19, anchos[i], 38, 19);
      ctx.fill();
      ctx.fillStyle = "#120b24";
      ctx.textAlign = "left";
      ctx.fillText(t, x + 13, yChip + 1);
      x += anchos[i] + 8;
    });
  }

  // Reposo: velo oscuro y una ficha que dice por qué no puede atacar.
  if (vivo?.reposo) {
    ctx.fillStyle = "rgba(10,6,22,0.42)";
    ctx.fillRect(ax, ay, aw, ah);
    const texto = vivo.reposo === "agotado" ? "Ya atacó" : "Llegando…";
    ctx.font = "800 28px system-ui, sans-serif";
    const w = ctx.measureText(texto).width + 34;
    ctx.fillStyle = "rgba(10,6,22,0.88)";
    rectRedondo(ctx, ANCHO / 2 - w / 2, ay + 22, w, 44, 22);
    ctx.fill();
    ctx.strokeStyle = "rgba(201,189,245,0.6)";
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = "#c9bdf5";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(texto, ANCHO / 2, ay + 45);
  }

  // Estados (Sellada, Parálisis, Prestado…): fichas rojas bajo el borde superior del arte, para que
  // se lea de un vistazo por qué ese VTuber no ataca o no es tuyo.
  if (vivo?.estados?.length) {
    // Grandes: en mesa la carta se ve pequeña y tiene que leerse desde el otro lado.
    ctx.font = "900 40px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    vivo.estados.slice(0, 3).forEach((t, i) => {
      const w = Math.min(aw - 12, ctx.measureText(t).width + 40);
      const y = ay + (vivo.reposo ? 104 : 42) + i * 64;
      ctx.fillStyle = t === "Prestado" || t === "Robado" || t === "Copia" ? "rgba(70,40,140,0.94)" : "rgba(150,20,48,0.94)";
      rectRedondo(ctx, ANCHO / 2 - w / 2, y - 27, w, 54, 27);
      ctx.fill();
      ctx.strokeStyle = "rgba(255,255,255,0.55)";
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = "#ffffff";
      ctx.fillText(t, ANCHO / 2, y + 1);
    });
  }

  // Bloqueo: quién puede ponerse delante de un ataque.
  if (vivo?.bloqueo === "no") {
    ctx.fillStyle = "rgba(10,6,22,0.55)";
    ctx.fillRect(ax, ay, aw, ah);
  }
  // Sin rótulos (mad): quien puede bloquear lleva un marco de metal remachado (mad: «como si fuera una carta
  // reforzada; así se entiende que esa carta protege al dueño»).
  if (vivo?.bloqueo === "listo" || vivo?.bloqueo === "elegible") {
    marcoReforzado(ctx, vivo.bloqueo === "elegible");
  }

  // Habilidad activable: estrella lila arriba a la derecha.
  if (def.habilidades.some((h) => h.activador === "una_vez_por_turno")) {
    const cx = ax + aw - 34;
    const cy = ay + 34;
    ctx.fillStyle = "#b9a5ff";
    ctx.beginPath();
    ctx.arc(cx, cy, 24, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#120b24";
    ctx.font = "900 30px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("✦", cx, cy + 2);
  }
}

/**
 * Marco de acero con bisel y remaches sobre el borde de la carta: luz arriba a la izquierda, sombra
 * abajo a la derecha, para que se lea como una pieza en relieve. `activo` (te atacan y puede
 * bloquear) lo dora para que se vea quién puede recibir el golpe.
 */
function marcoReforzado(ctx: CanvasRenderingContext2D, activo: boolean) {
  const g = 34;
  const x = g / 2 + 1;
  const y = g / 2 + 1;
  const w = ANCHO - g - 2;
  const h = ALTO - g - 2;
  ctx.save();
  // Sombra exterior para despegarlo del arte.
  ctx.shadowColor = "rgba(0,0,0,0.75)";
  ctx.shadowBlur = 10;
  const acero = ctx.createLinearGradient(0, 0, ANCHO, ALTO);
  if (activo) {
    acero.addColorStop(0, "#fff4cf");
    acero.addColorStop(0.25, "#d9b25a");
    acero.addColorStop(0.5, "#8c6a28");
    acero.addColorStop(0.75, "#e8c877");
    acero.addColorStop(1, "#5d4515");
  } else {
    acero.addColorStop(0, "#f4f7fb");
    acero.addColorStop(0.25, "#a9b4c4");
    acero.addColorStop(0.5, "#5b6678");
    acero.addColorStop(0.75, "#c7d0dc");
    acero.addColorStop(1, "#3a4252");
  }
  ctx.strokeStyle = acero;
  ctx.lineWidth = g;
  rectRedondo(ctx, x, y, w, h, 20);
  ctx.stroke();
  ctx.restore();
  // Bisel: filo claro por fuera arriba-izquierda, filo oscuro por dentro abajo-derecha.
  ctx.lineWidth = 4;
  ctx.strokeStyle = "rgba(255,255,255,0.85)";
  rectRedondo(ctx, x - g / 2 + 1.5, y - g / 2 + 1.5, w + g - 3, h + g - 3, 26);
  ctx.stroke();
  ctx.strokeStyle = "rgba(8,10,18,0.85)";
  rectRedondo(ctx, x + g / 2 - 1.5, y + g / 2 - 1.5, w - g + 3, h - g + 3, 14);
  ctx.stroke();
  // Remaches en esquinas y a media altura.
  const puntos = [
    [x + 4, y + 4],
    [x + w - 4, y + 4],
    [x + 4, y + h - 4],
    [x + w - 4, y + h - 4],
    [x, y + h / 2],
    [x + w, y + h / 2],
    [x + w / 2, y],
    [x + w / 2, y + h],
  ];
  for (const [px, py] of puntos) {
    const r = ctx.createRadialGradient(px - 3, py - 3, 1, px, py, 10);
    r.addColorStop(0, "#ffffff");
    r.addColorStop(0.5, activo ? "#c9a24a" : "#9aa5b5");
    r.addColorStop(1, activo ? "#4d3a10" : "#2c3340");
    ctx.fillStyle = r;
    ctx.beginPath();
    ctx.arc(px, py, 10, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** Dorso propio del TCG: monograma VTD sobre anillos de señal. `reverso`: el cosmético de la tienda que lleva puesto. */
export function dibujarDorso(ctx: CanvasRenderingContext2D, escala = 1, reverso?: string | null) {
  ctx.save();
  ctx.setTransform(escala, 0, 0, escala, 0, 0);
  ctx.clearRect(0, 0, ANCHO, ALTO);
  const pintar = reversoPorId(reverso);
  if (pintar) {
    pintar(ctx);
    ctx.restore();
    return;
  }
  rectRedondo(ctx, 0, 0, ANCHO, ALTO, 22);
  const oro = gradienteBorde(ctx, ["#ad6341", "#ffeaae", "#cb8859", "#fff1ba", "#b46043"]);
  ctx.fillStyle = oro;
  ctx.fill();
  rectRedondo(ctx, 8, 8, ANCHO - 16, ALTO - 16, 16);
  const cielo = ctx.createRadialGradient(180, 252, 0, 180, 252, 285);
  cielo.addColorStop(0, "#393056");
  cielo.addColorStop(0.6, "#151630");
  cielo.addColorStop(1, "#080b21");
  ctx.fillStyle = cielo;
  ctx.fill();
  ctx.strokeStyle = oro;
  ctx.fillStyle = oro;
  ctx.lineWidth = 2;
  rectRedondo(ctx, 18, 18, ANCHO - 36, ALTO - 36, 24);
  ctx.stroke();
  ctx.translate(ANCHO / 2, ALTO / 2);
  for (const radio of [125, 137, 144]) {
    ctx.beginPath();
    ctx.ellipse(0, 0, radio, radio * 1.42, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = "42px Georgia, serif";
  for (const lado of [-1, 1]) {
    ctx.fillText("✦", 0, lado * 207);
    ctx.fillText("✧", lado * 126, -194);
    ctx.fillText("✧", lado * 126, 194);
    ctx.save();
    ctx.scale(lado, 1);
    ctx.lineWidth = 8;
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(34, -74);
    ctx.lineTo(77, -114);
    ctx.lineTo(78, -38);
    ctx.stroke();
    rectRedondo(ctx, 77, -18, 24, 66, 10);
    ctx.fill();
    ctx.restore();
  }
  ctx.lineWidth = 12;
  ctx.beginPath();
  ctx.arc(0, 0, 89, Math.PI, Math.PI * 2);
  ctx.stroke();
  ctx.font = "bold 68px Georgia, serif";
  ctx.fillText("VTD", 0, 31, 148);
  ctx.font = "42px Georgia, serif";
  ctx.fillText("✦", 0, 105);
  ctx.restore();
}
