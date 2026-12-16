// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/**
 * Escritorio gamer alrededor de la mesa (mad, 2026-12-16): «objetos de vtubers, como un escritorio
 * gamer donde haya un teclado mecánico iluminado, un micrófono iluminado…».
 *
 * Va en los márgenes que deja libres el HUD en escritorio (izquierda: teclado; derecha: micrófono;
 * fondo: auriculares con orejas de gato, lata de energética y tira LED). Posiciones medidas con
 * capturas a 1440×900: lo alto se abre hacia fuera por la perspectiva, así que el micro va más
 * adentro que el teclado (más afuera, la cápsula se salía de la pantalla). En el teléfono de pie
 * no se ve (la cámara encuadra solo la zona de juego), así que ni se crea.
 *
 * Igual que el plató, todo es MeshBasic sin luces reales: el «brillo» es color pintado y halos
 * aditivos, con coste fijo. Lo único que se anima es el arcoíris del teclado (un InstancedMesh:
 * una sola llamada de dibujo para todas las teclas) y el pulso del micro.
 */
import * as THREE from "three";

import { PALETA } from "./escenario-3d";

export type Escritorio = {
  grupo: THREE.Group;
  animar(t: number): void;
  destruir(): void;
};

/** Halo redondo suave (para el «glow» bajo el teclado y detrás del micro). */
function texturaBrillo(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const ctx = c.getContext("2d") as CanvasRenderingContext2D;
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, "rgba(255,255,255,0.9)");
  g.addColorStop(0.4, "rgba(255,255,255,0.35)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Rejilla del micrófono: rayas claras sobre metal oscuro, con un brillo vertical. */
function texturaRejilla(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext("2d") as CanvasRenderingContext2D;
  const g = ctx.createLinearGradient(0, 0, 128, 0);
  g.addColorStop(0, "#2a2140");
  g.addColorStop(0.45, "#8f86b0");
  g.addColorStop(0.55, "#c9c1e6");
  g.addColorStop(1, "#231a38");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillStyle = "rgba(10,6,22,0.55)";
  for (let y = 0; y < 128; y += 6) {
    ctx.fillRect(0, y, 128, 2);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

/** Etiqueta de la lata de energética. */
function texturaLata(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext("2d") as CanvasRenderingContext2D;
  const g = ctx.createLinearGradient(0, 0, 256, 0);
  g.addColorStop(0, "#1b1030");
  g.addColorStop(0.5, "#3a2366");
  g.addColorStop(1, "#1b1030");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 128);
  ctx.fillStyle = PALETA.menta;
  ctx.font = "900 54px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("HYPE", 128, 60);
  ctx.fillStyle = PALETA.coral;
  ctx.fillRect(0, 100, 256, 8);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function crearEscritorio(): Escritorio {
  const grupo = new THREE.Group();
  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];
  const texs: THREE.Texture[] = [];
  const geo = <G extends THREE.BufferGeometry>(g: G) => (geos.push(g), g);
  const mat = <M extends THREE.Material>(m: M) => (mats.push(m), m);
  const brillo = texturaBrillo();
  texs.push(brillo);

  const halo = (color: string, ancho: number, fondo: number, opacidad: number) => {
    const m = new THREE.Mesh(
      geo(new THREE.PlaneGeometry(ancho, fondo)),
      mat(
        new THREE.MeshBasicMaterial({
          map: brillo,
          color,
          transparent: true,
          opacity: opacidad,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      ),
    );
    m.rotation.x = -Math.PI / 2;
    return m;
  };

  // --- Teclado mecánico RGB (columna izquierda) ----------------------------------------------
  const teclado = new THREE.Group();
  const caja = new THREE.Mesh(geo(new THREE.BoxGeometry(3.4, 0.16, 1.25)), mat(new THREE.MeshBasicMaterial({ color: "#1a1030" })));
  caja.position.y = 0.08;
  const marco = new THREE.Mesh(geo(new THREE.BoxGeometry(3.3, 0.02, 1.15)), mat(new THREE.MeshBasicMaterial({ color: "#2d1d4f" })));
  marco.position.y = 0.17;
  teclado.add(caja, marco);
  const FILAS = 5;
  const COLS = 14;
  const teclas = new THREE.InstancedMesh(
    geo(new THREE.BoxGeometry(0.19, 0.1, 0.18)),
    mat(new THREE.MeshBasicMaterial({ color: "#ffffff" })),
    FILAS * COLS,
  );
  const m4 = new THREE.Matrix4();
  for (let f = 0; f < FILAS; f++) {
    for (let c = 0; c < COLS; c++) {
      // La barra espaciadora: una tecla ancha en la fila de abajo (el resto de esa fila, normal).
      const ancho = f === FILAS - 1 && c === 6 ? 5 : 1;
      m4.makeScale(ancho, 1, 1).setPosition(-1.5 + c * 0.23 + (f % 2) * 0.05, 0.22, -0.45 + f * 0.225);
      teclas.setMatrixAt(f * COLS + c, m4);
    }
  }
  teclas.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(FILAS * COLS * 3), 3);
  teclado.add(teclas);
  const bajoTeclado = halo(PALETA.bruma, 4.6, 2.4, 0.5);
  bajoTeclado.position.y = 0.01;
  teclado.add(bajoTeclado);
  teclado.position.set(-7.7, 0, -0.8);
  teclado.scale.setScalar(0.85);
  teclado.rotation.y = 0.2;
  grupo.add(teclado);

  // --- Micrófono de condensador con aro LED (columna derecha) --------------------------------
  const micro = new THREE.Group();
  const metal = mat(new THREE.MeshBasicMaterial({ color: "#3b2f5c" }));
  const pie = new THREE.Mesh(geo(new THREE.CylinderGeometry(0.42, 0.48, 0.1, 32)), metal);
  pie.position.y = 0.05;
  const barra = new THREE.Mesh(geo(new THREE.CylinderGeometry(0.045, 0.045, 1.3, 12)), metal);
  barra.position.y = 0.7;
  const rejilla = texturaRejilla();
  texs.push(rejilla);
  const capsula = new THREE.Mesh(
    geo(new THREE.CapsuleGeometry(0.26, 0.6, 8, 24)),
    mat(new THREE.MeshBasicMaterial({ map: rejilla })),
  );
  capsula.position.y = 1.75;
  const aroMat = mat(new THREE.MeshBasicMaterial({ color: PALETA.coral }));
  const aro = new THREE.Mesh(geo(new THREE.TorusGeometry(0.29, 0.035, 10, 40)), aroMat);
  aro.rotation.x = Math.PI / 2;
  aro.position.y = 1.42;
  const soporte = new THREE.Mesh(geo(new THREE.TorusGeometry(0.4, 0.03, 8, 40, Math.PI * 1.4)), metal);
  soporte.position.y = 1.75;
  soporte.rotation.z = Math.PI * 0.8;
  const resplandor = new THREE.Sprite(
    mat(
      new THREE.SpriteMaterial({
        map: brillo,
        color: PALETA.coral,
        transparent: true,
        opacity: 0.55,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    ),
  );
  resplandor.scale.set(2.2, 2.2, 1);
  resplandor.position.y = 1.6;
  const bajoMicro = halo(PALETA.coral, 2.2, 2.2, 0.35);
  bajoMicro.position.y = 0.01;
  micro.add(bajoMicro, pie, barra, resplandor, capsula, aro, soporte);
  micro.position.set(6.5, 0, -0.5);
  micro.scale.setScalar(0.8);
  grupo.add(micro);

  // --- Auriculares con orejas de gato (fondo derecha) ----------------------------------------
  const cascos = new THREE.Group();
  const lila = mat(new THREE.MeshBasicMaterial({ color: "#2a1d48" }));
  const diadema = new THREE.Mesh(geo(new THREE.TorusGeometry(0.55, 0.07, 10, 32, Math.PI)), lila);
  diadema.rotation.x = -Math.PI / 2;
  const orejaLuz = mat(new THREE.MeshBasicMaterial({ color: PALETA.menta }));
  for (const lado of [-1, 1]) {
    const copa = new THREE.Mesh(geo(new THREE.CylinderGeometry(0.26, 0.26, 0.2, 24)), lila);
    copa.position.set(lado * 0.55, 0.1, 0);
    const anillo = new THREE.Mesh(geo(new THREE.TorusGeometry(0.2, 0.03, 8, 24)), orejaLuz);
    anillo.rotation.x = Math.PI / 2;
    anillo.position.set(lado * 0.55, 0.21, 0);
    const gato = new THREE.Mesh(geo(new THREE.ConeGeometry(0.13, 0.3, 4)), orejaLuz);
    gato.position.set(lado * 0.3, 0.15, -0.5);
    gato.rotation.x = -Math.PI / 2.4;
    cascos.add(copa, anillo, gato);
  }
  cascos.add(diadema);
  const bajoCascos = halo(PALETA.menta, 1.8, 1.4, 0.3);
  cascos.add(bajoCascos);
  cascos.position.set(-5.2, 0.02, -4.4);
  cascos.rotation.y = 0.4;
  grupo.add(cascos);

  // --- Lata de energética (fondo izquierda) ---------------------------------------------------
  const etiqueta = texturaLata();
  texs.push(etiqueta);
  const lata = new THREE.Mesh(
    geo(new THREE.CylinderGeometry(0.22, 0.22, 0.7, 24)),
    mat(new THREE.MeshBasicMaterial({ map: etiqueta })),
  );
  lata.position.set(4.1, 0.35, -4.6);
  lata.rotation.y = 0.6;
  const tapa = new THREE.Mesh(geo(new THREE.CylinderGeometry(0.2, 0.22, 0.04, 24)), mat(new THREE.MeshBasicMaterial({ color: "#b9b2d1" })));
  tapa.position.set(4.1, 0.72, -4.6);
  grupo.add(lata, tapa);

  // --- Tira LED en el borde del fondo del escritorio ------------------------------------------
  const tiraMat = mat(new THREE.MeshBasicMaterial({ color: PALETA.bruma, transparent: true, opacity: 0.85 }));
  const tira = new THREE.Mesh(geo(new THREE.BoxGeometry(17.4, 0.04, 0.06)), tiraMat);
  tira.position.set(0, 0.03, -6.05);
  const bajoTira = halo(PALETA.bruma, 18, 1.2, 0.25);
  bajoTira.position.set(0, 0.015, -5.9);
  grupo.add(tira, bajoTira);

  const color = new THREE.Color();
  const coral = new THREE.Color(PALETA.coral);
  const menta = new THREE.Color(PALETA.menta);

  return {
    grupo,
    animar(t) {
      // Ola arcoíris que cruza el teclado en diagonal.
      for (let f = 0; f < FILAS; f++) {
        for (let c = 0; c < COLS; c++) {
          color.setHSL((((c + f) * 0.045 - t * 0.12) % 1 + 1) % 1, 0.85, 0.62);
          teclas.setColorAt(f * COLS + c, color);
        }
      }
      if (teclas.instanceColor) {
        teclas.instanceColor.needsUpdate = true;
      }
      // El aro del micro respira entre coral y menta («en directo»).
      const k = 0.5 + 0.5 * Math.sin(t * 1.6);
      aroMat.color.copy(coral).lerp(menta, k);
      (resplandor.material as THREE.SpriteMaterial).color.copy(aroMat.color);
      (resplandor.material as THREE.SpriteMaterial).opacity = 0.4 + 0.25 * k;
      color.setHSL(((t * 0.05) % 1 + 1) % 1, 0.7, 0.75);
      tiraMat.color.copy(color);
    },
    destruir() {
      geos.forEach((g) => g.dispose());
      mats.forEach((m) => m.dispose());
      texs.forEach((x) => x.dispose());
      teclas.dispose();
    },
  };
}
