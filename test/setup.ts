import "@testing-library/jest-dom/vitest";
import { afterEach, vi } from "vitest";
import { cleanup } from "@testing-library/react";
import { createElement } from "react";
import { en } from "@/lib/i18n/en";
import { ja } from "@/lib/i18n/ja";
import { registrarDiccionario } from "@/lib/i18n/mensajes";

// En la app, inglés y japonés se cargan bajo demanda (`lib/i18n/mensajes.ts`); en las pruebas van
// precargados para que cambiar de idioma siga siendo síncrono.
registrarDiccionario("en", en);
registrarDiccionario("ja", ja);

// jsdom no tiene WebGL y el libro y la ficha intentan SIEMPRE montar un `<Canvas>` (el caso sin
// WebGL está en `components/sin-webgl.test.tsx`). Aquí es una caja inerte (los hijos son mallas de three, no
// DOM): los tests fijan lo que el usuario hace sin ver la escena. La escena y el shader los
// cubren sus propios tests (layout, shaders) y la sonda en navegador.
vi.mock("@react-three/fiber", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@react-three/fiber")>()),
  Canvas: () => createElement("div", { "data-testid": "r3f-canvas" }),
}));

// jsdom no implementa WebGL: los componentes 3D se prueban por su contrato
// (props/render del contenedor) y el shader se valida como string.
// Solo en jsdom: los tests de lib/ que van en entorno node (node:sqlite) no tienen window.
if (typeof window !== "undefined") {
  HTMLCanvasElement.prototype.getContext = vi.fn(
    () => null,
  ) as unknown as HTMLCanvasElement["getContext"];

  if (!window.matchMedia) {
    window.matchMedia = ((query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: () => undefined,
      removeListener: () => undefined,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
      dispatchEvent: () => false,
    })) as typeof window.matchMedia;
  }

  if (!window.scrollTo) {
    window.scrollTo = vi.fn();
  }

  /**
   * jsdom no trae `IntersectionObserver`. Ya no lo usa el catálogo (la grilla que
   * repartía contextos WebGL por visibilidad se reemplazó por el libro de un solo
   * canvas), pero el stub se conserva por si alguna librería lo pide al montar.
   *
   * Es deliberadamente INERTE: nunca dispara el callback. Los tests que quieran
   * simular la entrada en pantalla pueden capturar la instancia y llamar al callback.
   */
  if (!globalThis.IntersectionObserver) {
    class FakeIntersectionObserver implements IntersectionObserver {
      readonly root: Element | Document | null = null;
      readonly rootMargin: string = "";
      readonly thresholds: ReadonlyArray<number> = [];
      /** Lo exige el tipo de lib.dom desde TypeScript 6 (margen del scroll del root). */
      readonly scrollMargin: string = "";
      constructor(private readonly callback: IntersectionObserverCallback) {}
      observe(): void {
        void this.callback;
      }
      unobserve(): void {}
      disconnect(): void {}
      takeRecords(): IntersectionObserverEntry[] {
        return [];
      }
    }
    globalThis.IntersectionObserver =
      FakeIntersectionObserver as unknown as typeof IntersectionObserver;
  }
}

afterEach(() => {
  cleanup();
});
