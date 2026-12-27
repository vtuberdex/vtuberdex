// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/** Observatorio nocturno. La capa transparente sigue las mismas zonas que las cartas. */
import * as THREE from "three";

import type { Tablero } from "./cosmeticos";
import { ZONAS_ANCHAS, type Zonas } from "./disposicion";

export const PALETA = {
  tinta: "#120b24",
  ciruela: "#24163f",
  menta: "#4ff0c8",
  coral: "#ff5c8a",
  foco: "#ffd27a",
  bruma: "#c9bdf5",
};

const ANCHO_MESA = 18;
const FONDO_MESA = 12.3;

function rectRedondo(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** El metal de la línea del medio y de las casillas con nombre. */
const ORO = ["#ac6546", "#ffdd95", "#fff2d6", "#ba6e47", "#f8dca6"];

function lienzoMesa(Z: Zonas, tablero: Tablero | null): HTMLCanvasElement {
  const w = 2304;
  const h = 1574;
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d") as CanvasRenderingContext2D;
  const aPx = (x: number) => w / 2 + (x / ANCHO_MESA) * w;
  const aPz = (z: number) => h / 2 + (z / FONDO_MESA) * h;
  const esc = w / ANCHO_MESA;

  const oro = ctx.createLinearGradient(0, h / 2 - 64, 0, h / 2 + 64);
  const metal = tablero ? [0, 1, 2, 0, 1].map((i) => tablero.metal[i]) : ORO;
  metal.forEach((tono, i) => oro.addColorStop(i / 4, tono));
  ctx.translate(w / 2, h / 2);
  ctx.fillStyle = oro;
  for (const lado of [-1, 1]) {
    ctx.save();
    ctx.scale(lado, 1);
    const largo = Z.consola.ancho * esc;
    ctx.fillRect(22, -1.5, largo - 22, 3);
    for (const x of [0.36, 0.7, 1]) {
      ctx.save();
      ctx.translate(largo * x, 0);
      ctx.rotate(Math.PI / 4);
      ctx.fillRect(-5, -5, 10, 10);
      ctx.restore();
    }
    for (const y of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(14, 0);
      ctx.bezierCurveTo(40, y * 25, 65, y * 6, 94, y * 18);
      ctx.bezierCurveTo(68, -y * 4, 43, y * 8, 14, 0);
      ctx.fill();
    }
    ctx.restore();
  }
  ctx.resetTransform();

  function casilla(x: number, z: number, color: string, nombre?: string) {
    ctx.save();
    ctx.translate(aPx(x), aPz(z));
    const ancho = Math.min(1.12, Z.pasoMesa - 0.09) * esc;
    const alto = 1.54 * esc;
    const fondo = ctx.createLinearGradient(0, -alto / 2, 0, alto / 2);
    fondo.addColorStop(0, nombre ? "#100d26ef" : "#06062296");
    fondo.addColorStop(1, nombre ? "#2d2144ed" : "#23193652");
    ctx.fillStyle = fondo;
    rectRedondo(ctx, -ancho / 2, -alto / 2, ancho, alto, 16);
    ctx.fill();
    ctx.shadowColor = color;
    ctx.shadowBlur = 10;
    ctx.strokeStyle = nombre ? (tablero?.metal[1] ?? "#e7b380") : color + "bd";
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = "#ffe3ad65";
    ctx.lineWidth = 1;
    rectRedondo(ctx, -ancho / 2 + 5, -alto / 2 + 5, ancho - 10, alto - 10, 12);
    ctx.stroke();
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = "bold 23px Georgia, serif";
    ctx.fillStyle = nombre ? "#ffdb98" : color;
    for (const y of [-1, 1]) {
      ctx.fillText("✦", 0, y * (alto / 2 - 7));
    }
    if (nombre) {
      ctx.fillStyle = "#fff2e1";
      ctx.font = "italic bold 26px Georgia, serif";
      ctx.fillText(nombre, 0, 0, ancho - 18);
    }
    ctx.restore();
  }

  for (const lado of [0, 1] as const) {
    const color = lado === 0 ? PALETA.menta : PALETA.coral;
    for (let i = -2; i <= 2; i++) {
      casilla(i * Z.pasoMesa, Z.mesa[lado], color);
    }
    casilla(Z.escenario.x, Z.escenario.z[lado], color, "Escenario");
    casilla(Z.hiatus.x, Z.hiatus.z[lado], color, "Hiatus");
  }
  return c;
}

export type Escenario = {
  grupo: THREE.Group;
  /** Llamar cada cuadro. `lado`: 1 = tu turno (luz abajo), −1 = rival. */
  animar(t: number, dt: number, lado: number, calma: boolean): void;
  destruir(): void;
};

export function crearEscenario(Z: Zonas = ZONAS_ANCHAS, tablero: Tablero | null = null): Escenario {
  const grupo = new THREE.Group();

  const tex = new THREE.CanvasTexture(lienzoMesa(Z, tablero));
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  const matMesa = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false });
  const mesa = new THREE.Mesh(new THREE.PlaneGeometry(ANCHO_MESA, FONDO_MESA), matMesa);
  mesa.rotation.x = -Math.PI / 2;
  mesa.renderOrder = -20;
  grupo.add(mesa);

  // La gema refleja el turno sin requerir luces ni alterar los materiales de las cartas.
  const gema = new THREE.Mesh(
    new THREE.OctahedronGeometry(Z.vertical ? 0.15 : 0.21),
    new THREE.MeshStandardMaterial({ flatShading: true, roughness: 0.23, metalness: 0.28 }),
  );
  const luz = new THREE.DirectionalLight(0xffefd9, 4);
  luz.position.set(-4, 4, -3);
  gema.position.y = 0.12;
  gema.scale.z = 1.25;
  grupo.add(gema, luz, new THREE.HemisphereLight(0xf2deff, 0x61469f, 1.3));

  // Público: motas de luz que suben. Un tablero de la tienda pone las suyas, que pueden tener forma y caer.
  const { colores, tamano, sube, forma } = tablero?.motas ?? { colores: [PALETA.menta, PALETA.coral, PALETA.foco, PALETA.bruma], tamano: 0.035, sube: 1, forma: undefined };
  const n = 64;
  const pos = new Float32Array(n * 3);
  const col = new Float32Array(n * 3);
  const tonos = colores.map((c) => new THREE.Color(c));
  for (let i = 0; i < n; i++) {
    pos.set([(Math.random() - 0.5) * 22, Math.random() * 6, (Math.random() - 0.5) * 14], i * 3);
    const c = tonos[i % tonos.length];
    col.set([c.r, c.g, c.b], i * 3);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
  let texMota: THREE.CanvasTexture | null = null;
  if (forma) {
    const c = document.createElement("canvas");
    c.width = c.height = 64;
    forma(c.getContext("2d") as CanvasRenderingContext2D, 64);
    texMota = new THREE.CanvasTexture(c);
  }
  const motas = new THREE.Points(
    geo,
    new THREE.PointsMaterial({
      size: tamano,
      map: texMota,
      vertexColors: true,
      transparent: true,
      opacity: forma ? 0.8 : 0.45,
      blending: forma ? THREE.NormalBlending : THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  grupo.add(motas);

  const colorMenta = new THREE.Color(PALETA.menta);
  const colorCoral = new THREE.Color(PALETA.coral);
  let lado = 1;

  return {
    grupo,
    animar(t, dt, objetivo, calma) {
      lado += (objetivo - lado) * (calma ? 1 : Math.min(1, dt * 3));
      gema.material.color.copy(colorCoral).lerp(colorMenta, (lado + 1) / 2);
      gema.material.emissive.copy(gema.material.color).multiplyScalar(0.08 + 0.06 * Math.sin(t * 2));
      gema.rotation.y = 0.12 + 0.16 * Math.sin(t * 1.4);
      if (calma) {
        return;
      }
      const p = geo.getAttribute("position") as THREE.BufferAttribute;
      for (let i = 0; i < n; i++) {
        const y = p.getY(i) + dt * sube * (0.18 + (i % 7) * 0.03);
        p.setY(i, y > 6 ? 0 : y < 0 ? 6 : y);
        p.setX(i, p.getX(i) + Math.sin(t * 0.5 + i) * dt * 0.05);
      }
      p.needsUpdate = true;
    },
    destruir() {
      tex.dispose();
      matMesa.dispose();
      mesa.geometry.dispose();
      gema.geometry.dispose();
      gema.material.dispose();
      motas.material.dispose();
      texMota?.dispose();
      geo.dispose();
    },
  };
}

/** Textura de brillo suave con forma de carta (halos de jugable/objetivo/ataque). */
export function texturaHalo(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 340;
  const ctx = c.getContext("2d") as CanvasRenderingContext2D;
  ctx.shadowColor = "#ffffff";
  ctx.shadowBlur = 28;
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = 10;
  for (let i = 0; i < 3; i++) {
    rectRedondo(ctx, 34, 34, 188, 272, 20);
    ctx.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Sombra difusa bajo cada carta (lo que la asienta en la mesa). */
export function texturaSombra(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 128;
  c.height = 160;
  const ctx = c.getContext("2d") as CanvasRenderingContext2D;
  ctx.filter = "blur(14px)";
  ctx.fillStyle = "rgba(0,0,0,1)";
  rectRedondo(ctx, 26, 26, 76, 108, 12);
  ctx.fill();
  const t = new THREE.CanvasTexture(c);
  return t;
}
