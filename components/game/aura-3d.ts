// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
import * as THREE from "three";

export type FormaMagica = "ascenso" | "barrera" | "estallido" | "portal" | "turno";

/** Las hebras son tubos curvos con extremos afinados. Comparten geometría entre todos los eventos. */
function hebras() {
  const puntos: number[] = [];
  const uv: number[] = [];
  const indices: number[] = [];
  const tramos = 56;
  const caras = 5;
  for (let hilo = 0; hilo < 3; hilo++) {
    for (let i = 0; i <= tramos; i++) {
      const t = i / tramos;
      const angulo = 3.25 * t + (hilo * 2 * Math.PI) / 3;
      const espesor = 0.034 * Math.sin(t * Math.PI);
      for (let j = 0; j < caras; j++) {
        const a = (j / caras) * 2 * Math.PI;
        const radio = 0.12 + 0.94 * (1 - t) ** 0.7 + 0.09 * Math.sin(6 * t + hilo) + espesor * Math.cos(a);
        const y = 0.07 + 1.48 * t + espesor * Math.sin(a);
        const k = puntos.length / 3;
        puntos.push(radio * Math.cos(angulo), y, radio * Math.sin(angulo));
        uv.push(t, hilo / 3);
        if (i < tramos) {
          const l = j === caras - 1 ? k + 1 - caras : k + 1;
          indices.push(k, l, k + caras, l, l + caras, k + caras);
        }
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(puntos, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(indices);
  return geo;
}

const VERTICE = /* glsl */ `
  varying vec2 vUv;
  varying float borde;
  void main() {
    vUv = uv;
    vec4 vista = modelViewMatrix * vec4(position, 1.);
    borde = 1. - abs(dot(normalize(normalMatrix * normal), normalize(-vista.xyz)));
    gl_Position = projectionMatrix * vista;
  }
`;

const LUZ = /* glsl */ `
  uniform float fase;
  uniform vec3 tono;
  uniform bool barrera;
  varying vec2 vUv;
  varying float borde;
  void main() {
    float brillo = pow(max(0., sin(3.14159 * fase)), .65);
    float brilloLocal;
    if (barrera) {
      vec2 panal = vec2(vUv.x * 24., vUv.y * 8.);
      vec2 celda = abs(fract(vec2(panal.x + .5*floor(panal.y), panal.y)) - .5);
      float red = smoothstep(.45,.495, max(celda.x, celda.y));
      float frente = exp(-32.*abs(vUv.y-fase));
      brilloLocal = .055 + .65*pow(max(0.,borde),2.) + .22*red + .45*frente;
    } else {
      float chispa = pow(.5+.5*cos(6.28318*(vUv.x-fase*2.+vUv.y)),8.);
      brilloLocal = (.54 + .46*chispa) * (.65 + .35*borde) * sin(3.14159*vUv.x);
    }
    gl_FragColor = vec4(mix(tono,vec3(1.,.93,.78),clamp(brilloLocal*.42,0.,1.)),brillo*brilloLocal);
    #include <colorspace_fragment>
  }
`;

type Rafaga = {
  forma: FormaMagica;
  malla: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  inicio: number;
  radio: number;
  vida: number;
};

/** Una sola llamada para los prismas de todas las cartas y efectos, sin crear mallas por fotograma. */
export class Auras {
  private readonly espiral = hebras();
  private readonly cupula = new THREE.SphereGeometry(1, 48, 24, 0, Math.PI * 2, 0, Math.PI / 2);
  private readonly prismas = new THREE.InstancedMesh(
    new THREE.OctahedronGeometry(1),
    new THREE.MeshStandardMaterial({ roughness: 0.24, metalness: 0.16, emissive: 0x302239 }),
    384,
  );
  private readonly activas: Rafaga[] = [];
  private readonly pieza = new THREE.Object3D();
  private readonly tono = new THREE.Color();
  private cantidad = 0;

  constructor(private escena: THREE.Scene, private calma: boolean) {
    this.espiral.computeVertexNormals();
    this.prismas.frustumCulled = false;
    this.prismas.count = 0;
    this.prismas.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    escena.add(this.prismas);
  }

  emitir(forma: FormaMagica, origen: THREE.Vector3, color: string, radio: number, vida: number, retraso = 0) {
    if (this.calma || this.activas.length >= 16) {
      return;
    }
    const barrera = forma === "barrera";
    const material = new THREE.ShaderMaterial({
      vertexShader: VERTICE,
      fragmentShader: LUZ,
      uniforms: { fase: { value: 0 }, tono: { value: new THREE.Color(color) }, barrera: { value: barrera } },
      transparent: true,
      depthWrite: false,
      side: THREE.FrontSide,
      blending: THREE.AdditiveBlending,
    });
    const malla = new THREE.Mesh(barrera ? this.cupula : this.espiral, material);
    malla.visible = false;
    malla.position.copy(origen);
    malla.renderOrder = 4;
    this.escena.add(malla);
    this.activas.push({ forma, malla, inicio: performance.now() + retraso, radio, vida });
  }

  private cristal(x: number, y: number, z: number, tam: number, giro: number, color: THREE.Color) {
    if (this.cantidad >= this.prismas.instanceMatrix.count) {
      return;
    }
    this.pieza.position.set(x, y, z);
    this.pieza.scale.set(tam, tam * 2.1, tam);
    this.pieza.rotation.set(giro, giro * 2, giro * 0.7);
    this.pieza.updateMatrix();
    this.prismas.setMatrixAt(this.cantidad, this.pieza.matrix);
    this.prismas.setColorAt(this.cantidad++, color);
  }

  /** Los indicadores de jugada permanecen en los bordes para no tapar el coste ni las estadísticas. */
  marcar(pos: THREE.Vector3, escala: number, color: string, tiempo: number) {
    if (this.calma) {
      return;
    }
    this.tono.set(color).multiplyScalar(1.7);
    for (const lado of [-1, 1]) {
      for (let i = 0; i < 3; i++) {
        const f = (tiempo * 0.48 + i / 3 + lado * 0.17 + 1) % 1;
        const z = pos.z + escala * (0.63 - f * 1.26);
        this.cristal(pos.x + lado * 0.51 * escala, pos.y + 0.1 + f * 0.15, z,
          0.036 * escala * Math.sin(Math.PI * f), tiempo * 3 + i, this.tono);
      }
    }
  }

  animar(ahora: number) {
    for (let i = this.activas.length - 1; i >= 0; i--) {
      const { malla, forma, radio, inicio, vida } = this.activas[i];
      const t = (ahora - inicio) / vida;
      if (t < 0) {
        continue;
      }
      if (t >= 1) {
        malla.removeFromParent();
        malla.material.dispose();
        this.activas.splice(i, 1);
        continue;
      }
      const pulso = Math.sin(t * Math.PI);
      const barrera = forma === "barrera";
      const abierto = forma === "turno" || forma === "estallido";
      const expansion = 1 - (1 - t) ** 3;
      const r = radio * (forma === "portal" ? 1 - t * t : abierto ? expansion : 0.7 + pulso * 0.32);
      const alto = barrera ? r : abierto ? 0.18 + pulso * 0.54 : 0.4 + t * 1.35;
      malla.visible = true;
      malla.material.uniforms.fase.value = t;
      malla.rotation.y = t * (barrera ? 0.48 : -3.8);
      malla.scale.set(r, alto, r);
      const centro = malla.position;
      const base = malla.material.uniforms.tono.value as THREE.Color;
      for (let j = 0; j < 18; j++) {
        const a = (j * Math.PI) / 9 + (abierto ? 0 : t * 3.8);
        const h = ((j * 7) % 17) / 17;
        const distancia = r * (barrera ? Math.sqrt(1 - h * h) : 0.75 + h * 0.36);
        const y = alto * (abierto ? h * (2 - t) : h);
        this.tono.copy(base).lerp(this.piezaColor, j % 3 === 0 ? 0.8 : 0.13).multiplyScalar(1.5);
        this.cristal(centro.x + Math.cos(a) * distancia, centro.y + y + 0.08, centro.z + Math.sin(a) * distancia,
          pulso * (0.026 + h * 0.044), a + t * 6, this.tono);
      }
    }
    this.prismas.count = this.cantidad;
    if (this.cantidad) {
      this.prismas.instanceMatrix.needsUpdate = true;
      if (this.prismas.instanceColor) {
        this.prismas.instanceColor.needsUpdate = true;
      }
    }
    this.cantidad = 0;
  }

  private readonly piezaColor = new THREE.Color("#ffe2ad");

  destruir() {
    for (const { malla } of this.activas) {
      malla.removeFromParent();
      malla.material.dispose();
    }
    this.activas.length = 0;
    this.prismas.removeFromParent();
    this.prismas.dispose();
    this.prismas.geometry.dispose();
    this.prismas.material.dispose();
    this.espiral.dispose();
    this.cupula.dispose();
  }
}
