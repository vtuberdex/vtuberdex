// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/**
 * El cartel que se comparte al sacar una Legendaria o ganar un duelo: 1080×1350 (4:5), lo más alto que las redes
 * enseñan sin recortar. Se dibuja en el navegador con el mismo dibujo de las cartas (`lienzoDeCarta`), así que el
 * servidor no gasta nada y la imagen no se publica en ningún sitio: solo la tiene quien la comparte.
 */
import type { DefCarta, Estado } from "@/lib/tcg/tipos";
import { defParaDibujar } from "@/lib/tcg/vista";

import { lienzoDeCarta } from "./exportar-carta";

export type Cartel = {
  titulo: string;
  /** Quién lo consiguió; un invitado no tiene nombre. */
  jugador?: string | null;
  detalle: string;
  /** De una a tres: la primera va delante. */
  cartas: DefCarta[];
  colores: [string, string, string];
};

export const ANCHO_CARTEL = 1080;
export const ALTO_CARTEL = 1350;
const CENTRO = { x: ANCHO_CARTEL / 2, y: 700 };

/** Las tres VTubers con las que terminó quien ganó, la más fuerte primero; si su mesa quedó vacía, las del Hiatus. */
export function protagonistas(e: Estado): DefCarta[] {
  const { mesa, hiatus } = e.jugadores[0];
  const fuerza = (d: DefCarta) => d.ataque + d.salud + d.defensa;
  const enMesa = [...mesa].sort((a, b) => b.ataque + b.salud + b.defensa - (a.ataque + a.salud + a.defensa)).map((v) => defParaDibujar(e, v.def, v.dueno ?? 0));
  const caidas = hiatus.map((c) => defParaDibujar(e, c.def, c.dueno)).sort((a, b) => fuerza(b) - fuerza(a));
  // Un token no es una carta que nadie tenga: no sale en el cartel.
  const vtubers = [...enMesa, ...caidas].filter((d) => d.tipo === "vtuber" && d.slug);
  return [...new Map(vtubers.map((d) => [d.codigo, d])).values()].slice(0, 3);
}

/**
 * La letra del sitio, ya cargada. Solo la primera familia de la variable: la segunda es el respaldo de `next/font`
 * sobre Arial, y donde no hay Arial (Android) `fonts.load` da error por ella. Sin letra, el cartel sale igual.
 */
async function letra(variable: string, peso: number, respaldo: string): Promise<string> {
  const f = getComputedStyle(document.documentElement).getPropertyValue(variable).split(",")[0].trim();
  if (!f) {
    return `${peso} {px}px ${respaldo}`;
  }
  await document.fonts?.load(`${peso} 40px ${f}`).catch(() => null);
  return `${peso} {px}px ${f}, ${respaldo}`;
}

/** Azar que se repite igual: el mismo cartel sale siempre igual. */
const serie = (i: number) => {
  const s = Math.sin(i * 127.1 + 11.7) * 43758.5453;
  return s - Math.floor(s);
};

function fondo(ctx: CanvasRenderingContext2D, [principal, segundo, tercero]: Cartel["colores"]) {
  const base = ctx.createRadialGradient(CENTRO.x, CENTRO.y - 60, 60, CENTRO.x, CENTRO.y, 1050);
  base.addColorStop(0, "#6b3fb8");
  base.addColorStop(0.42, "#351a66");
  base.addColorStop(1, "#0a0412");
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, ANCHO_CARTEL, ALTO_CARTEL);

  // Rayos que salen de detrás de la carta, de anchos desparejos para que no parezcan una rueda.
  ctx.save();
  ctx.translate(CENTRO.x, CENTRO.y);
  let angulo = -0.2;
  for (let i = 0; angulo < Math.PI * 2 - 0.2; i++) {
    const ancho = 0.07 + serie(i) * 0.11;
    const luz = ctx.createRadialGradient(0, 0, 180, 0, 0, 1000);
    const color = i % 5 === 2 ? segundo : principal;
    luz.addColorStop(0, `${color}cc`);
    luz.addColorStop(0.55, `${color}44`);
    luz.addColorStop(1, `${color}00`);
    ctx.fillStyle = luz;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(angulo) * 1100, Math.sin(angulo) * 1100);
    ctx.lineTo(Math.cos(angulo + ancho) * 1100, Math.sin(angulo + ancho) * 1100);
    ctx.fill();
    angulo += ancho * 2.1;
  }
  ctx.restore();

  // El ecualizador del menú, al pie.
  const barras = 40;
  const paso = ANCHO_CARTEL / barras;
  for (let i = 0; i < barras; i++) {
    const alto = 40 + serie(i + 40) * 230;
    const luz = ctx.createLinearGradient(0, ALTO_CARTEL - alto, 0, ALTO_CARTEL);
    const color = i < barras / 2 ? tercero : segundo;
    luz.addColorStop(0, `${color}00`);
    luz.addColorStop(1, `${color}88`);
    ctx.fillStyle = luz;
    ctx.fillRect(i * paso + 2, ALTO_CARTEL - alto, paso - 4, alto);
  }
}

function confeti(ctx: CanvasRenderingContext2D, colores: string[]) {
  for (let i = 0; i < 90; i++) {
    const a = serie(i) * Math.PI * 2;
    const lejos = 330 + serie(i + 100) * 520;
    ctx.save();
    ctx.translate(CENTRO.x + Math.cos(a) * lejos * 0.92, CENTRO.y + Math.sin(a) * lejos);
    ctx.rotate(serie(i + 200) * Math.PI);
    ctx.globalAlpha = 0.55 + serie(i + 300) * 0.45;
    ctx.fillStyle = colores[i % colores.length];
    const t = 7 + serie(i + 400) * 17;
    if (i % 4) {
      ctx.fillRect(-t / 2, -t / 5, t, t / 2.5);
    } else {
      // La estrella de cuatro puntas de la pantalla final.
      ctx.beginPath();
      ctx.moveTo(0, -t);
      ctx.quadraticCurveTo(t * 0.12, -t * 0.12, t * 0.75, 0);
      ctx.quadraticCurveTo(t * 0.12, t * 0.12, 0, t);
      ctx.quadraticCurveTo(-t * 0.12, t * 0.12, -t * 0.75, 0);
      ctx.quadraticCurveTo(-t * 0.12, -t * 0.12, 0, -t);
      ctx.fill();
    }
    ctx.restore();
  }
}

/** Escribe centrado y encoge la letra hasta que quepa: hay nombres de VTuber muy largos. */
function rotulo(ctx: CanvasRenderingContext2D, texto: string, y: number, px: number, fuente: string, ancho: number, pintar: (t: string) => void) {
  let tam = px;
  do {
    ctx.font = fuente.replace("{px}", String(tam));
    tam -= 4;
  } while (ctx.measureText(texto).width > ancho && tam > 24);
  ctx.save();
  ctx.translate(ANCHO_CARTEL / 2, y);
  pintar(texto);
  ctx.restore();
}

/** Una carta con su sombra, inclinada y de pie sobre `CENTRO`. */
function ponerCarta(ctx: CanvasRenderingContext2D, carta: HTMLCanvasElement, op: { x: number; y: number; giro: number; ancho: number; halo: string }) {
  const alto = (op.ancho * carta.height) / carta.width;
  ctx.save();
  ctx.translate(CENTRO.x + op.x, CENTRO.y + op.y);
  ctx.rotate(op.giro);
  ctx.shadowColor = op.halo;
  ctx.shadowBlur = 90;
  ctx.drawImage(carta, -op.ancho / 2, -alto / 2, op.ancho, alto);
  ctx.shadowColor = "#000000b0";
  ctx.shadowBlur = 50;
  ctx.shadowOffsetY = 34;
  ctx.drawImage(carta, -op.ancho / 2, -alto / 2, op.ancho, alto);
  ctx.restore();
}

export async function dibujarCartel({ titulo, jugador, detalle, cartas, colores }: Cartel): Promise<HTMLCanvasElement> {
  const [letrero, texto, [frente, ...detras]] = await Promise.all([
    letra("--font-knewave", 400, "cursive"),
    letra("--font-asul", 700, "Georgia, serif"),
    Promise.all(cartas.slice(0, 3).map((c, i) => lienzoDeCarta(c, i ? 1.4 : 2))),
  ]);

  const lienzo = document.createElement("canvas");
  lienzo.width = ANCHO_CARTEL;
  lienzo.height = ALTO_CARTEL;
  const ctx = lienzo.getContext("2d");
  if (!ctx) {
    throw new Error("Este navegador no deja dibujar la imagen.");
  }
  ctx.imageSmoothingQuality = "high";
  fondo(ctx, colores);
  confeti(ctx, [...colores, "#f3efff"]);
  detras.forEach((c, i) => {
    const lado = i ? 1 : -1;
    ponerCarta(ctx, c, { x: lado * 268, y: 34, giro: lado * 0.2, ancho: 400, halo: colores[1] });
  });
  if (frente) {
    ponerCarta(ctx, frente, { x: 0, y: 0, giro: detras.length ? 0 : -0.035, ancho: 540, halo: colores[0] });
  }

  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  ctx.lineJoin = "round";
  // Knewave junta tanto «¡» con la V que se lee una N.
  ctx.fontKerning = "none";
  // Sombra dura desplazada, borde oscuro y oro encima: el mismo relieve de la pantalla final.
  rotulo(ctx, titulo.replace("¡", "¡\u2009"), 236, 208, letrero, 960, (t) => {
    ctx.rotate(-0.045);
    ctx.fillStyle = "#0a0412";
    ctx.strokeStyle = "#0a0412";
    ctx.lineWidth = 34;
    ctx.strokeText(t, 0, 0);
    ctx.fillText(t, 8, 14);
    const oro = ctx.createLinearGradient(0, -150, 0, 30);
    oro.addColorStop(0, "#ffffff");
    oro.addColorStop(0.45, colores[0]);
    oro.addColorStop(0.55, "#fff6cb");
    oro.addColorStop(1, colores[0]);
    ctx.fillStyle = oro;
    ctx.fillText(t, 0, 0);
  });
  ctx.fontKerning = "auto";
  if (jugador) {
    rotulo(ctx, jugador, 1190, 88, letrero, 940, (t) => {
      ctx.strokeStyle = "#0a0412";
      ctx.lineWidth = 20;
      ctx.strokeText(t, 0, 0);
      ctx.fillStyle = "#f3efff";
      ctx.fillText(t, 0, 0);
    });
  }
  rotulo(ctx, detalle, jugador ? 1246 : 1196, 40, texto, 940, (t) => {
    ctx.strokeStyle = "#0a0412d0";
    ctx.lineWidth = 12;
    ctx.strokeText(t, 0, 0);
    ctx.fillStyle = "#ffe2a6";
    ctx.fillText(t, 0, 0);
  });
  rotulo(ctx, "vtuberdex.com/game", 1316, 38, letrero, 600, (t) => {
    ctx.strokeStyle = "#0a0412d0";
    ctx.lineWidth = 12;
    ctx.strokeText(t, 0, 0);
    ctx.fillStyle = colores[2];
    ctx.fillText(t, 0, 0);
  });
  return lienzo;
}
