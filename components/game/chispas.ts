// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/**
 * Chispas y confeti sobre un lienzo a pantalla completa (apertura de sobres). Un solo bucle que se duerme
 * cuando no queda nada en el aire.
 */
type Chispa = { x: number; y: number; vx: number; vy: number; vida: number; dura: number; tam: number; giro: number; color: string; papel: boolean };

export type Estallido = { x: number; y: number; colores: string[]; n: number; fuerza: number; papel?: boolean; hacia?: "arriba" };

const GRAVEDAD = 900;

export function crearChispas(lienzo: HTMLCanvasElement) {
  const ctx = lienzo.getContext("2d");
  let vivas: Chispa[] = [];
  let cuadro = 0;
  let antes = 0;

  const pintar = (ahora: number) => {
    const dt = Math.min(0.034, (ahora - antes) / 1000);
    antes = ahora;
    const escala = Math.min(2, window.devicePixelRatio || 1);
    const [w, h] = [window.innerWidth, window.innerHeight];
    if (lienzo.width !== w * escala || lienzo.height !== h * escala) {
      lienzo.width = w * escala;
      lienzo.height = h * escala;
    }
    if (!ctx) {
      return;
    }
    ctx.setTransform(escala, 0, 0, escala, 0, 0);
    ctx.clearRect(0, 0, w, h);
    vivas = vivas.filter((c) => (c.vida += dt) < c.dura);
    for (const c of vivas) {
      const roce = Math.exp(-(c.papel ? 2.4 : 3.2) * dt);
      c.vx *= roce;
      c.vy = c.vy * roce + GRAVEDAD * (c.papel ? 0.28 : 0.12) * dt;
      c.x += c.vx * dt + (c.papel ? Math.sin(c.vida * 6 + c.giro) * 0.7 : 0);
      c.y += c.vy * dt;
      const queda = 1 - c.vida / c.dura;
      ctx.save();
      ctx.translate(c.x, c.y);
      ctx.fillStyle = c.color;
      if (c.papel) {
        ctx.globalAlpha = Math.min(1, queda * 3);
        ctx.rotate(c.giro + c.vida * 5);
        ctx.scale(1, Math.cos(c.vida * 9 + c.giro));
        ctx.fillRect(-c.tam, -c.tam * 0.5, c.tam * 2, c.tam);
      } else {
        // Alargada en la dirección en que va: a esta velocidad un punto se vería a saltos.
        ctx.globalCompositeOperation = "lighter";
        ctx.globalAlpha = queda;
        ctx.rotate(Math.atan2(c.vy, c.vx));
        const largo = c.tam + Math.hypot(c.vx, c.vy) * 0.03;
        ctx.beginPath();
        ctx.ellipse(0, 0, largo, c.tam * queda, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
    cuadro = vivas.length ? requestAnimationFrame(pintar) : 0;
  };

  return {
    estallar({ x, y, colores, n, fuerza, papel = false, hacia }: Estallido) {
      for (let i = 0; i < n; i++) {
        const angulo = hacia === "arriba" ? -Math.PI / 2 + (Math.random() - 0.5) * 1.5 : Math.random() * Math.PI * 2;
        const v = fuerza * (0.25 + Math.random() * 0.75);
        vivas.push({
          x,
          y,
          vx: Math.cos(angulo) * v,
          vy: Math.sin(angulo) * v,
          vida: 0,
          dura: papel ? 1.8 + Math.random() * 1.6 : 0.5 + Math.random() * 0.8,
          tam: papel ? 3 + Math.random() * 4 : 1.2 + Math.random() * 2.2,
          giro: Math.random() * 6,
          color: colores[i % colores.length],
          papel,
        });
      }
      if (!cuadro) {
        antes = performance.now();
        cuadro = requestAnimationFrame(pintar);
      }
    },
    parar() {
      cancelAnimationFrame(cuadro);
      cuadro = 0;
      vivas = [];
    },
  };
}
