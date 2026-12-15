// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/**
 * Color propio para las fichas que no tienen colores cargados (574 de 785).
 *
 * mad pidió que cada VTuber tenga su fondo; sin `theme_color` el catálogo usa un turquesa común y
 * todas las cartas salían iguales. Aquí se saca el TONO PREDOMINANTE del arte del personaje (como
 * `card-texture/predominante.ts`, en pequeño): se agrupan los píxeles con color por matiz y gana
 * el grupo con más peso. Si el arte es casi gris (o aún no cargó), se usa un matiz estable sacado
 * del slug, para que al menos cada carta tenga el suyo y no cambie entre partidas.
 */
const memo = new WeakMap<HTMLImageElement, string | null>();
const CUBOS = 12;
const LADO = 24;

const hex = (n: number) => Math.round(Math.max(0, Math.min(255, n))).toString(16).padStart(2, "0");

export function tonoDeArte(img: HTMLImageElement | null | undefined): string | null {
  if (!img || !img.naturalWidth || typeof document === "undefined") {
    return null;
  }
  if (memo.has(img)) {
    return memo.get(img) ?? null;
  }
  let tono: string | null = null;
  try {
    const c = document.createElement("canvas");
    c.width = LADO;
    c.height = LADO;
    const ctx = c.getContext("2d", { willReadFrequently: true });
    if (ctx) {
      ctx.drawImage(img, 0, 0, LADO, LADO);
      const d = ctx.getImageData(0, 0, LADO, LADO).data;
      const cubos = Array.from({ length: CUBOS }, () => ({ p: 0, r: 0, g: 0, b: 0 }));
      let total = 0;
      for (let i = 0; i < d.length; i += 4) {
        const [r, g, b, a] = [d[i], d[i + 1], d[i + 2], d[i + 3]];
        const max = Math.max(r, g, b);
        const min = Math.min(r, g, b);
        const croma = (max - min) / 255;
        if (a < 8 || croma < 0.18) {
          continue;
        }
        let h = max === r ? (g - b) / (max - min) : max === g ? 2 + (b - r) / (max - min) : 4 + (r - g) / (max - min);
        h = (((h / 6) % 1) + 1) % 1;
        const peso = croma * (max / 255);
        const k = cubos[Math.min(CUBOS - 1, Math.floor(h * CUBOS))];
        k.p += peso;
        k.r += r * peso;
        k.g += g * peso;
        k.b += b * peso;
        total += peso;
      }
      const g = cubos.reduce((m, k) => (k.p > m.p ? k : m), cubos[0]);
      if (total > 0 && g.p / total > 0.25) {
        tono = `#${hex(g.r / g.p)}${hex(g.g / g.p)}${hex(g.b / g.p)}`;
      }
    }
  } catch {
    tono = null; // lienzo «sucio» (imagen sin CORS): se usa el matiz del slug
  }
  memo.set(img, tono);
  return tono;
}

/** Matiz estable desde el slug (FNV-1a): mismo VTuber, mismo color, siempre. */
export function tonoDeSlug(slug: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < slug.length; i++) {
    h = Math.imul(h ^ slug.charCodeAt(i), 0x01000193);
  }
  const matiz = ((h >>> 0) % 360) / 360;
  // HSL(matiz, 62%, 56%) a hex.
  const s = 0.62;
  const l = 0.56;
  const q = l + s - l * s;
  const p = 2 * l - q;
  const canal = (t: number) => {
    const x = ((t % 1) + 1) % 1;
    const v = x < 1 / 6 ? p + (q - p) * 6 * x : x < 1 / 2 ? q : x < 2 / 3 ? p + (q - p) * (2 / 3 - x) * 6 : p;
    return hex(v * 255);
  };
  return `#${canal(matiz + 1 / 3)}${canal(matiz)}${canal(matiz - 1 / 3)}`;
}
