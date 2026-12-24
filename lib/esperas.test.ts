import { afterEach, describe, expect, it, vi } from "vitest";

import { anotarEspera, esperasMedidas } from "./anotar-espera";
import { claveDeEspera, resumirEsperas } from "./esperas.mjs";

describe("claveDeEspera: contadores de medio segundo, de listas cerradas", () => {
  it("agrupa por medio segundo y junta lo que pasa de 30 s", () => {
    expect(claveDeEspera("cartas", "movil", 6249)).toBe("espera:cartas-movil:12");
    expect(claveDeEspera("cartas", "movil", 400_000)).toBe("espera:cartas-movil:60");
  });
  it("lo que no conoce no se cuenta", () => {
    expect(claveDeEspera("otra", "movil", 100)).toBeNull();
    expect(claveDeEspera("cartas", "reloj", 100)).toBeNull();
    expect(claveDeEspera("cartas", "movil", Number.NaN)).toBeNull();
  });
});

describe("resumirEsperas", () => {
  it("da la mediana y lo que espera 1 de cada 4, en segundos", () => {
    const r = resumirEsperas([
      { clave: "espera:cartas-movil:4", n: 60 },
      { clave: "espera:cartas-movil:8", n: 20 },
      { clave: "espera:cartas-movil:20", n: 20 },
      { clave: "visitas", n: 999 },
      { clave: "espera:__proto__:1", n: 5 },
    ]);
    expect(r).toEqual({ "cartas-movil": { visitas: 100, mediana_s: 2.5, p75_s: 4.5 } });
  });
  it("sin datos no inventa nada", () => expect(resumirEsperas([])).toEqual({}));
});

describe("anotarEspera", () => {
  afterEach(() => {
    performance.clearMeasures();
    vi.restoreAllMocks();
  });

  it("solo cuenta la primera vez de cada carga", () => {
    anotarEspera("cartas", 0);
    const { cartas } = esperasMedidas();
    expect(cartas).toBeGreaterThan(0);
    anotarEspera("cartas", 0);
    expect(esperasMedidas().cartas).toBe(cartas);
    expect(esperasMedidas().mesa).toBeUndefined();
  });

  it("con la pestaña oculta no se anota: el navegador para la escena y la espera saldría inflada", () => {
    vi.spyOn(document, "visibilityState", "get").mockReturnValue("hidden");
    anotarEspera("mesa", 0);
    expect(esperasMedidas()).toEqual({});
  });
});
