// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/**
 * Efectos de la apertura de sobres sobre un lienzo a pantalla completa: chispas, confeti, ondas de choque, rayos,
 * líneas de velocidad y energía que se concentra. Un solo bucle que se duerme cuando no queda nada en el aire.
 */
type Particula = {
  tipo: "chispa" | "papel" | "estrella" | "iman";
  x: number;
  y: number;
  vx: number;
  vy: number;
  vida: number;
  dura: number;
  tam: number;
  giro: number;
  color: string;
  /** `iman`: hacia dónde cae, en espiral, y desde qué distancia. */
  a?: { x: number; y: number; radio: number };
};
type Onda = { x: number; y: number; color: string; radio: number; grosor: number; vida: number; dura: number };
type Rayo = { puntos: [number, number][]; color: string; vida: number; dura: number };
type Lineas = { x: number; y: number; color: string; vida: number; dura: number };

export type Punto = { x: number; y: number };
export type Estallido = Punto & { colores: string[]; n: number; fuerza: number; papel?: boolean; hacia?: "arriba" };

const GRAVEDAD = 900;
/** Tope de partículas vivas: en un teléfono modesto, más que esto baja de 60 cuadros. */
const MAXIMO = 900;

const azarEntre = (a: number, b: number) => a + Math.random() * (b - a);

export function centroDe(nodo: Element): Punto {
  const c = nodo.getBoundingClientRect();
  return { x: c.left + c.width / 2, y: c.top + c.height / 2 };
}

export function crearEfectos(lienzo: HTMLCanvasElement) {
  const ctx = lienzo.getContext("2d");
  let vivas: Particula[] = [];
  let ondas: Onda[] = [];
  let rayos: Rayo[] = [];
  let lineas: Lineas[] = [];
  let cuadro = 0;
  let antes = 0;

  const mover = (p: Particula, dt: number) => {
    if (p.tipo === "iman" && p.a) {
      // Cae cada vez más deprisa y gira más cuanto más cerca está.
      const t = p.vida / p.dura;
      const r = p.a.radio * (1 - t * t);
      const angulo = p.giro + t * t * 3.2;
      const [x, y] = [p.a.x + Math.cos(angulo) * r, p.a.y + Math.sin(angulo) * r];
      p.vx = (x - p.x) / dt;
      p.vy = (y - p.y) / dt;
      p.x = x;
      p.y = y;
      return;
    }
    const papel = p.tipo === "papel";
    const roce = Math.exp(-(papel ? 2.2 : p.tipo === "estrella" ? 1.4 : 3) * dt);
    p.vx *= roce;
    p.vy = p.vy * roce + GRAVEDAD * (papel ? 0.3 : p.tipo === "estrella" ? -0.02 : 0.14) * dt;
    p.x += p.vx * dt + (papel ? Math.sin(p.vida * 6 + p.giro) * 0.8 : 0);
    p.y += p.vy * dt;
  };

  const dibujar = (g: CanvasRenderingContext2D, p: Particula) => {
    const queda = 1 - p.vida / p.dura;
    g.save();
    g.translate(p.x, p.y);
    g.fillStyle = p.color;
    if (p.tipo === "papel") {
      g.globalAlpha = Math.min(1, queda * 3);
      g.rotate(p.giro + p.vida * 5);
      g.scale(1, Math.cos(p.vida * 9 + p.giro));
      g.fillRect(-p.tam, -p.tam * 0.5, p.tam * 2, p.tam);
    } else if (p.tipo === "estrella") {
      // Destello de cuatro puntas que se enciende y se apaga.
      const t = p.tam * Math.sin(Math.PI * queda) * 2.6;
      g.globalCompositeOperation = "lighter";
      g.rotate(p.giro * 0.15);
      g.beginPath();
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 2;
        g.lineTo(Math.cos(a) * t, Math.sin(a) * t);
        g.lineTo(Math.cos(a + Math.PI / 4) * t * 0.16, Math.sin(a + Math.PI / 4) * t * 0.16);
      }
      g.fill();
    } else {
      // Alargada en la dirección en que va: a esta velocidad un punto se vería a saltos.
      g.globalCompositeOperation = "lighter";
      g.globalAlpha = p.tipo === "iman" ? Math.min(1, (p.vida / p.dura) * 3) : queda;
      g.rotate(Math.atan2(p.vy, p.vx));
      const largo = p.tam + Math.min(70, Math.hypot(p.vx, p.vy) * 0.035);
      g.beginPath();
      g.ellipse(0, 0, largo, p.tam * (p.tipo === "iman" ? 0.8 : queda), 0, 0, Math.PI * 2);
      g.fill();
    }
    g.restore();
  };

  const pintar = (ahora: number) => {
    const dt = Math.max(0.001, Math.min(0.034, (ahora - antes) / 1000));
    antes = ahora;
    const escala = Math.min(2, window.devicePixelRatio || 1);
    const [w, h] = [window.innerWidth, window.innerHeight];
    if (lienzo.width !== Math.round(w * escala) || lienzo.height !== Math.round(h * escala)) {
      lienzo.width = Math.round(w * escala);
      lienzo.height = Math.round(h * escala);
    }
    if (!ctx) {
      return;
    }
    ctx.setTransform(escala, 0, 0, escala, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const sigue = (o: { vida: number; dura: number }) => (o.vida += dt) < o.dura;
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    lineas = lineas.filter(sigue);
    for (const l of lineas) {
      const queda = 1 - l.vida / l.dura;
      ctx.fillStyle = l.color;
      ctx.globalAlpha = 0.5 * Math.sin(Math.PI * queda);
      const lejos = Math.hypot(w, h);
      for (let i = 0; i < 56; i++) {
        const a = Math.random() * Math.PI * 2;
        const desde = Math.max(w, h) * azarEntre(0.3, 0.55);
        const ancho = azarEntre(0.002, 0.011);
        ctx.beginPath();
        ctx.moveTo(l.x + Math.cos(a) * desde, l.y + Math.sin(a) * desde);
        ctx.lineTo(l.x + Math.cos(a - ancho) * lejos, l.y + Math.sin(a - ancho) * lejos);
        ctx.lineTo(l.x + Math.cos(a + ancho) * lejos, l.y + Math.sin(a + ancho) * lejos);
        ctx.fill();
      }
    }
    ondas = ondas.filter(sigue);
    for (const o of ondas) {
      const t = o.vida / o.dura;
      const r = o.radio * (1 - (1 - t) ** 3);
      ctx.strokeStyle = o.color;
      for (const [grosor, alfa] of [
        [o.grosor * 3, 0.16],
        [o.grosor, 0.85],
      ]) {
        ctx.globalAlpha = alfa * (1 - t);
        ctx.lineWidth = Math.max(0.5, grosor * (1 - t));
        ctx.beginPath();
        ctx.arc(o.x, o.y, r, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    rayos = rayos.filter(sigue);
    ctx.lineJoin = "round";
    for (const r of rayos) {
      const queda = 1 - r.vida / r.dura;
      ctx.beginPath();
      r.puntos.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      for (const [color, grosor, alfa] of [
        [r.color, 13, 0.25],
        [r.color, 5, 0.8],
        ["#ffffff", 2, 1],
      ] as const) {
        ctx.strokeStyle = color;
        ctx.lineWidth = grosor * queda;
        ctx.globalAlpha = alfa * queda;
        ctx.stroke();
      }
    }
    ctx.restore();
    vivas = vivas.filter(sigue);
    for (const p of vivas) {
      mover(p, dt);
      dibujar(ctx, p);
    }
    cuadro = vivas.length || ondas.length || rayos.length || lineas.length ? requestAnimationFrame(pintar) : 0;
  };

  const despertar = () => {
    if (!cuadro) {
      antes = performance.now();
      cuadro = requestAnimationFrame(pintar);
    }
  };
  const soltar = (p: Particula) => {
    if (vivas.length < MAXIMO) {
      vivas.push(p);
    }
  };

  return {
    estallar({ x, y, colores, n, fuerza, papel = false, hacia }: Estallido) {
      for (let i = 0; i < n; i++) {
        const angulo = hacia === "arriba" ? -Math.PI / 2 + azarEntre(-0.75, 0.75) : Math.random() * Math.PI * 2;
        const v = fuerza * azarEntre(0.2, 1);
        const estrella = !papel && i % 5 === 0;
        soltar({
          tipo: papel ? "papel" : estrella ? "estrella" : "chispa",
          x,
          y,
          vx: Math.cos(angulo) * v,
          vy: Math.sin(angulo) * v,
          vida: 0,
          dura: papel ? azarEntre(1.8, 3.4) : estrella ? azarEntre(0.7, 1.5) : azarEntre(0.5, 1.3),
          tam: papel ? azarEntre(3, 7) : estrella ? azarEntre(3, 8) : azarEntre(1.2, 3.6),
          giro: Math.random() * 6,
          color: colores[i % colores.length],
        });
      }
      despertar();
    },
    /** Energía que entra en espiral hacia un punto. */
    absorber({ x, y, colores, n, radio }: Punto & { colores: string[]; n: number; radio: number }) {
      for (let i = 0; i < n; i++) {
        const giro = Math.random() * Math.PI * 2;
        const r = radio * azarEntre(0.6, 1.1);
        soltar({
          tipo: "iman",
          x: x + Math.cos(giro) * r,
          y: y + Math.sin(giro) * r,
          vx: 0,
          vy: 0,
          vida: 0,
          dura: azarEntre(0.35, 0.7),
          tam: azarEntre(1.2, 3.2),
          giro,
          color: colores[i % colores.length],
          a: { x, y, radio: r },
        });
      }
      despertar();
    },
    onda({ x, y, color, radio, grosor = 10, dura = 0.6 }: Punto & { color: string; radio: number; grosor?: number; dura?: number }) {
      ondas.push({ x, y, color, radio, grosor, vida: 0, dura });
      despertar();
    },
    /** `n` descargas eléctricas que salen de un punto. */
    descargar({ x, y, color, n, largo }: Punto & { color: string; n: number; largo: number }) {
      for (let i = 0; i < n; i++) {
        let a = Math.random() * Math.PI * 2;
        let [px, py] = [x + Math.cos(a) * largo * 0.18, y + Math.sin(a) * largo * 0.18];
        const puntos: [number, number][] = [[px, py]];
        for (let paso = 0; paso < 9; paso++) {
          a += azarEntre(-0.75, 0.75);
          px += Math.cos(a) * (largo / 9);
          py += Math.sin(a) * (largo / 9);
          puntos.push([px, py]);
        }
        rayos.push({ puntos, color, vida: 0, dura: azarEntre(0.14, 0.3) });
      }
      despertar();
    },
    lineas({ x, y, color, dura }: Punto & { color: string; dura: number }) {
      lineas.push({ x, y, color, vida: 0, dura });
      despertar();
    },
    /** Confeti que cae de todo el ancho. */
    llover(colores: string[], n: number) {
      for (let i = 0; i < n; i++) {
        soltar({
          tipo: "papel",
          x: Math.random() * window.innerWidth,
          y: azarEntre(-0.6, 0) * window.innerHeight,
          vx: azarEntre(-60, 60),
          vy: azarEntre(120, 420),
          vida: 0,
          dura: azarEntre(3, 5),
          tam: azarEntre(3, 8),
          giro: Math.random() * 6,
          color: colores[i % colores.length],
        });
      }
      despertar();
    },
    parar() {
      cancelAnimationFrame(cuadro);
      cuadro = 0;
      vivas = [];
      ondas = [];
      rayos = [];
      lineas = [];
    },
  };
}

export type Efectos = ReturnType<typeof crearEfectos>;

/** Golpe de cámara: el escenario salta y se calma. */
export function sacudir(nodo: HTMLElement | null, px: number, ms: number) {
  const pasos = Math.max(4, Math.round(ms / 38));
  nodo?.animate?.(
    Array.from({ length: pasos + 1 }, (_, i) => {
      const f = i === pasos ? 0 : px * (1 - i / pasos);
      return { transform: `translate(${azarEntre(-f, f)}px, ${azarEntre(-f, f)}px) rotate(${azarEntre(-f, f) * 0.05}deg)` };
    }),
    { duration: ms, composite: "add" },
  );
}
