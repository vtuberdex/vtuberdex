// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
import * as THREE from "three";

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
 */
export function crearEscritorio() {
  const grupo = new THREE.Group();
  const uniformes = {
    tiempo: { value: 0 },
    aspecto: { value: 1.6 },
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
      varying vec2 coordenada;

      float cajaRedonda(vec2 p, vec2 b, float r) {
        vec2 q = abs(p) - b + r;
        return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r;
      }
      float trazo(float d, float grosor) {
        return 1. - smoothstep(grosor * .5, grosor * .5 + .0016, abs(d));
      }
      /* Oro metálico: bronce, oro y un brillo claro que recorre el marco despacio. */
      vec3 oro(vec2 p) {
        float onda = .5 + .5 * sin((p.x * 1.3 + p.y * 2.1) * 3.2 - tiempo * .55);
        vec3 bronce = vec3(.62, .40, .12);
        vec3 dorado = vec3(.94, .76, .29);
        vec3 claro = vec3(1., .93, .70);
        return mix(mix(bronce, dorado, smoothstep(0., .6, onda)), claro, smoothstep(.75, 1., onda));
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

        /* Marco dorado: línea gruesa, filete fino por dentro y rombos en las esquinas. */
        vec2 medio = vec2(aspecto, 1.) * .5;
        float margen = .016;
        float d = cajaRedonda(p, medio - margen, .04);
        vec3 metal = oro(p);
        color = mix(color, negro, smoothstep(0., .004, d));
        color += metal * exp(-abs(d) / .014) * .22;
        color = mix(color, metal, trazo(d, .0055));
        color = mix(color, metal * .85, trazo(d + .013, .0017));
        vec2 q = abs(p) - (medio - margen - .04);
        float rombo = abs(q.x) + abs(q.y) - .016;
        color = mix(color, metal, 1. - smoothstep(0., .0016, rombo));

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
    },
    animar(t: number) {
      uniformes.tiempo.value = t;
    },
    destruir() {
      plano.geometry.dispose();
      material.dispose();
    },
  };
}
