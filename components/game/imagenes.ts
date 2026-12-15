// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/**
 * Caché de imágenes del juego (personajes y emblemas), compartida por la mesa 3D y la vista
 * ampliada. `crossOrigin = "anonymous"` porque el lienzo se sube como textura WebGL: una imagen
 * sin CORS «ensucia» el lienzo y three.js no podría usarlo. Un fallo no se memoiza (se reintenta).
 */
const cache = new Map<string, HTMLImageElement>();
const pendientes = new Map<string, Promise<HTMLImageElement | null>>();

export function imagenLista(url: string | undefined | null): HTMLImageElement | null {
  if (!url) {
    return null;
  }
  return cache.get(url) ?? null;
}

export function cargarImagen(url: string | undefined | null): Promise<HTMLImageElement | null> {
  if (!url) {
    return Promise.resolve(null);
  }
  const lista = cache.get(url);
  if (lista) {
    return Promise.resolve(lista);
  }
  const enCurso = pendientes.get(url);
  if (enCurso) {
    return enCurso;
  }
  const promesa = new Promise<HTMLImageElement | null>((resolver) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.decoding = "async";
    img.onload = () => {
      cache.set(url, img);
      pendientes.delete(url);
      resolver(img);
    };
    img.onerror = () => {
      pendientes.delete(url);
      resolver(null);
    };
    img.src = url;
  });
  pendientes.set(url, promesa);
  return promesa;
}

/**
 * Imágenes de una carta (personaje, fondo de la ficha y emblemas) con lo que ya esté en caché, y
 * pide las que falten: `alCargar` se llama cuando llega alguna, para repintar.
 */
export function imagenesDeCarta(
  def: { imagen?: string; fondo?: string; emblemas?: { icono: string }[] },
  alCargar: () => void,
) {
  const arte = imagenLista(def.imagen);
  const fondo = imagenLista(def.fondo);
  const emblemas = (def.emblemas ?? []).map((e) => imagenLista(e.icono));
  const faltan = [
    !arte ? def.imagen : null,
    !fondo ? def.fondo : null,
    ...(def.emblemas ?? []).filter((_, i) => !emblemas[i]).map((e) => e.icono),
  ];
  for (const url of faltan) {
    if (url) {
      void cargarImagen(url).then((img) => img && alCargar());
    }
  }
  return { arte, fondo, emblemas };
}
