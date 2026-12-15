// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/**
 * Cara y dorso de las cartas del TCG en un lienzo 2D (luego textura de three.js y vista ampliada).
 *
 * Maqueta del reglamento: Salud, Ataque y Defensa en columna arriba a la izquierda (1 dígito),
 * Coste sobre el icono de Viewers arriba a la derecha, emblemas de facción debajo, caja de
 * habilidades en el tercio inferior y banda con nombre, tipo, código y rareza.
 *
 * Marco por rareza (decidido por mad, propuestas del design system): Normal = 05 Grimorio Arcano,
 * Rara = 07 Aurora Glass, Épica = 04 Neón Stream, Legendaria = 01 Prisma Holo. Los colores salen
 * de esas propuestas; el fondo del arte se tiñe con el color de la ficha (regla 8 del repo).
 */
import type { DefCarta, Rareza } from "@/lib/tcg/tipos";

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
    nombre: "Normal",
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

const fuente = (plantilla: string, px: number) => plantilla.replace("{px}", String(px));

export type Vivo = {
  salud: number;
  ataque: number;
  defensa: number;
  /** Para colorear: rojo si bajó del impreso, verde si subió. */
  base?: { salud: number; ataque: number; defensa: number };
};

export type Imagenes = {
  arte?: HTMLImageElement | null;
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
  ctx.fillStyle = "rgba(8,10,18,0.86)";
  ctx.beginPath();
  ctx.arc(cx, y, 25, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  ctx.strokeStyle = color;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(cx, y, 25, 0, Math.PI * 2);
  ctx.stroke();
  ctx.globalAlpha = 0.35;
  ctx.fillStyle = color;
  forma(ctx, cx, y, 17);
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.fillStyle = valor < base ? "#fca5a5" : valor > base ? "#86efac" : "#ffffff";
  ctx.font = "900 30px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.lineWidth = 4;
  ctx.strokeStyle = "rgba(0,0,0,0.75)";
  ctx.strokeText(String(valor), cx, y + 1);
  ctx.fillText(String(valor), cx, y + 1);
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

const TIPO_TEXTO: Record<DefCarta["tipo"], string> = {
  vtuber: "VTuber",
  arma: "Arma",
  escenario: "Escenario",
  hechizo: "Hechizo",
};

/** Pinta la cara de una carta. `escala` multiplica la resolución (1 = 360×504). */
export function dibujarCarta(
  ctx: CanvasRenderingContext2D,
  def: DefCarta,
  imagenes: Imagenes = {},
  vivo?: Vivo,
  escala = 1,
) {
  const m = MARCOS[def.rareza];
  const tema = colorValido(def.color, m.acento);
  ctx.save();
  ctx.setTransform(escala, 0, 0, escala, 0, 0);
  ctx.clearRect(0, 0, ANCHO, ALTO);

  // Marco
  rectRedondo(ctx, 0, 0, ANCHO, ALTO, 22);
  ctx.fillStyle = gradienteBorde(ctx, m.borde);
  ctx.fill();
  ctx.save();
  rectRedondo(ctx, m.grosor, m.grosor, ANCHO - 2 * m.grosor, ALTO - 2 * m.grosor, 15);
  ctx.clip();
  const fondo = ctx.createLinearGradient(0, 0, 0, ALTO);
  fondo.addColorStop(0, m.fondo[0]);
  fondo.addColorStop(1, m.fondo[1]);
  ctx.fillStyle = fondo;
  ctx.fillRect(0, 0, ANCHO, ALTO);
  if (def.rareza === "rara") {
    for (const [x, y, c] of [[60, 80, "rgba(124,245,200,0.35)"], [300, 380, "rgba(245,154,211,0.32)"]] as const) {
      const g = ctx.createRadialGradient(x, y, 0, x, y, 260);
      g.addColorStop(0, c);
      g.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, ANCHO, ALTO);
    }
  }
  if (def.rareza === "epica") {
    ctx.fillStyle = "rgba(34,228,255,0.07)";
    for (let y = 0; y < ALTO; y += 9) {
      ctx.fillRect(0, y, ANCHO, 1);
    }
  }

  // Arte
  const ax = m.grosor + 8;
  const ay = m.grosor + 8;
  const aw = ANCHO - 2 * ax;
  const ah = 272;
  ctx.save();
  rectRedondo(ctx, ax, ay, aw, ah, 12);
  ctx.clip();
  const g = ctx.createLinearGradient(0, ay, 0, ay + ah);
  g.addColorStop(0, tema);
  g.addColorStop(1, m.fondo[1]);
  ctx.fillStyle = g;
  ctx.fillRect(ax, ay, aw, ah);
  const arte = imagenes.arte;
  if (arte && arte.naturalWidth) {
    const escalaArte = Math.max(aw / arte.naturalWidth, ah / arte.naturalHeight);
    const w = arte.naturalWidth * escalaArte;
    const h = arte.naturalHeight * escalaArte;
    ctx.drawImage(arte, ax + (aw - w) / 2, ay, w, h);
  } else if (def.tipo === "vtuber") {
    ctx.fillStyle = "rgba(255,255,255,0.85)";
    ctx.font = fuente(m.fuenteTitulo, 120);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(def.nombre.charAt(0).toUpperCase(), ax + aw / 2, ay + ah / 2);
  } else {
    iconoDeTipo(ctx, def.tipo, ax + aw / 2, ay + ah / 2, m.tinta);
  }
  // viñeta inferior para que el nombre se lea sobre cualquier arte
  const vin = ctx.createLinearGradient(0, ay + ah - 70, 0, ay + ah);
  vin.addColorStop(0, "rgba(0,0,0,0)");
  vin.addColorStop(1, "rgba(0,0,0,0.75)");
  ctx.fillStyle = vin;
  ctx.fillRect(ax, ay + ah - 70, aw, 70);
  ctx.restore();
  ctx.strokeStyle = m.acento;
  ctx.globalAlpha = 0.7;
  ctx.lineWidth = 2;
  rectRedondo(ctx, ax, ay, aw, ah, 12);
  ctx.stroke();
  ctx.globalAlpha = 1;

  // Stats (solo VTuber)
  if (def.tipo === "vtuber") {
    const v = vivo ?? { salud: def.salud, ataque: def.ataque, defensa: def.defensa };
    const base = vivo?.base ?? { salud: def.salud, ataque: def.ataque, defensa: def.defensa };
    STATS.forEach((s, i) => {
      dibujarStat(ctx, ay + 34 + i * 60, v[s.clave], base[s.clave], s.color, s.forma);
    });
  }

  // Coste con icono de Viewers
  const cx = ANCHO - 48;
  const cy = ay + 34;
  ctx.save();
  ctx.shadowColor = m.brillo ?? "rgba(0,0,0,0.6)";
  ctx.shadowBlur = 12;
  ctx.fillStyle = "#0b1020";
  ctx.beginPath();
  ctx.arc(cx, cy, 28, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  ctx.strokeStyle = "#5eead4";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(cx, cy, 28, 0, Math.PI * 2);
  ctx.stroke();
  dibujarIconoViewers(ctx, cx - 9, cy - 22, 18, "#5eead4");
  ctx.fillStyle = "#ffffff";
  ctx.font = "900 26px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(String(def.coste), cx, cy + 9);

  // Emblemas de facción bajo el Coste
  (imagenes.emblemas ?? []).forEach((img, i) => {
    const ex = cx;
    const ey = cy + 62 + i * 52;
    ctx.fillStyle = "rgba(8,10,18,0.85)";
    ctx.beginPath();
    ctx.arc(ex, ey, 21, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = m.acento;
    ctx.lineWidth = 2;
    ctx.stroke();
    if (img && img.naturalWidth) {
      const s = 32 / Math.max(img.naturalWidth, img.naturalHeight);
      ctx.drawImage(img, ex - (img.naturalWidth * s) / 2, ey - (img.naturalHeight * s) / 2, img.naturalWidth * s, img.naturalHeight * s);
    }
  });

  // Nombre sobre el borde inferior del arte
  ctx.fillStyle = m.tinta;
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  const px = textoAjustado(ctx, def.nombre, aw - 20, m.fuenteTitulo, 26, 14);
  ctx.shadowColor = "rgba(0,0,0,0.9)";
  ctx.shadowBlur = 6;
  ctx.fillText(def.nombre, ax + 12, ay + ah - 14 + (26 - px) / 3);
  ctx.shadowBlur = 0;

  // Línea de tipo
  const ty = ay + ah + 24;
  ctx.font = fuente(m.fuenteTexto, 14);
  ctx.fillStyle = m.tintaSuave;
  const etiquetaFaccion = def.emblemas?.map((e) => e.faccion).join(" · ");
  ctx.fillText(
    `${TIPO_TEXTO[def.tipo]}${etiquetaFaccion ? ` · ${etiquetaFaccion}` : def.tipo === "vtuber" ? " · Indie" : ""}`.slice(0, 48),
    ax + 4,
    ty,
  );

  // Caja de habilidades
  const by = ty + 10;
  const bh = ALTO - m.grosor - 38 - by;
  ctx.fillStyle = m.caja;
  rectRedondo(ctx, ax, by, aw, bh, 10);
  ctx.fill();
  ctx.strokeStyle = m.acento;
  ctx.globalAlpha = 0.45;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.globalAlpha = 1;
  let tam = 15;
  let lineas: string[] = [];
  do {
    ctx.font = fuente(m.fuenteTexto, tam);
    lineas = partirTexto(ctx, def.texto || "Sin habilidad: solo stats.", aw - 22);
    tam -= 1;
  } while (lineas.length * (tam + 5) > bh - 14 && tam > 9);
  ctx.fillStyle = m.tinta;
  ctx.textBaseline = "top";
  lineas.forEach((l, i) => ctx.fillText(l, ax + 11, by + 9 + i * (tam + 5)));

  // Banda inferior: código y rareza
  ctx.textBaseline = "alphabetic";
  ctx.font = "700 13px system-ui, sans-serif";
  ctx.fillStyle = m.tintaSuave;
  ctx.textAlign = "left";
  ctx.fillText(def.codigo, ax + 2, ALTO - m.grosor - 14);
  ctx.textAlign = "right";
  ctx.fillStyle = m.acento;
  ctx.fillText(`✦ ${m.nombre.toUpperCase()}`, ANCHO - ax - 2, ALTO - m.grosor - 14);
  ctx.restore(); // clip interior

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
  ctx.restore();
}

/** Dorso propio del TCG: monograma VTD sobre anillos de señal. */
export function dibujarDorso(ctx: CanvasRenderingContext2D, escala = 1) {
  ctx.save();
  ctx.setTransform(escala, 0, 0, escala, 0, 0);
  ctx.clearRect(0, 0, ANCHO, ALTO);
  rectRedondo(ctx, 0, 0, ANCHO, ALTO, 22);
  ctx.fillStyle = gradienteBorde(ctx, ["#5eead4", "#a78bfa", "#f0abfc"]);
  ctx.fill();
  rectRedondo(ctx, 9, 9, ANCHO - 18, ALTO - 18, 15);
  const g = ctx.createRadialGradient(ANCHO / 2, ALTO / 2, 10, ANCHO / 2, ALTO / 2, 320);
  g.addColorStop(0, "#1e2a4a");
  g.addColorStop(1, "#07080f");
  ctx.fillStyle = g;
  ctx.fill();
  ctx.save();
  ctx.clip();
  ctx.strokeStyle = "rgba(94,234,212,0.18)";
  ctx.lineWidth = 2;
  for (let r = 40; r < 340; r += 26) {
    ctx.beginPath();
    ctx.arc(ANCHO / 2, ALTO / 2, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
  ctx.fillStyle = "#eef1f8";
  ctx.font = "900 78px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.shadowColor = "rgba(167,139,250,0.9)";
  ctx.shadowBlur = 18;
  ctx.fillText("VTD", ANCHO / 2, ALTO / 2 - 6);
  ctx.shadowBlur = 0;
  ctx.font = "700 16px system-ui, sans-serif";
  ctx.fillStyle = "#5eead4";
  ctx.fillText("TRADING CARD GAME", ANCHO / 2, ALTO / 2 + 50);
  ctx.restore();
}
