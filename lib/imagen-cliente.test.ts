// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/**
 * `normalizarImagenDeSolicitud` en un navegador que NO codifica WebP (Safari y todo iOS: `toBlob` devuelve un
 * PNG). Antes lanzaba `ErrorDeImagen('navegador')` y nadie con iPhone podía inscribir su ficha.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  ErrorDeImagen,
  __usarCodificadorWebp,
  normalizarImagenDeSolicitud,
} from "@/lib/imagen-cliente";

const WEBP = new Uint8Array([0x52, 0x49, 0x46, 0x46]);

/** El lienzo de jsdom no dibuja: se simula un contexto y un `toBlob` que responde con `tipoNativo`. */
function simularNavegador(tipoNativo: string) {
  vi.stubGlobal(
    "createImageBitmap",
    vi.fn(async () => ({ width: 800, height: 1000, close: () => {} })),
  );
  const ctx = {
    drawImage: vi.fn(),
    getImageData: vi.fn((_x: number, _y: number, w: number, h: number) => ({
      data: new Uint8ClampedArray(w * h * 4),
      width: w,
      height: h,
    })),
  };
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(
    ctx as unknown as CanvasRenderingContext2D,
  );
  vi.spyOn(HTMLCanvasElement.prototype, "toBlob").mockImplementation(
    function (cb: BlobCallback) {
      cb(new Blob([new Uint8Array(10)], { type: tipoNativo }));
    },
  );
  return ctx;
}

const archivo = () =>
  new File([new Uint8Array(100)], "arte.png", { type: "image/png" });

describe("normalizarImagenDeSolicitud sin WebP nativo (Safari / iOS)", () => {
  beforeEach(() => __usarCodificadorWebp(null));
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    __usarCodificadorWebp(null);
  });

  it("usa el WebP del navegador cuando lo tiene, sin bajar el codificador", async () => {
    simularNavegador("image/webp");
    const codificar = vi.fn();
    __usarCodificadorWebp(codificar);
    const webp = await normalizarImagenDeSolicitud(archivo(), "character");
    expect(webp.type).toBe("image/webp");
    expect(codificar).not.toHaveBeenCalled();
  });

  it("si toBlob devuelve un PNG, codifica los píxeles del lienzo con el respaldo", async () => {
    const ctx = simularNavegador("image/png");
    const codificar = vi.fn(async () => WEBP.buffer);
    __usarCodificadorWebp(codificar);
    const webp = await normalizarImagenDeSolicitud(archivo(), "character");
    expect(webp.type).toBe("image/webp");
    expect(webp.size).toBe(WEBP.byteLength);
    // Los píxeles del lienzo ya encuadrado (720x1008) y la calidad de siempre, en escala 0-100.
    expect(ctx.getImageData).toHaveBeenCalledWith(0, 0, 720, 1008);
    expect(codificar).toHaveBeenCalledWith(
      expect.objectContaining({ width: 720, height: 1008 }),
      { quality: 84 },
    );
  });

  it("si el respaldo tampoco puede, es un error de navegador (y se puede reintentar)", async () => {
    simularNavegador("image/png");
    __usarCodificadorWebp(async () => {
      throw new Error("sin WebAssembly");
    });
    await expect(
      normalizarImagenDeSolicitud(archivo(), "logo"),
    ).rejects.toEqual(new ErrorDeImagen("navegador"));
  });
});
