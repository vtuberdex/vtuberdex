// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
import * as THREE from "three";

/** La ilustración ya tiene perspectiva. Proyectarla en pantalla evita inclinarla dos veces.
 * La mesa interactiva conserva la cámara de juego y sus coordenadas de raycasting.
 *
 * El fondo es pixel art de 8 bits: `docs/arte/observatorio-8bits.png` (320x200, paleta fija de 36
 * colores, sin difuminado) es la fuente editable, y se exporta escalada x6 sin suavizado a 1920x1200
 * en WebP sin pérdida. Sale de la composición vectorial `docs/arte/observatorio.svg` (1600x1000).
 * Los brillos del shader (monitor, parlante, farol y el destello de la moldura) siguen las
 * posiciones de esos objetos en el dibujo: si se mueven, hay que mover sus coordenadas aquí. */
export function crearEscritorio() {
  const grupo = new THREE.Group();
  const uniformes = {
    fondo: { value: null as THREE.Texture | null },
    listo: { value: false },
    tiempo: { value: 0 },
    recorte: { value: new THREE.Vector2(1, 1) },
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
      uniform sampler2D fondo;
      uniform bool listo;
      uniform float tiempo;
      uniform vec2 recorte;
      varying vec2 coordenada;
      float foco(vec2 uv, vec2 centro, vec2 radio) {
        vec2 p = (uv - centro) / radio;
        return exp(-dot(p, p));
      }
      void main() {
        vec2 uv = (coordenada - .5) * recorte + .5;
        vec3 color = listo ? texture2D(fondo, uv).rgb : vec3(.012, .009, .042);
        float pulso = .5 + .5 * sin(tiempo * 2.);
        float monitor = foco(uv, vec2(.88,.84), vec2(.052,.034));
        float audio = .5 + .25 * sin(tiempo * 5.) + .25 * sin(tiempo * 8.);
        color += vec3(.36,.018,.12) * monitor * audio;
        color += vec3(.19,.035,.11) * foco(uv,vec2(.095,.754),vec2(.052,.046)) * audio;
        color += vec3(.23,.094,.018) * foco(uv,vec2(.98,.79),vec2(.035,.059)) * pulso;
        float destello = foco(uv,vec2(fract(tiempo * .065),.847),vec2(.045,.008));
        color += vec3(.25,.13,.08) * destello * smoothstep(.25,.36,uv.x) * (1.-smoothstep(.65,.74,uv.x));
        gl_FragColor = vec4(color,1.);
        #include <colorspace_fragment>
      }
    `,
  });
  const plano = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
  plano.frustumCulled = false;
  plano.renderOrder = -1000;
  grupo.add(plano);
  let cerrado = false;
  const textura = new THREE.TextureLoader().load("/game/observatorio-8bits.webp", (imagen) => {
    if (cerrado) {
      return;
    }
    imagen.colorSpace = THREE.SRGBColorSpace;
    // Muestreo al vecino más cercano: el pixel art se ve nítido en vez de borroso al escalarlo.
    imagen.magFilter = THREE.NearestFilter;
    imagen.minFilter = THREE.NearestFilter;
    imagen.generateMipmaps = false;
    uniformes.fondo.value = imagen;
    uniformes.listo.value = true;
  });
  return {
    grupo,
    /** En vertical se recortan los periféricos para dejar el paño bajo las cartas. */
    encuadrar(aspecto: number) {
      const proporcion = aspecto / 1.6;
      uniformes.recorte.value.set(Math.min(1, proporcion), Math.min(1, 1.25 / proporcion));
    },
    animar(t: number) {
      uniformes.tiempo.value = t;
    },
    destruir() {
      cerrado = true;
      textura.dispose();
      plano.geometry.dispose();
      material.dispose();
    },
  };
}
