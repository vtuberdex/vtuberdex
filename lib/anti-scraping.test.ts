import { beforeEach, describe, expect, it } from "vitest";

import {
  __reiniciar,
  gastarFichas,
  ipRealObligatoria,
  redDeLaPeticion,
  redExenta,
  VENTANAS,
} from "./anti-scraping.mjs";

const ids = (desde: number, n: number) =>
  Array.from({ length: n }, (_, i) => desde + i);

const POR_HORA = VENTANAS.find((v) => v.nombre === "hora")!.maximo;
const POR_DIA = VENTANAS.find((v) => v.nombre === "dia")!.maximo;
/** Fichas del catálogo público (AGENTS.md): el tope diario tiene que quedar por debajo. */
const FICHAS_DEL_CATALOGO = 785;
/** Cartas por página del libro en su forma más ancha (4 columnas × 2 filas × 2 hojas). */
const CARTAS_POR_PAGINA_MAX = 16;

describe("gastarFichas", () => {
  beforeEach(() => __reiniciar());

  it("deja pasar un uso humano", () => {
    expect(gastarFichas("1.2.3.4", ids(1, 8)).permitido).toBe(true);
  });

  it("los topes son 600 por hora y 750 por día", () => {
    expect(POR_HORA).toBe(600);
    expect(POR_DIA).toBe(750);
  });

  it("el tope diario sigue por debajo del catálogo entero", () => {
    expect(POR_DIA).toBeLessThan(FICHAS_DEL_CATALOGO);
  });

  it("alcanza para hojear con páginas de 16 cartas y sus vecinas precargadas", () => {
    // Hojear revela 16 cartas distintas por página; la vecina precargada es la página siguiente,
    // así que no cuenta dos veces. 37 páginas seguidas en una hora caben (antes, con 300, eran 18).
    const t0 = 1_000_000;
    for (let pagina = 0; pagina < 37; pagina++) {
      const desde = pagina * CARTAS_POR_PAGINA_MAX + 1;
      expect(
        gastarFichas("1.2.3.4", ids(desde, CARTAS_POR_PAGINA_MAX), t0 + pagina)
          .permitido,
      ).toBe(true);
    }
  });

  it("corta al pasar del tope de fichas distintas en una hora", () => {
    const t0 = 1_000_000;
    expect(gastarFichas("1.2.3.4", ids(1, POR_HORA), t0).permitido).toBe(true);
    const r = gastarFichas("1.2.3.4", [POR_HORA + 1], t0 + 1000);
    expect(r).toMatchObject({ permitido: false, ventana: "hora" });
    expect(r.reintentarEnS).toBeGreaterThan(0);
  });

  it("repetir fichas ya vistas no gasta cupo", () => {
    for (let i = 0; i < 50; i++) {
      expect(gastarFichas("1.2.3.4", ids(1, 8), 1000 + i).permitido).toBe(true);
    }
  });

  it("el tope diario impide completar el catálogo desde una red", () => {
    const h = 60 * 60 * 1000;
    let t = 0;
    let vistas = 0;
    while (vistas < POR_DIA) {
      const n = Math.min(POR_HORA, POR_DIA - vistas);
      expect(gastarFichas("1.2.3.4", ids(vistas + 1, n), t).permitido).toBe(
        true,
      );
      vistas += n;
      t += h + 1000; // la ventana horaria se vació, la diaria no
    }
    const r = gastarFichas("1.2.3.4", [POR_DIA + 1], t);
    expect(r).toMatchObject({ permitido: false, ventana: "dia" });
  });

  it("una red bloqueada no amplía su lista y otra red no se ve afectada", () => {
    gastarFichas("1.2.3.4", ids(1, POR_HORA), 0);
    expect(gastarFichas("1.2.3.4", ids(POR_HORA + 1, 5), 10).permitido).toBe(
      false,
    );
    expect(gastarFichas("5.6.7.8", ids(POR_HORA + 1, 5), 10).permitido).toBe(
      true,
    );
  });

  it("loopback y VPN están exentos", () => {
    for (const ip of ["127.0.0.1", "::1", "10.8.0.5", null]) {
      expect(gastarFichas(ip, ids(1, 5000)).permitido).toBe(true);
    }
  });
});

describe("red de la petición", () => {
  it("usa X-Real-IP y no el X-Forwarded-For que escribe el cliente", () => {
    const h = new Headers({
      "x-real-ip": "9.9.9.9",
      "x-forwarded-for": "1.1.1.1, 9.9.9.9",
    });
    expect(redDeLaPeticion(h)).toBe("9.9.9.9");
    expect(redExenta(redDeLaPeticion(new Headers()))).toBe(true);
  });
});

describe("sin X-Real-IP", () => {
  beforeEach(() => __reiniciar());

  it("por defecto la petición sin IP queda exenta (desarrollo, verify, scripts)", () => {
    expect(redExenta(null, {} as never)).toBe(true);
    expect(ipRealObligatoria({} as never)).toBe(false);
  });

  it("con VTUBERDEX_EXIGIR_IP_REAL=1 falla cerrado: ya no está exenta", () => {
    const env = { VTUBERDEX_EXIGIR_IP_REAL: "1" } as never;
    expect(ipRealObligatoria(env)).toBe(true);
    expect(redExenta(null, env)).toBe(false);
    expect(redExenta("127.0.0.1", env)).toBe(true);
  });

  it("con IP obligatoria, las peticiones sin IP comparten un solo cupo", () => {
    process.env.VTUBERDEX_EXIGIR_IP_REAL = "1";
    try {
      expect(gastarFichas(null, ids(1, POR_HORA), 1000).permitido).toBe(true);
      expect(gastarFichas(null, [POR_HORA + 1], 2000).permitido).toBe(false);
    } finally {
      delete process.env.VTUBERDEX_EXIGIR_IP_REAL;
    }
  });
});
