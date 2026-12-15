// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/**
 * Plató del TCG: la mesa es un ESCENARIO DE DIRECTO de noche, no un tapete genérico.
 *
 *  - Suelo de laca ciruela con grano, dos «consolas» (tu lado con luz menta, el rival con coral) y
 *    las casillas grabadas. Un shader encima añade lo que se mueve: el pool de luz que sigue al
 *    jugador activo, el pulso de la línea central («on air») y el viñeteado.
 *  - Al fondo, una pantalla LED con un ecualizador: es lo único que se mueve solo todo el rato y
 *    es la firma del plató (los directos viven de su audio).
 *  - Motas de luz que suben despacio (el «público»), muy tenues.
 *
 * Paleta (nombres que se repiten en el HUD): tinta #120b24, ciruela #24163f, menta #4ff0c8,
 * coral #ff5c8a, foco #ffd27a, bruma #c9bdf5. Todo es MeshBasic/Shader sin luces reales: la
 * «luz» está pintada, así el coste es fijo en móvil.
 */
import * as THREE from "three";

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

function lienzoMesa(Z: Zonas): HTMLCanvasElement {
  const w = 2304;
  const h = 1574;
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d") as CanvasRenderingContext2D;
  const aPx = (x: number) => w / 2 + (x / ANCHO_MESA) * w;
  const aPz = (z: number) => h / 2 + (z / FONDO_MESA) * h;
  const esc = w / ANCHO_MESA;

  // Laca: degradado ciruela → tinta.
  const g = ctx.createRadialGradient(w / 2, h / 2, 40, w / 2, h / 2, w * 0.62);
  g.addColorStop(0, "#2b1a4c");
  g.addColorStop(0.55, PALETA.ciruela);
  g.addColorStop(1, PALETA.tinta);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);

  // Grano fino (la laca no es plástico liso).
  const grano = ctx.getImageData(0, 0, w, h);
  for (let i = 0; i < grano.data.length; i += 4) {
    const n = (Math.random() - 0.5) * 10;
    grano.data[i] += n;
    grano.data[i + 1] += n;
    grano.data[i + 2] += n;
  }
  ctx.putImageData(grano, 0, 0);

  // Las dos consolas: menta abajo (tú), coral arriba (rival). Borde iluminado, interior hundido.
  for (const [z0, z1, color] of [
    [Z.mesa[0] - Z.consola.alto, Z.mesa[0] + Z.consola.alto, PALETA.menta],
    [Z.mesa[1] - Z.consola.alto, Z.mesa[1] + Z.consola.alto, PALETA.coral],
  ] as const) {
    const x = aPx(-Z.consola.ancho);
    const y = aPz(z0);
    const ancho = aPx(Z.consola.ancho) - x;
    const alto = aPz(z1) - y;
    ctx.save();
    ctx.shadowColor = color;
    ctx.shadowBlur = 60;
    ctx.strokeStyle = color;
    ctx.globalAlpha = 0.55;
    ctx.lineWidth = 3;
    rectRedondo(ctx, x, y, ancho, alto, 38);
    ctx.stroke();
    ctx.restore();
    const interior = ctx.createLinearGradient(0, y, 0, y + alto);
    interior.addColorStop(0, "rgba(8,4,20,0.55)");
    interior.addColorStop(1, "rgba(8,4,20,0.25)");
    ctx.fillStyle = interior;
    rectRedondo(ctx, x, y, ancho, alto, 38);
    ctx.fill();

    // Casillas grabadas.
    const zc = (z0 + z1) / 2;
    for (let i = 0; i < 5; i++) {
      const cx = (i - 2) * Z.pasoMesa;
      const sx = aPx(cx - 0.56);
      const sy = aPz(zc - 0.77);
      const sw = 1.12 * esc;
      const sh = 1.54 * esc;
      ctx.save();
      ctx.fillStyle = "rgba(0,0,0,0.28)";
      rectRedondo(ctx, sx, sy, sw, sh, 14);
      ctx.fill();
      ctx.strokeStyle = color;
      ctx.globalAlpha = 0.22;
      ctx.lineWidth = 2;
      rectRedondo(ctx, sx, sy, sw, sh, 14);
      ctx.stroke();
      ctx.globalAlpha = 0.35;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(sx + sw / 2, sy + sh + 16, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  // Escenario y Hiatus: marcos discretos con su nombre.
  ctx.textAlign = "center";
  ctx.font = "600 30px 'Saira Condensed', 'Arial Narrow', system-ui, sans-serif";
  for (const [x, z, t, color] of [
    [Z.escenario.x, Z.escenario.z[0], "Escenario", PALETA.menta],
    [Z.escenario.x, Z.escenario.z[1], "Escenario", PALETA.coral],
    [Z.hiatus.x, Z.hiatus.z[0], "Hiatus", PALETA.menta],
    [Z.hiatus.x, Z.hiatus.z[1], "Hiatus", PALETA.coral],
  ] as const) {
    const sx = aPx(x - 0.56);
    const sy = aPz(z - 0.77);
    ctx.save();
    ctx.strokeStyle = color;
    ctx.globalAlpha = 0.18;
    ctx.setLineDash([10, 10]);
    ctx.lineWidth = 2;
    rectRedondo(ctx, sx, sy, 1.12 * esc, 1.54 * esc, 14);
    ctx.stroke();
    ctx.restore();
    ctx.fillStyle = "rgba(201,189,245,0.38)";
    ctx.fillText(t, aPx(x), aPz(z) + 10);
  }
  return c;
}

const VERTEX_MESA = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

/** Pool de luz del jugador activo, pulso de la línea central y viñeta. */
const FRAGMENT_MESA = /* glsl */ `
uniform sampler2D map;
uniform float uTiempo;
uniform float uLado;
uniform vec3 uColorLado;
varying vec2 vUv;
void main() {
  vec3 base = texture2D(map, vUv).rgb;
  vec2 p = vUv - 0.5;
  float pool = exp(-pow(length((p - vec2(0.0, uLado * 0.2)) * vec2(1.0, 1.6)), 2.0) * 7.0);
  vec3 color = base + uColorLado * pool * 0.12;
  float linea = exp(-pow(p.y * 260.0, 2.0));
  float pulso = 0.35 + 0.65 * pow(0.5 + 0.5 * sin(p.x * 9.0 - uTiempo * 2.4), 6.0);
  color += mix(vec3(0.31, 0.94, 0.78), vec3(1.0, 0.36, 0.54), 0.5 + 0.5 * sin(p.x * 3.0 + uTiempo * 0.6)) * linea * pulso * 0.9;
  float vineta = smoothstep(0.85, 0.25, length(p * vec2(0.9, 1.25)));
  gl_FragColor = vec4(color * (0.35 + 0.65 * vineta), 1.0);
  #include <colorspace_fragment>
}
`;

/** Pantalla LED del fondo: matriz de puntos con un ecualizador que respira. */
const FRAGMENT_LED = /* glsl */ `
uniform float uTiempo;
varying vec2 vUv;
float hash(float n) { return fract(sin(n) * 43758.5453); }
void main() {
  vec2 rej = vec2(120.0, 40.0);
  vec2 celda = floor(vUv * rej);
  vec2 dentro = fract(vUv * rej) - 0.5;
  float punto = smoothstep(0.42, 0.18, length(dentro));
  float columna = celda.x;
  float alto = 0.18 + 0.5 * pow(0.5 + 0.5 * sin(uTiempo * (1.3 + hash(columna) * 1.7) + hash(columna * 3.1) * 6.28), 2.0)
    * (0.55 + 0.45 * sin(columna * 0.08 + uTiempo * 0.4));
  float barra = step(vUv.y, alto) * step(0.04, vUv.y);
  vec3 menta = vec3(0.31, 0.94, 0.78);
  vec3 coral = vec3(1.0, 0.36, 0.54);
  vec3 tono = mix(menta, coral, smoothstep(0.1, 0.9, vUv.x + 0.15 * sin(uTiempo * 0.3)));
  vec3 color = vec3(0.07, 0.04, 0.14) * punto + tono * barra * punto * (0.45 + 0.55 * vUv.y / max(alto, 0.01));
  color *= smoothstep(1.0, 0.55, vUv.y) * 0.75;
  gl_FragColor = vec4(color, 1.0);
  #include <colorspace_fragment>
}
`;

export type Escenario = {
  grupo: THREE.Group;
  /** Llamar cada cuadro. `lado`: 1 = tu turno (luz abajo), −1 = rival. */
  animar(t: number, dt: number, lado: number): void;
  destruir(): void;
};

export function crearEscenario(Z: Zonas = ZONAS_ANCHAS): Escenario {
  const grupo = new THREE.Group();

  const tex = new THREE.CanvasTexture(lienzoMesa(Z));
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  const matMesa = new THREE.ShaderMaterial({
    vertexShader: VERTEX_MESA,
    fragmentShader: FRAGMENT_MESA,
    uniforms: {
      map: { value: tex },
      uTiempo: { value: 0 },
      uLado: { value: 1 },
      uColorLado: { value: new THREE.Color(PALETA.menta) },
    },
  });
  const mesa = new THREE.Mesh(new THREE.PlaneGeometry(ANCHO_MESA, FONDO_MESA), matMesa);
  mesa.rotation.x = -Math.PI / 2;
  grupo.add(mesa);

  // Suelo más allá de la mesa (para que el borde no corte contra el vacío).
  const suelo = new THREE.Mesh(
    new THREE.PlaneGeometry(80, 60),
    new THREE.MeshBasicMaterial({ color: PALETA.tinta }),
  );
  suelo.rotation.x = -Math.PI / 2;
  suelo.position.y = -0.02;
  grupo.add(suelo);

  const matLed = new THREE.ShaderMaterial({
    vertexShader: VERTEX_MESA,
    fragmentShader: FRAGMENT_LED,
    uniforms: { uTiempo: { value: 0 } },
  });
  const led = new THREE.Mesh(new THREE.PlaneGeometry(30, 9), matLed);
  led.position.set(0, 4.2, -6.9);
  grupo.add(led);

  // Público: motas de luz que suben.
  const n = 140;
  const pos = new Float32Array(n * 3);
  const col = new Float32Array(n * 3);
  const tonos = [PALETA.menta, PALETA.coral, PALETA.foco, PALETA.bruma].map((c) => new THREE.Color(c));
  for (let i = 0; i < n; i++) {
    pos.set([(Math.random() - 0.5) * 22, Math.random() * 6, (Math.random() - 0.5) * 14], i * 3);
    const c = tonos[i % tonos.length];
    col.set([c.r, c.g, c.b], i * 3);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
  const motas = new THREE.Points(
    geo,
    new THREE.PointsMaterial({
      size: 0.07,
      vertexColors: true,
      transparent: true,
      opacity: 0.45,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  grupo.add(motas);

  const colorMenta = new THREE.Color(PALETA.menta);
  const colorCoral = new THREE.Color(PALETA.coral);
  let lado = 1;

  return {
    grupo,
    animar(t, dt, objetivo) {
      matMesa.uniforms.uTiempo.value = t;
      matLed.uniforms.uTiempo.value = t;
      lado += (objetivo - lado) * Math.min(1, dt * 3);
      matMesa.uniforms.uLado.value = lado;
      (matMesa.uniforms.uColorLado.value as THREE.Color).copy(colorCoral).lerp(colorMenta, (lado + 1) / 2);
      const p = geo.getAttribute("position") as THREE.BufferAttribute;
      for (let i = 0; i < n; i++) {
        let y = p.getY(i) + dt * (0.18 + (i % 7) * 0.03);
        if (y > 6) {
          y = 0;
        }
        p.setY(i, y);
        p.setX(i, p.getX(i) + Math.sin(t * 0.5 + i) * dt * 0.05);
      }
      p.needsUpdate = true;
    },
    destruir() {
      tex.dispose();
      matMesa.dispose();
      matLed.dispose();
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
