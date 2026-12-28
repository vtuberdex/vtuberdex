// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/**
 * Escena three.js de la mesa del TCG: UN canvas (regla 7 del repo), cartas como planos con la cara
 * pintada en un lienzo 2D (`dibujar-carta.ts`), y la interacción por raycasting:
 *
 *  - Arrastrar una carta de la mano a la mesa la juega; si pide objetivo, se suelta sobre él.
 *  - Arrastrar un VTuber propio: quien ataca elige el blanco. Soltarlo sobre un VTuber rival lo
 *    ataca (choque); en el lado rival va a los PV, solo si el rival no tiene bloqueantes.
 *  - Tocar un VTuber propio con una habilidad «1 vez por turno» la activa.
 *  - Los bloqueantes (VTubers sin agotar del lado que no juega) llevan marco de metal.
 *
 * La escena NO decide reglas: pregunta al motor (`disposicion.ts` marca qué se puede hacer) y
 * avisa a React con callbacks; React aplica la acción y vuelve a llamar a `actualizar`.
 * Se importa en diferido desde `juego-tcg.tsx` para que three.js no entre en el JS de la ruta.
 */
import * as THREE from "three";

import { ataqueEfectivo, blancosDeAtaque, defDe } from "@/lib/tcg/motor";
import type { DefCarta, Estado, Evento } from "@/lib/tcg/tipos";
import { defParaDibujar } from "@/lib/tcg/vista";

import { tableroPorId } from "./cosmeticos";
import { ALTO, ANCHO, dibujarCarta, dibujarDorso } from "./dibujar-carta";
import { COLORES, destinoDeAtaque, disponer, ZONAS_ANCHAS, ZONAS_VERTICALES, type EstadoUi, type Puesto, type Zonas } from "./disposicion";
import { crearEscenario, PALETA, texturaHalo, texturaSombra, type Escenario } from "./escenario-3d";
import { Magia } from "./magia-3d";
import { crearEscritorio } from "./escritorio-3d";
import { imagenesDeCarta, imagenLista } from "./imagenes";
import { curvaVuelo, duracionVuelo, type Ruta } from "./vuelo";
import { vivoEnMesa } from "./vivo";

type Vuelo = {
  ruta: Ruta;
  inicio: number;
  origen: THREE.Vector3;
  giro: number;
  inclinacion: number;
  cara: number;
  escala: number;
};

export type Callbacks = {
  jugar(uid: string, objetivo?: string): void;
  /** Sin `objetivo`, a los PV del rival; con él, contra ese VTuber rival. */
  atacar(uid: string, objetivo?: string): void;
  habilidad(uid: string): void;
  tomar(): void;
  encima(carta: { uid: string; x: number; y: number } | null): void;
  /** Mantener pulsada una carta (o tocarla en táctil si no tiene otra acción): verla ampliada. */
  inspeccionar(uid: string): void;
};

const ESCALA_TEXTURA = 1.25;
/** Galones del arco de ataque. */
const GALONES = 12;
const ANCHO_CARTA = 1;
const ALTO_CARTA = 1.4;

const VERTEX = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

/** Brillo holográfico de las mejoradas y las Legendarias (y leve en las Épicas): banda iridiscente que recorre la carta. */
const FRAGMENT = /* glsl */ `
uniform sampler2D map;
uniform float uHolo;
uniform float uTiempo;
uniform float uFase;
uniform float uRealce;
uniform float uDisolver;
varying vec2 vUv;
float ruido(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  float a = fract(sin(dot(i, vec2(127.1, 311.7))) * 43758.5453);
  float b = fract(sin(dot(i + vec2(1.0, 0.0), vec2(127.1, 311.7))) * 43758.5453);
  float c = fract(sin(dot(i + vec2(0.0, 1.0), vec2(127.1, 311.7))) * 43758.5453);
  float d = fract(sin(dot(i + vec2(1.0, 1.0), vec2(127.1, 311.7))) * 43758.5453);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}
void main() {
  vec4 base = texture2D(map, vUv);
  if (base.a < 0.5) discard;
  // Disolución al ir al Hiatus: se quema de abajo arriba con un borde dorado.
  float n = ruido(vUv * 9.0) * 0.6 + ruido(vUv * 23.0) * 0.4;
  float umbral = uDisolver * 1.25 - 0.1;
  float campo = n * 0.55 + (1.0 - vUv.y) * 0.45;
  if (uDisolver > 0.0 && campo < umbral) discard;
  float borde = uDisolver > 0.0 ? smoothstep(0.08, 0.0, campo - umbral) : 0.0;
  float banda = sin((vUv.x * 1.3 + vUv.y * 0.9) * 5.0 - uTiempo * 1.2 + uFase) * 0.5 + 0.5;
  banda = pow(banda, 8.0);
  vec3 iri = 0.5 + 0.5 * cos(6.2831 * (vec3(0.0, 0.33, 0.67) + vUv.x * 0.8 + vUv.y * 0.6 + uTiempo * 0.12));
  vec3 color = base.rgb + iri * banda * uHolo + vec3(uRealce);
  color = mix(color, vec3(1.0, 0.82, 0.48) * 2.2, borde);
  gl_FragColor = vec4(color, 1.0);
  #include <colorspace_fragment>
}
`;

const colorDeRareza = (r: string | undefined) =>
  r === "legendaria" ? "#fde68a" : r === "epica" ? "#f0abfc" : r === "rara" ? "#93c5fd" : "#fbbf24";

const holoDe = (def: DefCarta | null) =>
  def?.mejorada ? 0.6 : def?.rareza === "legendaria" ? 0.32 : def?.rareza === "epica" ? 0.1 : 0;

/** Ráfaga de partículas (al jugar una carta, al irse al Hiatus). Un `Points` por ráfaga, vida corta. */
type Chispas = { puntos: THREE.Points; vel: Float32Array; t0: number; vida: number };

type ObjCarta = {
  uid: string;
  def: string;
  grupo: THREE.Group;
  frente: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  dorso: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  halo: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  sombra: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  lienzo: HTMLCanvasElement;
  textura: THREE.CanvasTexture;
  clave: string;
  puesto: Puesto;
  vuelo: Vuelo | null;
  saliendo: number | null;
  embestida: { t0: number; dir: THREE.Vector3 } | null;
  temblor: number | null;
  destello: number | null;
  /** Color del destello (lila de habilidad, dorado de bloqueo). */
  colorDestello: string;
  /** Aterrizaje al jugarse: aplastamiento y rebote de escala. */
  aterrizaje: number | null;
};

/**
 * Curva de la embestida en tres tiempos: carga (retrocede y se alza), golpe (sale disparada)
 * y retroceso (vuelve con un leve rebote). Devuelve avance (−0.2…1) y altura (0…1).
 */
export function curvaEmbestida(f: number): { avance: number; altura: number } {
  if (f < 0.28) {
    const k = f / 0.28;
    const suave = k * k * (3 - 2 * k);
    return { avance: -0.22 * suave, altura: 0.7 * suave };
  }
  if (f < 0.42) {
    const k = (f - 0.28) / 0.14;
    const rapido = 1 - Math.pow(1 - k, 3);
    return { avance: -0.22 + 1.22 * rapido, altura: 0.7 - 0.45 * rapido };
  }
  const k = (f - 0.42) / 0.58;
  const vuelta = 1 - Math.pow(1 - k, 3);
  return { avance: (1 - vuelta) + Math.sin(k * Math.PI) * -0.06, altura: 0.25 * (1 - vuelta) };
}

/** Pulso de escala al aterrizar: se aplasta, rebota y se asienta (1 = escala normal). */
export function pulsoAterrizaje(f: number): number {
  if (f <= 0 || f >= 1) {
    return 1;
  }
  return 1 + Math.sin(f * Math.PI * 2.5) * 0.14 * Math.pow(1 - f, 2);
}

type Flotante = { sprite: THREE.Sprite; t0: number; base: THREE.Vector3; escala: THREE.Vector2; golpe: boolean };

/** Las capas del mazo se resuelven con una textura compartida para evitar una malla por carta. */
function lienzoCanto() {
  const c = document.createElement("canvas");
  c.width = 128;
  c.height = 256;
  const ctx = c.getContext("2d") as CanvasRenderingContext2D;
  const g = ctx.createLinearGradient(0, 0, 128, 0);
  ["#7c5163", "#f3bda5", "#a97588", "#603e5c", "#92637a"].forEach((color, i) => g.addColorStop(i / 4, color));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 256);
  ctx.fillStyle = "#1b143699";
  for (let y = 0; y < 256; y += 8) {
    ctx.fillRect(0, y, 128, 3);
  }
  return c;
}

const reducirMovimiento = () =>
  typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches === true;

/** Los cosméticos de la mesa: el tablero de quien mira y el reverso de cada uno (`null` = los de siempre). */
export type Vestido = { tablero: string | null; reversos: [mio: string | null, rival: string | null] };

export class MesaTres {
  private renderer: THREE.WebGLRenderer;
  private escena = new THREE.Scene();
  private camara = new THREE.PerspectiveCamera(42, 1, 0.1, 100);
  private reloj = new THREE.Timer();
  private cartas = new Map<string, ObjCarta>();
  private geoCarta = new THREE.PlaneGeometry(ANCHO_CARTA, ALTO_CARTA);
  private geoHalo = new THREE.PlaneGeometry(ANCHO_CARTA * 1.36, ALTO_CARTA * 1.33);
  private geoSombra = new THREE.PlaneGeometry(ANCHO_CARTA * 1.5, ALTO_CARTA * 1.4);
  private texHalo = texturaHalo();
  private texSombra = texturaSombra();
  private zonas: Zonas = ZONAS_ANCHAS;
  private escenario: Escenario = crearEscenario(ZONAS_ANCHAS);
  private readonly escritorio = crearEscritorio();
  private calma = reducirMovimiento();
  /** Los cosméticos de la tienda que se ven; el reverso, de cada jugador. */
  private vestido: Vestido = { tablero: null, reversos: [null, null] };
  private readonly texDorso = [this.crearDorso(), this.crearDorso()];
  private readonly canto = new THREE.CanvasTexture(lienzoCanto());
  private mazos: THREE.Mesh<THREE.BoxGeometry, THREE.MeshBasicMaterial[]>[] = [];
  private flecha: THREE.Group;
  /** Rótulo que dice a QUIÉN va el ataque («Rival: −3 PV si no bloquea»). */
  private rotulo: THREE.Sprite;
  private textoRotulo = "";
  private flotantes: Flotante[] = [];
  private chispas: Chispas[] = [];
  private readonly magia = new Magia(this.escena, this.calma);
  private mirada = new THREE.Vector3();
  private raycaster = new THREE.Raycaster();
  private puntero = new THREE.Vector2();
  private estado: Estado | null = null;
  private ui: EstadoUi = { arrastrando: null, encima: null };
  private arrastre:
    | {
        tipo: "mano" | "ataque" | "toque";
        uid: string;
        inicio: THREE.Vector2;
        punto: THREE.Vector3;
        movio: boolean;
        tactil: boolean;
        inspeccion?: boolean;
      }
    | null = null;
  private pulsacion: ReturnType<typeof setTimeout> | null = null;
  private observador: ResizeObserver;
  private cuadro = 0;
  private vivo = true;

  constructor(
    private contenedor: HTMLElement,
    private cb: Callbacks,
  ) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.domElement.style.touchAction = "none";
    this.renderer.domElement.style.display = "block";
    contenedor.appendChild(this.renderer.domElement);

    this.escena.background = new THREE.Color(PALETA.tinta);
    this.escena.fog = new THREE.Fog(PALETA.tinta, 18, 34);
    this.escena.add(this.escenario.grupo);
    this.escena.add(this.escritorio.grupo);

    this.canto.colorSpace = THREE.SRGBColorSpace;
    this.canto.anisotropy = 4;

    for (let i = 0; i < 2; i++) {
      const mazo = new THREE.Mesh(
        new THREE.BoxGeometry(ANCHO_CARTA * 0.8, 1, ALTO_CARTA * 0.8),
        [
          new THREE.MeshBasicMaterial({ map: this.canto, color: "#b7a3cc" }),
          new THREE.MeshBasicMaterial({ map: this.canto, color: "#b7a3cc" }),
          new THREE.MeshBasicMaterial({ map: this.texDorso[i], transparent: true, alphaTest: 0.5 }),
          new THREE.MeshBasicMaterial({ color: PALETA.tinta }),
          new THREE.MeshBasicMaterial({ map: this.canto }),
          new THREE.MeshBasicMaterial({ map: this.canto }),
        ],
      );
      mazo.position.set(this.zonas.mazo.x, 0, this.zonas.mazo.z[i]);
      this.mazos.push(mazo);
      this.escena.add(mazo);
    }

    this.flecha = this.crearFlecha();
    this.escena.add(this.flecha);
    this.rotulo = new THREE.Sprite(
      new THREE.SpriteMaterial({ transparent: true, depthTest: false, depthWrite: false }),
    );
    this.rotulo.visible = false;
    // three ordena primero por el renderOrder del GRUPO: suelto (grupo 0) se pintaba antes que la
    // flecha (grupo 10) y los galones le pasaban por encima del texto.
    const capaRotulo = new THREE.Group();
    capaRotulo.renderOrder = 100;
    this.rotulo.renderOrder = 100;
    capaRotulo.add(this.rotulo);
    this.escena.add(capaRotulo);

    const el = this.renderer.domElement;
    el.addEventListener("pointerdown", this.alPulsar);
    el.addEventListener("pointermove", this.alMover);
    el.addEventListener("pointerup", this.alSoltar);
    el.addEventListener("pointercancel", this.alCancelar);
    el.addEventListener("pointerleave", this.alSalir);
    this.observador = new ResizeObserver(() => this.redimensionar());
    this.observador.observe(contenedor);
    this.redimensionar();
    this.reloj.connect(document);
    this.cuadro = requestAnimationFrame(this.animar);
  }

  // --- escena fija ------------------------------------------------------------------------

  /**
   * Flecha de ataque: un ARCO de galones que fluyen hacia el objetivo (no una barra plana), con
   * una punta grande y una diana que late donde cae. Comparten un material, así la opacidad y el
   * color se cambian en un sitio.
   */
  private crearFlecha(): THREE.Group {
    const grupo = new THREE.Group();
    const mat = new THREE.MeshBasicMaterial({
      color: COLORES.atacante,
      transparent: true,
      opacity: 0.95,
      depthTest: false,
      side: THREE.DoubleSide,
    });
    const galon = new THREE.Shape();
    galon.moveTo(0, 0.16);
    galon.lineTo(-0.22, -0.08);
    galon.lineTo(-0.12, -0.08);
    galon.lineTo(0, 0.04);
    galon.lineTo(0.12, -0.08);
    galon.lineTo(0.22, -0.08);
    galon.closePath();
    const geoGalon = new THREE.ShapeGeometry(galon);
    for (let i = 0; i < GALONES; i++) {
      const m = new THREE.Mesh(geoGalon, mat);
      m.name = `galon${i}`;
      m.renderOrder = 11;
      grupo.add(m);
    }
    const forma = new THREE.Shape();
    forma.moveTo(0, 0.42);
    forma.lineTo(-0.34, -0.12);
    forma.lineTo(0, 0.02);
    forma.lineTo(0.34, -0.12);
    forma.closePath();
    const punta = new THREE.Mesh(new THREE.ShapeGeometry(forma), mat);
    punta.name = "punta";
    punta.renderOrder = 12;
    const diana = new THREE.Mesh(new THREE.TorusGeometry(0.47, 0.036, 8, 48), mat);
    diana.name = "diana";
    diana.rotation.x = -Math.PI / 2;
    diana.renderOrder = 11;
    grupo.add(punta, diana);
    grupo.visible = false;
    grupo.renderOrder = 10;
    return grupo;
  }

  /**
   * Adónde llega un ataque directo: el fondo de la fila de cartas de ese jugador, cruzando su mesa
   * (mad: «que la flecha llegue hasta el otro lado de la mesa donde están las cartas del rival»).
   */
  private puntoDeJugador(j: 0 | 1): THREE.Vector3 {
    const fondo = ALTO_CARTA * 0.62;
    return new THREE.Vector3(0, 0, j === 0 ? this.zonas.mesa[0] + fondo : this.zonas.mesa[1] - fondo);
  }

  /**
   * Muestra (o esconde, con texto vacío) el rótulo de la flecha sobre `pos`. Solo se redibuja el
   * lienzo cuando cambia el texto: se llama en cada cuadro.
   */
  private fijarRotulo(texto: string, color: string, pos?: THREE.Vector3) {
    if (!texto || !pos) {
      this.rotulo.visible = false;
      return;
    }
    const clave = `${texto}|${color}`;
    if (clave !== this.textoRotulo) {
      this.textoRotulo = clave;
      const c = document.createElement("canvas");
      c.width = 1024;
      c.height = 160;
      const ctx = c.getContext("2d") as CanvasRenderingContext2D;
      // Encoge la letra si el texto no cabe (nunca se corta).
      let tam = 58;
      ctx.font = `800 ${tam}px system-ui, sans-serif`;
      while (tam > 34 && ctx.measureText(texto).width > 936) {
        tam -= 2;
        ctx.font = `800 ${tam}px system-ui, sans-serif`;
      }
      const w = Math.min(1016, ctx.measureText(texto).width + 80);
      const x = (1024 - w) / 2;
      ctx.fillStyle = "#120b24";
      ctx.beginPath();
      ctx.roundRect(x, 18, w, 124, 62);
      ctx.fill();
      ctx.lineWidth = 8;
      ctx.strokeStyle = color;
      ctx.stroke();
      ctx.fillStyle = "#ffffff";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(texto, 512, 84);
      const vieja = this.rotulo.material.map;
      this.rotulo.material.map = new THREE.CanvasTexture(c);
      this.rotulo.material.map.colorSpace = THREE.SRGBColorSpace;
      this.rotulo.material.needsUpdate = true;
      vieja?.dispose();
    }
    const vertical = this.zonas === ZONAS_VERTICALES;
    const k = vertical ? 0.72 : 0.8;
    this.rotulo.scale.set(5.6 * k, 0.875 * k, 1);
    this.rotulo.position.set(0, 1.2, pos.z);
    this.rotulo.visible = true;
  }

  /** Coloca los galones a lo largo de una curva desde `desde` hasta `hasta`, fluyendo con el tiempo. */
  private trazarArco(desde: THREE.Vector3, hasta: THREE.Vector3) {
    const largo = desde.distanceTo(hasta);
    const medio = desde.clone().lerp(hasta, 0.5);
    medio.y += Math.min(1.4, 0.25 + largo * 0.2);
    const curva = new THREE.QuadraticBezierCurve3(desde, medio, hasta);
    const fase = this.calma ? 0 : (performance.now() / 420) % 1;
    const tangente = new THREE.Vector3();
    const orientar = (obj: THREE.Object3D, t: number) => {
      curva.getTangent(t, tangente);
      // Galón tumbado mirando hacia donde avanza la curva (con su inclinación).
      obj.rotation.set(0, 0, 0);
      obj.lookAt(obj.position.clone().add(tangente));
      obj.rotateX(Math.PI / 2);
    };
    for (let i = 0; i < GALONES; i++) {
      const g = this.flecha.getObjectByName(`galon${i}`) as THREE.Mesh;
      const t = Math.min(0.9, ((i + fase) / GALONES) * 0.92);
      curva.getPoint(t, g.position);
      orientar(g, t);
      const k = 0.7 + t * 0.7;
      g.scale.set(k, k, k);
    }
    const punta = this.flecha.getObjectByName("punta") as THREE.Mesh;
    curva.getPoint(0.94, punta.position);
    orientar(punta, 0.94);
    const diana = this.flecha.getObjectByName("diana") as THREE.Mesh;
    diana.position.set(hasta.x, 0.05, hasta.z);
    const latido = this.calma ? 1 : 1 + 0.12 * Math.sin(performance.now() / 140);
    diana.scale.setScalar(latido);
  }

  private redimensionar() {
    const w = this.contenedor.clientWidth || 1;
    const h = this.contenedor.clientHeight || 1;
    this.renderer.setSize(w, h, false);
    this.renderer.domElement.style.width = "100%";
    this.renderer.domElement.style.height = "100%";
    const aspecto = w / h;
    this.camara.aspect = aspecto;
    this.escritorio.encuadrar(aspecto);
    // Móvil de pie: disposición vertical (costados en filas, mano grande). Si cambia, se rehace el
    // tapete y las cartas vuelan a sus nuevos puestos con la misma interpolación de siempre.
    const Z = aspecto < 0.8 ? ZONAS_VERTICALES : ZONAS_ANCHAS;
    if (Z !== this.zonas) {
      this.cambiarZonas(Z);
    }
    if (!Z.vertical && h >= 560) {
      // Escritorio: la mesa mide ~13.4 de ancho; se aleja la cámara lo justo para que quepa.
      this.camara.fov = 42;
      const tanH = Math.tan(THREE.MathUtils.degToRad(this.camara.fov / 2)) * aspecto;
      const distancia = Math.max(11.56, 13.4 / (2 * tanH));
      const angulo = Math.atan2(10.2, 6.4);
      this.camara.position.set(0, distancia * Math.sin(angulo), 0.95 + distancia * Math.cos(angulo));
      this.mirada.set(0, 0, 0.95);
    } else {
      // Móvil (de pie o apaisado): encuadre AJUSTADO a lo que importa, no a todo el tapete. La
      // cámara se acerca hasta que la zona útil toca el borde más estrecho de la pantalla.
      const zona = Z.vertical
        ? { mediaX: 3.05, zMin: -5.6, zMax: 6.9, angulo: 80 }
        : { mediaX: 5.6, zMin: -3.0, zMax: 4.9, angulo: 68 };
      this.camara.fov = 40;
      const tanV = Math.tan(THREE.MathUtils.degToRad(this.camara.fov / 2));
      const tanH = tanV * aspecto;
      const angulo = THREE.MathUtils.degToRad(zona.angulo);
      const centro = (zona.zMin + zona.zMax) / 2;
      const alto = (zona.zMax - zona.zMin) * Math.sin(angulo);
      const distancia = Math.max(zona.mediaX / tanH, alto / 2 / tanV);
      this.camara.position.set(0, distancia * Math.sin(angulo), centro + distancia * Math.cos(angulo));
      this.mirada.set(0, 0, centro);
    }
    this.camara.lookAt(this.mirada);
    this.camara.updateProjectionMatrix();
  }

  /** Cambia el tablero y los reversos, también a media partida. Lo que ya estaba puesto no se repinta. */
  vestir(nuevo: Vestido) {
    const { tablero, reversos } = this.vestido;
    this.vestido = nuevo;
    if (nuevo.tablero !== tablero) {
      this.escritorio.vestir(tableroPorId(nuevo.tablero));
      this.rehacerEscenario();
    }
    this.texDorso.forEach((tex, i) => {
      if (nuevo.reversos[i] !== reversos[i]) {
        dibujarDorso((tex.image as HTMLCanvasElement).getContext("2d") as CanvasRenderingContext2D, ESCALA_TEXTURA, nuevo.reversos[i]);
        tex.needsUpdate = true;
      }
    });
  }

  private crearDorso() {
    const lienzo = document.createElement("canvas");
    lienzo.width = ANCHO * ESCALA_TEXTURA;
    lienzo.height = ALTO * ESCALA_TEXTURA;
    dibujarDorso(lienzo.getContext("2d") as CanvasRenderingContext2D, ESCALA_TEXTURA);
    const tex = new THREE.CanvasTexture(lienzo);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
  }

  private rehacerEscenario() {
    this.escena.remove(this.escenario.grupo);
    this.escenario.destruir();
    this.escenario = crearEscenario(this.zonas, tableroPorId(this.vestido.tablero));
    this.escena.add(this.escenario.grupo);
  }

  private cambiarZonas(Z: Zonas) {
    this.zonas = Z;
    this.rehacerEscenario();
    this.mazos.forEach((m, i) => m.position.set(Z.mazo.x, 0, Z.mazo.z[i]));
    this.sincronizar();
  }

  // --- cartas -----------------------------------------------------------------------------

  private defDePuesto(p: Puesto): DefCarta | null {
    return this.estado ? defParaDibujar(this.estado, p.def, p.uid) : null;
  }

  private crearCarta(p: Puesto, desde: THREE.Vector3): ObjCarta {
    const lienzo = document.createElement("canvas");
    lienzo.width = Math.round(ANCHO * ESCALA_TEXTURA);
    lienzo.height = Math.round(ALTO * ESCALA_TEXTURA);
    const textura = new THREE.CanvasTexture(lienzo);
    textura.colorSpace = THREE.SRGBColorSpace;
    textura.anisotropy = 4;
    const holo = holoDe(this.defDePuesto(p));
    const frente = new THREE.Mesh(
      this.geoCarta,
      new THREE.ShaderMaterial({
        vertexShader: VERTEX,
        fragmentShader: FRAGMENT,
        uniforms: {
          map: { value: textura },
          uHolo: { value: holo },
          uTiempo: { value: 0 },
          uFase: { value: Math.random() * 6 },
          uRealce: { value: 0 },
          uDisolver: { value: 0 },
        },
      }),
    );
    const dorso = new THREE.Mesh(
      this.geoCarta,
      new THREE.MeshBasicMaterial({ map: this.texDorso[p.dueno], transparent: true, alphaTest: 0.5 }),
    );
    dorso.rotation.y = Math.PI;
    const halo = new THREE.Mesh(
      this.geoHalo,
      new THREE.MeshBasicMaterial({
        map: this.texHalo,
        color: "#ffffff",
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    halo.position.z = -0.004;
    const sombra = new THREE.Mesh(
      this.geoSombra,
      new THREE.MeshBasicMaterial({ map: this.texSombra, transparent: true, opacity: 0.5, depthWrite: false }),
    );
    sombra.rotation.x = -Math.PI / 2;
    sombra.position.set(desde.x, 0.012, desde.z);
    sombra.renderOrder = 1;
    this.escena.add(sombra);
    const interior = new THREE.Group();
    interior.add(halo, frente, dorso);
    interior.rotation.x = -Math.PI / 2;
    const grupo = new THREE.Group();
    grupo.add(interior);
    grupo.position.copy(desde);
    frente.userData.uid = p.uid;
    dorso.userData.uid = p.uid;
    this.escena.add(grupo);
    return {
      uid: p.uid,
      def: p.def,
      grupo,
      frente,
      dorso,
      halo,
      sombra,
      lienzo,
      textura,
      clave: "",
      puesto: p,
      vuelo: null,
      saliendo: null,
      embestida: null,
      temblor: null,
      destello: null,
      colorDestello: COLORES.habilidad,
      aterrizaje: null,
    };
  }

  private repintar(o: ObjCarta) {
    const e = this.estado;
    if (!e || o.puesto.dorso) {
      return;
    }
    const def = this.defDePuesto(o.puesto) as DefCarta;
    let vivo: Parameters<typeof dibujarCarta>[3];
    if (o.puesto.zona === "mesa") {
      const v = e.jugadores[o.puesto.dueno].mesa.find((x) => x.uid === o.uid);
      if (v) {
        vivo = vivoEnMesa(e, o.puesto.dueno, v, this.ui.arrastrando);
      }
    }
    const arte = imagenLista(def.imagen);
    const fondo = imagenLista(def.fondo);
    const emblemas = (def.emblemas ?? []).map((em) => imagenLista(em.icono));
    const modo = o.puesto.zona === "mesa" ? "mesa" : "completa";
    const clave = `${modo}|${def.codigo}${def.mejorada ? "+" : ""}|${vivo ? `${vivo.salud}/${vivo.ataque}/${vivo.defensa}/${vivo.reposo ?? ""}/${vivo.bloqueo ?? ""}/${vivo.estados?.join(",") ?? ""}` : "-"}|${arte ? 1 : 0}${fondo ? 1 : 0}|${emblemas.map((x) => (x ? 1 : 0)).join("")}`;
    if (clave === o.clave) {
      return;
    }
    o.clave = clave;
    const ctx = o.lienzo.getContext("2d") as CanvasRenderingContext2D;
    dibujarCarta(ctx, def, imagenesDeCarta(def, () => this.repintarTodo()), vivo, ESCALA_TEXTURA, modo);
    o.textura.needsUpdate = true;
  }

  private repintarTodo() {
    if (!this.vivo) {
      return;
    }
    for (const o of this.cartas.values()) {
      this.repintar(o);
    }
  }

  /** Recibe el estado nuevo y los eventos que lo produjeron. */
  actualizar(e: Estado, eventos: Evento[] = []) {
    if (eventos.length && !this.arrastre) {
      this.ui.encima = null;
      this.cb.encima(null);
    }
    this.estado = e;
    this.sincronizar();
    for (const ev of eventos) {
      this.animarEvento(ev);
    }
    for (const [j, mazo] of this.mazos.entries()) {
      const n = e.jugadores[j].mazo.length;
      mazo.visible = n > 0;
      mazo.scale.y = Math.max(0.001, n * 0.012);
      mazo.position.y = mazo.scale.y / 2;
    }
  }

  private sincronizar() {
    const e = this.estado;
    if (!e) {
      return;
    }
    const puestos = disponer(e, this.ui, this.zonas);
    const ahora = performance.now();
    const reparto = [0, 0];
    const esperaHiatus = new Map<string, number>();
    const vistos = new Set<string>();
    // Una derrota múltiple puede poner varias cartas en la pila durante la misma acción.
    // Conservamos las que estaban en juego hasta que aterricen bajo el nuevo tope.
    for (const tope of puestos.filter((p) => p.zona === "hiatus")) {
      const pila = e.jugadores[tope.dueno].hiatus;
      let demora = 0;
      for (const [i, carta] of pila.entries()) {
        const previa = this.cartas.get(carta.uid);
        if (!previa) {
          continue;
        }
        if (previa.puesto.zona !== "hiatus") {
          esperaHiatus.set(carta.uid, demora);
          demora += 85;
        }
        if (carta.uid !== tope.uid) {
          puestos.push({ ...tope, uid: carta.uid, def: carta.def, y: 0.01 + (i + 1) * 0.004, interactivo: false });
        }
      }
    }
    for (const p of puestos) {
      vistos.add(p.uid);
      let o = this.cartas.get(p.uid);
      const anterior = o?.puesto.zona;
      const repartoNuevo = !o && p.zona === "mano";
      if (!o) {
        const desde = new THREE.Vector3(p.x, p.y, p.z);
        if (repartoNuevo && !this.calma) {
          const altura = e.jugadores[p.dueno].mazo.length * 0.012 + 0.025;
          desde.set(this.zonas.mazo.x, altura, this.zonas.mazo.z[p.dueno]);
        }
        o = this.crearCarta(p, desde);
        o.grupo.scale.setScalar(repartoNuevo && !this.calma ? 0.8 : p.escala);
        o.grupo.children[0].rotation.y = p.dorso || (repartoNuevo && !this.calma) ? Math.PI : 0;
        this.cartas.set(p.uid, o);
      }
      if (anterior !== p.zona) {
        o.vuelo = null;
        o.aterrizaje = null;
        if (!this.calma && (anterior || repartoNuevo) && p.zona !== "arma") {
          const espera = repartoNuevo ? reparto[p.dueno]++ * 95 : (esperaHiatus.get(p.uid) ?? 0);
          this.iniciarVuelo(o, p.zona, ahora + espera);
        } else if (this.calma) {
          o.grupo.position.set(p.x, p.y, p.z);
          o.grupo.children[0].rotation.y = p.dorso ? Math.PI : 0;
        }
      }
      if (o.saliendo !== null) {
        o.frente.material.uniforms.uDisolver.value = 0;
        o.dorso.visible = true;
      }
      o.frente.material.uniforms.map.value = p.dorso ? this.texDorso[p.dueno] : o.textura;
      o.puesto = p;
      if (o.def !== p.def) {
        // Una carta oculta (mano del rival en PvP) se revela al jugarse.
        o.def = p.def;
        o.frente.material.uniforms.uHolo.value = holoDe(this.defDePuesto(p));
      }
      o.saliendo = null;
      o.grupo.visible = !o.vuelo || o.vuelo.ruta !== "mano" || o.vuelo.inicio <= ahora;
      o.sombra.visible = o.grupo.visible;
      this.repintar(o);
    }
    for (const o of this.cartas.values()) {
      if (!vistos.has(o.uid) && o.saliendo === null) {
        if (o.puesto.zona === "hiatus") {
          this.quitar(o);
          continue;
        }
        o.vuelo = null;
        o.saliendo = ahora;
      }
    }
  }

  /** Captura la pose visible, incluso si otra acción interrumpió el trayecto anterior. */
  private iniciarVuelo(o: ObjCarta, ruta: Ruta, inicio: number) {
    const interior = o.grupo.children[0];
    o.vuelo = {
      ruta,
      inicio,
      origen: o.grupo.position.clone(),
      giro: o.grupo.rotation.y,
      inclinacion: interior.rotation.x,
      cara: interior.rotation.y,
      escala: o.grupo.scale.x,
    };
    o.embestida = null;
  }

  /** La posición final sigue el layout actual al redimensionar o reorganizar la mano. */
  private volar(o: ObjCarta, vuelo: Vuelo, destino: THREE.Vector3, ahora: number) {
    const p = o.puesto;
    const fase = (ahora - vuelo.inicio) / duracionVuelo(vuelo.ruta);
    const c = curvaVuelo(vuelo.ruta, fase, p.dueno, this.zonas.vertical);
    const grupo = o.grupo;
    grupo.visible = fase >= 0 || vuelo.ruta !== "mano";
    o.sombra.visible = grupo.visible;
    grupo.position.lerpVectors(vuelo.origen, destino, c.avance);
    grupo.position.x *= 1 - c.centrado;
    grupo.position.y += c.altura;
    grupo.position.z += c.desvio;
    grupo.scale.setScalar(THREE.MathUtils.lerp(vuelo.escala, p.escala, c.avance));
    grupo.rotation.y = THREE.MathUtils.lerp(vuelo.giro, p.giro, c.avance) + c.giro;
    const interior = grupo.children[0];
    interior.rotation.x = THREE.MathUtils.lerp(vuelo.inclinacion, -Math.PI / 2 + p.inclinacion, c.avance) + c.inclinacion;
    interior.rotation.y = THREE.MathUtils.lerp(vuelo.cara, p.dorso ? Math.PI : 0, c.avance);
    if (fase >= 1) {
      grupo.rotation.y = p.giro;
      o.vuelo = null;
      if (p.zona !== "mano") {
        o.aterrizaje = ahora;
        const color = p.zona === "hiatus" ? PALETA.bruma : PALETA.foco;
        this.estallar(destino, color, 24, 1.25);
        if (p.zona === "escenario" || p.zona === "mesa") {
          this.magia.emitir("invocacion", destino);
        }
      }
    } else if (fase > 0) {
      const color = p.zona === "hiatus" ? PALETA.bruma : p.zona === "escenario" ? PALETA.foco : PALETA.menta;
      this.magia.auras.marcar(grupo.position, grupo.scale.x, color, ahora / 1000);
    }
    return c.realce;
  }

  private animarEvento(ev: Evento) {
    const ahora = performance.now();
    switch (ev.tipo) {
      case "ataque": {
        const o = this.cartas.get(ev.atacante);
        if (o) {
          const dir = new THREE.Vector3(0, 0, ev.jugador === 0 ? -1 : 1);
          o.embestida = { t0: ahora, dir };
          o.colorDestello = PALETA.coral;
          o.destello = ahora;
        }
        break;
      }
      case "golpe_directo": {
        // Ataque a los PV: embiste hacia el fondo del lado rival.
        const o = this.cartas.get(ev.atacante);
        if (o) {
          const destino = this.puntoDeJugador(ev.jugador === 0 ? 1 : 0);
          this.magia.lanzar(o.grupo.position, destino);
          o.embestida = { t0: ahora, dir: destino.sub(o.grupo.position).multiplyScalar(0.6) };
        }
        break;
      }
      case "choque": {
        // Ataque a una carta: el daño ya lleva su cifra sobre el blanco.
        const o = this.cartas.get(ev.atacante);
        const b = this.cartas.get(ev.objetivo);
        if (o && b) {
          o.embestida = { t0: ahora, dir: b.grupo.position.clone().sub(o.grupo.position).multiplyScalar(0.6) };
          this.magia.lanzar(o.grupo.position, b.grupo.position);
          b.colorDestello = PALETA.coral;
          b.destello = ahora + 180;
        }
        break;
      }
      case "dano_vtuber": {
        const o = this.cartas.get(ev.uid);
        if (o) {
          o.temblor = ahora;
          const total = ev.aDefensa + ev.aSalud;
          if (ev.aDefensa > 0) {
            this.magia.emitir("escudo", o.grupo.position, 120);
          }
          if (ev.aSalud > 0) {
            this.magia.emitir("impacto", o.grupo.position, ev.aDefensa ? 460 : 210);
          }
          if (total > 0) {
            this.flotar(o.grupo.position, `−${total}`, ev.aSalud ? PALETA.coral : "#7dd3fc");
          }
        }
        break;
      }
      case "mejora": {
        const o = this.cartas.get(ev.uid);
        if (o) {
          const motivo = ev.stat === "defensa" ? "escudo" : ev.stat === "salud" ? "cura" : "habilidad";
          this.magia.emitir(ev.n < 0 ? "impacto" : motivo, o.grupo.position);
          const nombre = ev.stat === "ataque" ? "ATQ" : ev.stat === "defensa" ? "DEF" : "SAL";
          // Las bajadas (Bajar Ataque/Defensa) salen en rojo y con signo menos.
          this.flotar(o.grupo.position, ev.n < 0 ? `−${-ev.n} ${nombre}` : `+${ev.n} ${nombre}`, ev.n < 0 ? PALETA.coral : PALETA.menta);
        }
        break;
      }
      case "hiatus": {
        const o = this.cartas.get(ev.uid);
        if (o) {
          const def = this.estado ? defDe(this.estado, o.def) : null;
          this.estallar(o.grupo.position, colorDeRareza(def?.rareza), 70, 2.6);
          this.magia.emitir("despedida", o.grupo.position);
        }
        break;
      }
      case "jugar": {
        const o = this.cartas.get(ev.uid);
        const p = o?.puesto;
        if (p && (p.zona === "hiatus" || !o.vuelo)) {
          const objetivo = ev.objetivo ? this.cartas.get(ev.objetivo)?.puesto : null;
          const lugar = p.zona === "hiatus" ? objetivo : p;
          const punto = new THREE.Vector3(lugar?.x ?? 0, 0, lugar?.z ?? this.zonas.mesa[ev.jugador]);
          this.magia.emitir(p.zona === "hiatus" ? "habilidad" : "invocacion", punto, 120);
          this.estallar(punto, PALETA.menta, 36, 1.4);
          if (p.zona === "mesa") {
            o.aterrizaje = ahora + 160;
          }
        }
        break;
      }
      case "dano_jugador": {
        const lugar = new THREE.Vector3(0, 0, ev.jugador === 0 ? this.zonas.mesa[0] + 1.6 : this.zonas.mesa[1] - 1.6);
        this.magia.emitir("impacto", lugar, 200);
        this.flotar(lugar, `−${ev.n}`, PALETA.coral, 1.15);
        break;
      }
      case "curar_jugador": {
        const lugar = new THREE.Vector3(0, 0, ev.jugador === 0 ? this.zonas.mesa[0] + 1.6 : this.zonas.mesa[1] - 1.6);
        this.magia.emitir("cura", lugar);
        this.flotar(lugar, `+${ev.n} PV`, PALETA.menta, 1.0);
        break;
      }
      case "aviso": {
        // Aviso sobre una carta concreta (¡Sellada!, Girado, Copia a…): flota sobre ella con un destello.
        const sobre = ev.uid ? this.cartas.get(ev.uid) : undefined;
        if (sobre) {
          this.magia.emitir("habilidad", sobre.grupo.position);
          sobre.colorDestello = "#ffd27a";
          sobre.destello = ahora;
          this.flotar(sobre.grupo.position, ev.texto, "#ffd27a", 0.6);
          break;
        }
        // Avisos del motor (Resub, Donación sin nada que curar): flotan en el lado de quien juega.
        const lado = ev.jugador ?? this.estado?.activo ?? 0;
        const lugar = new THREE.Vector3(0, 0.4, lado === 0 ? this.zonas.mesa[0] + 1.2 : this.zonas.mesa[1] - 1.2);
        this.magia.emitir("habilidad", lugar);
        this.flotar(lugar, ev.texto, "#ffd27a", 0.75);
        break;
      }
      case "retirar":
      case "control": {
        const o = this.cartas.get(ev.uid);
        if (o) {
          this.magia.emitir("despedida", o.grupo.position);
          if (ev.tipo === "control") {
            this.magia.emitir("invocacion", new THREE.Vector3(o.puesto.x, 0, o.puesto.z), 230);
          }
        }
        break;
      }
      case "turno": {
        // Barrido del cambio de turno: una onda grande cruza el lado de quien empieza.
        const z = ev.jugador === 0 ? this.zonas.mesa[0] + 0.6 : this.zonas.mesa[1] - 0.6;
        this.magia.auras.emitir("turno", new THREE.Vector3(0, 0, z), ev.jugador === 0 ? PALETA.menta : PALETA.coral, 3.9, 1100);
        break;
      }
      case "habilidad": {
        const o = this.cartas.get(ev.uid);
        if (o) {
          this.magia.emitir("habilidad", o.grupo.position);
          o.colorDestello = COLORES.habilidad;
          o.destello = ahora;
          this.flotar(o.grupo.position, ev.nombre, PALETA.bruma, 0.55);
        }
        break;
      }
      default:
        break;
    }
  }

  private estallar(pos: THREE.Vector3, color: string, n: number, fuerza: number) {
    if (this.calma) {
      return;
    }
    const posiciones = new Float32Array(n * 3);
    const vel = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      posiciones.set([pos.x, pos.y + 0.2, pos.z], i * 3);
      const ang = Math.random() * Math.PI * 2;
      const r = (0.4 + Math.random() * 0.6) * fuerza;
      vel.set([Math.cos(ang) * r, 1.5 + Math.random() * 2.5, Math.sin(ang) * r], i * 3);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(posiciones, 3));
    const mat = new THREE.PointsMaterial({
      color,
      map: this.magia.brillo(),
      size: 0.27,
      transparent: true,
      opacity: 1,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const puntos = new THREE.Points(geo, mat);
    puntos.renderOrder = 15;
    this.escena.add(puntos);
    this.chispas.push({ puntos, vel, t0: performance.now(), vida: 900 });
  }

  /**
   * Número o rótulo que salta sobre una carta. Las cifras cortas (−3, +2) van sobre una placa
   * de cristal y entran con rebote (escala 0.3 → 1.25 → 1): se leen de un vistazo, como en los TCG
   * digitales. Los rótulos largos (nombre de habilidad) entran sin estrella.
   */
  private flotar(pos: THREE.Vector3, texto: string, color: string, escala = 0.8) {
    const golpe = /^[+−]/.test(texto) && texto.length <= 7;
    const c = document.createElement("canvas");
    c.width = 512;
    c.height = golpe ? 256 : 128;
    const ctx = c.getContext("2d") as CanvasRenderingContext2D;
    const cx = 256;
    const cy = c.height / 2;
    if (golpe) {
      ctx.save();
      const ancho = Math.min(474, 98 + texto.length * 66);
      ctx.beginPath();
      ctx.roundRect(cx - ancho / 2, 51, ancho, 154, 65);
      ctx.fillStyle = "#130e2eee";
      ctx.shadowColor = color;
      ctx.shadowBlur = 23;
      ctx.fill();
      ctx.lineWidth = 8;
      ctx.strokeStyle = color;
      ctx.stroke();
      ctx.shadowBlur = 0;
      ctx.lineWidth = 3;
      ctx.strokeStyle = "#ffe4b2";
      ctx.stroke();
      ctx.restore();
    }
    ctx.font = golpe ? "900 120px \"Saira Condensed\", system-ui, sans-serif" : "800 64px \"Saira Condensed\", system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.lineJoin = "round";
    ctx.lineWidth = golpe ? 14 : 10;
    ctx.strokeStyle = "rgba(10,6,22,0.95)";
    const t = texto.length > 30 ? `${texto.slice(0, 29)}…` : texto;
    if (!golpe) {
      // Los avisos largos («Donación: nada que curar») se achican hasta caber, en vez de cortarse.
      let tam = 64;
      while (tam > 36 && ctx.measureText(t).width > 480) {
        tam -= 4;
        ctx.font = `800 ${tam}px "Saira Condensed", system-ui, sans-serif`;
      }
    }
    const limite = golpe ? Math.min(430, 54 + texto.length * 66) : 480;
    ctx.strokeText(t, cx, cy + 6, limite);
    ctx.fillStyle = golpe ? "#ffffff" : color;
    ctx.fillText(t, cx, cy + 6, limite);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false }));
    const tam = golpe ? new THREE.Vector2(2.3 * escala, 1.15 * escala) : new THREE.Vector2(4 * escala, escala);
    sprite.scale.set(tam.x * 0.3, tam.y * 0.3, 1);
    sprite.renderOrder = 20;
    const base = pos.clone().add(new THREE.Vector3(0, 1.2, -0.26));
    sprite.position.copy(base);
    this.escena.add(sprite);
    this.flotantes.push({ sprite, t0: performance.now(), base, escala: tam, golpe });
  }

  // --- bucle ------------------------------------------------------------------------------

  private animar = (marca: number) => {
    if (!this.vivo) {
      return;
    }
    this.cuadro = requestAnimationFrame(this.animar);
    this.reloj.update(marca);
    const dt = Math.min(0.05, this.reloj.getDelta());
    const t = this.reloj.getElapsed();
    const ahora = performance.now();
    const k = 1 - Math.exp(-dt * 12);
    for (const o of [...this.cartas.values()]) {
      const p = o.puesto;
      const destino = new THREE.Vector3(p.x, p.y, p.z);
      let escala = p.escala;
      if (o.saliendo !== null) {
        // Se queda donde estaba, sube un poco y se quema (shader de disolución).
        const edad = (ahora - o.saliendo) / (this.calma ? 350 : 850);
        if (edad >= 1) {
          this.quitar(o);
          continue;
        }
        destino.copy(o.grupo.position);
        destino.y = Math.max(destino.y, 0.15) + dt * 0.8;
        o.frente.material.uniforms.uDisolver.value = edad;
        o.dorso.visible = edad < 0.4;
      } else if (p.zona === "mano" && p.dueno === 0 && !this.calma) {
        // La mano respira: un vaivén leve, desfasado por carta.
        destino.y += Math.sin(t * 1.7 + p.x * 1.3) * 0.035;
      } else if (p.zona === "mesa" && p.halo && !this.calma) {
        // Listo para atacar: flota apenas sobre la mesa, impaciente.
        destino.y += 0.08 + Math.sin(t * 3 + p.x) * 0.05;
      }
      if (this.arrastre?.tipo === "mano" && this.arrastre.uid === o.uid && this.arrastre.movio) {
        o.vuelo = null;
        destino.copy(this.arrastre.punto).add(new THREE.Vector3(0, 0.9, 0));
        escala = 0.95;
      }
      o.grupo.position.lerp(destino, k);
      if (o.embestida) {
        const f = (ahora - o.embestida.t0) / (this.calma ? 300 : 560);
        if (f >= 1) {
          o.embestida = null;
        } else {
          const c = curvaEmbestida(f);
          o.grupo.position.addScaledVector(o.embestida.dir, c.avance * 0.55);
          o.grupo.position.y += c.altura * 0.9;
          // Se inclina hacia delante al golpear.
          o.grupo.children[0].rotation.x += c.avance * 0.25 * Math.sign(o.embestida.dir.z || 1);
        }
      }
      if (o.temblor !== null) {
        const f = (ahora - o.temblor) / 320;
        if (f >= 1) {
          o.temblor = null;
        } else {
          o.grupo.position.x += Math.sin(f * 40) * 0.06 * (1 - f);
        }
      }
      const s = THREE.MathUtils.lerp(o.grupo.scale.x, escala, k);
      let pulso = 1;
      if (o.aterrizaje !== null) {
        const f = (ahora - o.aterrizaje) / 520;
        if (f >= 1) {
          o.aterrizaje = null;
        } else if (!this.calma) {
          pulso = pulsoAterrizaje(f);
        }
      }
      o.grupo.scale.setScalar(s);
      if (pulso !== 1) {
        o.grupo.scale.set(s * pulso, s, s * (2 - pulso));
      }
      const interior = o.grupo.children[0];
      interior.rotation.x = THREE.MathUtils.lerp(interior.rotation.x, -Math.PI / 2 + p.inclinacion, k);
      interior.rotation.y = THREE.MathUtils.lerp(interior.rotation.y, p.dorso ? Math.PI : 0, k);
      o.grupo.rotation.y = THREE.MathUtils.lerp(o.grupo.rotation.y, p.giro, k);
      const brillo = o.vuelo ? this.volar(o, o.vuelo, destino, ahora) : 0;
      if (p.zona === "hiatus" && !p.interactivo && !o.vuelo) {
        const tope = this.estado?.jugadores[p.dueno].hiatus.at(-1);
        if (!tope || !this.cartas.get(tope.uid)?.vuelo) {
          this.quitar(o);
          continue;
        }
      }
      // halo
      let color = p.halo;
      let opacidad = p.halo ? (this.calma ? 0.58 : 0.35 + Math.sin(t * 4) * 0.09) : 0;
      if (p.halo && !o.vuelo && !o.saliendo && !this.ui.arrastrando) {
        this.magia.auras.marcar(o.grupo.position, o.grupo.scale.x, p.halo, t);
      }
      if (o.destello !== null) {
        const f = (ahora - o.destello) / 700;
        if (f >= 1) {
          o.destello = null;
        } else if (f >= 0) {
          color = o.colorDestello;
          opacidad = Math.max(opacidad, 1 - f);
        }
      }
      if (color) {
        o.halo.material.color.set(color);
      }
      o.halo.material.opacity = o.vuelo ? 0 : THREE.MathUtils.lerp(o.halo.material.opacity, opacidad, Math.min(1, k * 2));
      // Sombra: se separa y aclara cuanto más alta va la carta.
      const altura = Math.max(0, o.grupo.position.y);
      o.sombra.position.set(o.grupo.position.x, 0.012, o.grupo.position.z + altura * 0.12);
      o.sombra.rotation.z = -o.grupo.rotation.y;
      o.sombra.scale.setScalar(o.grupo.scale.x * (1 + altura * 0.22));
      o.sombra.material.opacity =
        (o.saliendo !== null ? 0 : 0.62) * THREE.MathUtils.clamp(1 - altura / 3.2, 0.15, 1);
      o.frente.material.uniforms.uTiempo.value = this.calma ? 0 : t;
      o.frente.material.uniforms.uRealce.value = brillo + (this.ui.encima === o.uid ? 0.06 : 0);
    }
    for (let i = this.flotantes.length - 1; i >= 0; i--) {
      const f = this.flotantes[i];
      const edad = (ahora - f.t0) / (f.golpe ? 1300 : 1100);
      if (edad >= 1) {
        this.escena.remove(f.sprite);
        f.sprite.material.map?.dispose();
        f.sprite.material.dispose();
        this.flotantes.splice(i, 1);
        continue;
      }
      // Rebote de entrada (0 → 18 %), quieto para leerse y luego sube y se apaga.
      const entrada = Math.min(1, edad / 0.18);
      const c1 = 2.4;
      const x = entrada - 1;
      const k = this.calma ? 1 : 0.3 + 0.7 * (1 + (c1 + 1) * x * x * x + c1 * x * x);
      f.sprite.scale.set(f.escala.x * k, f.escala.y * k, 1);
      const sube = Math.max(0, edad - 0.45) / 0.55;
      f.sprite.position.copy(f.base).add(new THREE.Vector3(0, sube * 0.8, 0));
      f.sprite.material.opacity = 1 - Math.pow(sube, 2);
    }
    for (let i = this.chispas.length - 1; i >= 0; i--) {
      const c = this.chispas[i];
      const edad = (ahora - c.t0) / c.vida;
      if (edad >= 1) {
        this.escena.remove(c.puntos);
        c.puntos.geometry.dispose();
        (c.puntos.material as THREE.PointsMaterial).dispose();
        this.chispas.splice(i, 1);
        continue;
      }
      const pos = c.puntos.geometry.getAttribute("position") as THREE.BufferAttribute;
      for (let j = 0; j < pos.count; j++) {
        c.vel[j * 3 + 1] -= 6 * dt;
        pos.setXYZ(j, pos.getX(j) + c.vel[j * 3] * dt, Math.max(0.02, pos.getY(j) + c.vel[j * 3 + 1] * dt), pos.getZ(j) + c.vel[j * 3 + 2] * dt);
      }
      pos.needsUpdate = true;
      (c.puntos.material as THREE.PointsMaterial).opacity = 1 - edad * edad;
    }
    this.escenario.animar(this.calma ? 0 : t, dt, this.estado?.activo === 1 ? -1 : 1, this.calma);
    this.escritorio.animar(this.calma ? 0 : t);
    this.magia.animar(ahora, this.camara);
    this.actualizarFlecha();
    this.renderer.render(this.escena, this.camara);
  };

  private quitar(o: ObjCarta) {
    this.escena.remove(o.grupo);
    o.textura.dispose();
    o.frente.material.dispose();
    o.dorso.material.dispose();
    o.halo.material.dispose();
    this.escena.remove(o.sombra);
    o.sombra.material.dispose();
    this.cartas.delete(o.uid);
  }

  private actualizarFlecha() {
    const a = this.arrastre;
    const e = this.estado;
    const mat = (this.flecha.getObjectByName("punta") as THREE.Mesh).material as THREE.MeshBasicMaterial;
    let desdeO: ObjCarta | undefined;
    let hasta: THREE.Vector3;
    let rotulo = "";
    let colorRotulo: string = COLORES.atacante;
    if (a && a.tipo === "ataque" && a.movio && e) {
      // mad: quien ataca elige el blanco. Sobre una carta rival válida, la flecha se engancha a
      // ella; en el lado rival, a sus PV solo si no le quedan bloqueantes (marco de metal).
      desdeO = this.cartas.get(a.uid);
      const n = ataqueEfectivo(e, a.uid);
      const blancos = blancosDeAtaque(e, a.uid);
      const destino = destinoDeAtaque(blancos, this.ui.encima, a.punto.z);
      const blanco = destino ? this.cartas.get(destino) : undefined;
      if (blanco) {
        hasta = blanco.grupo.position.clone();
        const vuelta = ataqueEfectivo(e, blanco.uid);
        rotulo = vuelta > 0 ? `Pelean: le haces ${n}, te devuelve ${vuelta}` : `Pelean: le haces ${n}`;
      } else if (destino === null) {
        hasta = this.puntoDeJugador(1);
        rotulo = `Atacas a sus PV: −${n}`;
      } else {
        hasta = a.punto.clone();
        rotulo = blancos.includes(null) ? "Suelta sobre una carta rival o en su lado" : "Suéltalo sobre una carta dorada";
        colorRotulo = PALETA.bruma;
      }
      mat.opacity = 0.9;
    } else if (e?.pendiente?.tipo === "respuesta") {
      // Ataque declarado, a la espera de una posible Clipped: la flecha ya apunta a su blanco.
      desdeO = this.cartas.get(e.pendiente.atacante);
      const def = e.pendiente.defensor;
      const n = ataqueEfectivo(e, e.pendiente.atacante);
      const blanco = e.pendiente.objetivo ? this.cartas.get(e.pendiente.objetivo) : undefined;
      hasta = blanco ? blanco.grupo.position.clone() : this.puntoDeJugador(def);
      if (def === 1 && !blanco) {
        rotulo = `Al rival: −${n} PV`;
      }
      mat.opacity = this.calma ? 0.8 : 0.55 + 0.4 * (0.5 + 0.5 * Math.sin(performance.now() / 160));
    } else {
      this.flecha.visible = false;
      this.fijarRotulo("", "");
      return;
    }
    const o = desdeO;
    if (!o) {
      this.flecha.visible = false;
      this.fijarRotulo("", "");
      return;
    }
    const desde = o.grupo.position.clone().setY(0.4);
    hasta.setY(0.4);
    const dir = hasta.clone().sub(desde);
    const largo = dir.length();
    if (largo < 0.2) {
      this.flecha.visible = false;
      this.fijarRotulo("", "");
      return;
    }
    this.flecha.visible = true;
    this.trazarArco(desde, hasta);
    // El rótulo va a medio camino del arco: junto al objetivo tapaba la mano o el indicador de turno.
    this.fijarRotulo(rotulo, colorRotulo, desde.clone().lerp(hasta, 0.42));
  }

  // --- entrada ----------------------------------------------------------------------------

  private leerPuntero(ev: PointerEvent) {
    const r = this.renderer.domElement.getBoundingClientRect();
    this.puntero.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
    this.raycaster.setFromCamera(this.puntero, this.camara);
  }

  private cartaBajoPuntero(excluir?: string): ObjCarta | null {
    const mallas: THREE.Object3D[] = [];
    for (const o of this.cartas.values()) {
      if (o.grupo.visible && o.saliendo === null && o.puesto.interactivo && o.uid !== excluir) {
        mallas.push(o.frente, o.dorso);
      }
    }
    const hit = this.raycaster.intersectObjects(mallas, false)[0];
    return hit ? (this.cartas.get(hit.object.userData.uid as string) ?? null) : null;
  }

  private puntoEnMesa(altura = 0): THREE.Vector3 {
    const plano = new THREE.Plane(new THREE.Vector3(0, 1, 0), -altura);
    const punto = new THREE.Vector3();
    return this.raycaster.ray.intersectPlane(plano, punto) ?? punto;
  }

  private alPulsar = (ev: PointerEvent) => {
    const e = this.estado;
    if (!e) {
      return;
    }
    this.leerPuntero(ev);
    const o = this.cartaBajoPuntero();
    if (!o) {
      return;
    }
    const inicio = new THREE.Vector2(ev.clientX, ev.clientY);
    const punto = this.puntoEnMesa(0.6);
    const p = o.puesto;
    const tactil = ev.pointerType !== "mouse";
    if (p.dueno === 0 && p.zona === "mano" && e.fase === "juego") {
      this.arrastre = { tipo: "mano", uid: o.uid, inicio, punto, movio: false, tactil };
    } else if (p.dueno === 0 && p.zona === "mesa") {
      this.arrastre = { tipo: e.pendiente ? "toque" : "ataque", uid: o.uid, inicio, punto, movio: false, tactil };
    } else {
      this.arrastre = { tipo: "toque", uid: o.uid, inicio, punto, movio: false, tactil };
    }
    this.cb.encima(null);
    this.cb.tomar();
    this.renderer.domElement.setPointerCapture(ev.pointerId);
    // Mantener pulsado sin mover = leer la carta ampliada (en el teléfono no hay «pasar por encima»).
    this.cancelarPulsacion();
    const uid = o.uid;
    this.pulsacion = setTimeout(() => {
      const a = this.arrastre;
      if (a && a.uid === uid && !a.movio) {
        a.inspeccion = true;
        navigator.vibrate?.(12);
        this.cb.inspeccionar(uid);
      }
    }, 420);
  };

  private alMover = (ev: PointerEvent) => {
    this.leerPuntero(ev);
    const a = this.arrastre;
    if (a) {
      a.punto = this.puntoEnMesa(a.tipo === "mano" ? 0.6 : 0);
      if (!a.movio && a.inicio.distanceTo(new THREE.Vector2(ev.clientX, ev.clientY)) > 8) {
        a.movio = true;
        if (a.tipo === "mano" || a.tipo === "ataque") {
          this.ui.arrastrando = a.uid;
          this.sincronizar();
        }
      }
    }
    const o = this.cartaBajoPuntero(a && a.tipo !== "toque" ? a.uid : undefined);
    const uid = o?.uid ?? null;
    if (uid !== this.ui.encima) {
      this.ui.encima = uid;
      // El blanco del arrastre se sigue calculando aunque no haya una carta ampliada.
      const centro = !a && ev.pointerType === "mouse" && o && !o.puesto.dorso ? this.proyectar(o.uid) : null;
      this.cb.encima(centro && uid ? { uid, ...centro } : null);
      this.sincronizar();
    }
    this.renderer.domElement.style.cursor = o?.puesto.interactivo ? "pointer" : "default";
  };

  private cancelarPulsacion() {
    if (this.pulsacion) {
      clearTimeout(this.pulsacion);
      this.pulsacion = null;
    }
  }

  private alSoltar = (ev: PointerEvent) => {
    const a = this.arrastre;
    this.arrastre = null;
    this.ui.arrastrando = null;
    this.ui.encima = null;
    this.cancelarPulsacion();
    if (a?.inspeccion) {
      this.sincronizar();
      return;
    }
    if (!a || !this.estado) {
      this.sincronizar();
      return;
    }
    this.leerPuntero(ev);
    const e = this.estado;
    if (a.tipo === "mano" && a.movio) {
      const carta = e.jugadores[0].mano.find((c) => c.uid === a.uid);
      const destino = this.cartaBajoPuntero(a.uid);
      const punto = this.puntoEnMesa(0);
      if (carta) {
        const def = defDe(e, carta.def);
        if (def.objetivo !== "ninguno") {
          if (destino && destino.puesto.zona === "mesa") {
            this.cb.jugar(a.uid, destino.uid);
          }
        } else if (punto.z < this.zonas.mano[0] - 1.1) {
          this.cb.jugar(a.uid);
        }
      }
    } else if (a.tipo === "ataque" && a.movio) {
      // El último movimiento puede no coincidir con la posición final de pointerup.
      const carta = this.cartaBajoPuntero(a.uid);
      const destino = destinoDeAtaque(blancosDeAtaque(e, a.uid), carta?.uid ?? null, this.puntoEnMesa().z);
      if (destino === null) {
        this.cb.atacar(a.uid);
      } else if (destino !== undefined) {
        this.cb.atacar(a.uid, destino);
      }
    } else if (!a.movio) {
      const o = this.cartas.get(a.uid);
      if (o && o.puesto.dueno === 0 && o.puesto.zona === "mesa" && !e.pendiente) {
        this.cb.habilidad(a.uid);
      } else if (o && a.tactil) {
        // En táctil, tocar una carta sin otra acción (mano, rival, Hiatus, Escenario) la amplía.
        this.cb.inspeccionar(a.uid);
      }
    }
    this.sincronizar();
  };

  private alCancelar = () => {
    this.cancelarPulsacion();
    this.arrastre = null;
    this.ui.arrastrando = null;
    this.ui.encima = null;
    this.sincronizar();
  };

  private alSalir = () => {
    if (!this.arrastre && this.ui.encima) {
      this.ui.encima = null;
      this.cb.encima(null);
      this.sincronizar();
    }
  };

  /** Punto de pantalla (px CSS) de una carta: lo usan las pruebas de navegador. */
  proyectar(uid: string): { x: number; y: number } | null {
    const o = this.cartas.get(uid);
    if (!o) {
      return null;
    }
    return this.proyectarPunto(o.grupo.position.x, o.grupo.position.y, o.grupo.position.z);
  }

  /** Punto de pantalla del medio de la mesa de un jugador: ahí se suelta una carta (0) o un ataque directo (1). */
  proyectarLado(j: 0 | 1): { x: number; y: number } {
    const p = j === 0 ? new THREE.Vector3(0, 0, this.zonas.mesa[0]) : this.puntoDeJugador(1);
    return this.proyectarPunto(p.x, p.y, p.z);
  }

  proyectarPunto(x: number, y: number, z: number): { x: number; y: number } {
    const v = new THREE.Vector3(x, y, z).project(this.camara);
    const r = this.renderer.domElement.getBoundingClientRect();
    return { x: r.left + ((v.x + 1) / 2) * r.width, y: r.top + ((1 - v.y) / 2) * r.height };
  }

  destruir() {
    this.vivo = false;
    cancelAnimationFrame(this.cuadro);
    this.observador.disconnect();
    for (const { sprite } of this.flotantes) {
      sprite.material.map?.dispose();
      sprite.material.dispose();
    }
    for (const { puntos } of this.chispas) {
      puntos.geometry.dispose();
      (puntos.material as THREE.PointsMaterial).dispose();
    }
    this.magia.destruir();
    this.reloj.dispose();
    for (const o of [...this.cartas.values()]) {
      this.quitar(o);
    }
    for (const mazo of this.mazos) {
      mazo.geometry.dispose();
      mazo.material.forEach((material) => material.dispose());
    }
    this.canto.dispose();
    this.texDorso.forEach((t) => t.dispose());
    this.geoCarta.dispose();
    this.geoHalo.dispose();
    this.geoSombra.dispose();
    this.texHalo.dispose();
    this.texSombra.dispose();
    this.escenario.destruir();
    this.escritorio.destruir();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
