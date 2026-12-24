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

describe("normalizarImagenDeSolicitud: archivos que antes se rechazaban", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("acepta un archivo sin tipo (algunos gestores de Android no lo informan) si se puede leer", async () => {
    simularNavegador("image/webp");
    for (const type of ["", "application/octet-stream"]) {
      const sinTipo = new File([new Uint8Array(100)], "arte.png", { type });
      await expect(
        normalizarImagenDeSolicitud(sinTipo, "character"),
      ).resolves.toBeInstanceOf(Blob);
    }
    const pdf = new File(["x"], "a.pdf", { type: "application/pdf" });
    await expect(normalizarImagenDeSolicitud(pdf, "logo")).rejects.toEqual(
      new ErrorDeImagen("tipo"),
    );
  });

  it("acepta archivos de hasta 40 MB (se reducen aquí, no viajan) y rechaza los mayores", async () => {
    simularNavegador("image/webp");
    const de = (mb: number) => {
      const f = archivo();
      Object.defineProperty(f, "size", { value: mb * 1024 * 1024 });
      return f;
    };
    await expect(
      normalizarImagenDeSolicitud(de(40), "character"),
    ).resolves.toBeInstanceOf(Blob);
    await expect(
      normalizarImagenDeSolicitud(de(41), "character"),
    ).rejects.toEqual(new ErrorDeImagen("peso"));
  });

  it("un logo muy apaisado se centra en un lienzo de 64 px de alto (el mínimo del servidor)", async () => {
    const ctx = simularNavegador("image/webp");
    vi.stubGlobal(
      "createImageBitmap",
      vi.fn(async () => ({ width: 3000, height: 150, close: () => {} })),
    );
    await normalizarImagenDeSolicitud(archivo(), "logo");
    const [, x, y, ancho, alto] = ctx.drawImage.mock.calls[0];
    expect([x, y, ancho, alto]).toEqual([0, 9.5, 900, 45]);
    const lienzo = vi.mocked(HTMLCanvasElement.prototype.toBlob).mock
      .contexts[0] as HTMLCanvasElement;
    expect([lienzo.width, lienzo.height]).toEqual([900, 64]);
  });
});
