// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
import * as THREE from "three";
import { Auras } from "./aura-3d";

const TONOS = {
  invocacion: "#66ffe1",
  escudo: "#65dfff",
  impacto: "#ff658f",
  cura: "#67ffc9",
  habilidad: "#d397ff",
  despedida: "#f9adff",
  cometa: "#ff95be",
  estrella: "#ffe2a3",
};

type Motivo = keyof typeof TONOS;
type Aparicion = {
  plano: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  motivo: Motivo;
  inicio: number;
  vida: number;
  origen: THREE.Vector3;
  destino?: THREE.Vector3;
};

/** El brillo se pinta una vez por motivo. Todos los destellos comparten las mismas texturas. */
function pintar(motivo: Motivo) {
  const lienzo = document.createElement("canvas");
  lienzo.width = lienzo.height = 384;
  const ctx = lienzo.getContext("2d") as CanvasRenderingContext2D;
  ctx.translate(192, 192);
  const tono = TONOS[motivo];
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  ctx.shadowColor = tono;
  ctx.shadowBlur = 13;
  ctx.strokeStyle = tono;
  ctx.fillStyle = "#fff6ce";

  function trazo(camino: Path2D, ancho = 8) {
    ctx.lineWidth = ancho;
    ctx.stroke(camino);
    ctx.save();
    ctx.strokeStyle = "#fff7df";
    ctx.lineWidth = ancho * 0.36;
    ctx.stroke(camino);
    ctx.restore();
  }

  function estrella(x: number, y: number, r: number) {
    ctx.beginPath();
    ctx.moveTo(x, y - r);
    ctx.quadraticCurveTo(x, y, x + r * 0.8, y);
    ctx.quadraticCurveTo(x, y, x, y + r);
    ctx.quadraticCurveTo(x, y, x - r * 0.8, y);
    ctx.quadraticCurveTo(x, y, x, y - r);
    ctx.fill();
  }

  if (motivo === "estrella" || motivo === "cometa") {
    const halo = ctx.createRadialGradient(0, 0, 0, 0, 0, 182);
    halo.addColorStop(0, "#fffce3");
    halo.addColorStop(0.27, tono);
    halo.addColorStop(1, tono + "00");
    ctx.fillStyle = halo;
    ctx.fillRect(-192, -192, 384, 384);
    ctx.fillStyle = "#ffffff";
    estrella(0, 0, 165);
  } else {
    for (let i = 0; i < 12; i++) {
      ctx.rotate(Math.PI / 6);
      estrella(0, -145, i % 3 === 0 ? 24 : 10);
    }
    switch (motivo) {
      case "escudo": {
        // Escudo con orejas, diadema y cápsulas de auriculares.
        const borde = new Path2D("M-94 -89 L-44 -64 Q0 -82 44 -64 L94 -89 V-8 Q94 67 0 110 Q-94 67 -94 -8 Z");
        ctx.fillStyle = "#1b65b77a";
        ctx.fill(borde);
        trazo(borde, 12);
        trazo(new Path2D("M-55 7 A55 55 0 0 1 55 7 M-55 5 V28 M55 5 V28"), 14);
        ctx.fillStyle = "#fffbd9";
        estrella(0, 13, 39);
        break;
      }
      case "cura":
        trazo(new Path2D("M0 96 C-185 -37 -44 -131 0 -58 C44 -131 185 -37 0 96 Z"), 13);
        trazo(new Path2D("M-29 0 H29 M0 -29 V29"), 17);
        break;
      case "impacto":
        trazo(new Path2D("M-131 108 Q-19 -33 135 -110 Q47 -43 -131 108 M-86 -91 L96 80"), 12);
        estrella(0, 0, 76);
        break;
      case "habilidad":
        trazo(new Path2D("M-42 45 V-59 L71 -85 V14 M-42 -32 L71 -58"), 13);
        for (const x of [-66, 47]) {
          ctx.beginPath();
          ctx.ellipse(x, x < 0 ? 49 : 18, 30, 21, -0.4, 0, Math.PI * 2);
          ctx.fill();
        }
        break;
    }
  }
  const textura = new THREE.CanvasTexture(lienzo);
  textura.colorSpace = THREE.SRGBColorSpace;
  return textura;
}

/** Los efectos usan coordenadas de mesa y quedan debajo de las cifras de daño y de la flecha. */
export class Magia {
  private readonly geometria = new THREE.PlaneGeometry(1, 1);
  private readonly texturas = new Map<Motivo, THREE.CanvasTexture>();
  private readonly activas: Aparicion[] = [];

  readonly auras: Auras;

  constructor(private escena: THREE.Scene, private calma: boolean) {
    this.auras = new Auras(escena, calma);
  }

  private textura(motivo: Motivo) {
    const existente = this.texturas.get(motivo);
    if (existente) {
      return existente;
    }
    const mapa = pintar(motivo);
    this.texturas.set(motivo, mapa);
    return mapa;
  }

  /** Las partículas de rareza usan la misma estrella de la estela. */
  brillo() {
    return this.textura("estrella");
  }

  /** Una ráfaga de efectos de área no debe generar objetos sin límite. */
  emitir(motivo: Motivo, origen: THREE.Vector3, retraso = 0, destino?: THREE.Vector3) {
    if (this.calma || this.activas.length >= 32) {
      return;
    }
    if (motivo === "invocacion" || motivo === "despedida") {
      this.auras.emitir(motivo === "invocacion" ? "ascenso" : "portal", origen, TONOS[motivo], 1.12, 1050, retraso);
      return;
    }
    if (!destino) {
      const forma = motivo === "escudo" ? "barrera" : motivo === "impacto" ? "estallido" : "ascenso";
      this.auras.emitir(forma, origen, TONOS[motivo], forma === "estallido" ? 1.32 : 0.96, forma === "estallido" ? 580 : 930, retraso);
    }
    const material = new THREE.MeshBasicMaterial({
      map: this.textura(motivo),
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: motivo === "escudo" ? THREE.NormalBlending : THREE.AdditiveBlending,
    });
    const plano = new THREE.Mesh(this.geometria, material);
    plano.visible = false;
    plano.renderOrder = 6;
    this.escena.add(plano);
    const vida = destino ? 270 : motivo === "impacto" ? 510 : 940;
    this.activas.push({ plano, motivo, origen: origen.clone(), destino: destino?.clone(), inicio: performance.now() + retraso, vida });
  }

  /** Las estrellas recorren la misma parábola con desfase para dibujar una estela tras el cometa. */
  lanzar(origen: THREE.Vector3, destino: THREE.Vector3) {
    this.emitir("cometa", origen, 0, destino);
    for (let i = 1; i <= 5; i++) {
      this.emitir("estrella", origen, i * 22, destino);
    }
  }

  animar(ahora: number, camara: THREE.Camera) {
    this.auras.animar(ahora);
    for (let i = this.activas.length - 1; i >= 0; i--) {
      const { plano, motivo, origen, destino, inicio, vida } = this.activas[i];
      const t = (ahora - inicio) / vida;
      if (t < 0) {
        continue;
      }
      if (t >= 1) {
        plano.removeFromParent();
        plano.material.dispose();
        this.activas.splice(i, 1);
        continue;
      }
      plano.visible = true;
      const pulso = Math.sin(Math.PI * t);
      plano.position.copy(origen);
      plano.quaternion.copy(camara.quaternion);
      if (destino) {
        plano.position.lerp(destino, t);
        plano.position.y += 0.28 + 0.86 * pulso;
        plano.material.opacity = Math.min(1, pulso * 3);
        plano.scale.setScalar(motivo === "cometa" ? 0.86 : 0.29);
        plano.rotateZ(t * Math.PI);
        continue;
      }
      const escala = motivo === "impacto" ? 2.1 : 1.48;
      plano.position.y += 0.34 + t * 0.44;
      plano.position.z += 0.19;
      plano.rotateZ(0.09 * Math.sin(t * 6.28));
      plano.scale.setScalar(escala * (1 - 0.7 * Math.exp(-10 * t) + pulso * 0.12));
      plano.material.opacity = Math.min(1, t * 9) * (1 - t ** 2);
    }
  }

  destruir() {
    for (const { plano } of this.activas) {
      plano.removeFromParent();
      plano.material.dispose();
    }
    this.activas.length = 0;
    this.auras.destruir();
    this.geometria.dispose();
    this.texturas.forEach((textura) => textura.dispose());
    this.texturas.clear();
  }
}
