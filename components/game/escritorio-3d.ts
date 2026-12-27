// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
import * as THREE from "three";

import { hexToRgb } from "@/lib/color";

import type { Tablero } from "./cosmeticos";

/** Alto del lienzo de un tablero de la tienda; el ancho sale de la proporción de la pantalla. */
const ALTO_FONDO = 1080;
/** El marco dorado de siempre: bronce, oro y claro. */
const ORO: Tablero["metal"] = ["#9e661f", "#f0c24a", "#ffedb3"];

/** Al shader llega el sRGB tal cual: él lo pasa a lineal al final. */
const tono = (hex: string) => {
  const { r, g, b } = hexToRgb(hex);
  return new THREE.Vector3(r / 255, g / 255, b / 255);
};

/**
 * Fondo de la mesa: morado que se funde a negro, enmarcado en oro (el sistema de diseño del sitio,
 * `docs/sistema-de-diseno.md`). Reemplaza a la ilustración del observatorio (pedido de mad,
 * 2026-12-19: «quita el fondo del juego de cartas, pero deja un fondo con bordes dorados y fondos
 * morado con degradado negro»).
 *
 * Es un plano a pantalla completa dibujado en el shader, sin textura: nada que descargar y el marco
 * se adapta a cualquier proporción. Los colores son los de `--dex-fondo` y `--dex-oro` de app/globals.css. Las unidades del shader son «altos de pantalla», así que el
 * grosor del marco es el mismo en escritorio y en el celular. La mesa interactiva conserva la
 * cámara de juego y sus coordenadas de raycasting.
 *
 * Con un tablero de la tienda el fondo es su dibujo (`cosmeticos.ts`) y el marco toma su metal.
 */
export function crearEscritorio() {
  const grupo = new THREE.Group();
  const uniformes = {
    tiempo: { value: 0 },
    aspecto: { value: 1.6 },
    metal: { value: ORO.map(tono) },
    fondo: { value: null as THREE.CanvasTexture | null },
    conFondo: { value: 0 },
  };
  let tablero: Tablero | null = null;
  const pintar = () => {
    uniformes.fondo.value?.dispose();
    uniformes.fondo.value = null;
    uniformes.conFondo.value = tablero ? 1 : 0;
    uniformes.metal.value = (tablero?.metal ?? ORO).map(tono);
    if (tablero) {
      const c = document.createElement("canvas");
      c.width = Math.round(ALTO_FONDO * uniformes.aspecto.value);
      c.height = ALTO_FONDO;
      tablero.pintar(c.getContext("2d") as CanvasRenderingContext2D, c.width, c.height);
      uniformes.fondo.value = new THREE.CanvasTexture(c);
      // Medidas que no son potencia de dos y siempre a tamaño de pantalla: no necesita versiones reducidas.
      uniformes.fondo.value.generateMipmaps = false;
      uniformes.fondo.value.minFilter = THREE.LinearFilter;
    }
  };
  const material = new THREE.ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    uniforms: uniformes,
    vertexShader: `
      varying vec2 coordenada;
      void main() {
        coordenada = uv;
        gl_Position = vec4(position.xy, 0., 1.);
      }
    `,
    fragmentShader: `
      uniform float tiempo;
      uniform float aspecto;
      uniform vec3 metal[3];
      uniform sampler2D fondo;
      uniform float conFondo;
      varying vec2 coordenada;

      float cajaRedonda(vec2 p, vec2 b, float r) {
        vec2 q = abs(p) - b + r;
        return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r;
      }
      float trazo(float d, float grosor) {
        return 1. - smoothstep(grosor * .5, grosor * .5 + .0016, abs(d));
      }
      /* Metal: oscuro, medio y un brillo claro que recorre el marco despacio. */
      vec3 brillo(vec2 p) {
        float onda = .5 + .5 * sin((p.x * 1.3 + p.y * 2.1) * 3.2 - tiempo * .55);
        return mix(mix(metal[0], metal[1], smoothstep(0., .6, onda)), metal[2], smoothstep(.75, 1., onda));
      }

      void main() {
        vec2 uv = coordenada;
        vec2 p = (uv - .5) * vec2(aspecto, 1.);

        /* Morado arriba que baja a negro. */
        vec3 negro = vec3(.010, .004, .018);
        vec3 ciruela = vec3(.075, .026, .135);
        vec3 morado = vec3(.17, .058, .29);
        vec3 color = mix(negro, ciruela, smoothstep(.0, .55, uv.y));
        color = mix(color, morado, smoothstep(.55, 1., uv.y));
        /* Resplandor morado bajo la mesa y viñeta hacia las esquinas. */
        vec2 m = p * vec2(.75, 1.25);
        color += vec3(.13, .04, .22) * exp(-dot(m, m) * 3.2);
        color *= 1. - .5 * smoothstep(.35, 1.05, length((uv - .5) * vec2(1.25, 1.55)));
        color = mix(color, texture2D(fondo, uv).rgb, conFondo);

        /* Marco dorado: línea gruesa, filete fino por dentro y rombos en las esquinas. */
        vec2 medio = vec2(aspecto, 1.) * .5;
        float margen = .016;
        float d = cajaRedonda(p, medio - margen, .04);
        vec3 filo = brillo(p);
        color = mix(color, negro, smoothstep(0., .004, d));
        color += filo * exp(-abs(d) / .014) * .22;
        color = mix(color, filo, trazo(d, .0055));
        color = mix(color, filo * .85, trazo(d + .013, .0017));
        vec2 q = abs(p) - (medio - margen - .04);
        float rombo = abs(q.x) + abs(q.y) - .016;
        color = mix(color, filo, 1. - smoothstep(0., .0016, rombo));

        /* Los tonos de arriba están escritos en sRGB (como los del sitio): se pasan a lineal porque
           colorspace_fragment vuelve a convertir a sRGB al salir. Sin esto el morado salía lavado. */
        gl_FragColor = vec4(pow(max(color, 0.), vec3(2.2)), 1.);
        #include <colorspace_fragment>
      }
    `,
  });
  const plano = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
  plano.frustumCulled = false;
  plano.renderOrder = -1000;
  grupo.add(plano);
  return {
    grupo,
    /** El marco sigue los bordes de la pantalla en cualquier proporción. */
    encuadrar(aspecto: number) {
      uniformes.aspecto.value = aspecto;
      // Unos píxeles de más o de menos los absorbe la textura: solo se repinta si cambia la proporción.
      if (uniformes.fondo.value && Math.abs(uniformes.fondo.value.image.width - ALTO_FONDO * aspecto) > 12) {
        pintar();
      }
    },
    vestir(nuevo: Tablero | null) {
      tablero = nuevo;
      pintar();
    },
    animar(t: number) {
      uniformes.tiempo.value = t;
    },
    destruir() {
      uniformes.fondo.value?.dispose();
      plano.geometry.dispose();
      material.dispose();
    },
  };
}
