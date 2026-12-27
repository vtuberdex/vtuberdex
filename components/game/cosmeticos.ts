// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/**
 * El dibujo de los reversos y los tableros de la tienda (`shared/tcg-cosmeticos.mjs`), en un lienzo 2D y sin imágenes que
 * descargar. El mismo dibujo sirve en la mesa 3D, en la plana y en la muestra de la tienda: se compra lo que se ve. Los
 * marcos son CSS (`marco-tcg.css`).
 *
 * Un tablero va detrás de las cartas: lo llamativo queda en los bordes y el centro se mantiene oscuro y tranquilo.
 */
import { cosmeticoPorId, type Coleccion } from "@/shared/tcg-cosmeticos.mjs";

type Ctx = CanvasRenderingContext2D;
type Paradas = [number, string][];

export type Tablero = {
  /** El fondo, a cualquier medida. */
  pintar: (ctx: Ctx, w: number, h: number) => void;
  /** El marco de la mesa, de lo oscuro a lo claro. */
  metal: [string, string, string];
  /** Lo que flota sobre la mesa; `sube` en negativo cae. Sin `forma` son puntos de luz. */
  motas: { colores: string[]; tamano: number; sube: number; forma?: (ctx: Ctx, lado: number) => void };
};

const VUELTA = Math.PI * 2;

/** Los mismos números «al azar» cada vez: las estrellas y los pétalos no cambian de sitio al repintar. */
function azar(semilla: number) {
  let n = semilla;
  return () => {
    n = (n * 16807) % 2147483647;
    return n / 2147483647;
  };
}

function lineal(ctx: Ctx, x0: number, y0: number, x1: number, y1: number, paradas: Paradas) {
  const g = ctx.createLinearGradient(x0, y0, x1, y1);
  paradas.forEach(([t, c]) => g.addColorStop(t, c));
  return g;
}
function radial(ctx: Ctx, x: number, y: number, r0: number, r1: number, paradas: Paradas) {
  const g = ctx.createRadialGradient(x, y, r0, x, y, r1);
  paradas.forEach(([t, c]) => g.addColorStop(t, c));
  return g;
}

function caja(ctx: Ctx, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function disco(ctx: Ctx, x: number, y: number, r: number, relleno: string | CanvasGradient) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, VUELTA);
  ctx.fillStyle = relleno;
  ctx.fill();
}

// --- motivos: los comparten el reverso y el tablero de cada colección ---------------------------------------------------

/** Sol tapado: la corona a llamaradas, el anillo encendido y el destello del «anillo de diamante». */
function eclipse(ctx: Ctx, r: number, fuerza = 1) {
  const n = azar(11);
  ctx.save();
  ctx.globalAlpha = fuerza;
  disco(ctx, 0, 0, r * 2.6, radial(ctx, 0, 0, r * 0.9, r * 2.6, [[0, "#ff8a2bcc"], [0.25, "#e2431f77"], [0.6, "#8a163833"], [1, "#8a163800"]]));
  for (let i = 0; i < 40; i++) {
    const largo = r * (1.25 + 0.95 * n() * n() + (i % 5 === 0 ? 0.35 : 0));
    const ancho = r * (0.045 + 0.05 * n());
    ctx.save();
    ctx.rotate((i / 40) * VUELTA + (n() - 0.5) * 0.12);
    ctx.beginPath();
    ctx.moveTo(-ancho, -r * 0.96);
    ctx.quadraticCurveTo(-ancho * 0.3, -largo * 0.8, (n() - 0.5) * r * 0.16, -largo);
    ctx.quadraticCurveTo(ancho * 0.3, -largo * 0.8, ancho, -r * 0.96);
    ctx.fillStyle = lineal(ctx, 0, -r, 0, -largo, [[0, "#fff1b8"], [0.35, "#ffb340"], [1, "#ff4d1c00"]]);
    ctx.fill();
    ctx.restore();
  }
  ctx.shadowColor = "#ffb03a";
  ctx.shadowBlur = r * 0.35;
  ctx.strokeStyle = "#ffe9a8";
  ctx.lineWidth = r * 0.06;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, VUELTA);
  ctx.stroke();
  ctx.restore();
  disco(ctx, 0, 0, r, radial(ctx, -r * 0.2, -r * 0.2, 0, r * 1.1, [[0, "#1d0a16"], [0.75, "#0d0409"], [1, "#050103"]]));
  ctx.save();
  ctx.globalAlpha = fuerza;
  ctx.translate(r * 0.71, -r * 0.71);
  disco(ctx, 0, 0, r * 0.55, radial(ctx, 0, 0, 0, r * 0.55, [[0, "#ffffff"], [0.12, "#fff6d2"], [0.35, "#ffd06a77"], [1, "#ffd06a00"]]));
  ctx.fillStyle = "#fffbe8";
  for (let i = 0; i < 4; i++) {
    ctx.rotate(Math.PI / 4);
    const [largo, grueso] = i % 2 ? [r * 0.72, r * 0.022] : [r * 0.4, r * 0.016];
    ctx.beginPath();
    ctx.moveTo(-largo, 0);
    ctx.lineTo(0, -grueso);
    ctx.lineTo(largo, 0);
    ctx.lineTo(0, grueso);
    ctx.fill();
  }
  ctx.restore();
}

function luna(ctx: Ctx, r: number) {
  disco(ctx, 0, 0, r * 1.9, radial(ctx, 0, 0, r * 0.8, r * 1.9, [[0, "#c9d8ff88"], [0.4, "#8ea6f033"], [1, "#8ea6f000"]]));
  disco(ctx, 0, 0, r, radial(ctx, -r * 0.3, -r * 0.35, r * 0.1, r * 1.25, [[0, "#ffffff"], [0.55, "#dfe6fb"], [1, "#94a5dc"]]));
  ctx.save();
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, VUELTA);
  ctx.clip();
  for (const [x, y, t] of [[-0.36, -0.28, 0.3], [-0.05, -0.46, 0.17], [0.34, 0.22, 0.27], [0.12, 0.42, 0.16], [-0.42, 0.36, 0.17], [0.52, -0.34, 0.12], [-0.1, 0.02, 0.08], [0.68, 0.06, 0.09]]) {
    disco(ctx, x * r, y * r, t * r, "#8797d23d");
    // El borde iluminado de cada cráter.
    ctx.strokeStyle = "#ffffff8c";
    ctx.lineWidth = r * 0.018;
    ctx.beginPath();
    ctx.arc(x * r, y * r, t * r, 0.2, 2);
    ctx.stroke();
  }
  ctx.restore();
}

/** Olas de escamas (seigaiha), de abajo hacia arriba para que cada fila monte sobre la anterior. */
function olas(ctx: Ctx, { x, y, w, h, r, fondo, linea, grosor }: { x: number; y: number; w: number; h: number; r: number; fondo: (t: number) => string; linea: string; grosor: number }) {
  const filas = Math.ceil(h / (r * 0.5)) + 1;
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y - r, w, h + r);
  ctx.clip();
  ctx.lineWidth = grosor;
  ctx.strokeStyle = linea;
  for (let f = 0; f < filas; f++) {
    const cy = y + r * 0.5 * f;
    for (let cx = x - (f % 2 ? r : 0); cx <= x + w + r; cx += r * 2) {
      for (const [i, parte] of [1, 0.72, 0.44].entries()) {
        ctx.beginPath();
        ctx.arc(cx, cy, r * parte, Math.PI, VUELTA);
        if (i === 0) {
          ctx.fillStyle = fondo(f / filas);
          ctx.fill();
        }
        ctx.stroke();
      }
    }
  }
  ctx.restore();
}

/** Estrella de cuatro puntas. */
function destello(ctx: Ctx, x: number, y: number, r: number, color: string) {
  ctx.fillStyle = color;
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    const d = i % 2 ? r * 0.2 : r;
    ctx.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d);
  }
  ctx.fill();
}

const PETALO = (ctx: Ctx, r: number) => {
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.bezierCurveTo(-r * 0.62, -r * 0.3, -r * 0.5, -r * 0.95, -r * 0.13, -r);
  ctx.lineTo(0, -r * 0.84);
  ctx.lineTo(r * 0.13, -r);
  ctx.bezierCurveTo(r * 0.5, -r * 0.95, r * 0.62, -r * 0.3, 0, 0);
};

function petalo(ctx: Ctx, x: number, y: number, r: number, giro: number, color: string) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(giro);
  PETALO(ctx, r);
  ctx.fillStyle = color;
  ctx.fill();
  ctx.restore();
}

function flor(ctx: Ctx, x: number, y: number, r: number, giro: number, claro = "#fff0f5", hondo = "#ff8fb4") {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(giro);
  const relleno = radial(ctx, 0, 0, 0, r, [[0, hondo], [0.45, "#ffc4d8"], [1, claro]]);
  for (let i = 0; i < 5; i++) {
    PETALO(ctx, r);
    ctx.fillStyle = relleno;
    ctx.fill();
    ctx.strokeStyle = "#d9527f66";
    ctx.lineWidth = r * 0.03;
    ctx.stroke();
    ctx.rotate(VUELTA / 5);
  }
  ctx.strokeStyle = "#c2325f";
  ctx.lineWidth = r * 0.035;
  for (let i = 0; i < 10; i++) {
    ctx.rotate(VUELTA / 10);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -r * 0.34);
    ctx.stroke();
    disco(ctx, 0, -r * 0.36, r * 0.05, "#ffd77a");
  }
  ctx.restore();
}

/** Rama con flores; crece hacia +x desde el origen, con ese largo. */
function rama(ctx: Ctx, largo: number, semilla: number) {
  const n = azar(semilla);
  const flores: [number, number, number][] = [];
  const crecer = (x: number, y: number, a: number, l: number, grueso: number, nivel: number) => {
    const [px, py] = [x + Math.cos(a) * l, y + Math.sin(a) * l];
    const comba = (n() - 0.5) * l * 0.35;
    ctx.strokeStyle = nivel < 2 ? "#2b1620" : "#43222f";
    ctx.lineCap = "round";
    ctx.lineWidth = grueso;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo((x + px) / 2 - Math.sin(a) * comba, (y + py) / 2 + Math.cos(a) * comba, px, py);
    ctx.stroke();
    if (nivel >= 1) {
      for (let i = 0; i < 2; i++) {
        const t = 0.35 + n() * 0.75;
        flores.push([x + (px - x) * t + (n() - 0.5) * largo * 0.09, y + (py - y) * t + (n() - 0.5) * largo * 0.09, largo * (0.042 + n() * 0.026)]);
      }
    }
    if (nivel < 3) {
      crecer(px, py, a + (n() - 0.5) * 0.5, l * 0.78, grueso * 0.66, nivel + 1);
      crecer(px, py, a + (n() < 0.5 ? -1 : 1) * (0.55 + n() * 0.4), l * 0.62, grueso * 0.5, nivel + 1);
    }
  };
  crecer(0, 0, 0, largo * 0.36, largo * 0.045, 0);
  flores.forEach(([x, y, r]) => flor(ctx, x, y, r, n() * VUELTA));
}

/** Micrófono de estudio, centrado; `r` es la mitad de su ancho. */
function microfono(ctx: Ctx, r: number) {
  ctx.save();
  ctx.lineCap = "round";
  ctx.strokeStyle = "#dfe7f2";
  ctx.lineWidth = r * 0.17;
  ctx.beginPath();
  ctx.arc(0, r * 0.35, r * 1.42, 0.12, Math.PI - 0.12);
  ctx.moveTo(0, r * 1.8);
  ctx.lineTo(0, r * 2.5);
  ctx.moveTo(-r * 0.8, r * 2.55);
  ctx.lineTo(r * 0.8, r * 2.55);
  ctx.stroke();
  caja(ctx, -r, -r * 2, r * 2, r * 3.4, r);
  ctx.fillStyle = lineal(ctx, -r, 0, r, 0, [[0, "#8d99ab"], [0.3, "#f6f9ff"], [0.62, "#bcc7d6"], [1, "#5e6878"]]);
  ctx.fill();
  ctx.save();
  ctx.clip();
  ctx.strokeStyle = "#2a3140";
  ctx.lineWidth = r * 0.05;
  for (let i = -14; i < 14; i++) {
    ctx.beginPath();
    ctx.moveTo(-r + i * r * 0.22, -r * 2);
    ctx.lineTo(r * 1.4 + i * r * 0.22, r * 0.2);
    ctx.moveTo(r - i * r * 0.22, -r * 2);
    ctx.lineTo(-r * 1.4 - i * r * 0.22, r * 0.2);
    ctx.stroke();
  }
  ctx.fillStyle = "#e3263d";
  ctx.fillRect(-r, r * 0.02, r * 2, r * 0.42);
  ctx.fillStyle = "#1a202c";
  ctx.fillRect(-r, r * 0.44, r * 2, r);
  ctx.restore();
  ctx.restore();
}

/** Barras de sonido; `alto(i)` va de 0 a 1. Los tramos altos se ponen rojos, como en una mesa de mezclas. */
function barras(ctx: Ctx, { x, y, w, h, columnas, tramos, alto }: { x: number; y: number; w: number; h: number; columnas: number; tramos: number; alto: (i: number) => number }) {
  const [paso, piso] = [w / columnas, h / tramos];
  for (let i = 0; i < columnas; i++) {
    const encendidos = Math.round(alto(i) * tramos);
    for (let t = 0; t < tramos; t++) {
      const parte = t / tramos;
      ctx.fillStyle = t >= encendidos ? "#ffffff0d" : parte > 0.78 ? "#ff3650" : parte > 0.55 ? "#ffd04d" : "#2fe0ff";
      ctx.fillRect(x + i * paso + paso * 0.14, y - (t + 1) * piso + piso * 0.2, paso * 0.72, piso * 0.62);
    }
  }
}

const onda = (i: number) => 0.28 + 0.7 * Math.abs(Math.sin(i * 0.61) * Math.cos(i * 0.23 + 0.8));

// --- reversos: 360 × 504, con el origen en la esquina -------------------------------------------------------------------

const [ANCHO, ALTO] = [360, 504];

/** El borde de metal y, dentro, el recorte donde se pinta la escena. */
function conBorde(ctx: Ctx, metal: string[], grosor: number, escena: () => void) {
  caja(ctx, 0, 0, ANCHO, ALTO, 22);
  ctx.fillStyle = lineal(
    ctx,
    0,
    0,
    ANCHO,
    ALTO,
    metal.map((c, i) => [i / (metal.length - 1), c]),
  );
  ctx.fill();
  ctx.save();
  caja(ctx, grosor, grosor, ANCHO - grosor * 2, ALTO - grosor * 2, 22 - grosor * 0.7);
  ctx.clip();
  escena();
  ctx.restore();
}

/** El monograma del juego: lleve el reverso que lleve, la carta se reconoce. */
function monograma(ctx: Ctx, x: number, y: number, px: number, color: string) {
  ctx.fillStyle = color;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = `bold ${px}px Georgia, serif`;
  ctx.fillText("VTD", x, y);
}

export const REVERSOS: Record<Coleccion, (ctx: Ctx) => void> = {
  eclipse(ctx) {
    conBorde(ctx, ["#7c2b12", "#ffd98a", "#c8641f", "#fff0b8", "#8f3414"], 9, () => {
      ctx.fillStyle = radial(ctx, 180, 252, 40, 330, [[0, "#6b1730"], [0.5, "#2c0a1c"], [1, "#0c0309"]]);
      ctx.fillRect(0, 0, ANCHO, ALTO);
      // Las órbitas, con sus planetas: el eclipse es una alineación.
      ctx.strokeStyle = "#ffcf7a55";
      ctx.lineWidth = 1.5;
      for (const r of [168, 206, 244, 284]) {
        ctx.beginPath();
        ctx.arc(180, 252, r, 0, VUELTA);
        ctx.stroke();
        const a = r * 0.047;
        disco(ctx, 180 + Math.cos(a) * r, 252 + Math.sin(a) * r, 5, "#ffe2a0");
        disco(ctx, 180 - Math.cos(a) * r, 252 - Math.sin(a) * r, 5, "#ffe2a0");
      }
      ctx.save();
      ctx.translate(180, 252);
      eclipse(ctx, 86);
      ctx.restore();
      monograma(ctx, 180, 256, 50, "#ffcf7a");
      ctx.strokeStyle = "#ffcf7a";
      ctx.lineWidth = 2;
      caja(ctx, 18, 18, ANCHO - 36, ALTO - 36, 12);
      ctx.stroke();
    });
  },
  luna(ctx) {
    conBorde(ctx, ["#5c6a94", "#f4f7ff", "#93a3cf", "#ffffff", "#66749f"], 9, () => {
      ctx.fillStyle = lineal(ctx, 0, 0, 0, ALTO, [[0, "#070b26"], [0.6, "#1b2a66"], [1, "#0a1238"]]);
      ctx.fillRect(0, 0, ANCHO, ALTO);
      const n = azar(5);
      for (let i = 0; i < 46; i++) {
        disco(ctx, n() * ANCHO, n() * 300, 0.7 + n() * 1.3, "#e6ecffcc");
      }
      [[58, 66, 13], [300, 92, 10], [318, 238, 8], [44, 218, 9]].forEach(([x, y, r]) => destello(ctx, x, y, r, "#f4f7ff"));
      ctx.save();
      ctx.translate(180, 178);
      luna(ctx, 98);
      ctx.restore();
      olas(ctx, { x: 0, y: 338, w: ANCHO, h: 180, r: 45, fondo: (t) => `hsl(${226 - t * 6} 52% ${31 - t * 19}%)`, linea: "#c9d6ffcc", grosor: 2.4 });
      ctx.shadowColor = "#0a1238";
      ctx.shadowBlur = 14;
      monograma(ctx, 180, 442, 54, "#f4f7ff");
    });
  },
  directo(ctx) {
    conBorde(ctx, ["#20242e", "#565f70", "#171a22", "#4a5262", "#14171e"], 9, () => {
      ctx.fillStyle = radial(ctx, 180, 236, 20, 340, [[0, "#2c3346"], [0.55, "#151924"], [1, "#090b11"]]);
      ctx.fillRect(0, 0, ANCHO, ALTO);
      // La voz, en anillos que salen del micrófono.
      for (let i = 0; i < 6; i++) {
        ctx.strokeStyle = `rgba(255, 54, 80, ${0.75 - i * 0.12})`;
        ctx.lineWidth = 7 - i * 0.8;
        for (const lado of [0, Math.PI]) {
          ctx.beginPath();
          ctx.arc(180, 234, 80 + i * 17, lado - 0.62, lado + 0.62);
          ctx.stroke();
        }
      }
      ctx.save();
      ctx.translate(180, 236);
      microfono(ctx, 34);
      ctx.restore();
      ctx.shadowColor = "#ff3650";
      ctx.shadowBlur = 26;
      caja(ctx, 92, 48, 176, 58, 10);
      ctx.fillStyle = "#e3263d";
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = "#ffb8c0";
      ctx.lineWidth = 2.5;
      ctx.stroke();
      ctx.fillStyle = "#fff";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.font = "800 33px 'Trebuchet MS', system-ui, sans-serif";
      ctx.fillText("AL AIRE", 180, 79, 152);
      barras(ctx, { x: 38, y: 458, w: 284, h: 92, columnas: 21, tramos: 9, alto: onda });
      // El visor de la cámara.
      ctx.strokeStyle = "#f4f7ff";
      ctx.lineWidth = 4;
      for (const [x, y, sx, sy] of [[24, 24, 1, 1], [336, 24, -1, 1], [24, 480, 1, -1], [336, 480, -1, -1]]) {
        ctx.beginPath();
        ctx.moveTo(x + 34 * sx, y);
        ctx.lineTo(x, y);
        ctx.lineTo(x, y + 34 * sy);
        ctx.stroke();
      }
      monograma(ctx, 180, 481, 17, "#c6d0e0");
    });
  },
  cerezo(ctx) {
    conBorde(ctx, ["#a8486a", "#ffd3e0", "#d9738f", "#fff1f5", "#9a3d5e"], 9, () => {
      ctx.fillStyle = lineal(ctx, 0, 0, ANCHO, ALTO, [[0, "#0d3b42"], [1, "#07222b"]]);
      ctx.fillRect(0, 0, ANCHO, ALTO);
      // Hojas de cáñamo (asanoha) muy tenues, como el forro de un kimono.
      ctx.strokeStyle = "#7fd0c833";
      ctx.lineWidth = 1.5;
      for (let y = -20, f = 0; y < ALTO + 60; y += 54, f++) {
        for (let x = f % 2 ? -31 : 0; x < ANCHO + 62; x += 62) {
          for (let i = 0; i < 6; i++) {
            const a = (i * Math.PI) / 3 + Math.PI / 6;
            const b = a + Math.PI / 6;
            ctx.beginPath();
            ctx.moveTo(x, y);
            ctx.lineTo(x + Math.cos(b) * 20, y + Math.sin(b) * 20);
            ctx.lineTo(x + Math.cos(a) * 36, y + Math.sin(a) * 36);
            ctx.stroke();
          }
        }
      }
      disco(ctx, 180, 244, 132, lineal(ctx, 0, 110, 0, 380, [[0, "#ffe9d6"], [0.6, "#ffb9c9"], [1, "#f2849f"]]));
      ctx.strokeStyle = "#fff1f5";
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(180, 244, 132, 0, VUELTA);
      ctx.stroke();
      ctx.save();
      ctx.translate(14, 356);
      ctx.rotate(-0.62);
      rama(ctx, 330, 29);
      ctx.restore();
      const n = azar(8);
      for (let i = 0; i < 16; i++) {
        petalo(ctx, 40 + n() * 290, 330 + n() * 150, 8 + n() * 7, n() * VUELTA, n() < 0.5 ? "#ffd3e0" : "#ff9fbd");
      }
      ctx.shadowColor = "#07222b";
      ctx.shadowBlur = 12;
      monograma(ctx, 180, 446, 50, "#fff1f5");
    });
  },
};

// --- tableros -------------------------------------------------------------------------------------------------------------

/** Oscurece el centro, donde van las cartas. */
function calmar(ctx: Ctx, w: number, h: number, color: string) {
  ctx.save();
  ctx.translate(w / 2, h / 2);
  ctx.scale(w / h, 1);
  ctx.fillStyle = radial(ctx, 0, 0, 0, h * 0.62, [[0, color], [0.6, `${color}aa`], [1, `${color}00`]]);
  ctx.fillRect(-h, -h, h * 2, h * 2);
  ctx.restore();
}

const TABLEROS: Record<Coleccion, Tablero> = {
  eclipse: {
    metal: ["#8a2f12", "#ff9d3c", "#ffe9ae"],
    motas: { colores: ["#ffb340", "#ff6a2b", "#ffe9a8"], tamano: 0.05, sube: 1.5 },
    pintar(ctx, w, h) {
      ctx.fillStyle = radial(ctx, w / 2, h * 0.47, h * 0.1, Math.hypot(w, h) * 0.56, [[0, "#1a0610"], [0.45, "#4b1023"], [0.75, "#24071a"], [1, "#0a0208"]]);
      ctx.fillRect(0, 0, w, h);
      ctx.save();
      ctx.translate(w / 2, h * 0.47);
      eclipse(ctx, Math.min(w, h) * 0.42, 0.5);
      ctx.restore();
    },
  },
  luna: {
    metal: ["#4d5b8c", "#b9c7f2", "#ffffff"],
    motas: { colores: ["#ffffff", "#bcd0ff", "#8ea6f0"], tamano: 0.04, sube: 0.6 },
    pintar(ctx, w, h) {
      const agua = h * 0.62;
      ctx.fillStyle = lineal(ctx, 0, 0, 0, agua, [[0, "#050820"], [1, "#1c2d6e"]]);
      ctx.fillRect(0, 0, w, h);
      const n = azar(17);
      for (let i = 0; i < 130; i++) {
        disco(ctx, n() * w, n() * agua * 0.9, h * (0.0008 + n() * 0.0016), "#e6ecffbb");
      }
      calmar(ctx, w, h, "#060a22");
      const r = Math.min(w, h) * 0.17;
      ctx.save();
      ctx.translate(w * 0.8, h * 0.3);
      ctx.globalAlpha = 0.72;
      luna(ctx, r);
      ctx.restore();
      olas(ctx, { x: 0, y: agua, w, h: h - agua, r: h * 0.075, fondo: (t) => `hsl(${228 - t * 6} 55% ${23 - t * 17}%)`, linea: "#8fa6ea38", grosor: h * 0.0022 });
      // El reflejo, roto por las olas.
      for (let i = 0; i < 15; i++) {
        const ancho = r * (0.3 + 0.8 * n()) * (1 - i / 22);
        ctx.fillStyle = `rgba(226, 235, 255, ${0.3 - i * 0.015})`;
        ctx.beginPath();
        ctx.ellipse(w * 0.8 + (n() - 0.5) * r * 0.3, agua + (i + 0.4) * h * 0.025, ancho, h * 0.0035, 0, 0, VUELTA);
        ctx.fill();
      }
    },
  },
  directo: {
    metal: ["#3b4252", "#aab6c8", "#ffffff"],
    motas: { colores: ["#ff3650", "#2fe0ff", "#ffffff"], tamano: 0.035, sube: 0.8 },
    pintar(ctx, w, h) {
      ctx.fillStyle = lineal(ctx, 0, 0, 0, h, [[0, "#141926"], [0.55, "#0c0f18"], [1, "#06070c"]]);
      ctx.fillRect(0, 0, w, h);
      // La espuma acústica de la pared.
      const lado = h * 0.085;
      for (let y = 0; y < h * 0.62; y += lado) {
        for (let x = 0, i = 0; x < w; x += lado, i++) {
          ctx.fillStyle = (Math.round(y / lado) + i) % 2 ? "#ffffff09" : "#00000038";
          for (let k = 0; k < 3; k++) {
            if ((Math.round(y / lado) + i) % 2) {
              ctx.fillRect(x + (lado * (k + 0.2)) / 3, y, lado * 0.2, lado);
            } else {
              ctx.fillRect(x, y + (lado * (k + 0.2)) / 3, lado, lado * 0.2);
            }
          }
        }
      }
      // El suelo del plató.
      ctx.fillStyle = lineal(ctx, 0, h * 0.62, 0, h, [[0, "#1b2233"], [1, "#07090f"]]);
      ctx.fillRect(0, h * 0.62, w, h * 0.38);
      // Dos focos cruzados.
      for (const [x, color, punta] of [[w * 0.1, "47, 224, 255", w * 0.62], [w * 0.9, "255, 54, 80", w * 0.38]] as const) {
        ctx.fillStyle = lineal(ctx, x, 0, punta, h, [[0, `rgba(${color}, .5)`], [0.7, `rgba(${color}, .1)`], [1, `rgba(${color}, 0)`]]);
        ctx.beginPath();
        ctx.moveTo(x - h * 0.02, 0);
        ctx.lineTo(x + h * 0.02, 0);
        ctx.lineTo(punta + h * 0.36, h);
        ctx.lineTo(punta - h * 0.36, h);
        ctx.fill();
        disco(ctx, x, 0, h * 0.13, radial(ctx, x, 0, 0, h * 0.13, [[0, "#ffffff"], [0.2, `rgba(${color}, .9)`], [1, `rgba(${color}, 0)`]]));
      }
      calmar(ctx, w, h, "#090b12");
      // El medidor de la mezcla, por todo el borde de abajo.
      ctx.save();
      ctx.globalAlpha = 0.5;
      barras(ctx, { x: 0, y: h, w, h: h * 0.24, columnas: Math.round(w / (h * 0.03)), tramos: 10, alto: onda });
      ctx.restore();
    },
  },
  cerezo: {
    metal: ["#8f3457", "#ff9fbd", "#fff1f5"],
    motas: { colores: ["#ffd3e0", "#ff9fbd", "#ffffff"], tamano: 0.13, sube: -1.6, forma: (ctx, lado) => petalo(ctx, lado / 2, lado * 0.95, lado * 0.9, 0, "#ffffff") },
    pintar(ctx, w, h) {
      ctx.fillStyle = lineal(ctx, 0, 0, w * 0.4, h, [[0, "#12505a"], [0.5, "#0a2f3a"], [1, "#051820"]]);
      ctx.fillRect(0, 0, w, h);
      calmar(ctx, w, h, "#06202a");
      const m = Math.min(w, h);
      disco(ctx, w * 0.78, h * 0.27, m * 0.22, lineal(ctx, 0, h * 0.27 - m * 0.22, 0, h * 0.27 + m * 0.22, [[0, "#e58a9d"], [1, "#6b3347"]]));
      ctx.save();
      ctx.globalAlpha = 0.86;
      ctx.translate(-m * 0.02, h * 0.17);
      ctx.rotate(0.05);
      rama(ctx, m * 0.5, 29);
      ctx.restore();
      ctx.save();
      ctx.globalAlpha = 0.86;
      ctx.translate(w * 1.01, h * 0.93);
      ctx.rotate(Math.PI + 0.22);
      rama(ctx, m * 0.5, 7);
      ctx.restore();
      const n = azar(31);
      for (let i = 0; i < 46; i++) {
        const y = h * (0.35 + n() * 0.65);
        petalo(ctx, n() * w, y, h * (0.008 + n() * 0.009), n() * VUELTA, `rgba(255, ${180 + Math.round(n() * 50)}, 210, ${0.25 + n() * 0.45})`);
      }
    },
  },
};

const coleccionDe = (id: string | null | undefined, tipo: "reverso" | "tablero"): Coleccion | null => {
  const c = cosmeticoPorId(id);
  return c?.tipo === tipo ? c.coleccion : null;
};

/** Cómo se pinta ese reverso; `null` = el de siempre. */
export const reversoPorId = (id: string | null | undefined) => {
  const coleccion = coleccionDe(id, "reverso");
  return coleccion && REVERSOS[coleccion];
};
/** El tablero de ese id; `null` = el de siempre. */
export const tableroPorId = (id: string | null | undefined): Tablero | null => {
  const coleccion = coleccionDe(id, "tablero");
  return coleccion && TABLEROS[coleccion];
};
