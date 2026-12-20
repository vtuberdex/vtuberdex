// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
import { Scene, Vector3 } from "three";
import { describe, expect, it } from "vitest";

import { Auras } from "./aura-3d";
import { destinoDeAtaque, distribuirMano, ZONAS_ANCHAS, ZONAS_VERTICALES } from "./disposicion";

describe("espacio de la mano", () => {
  it.each([1, 6, 8, 10])("reserva espacio entre %i cartas en ambas orientaciones", (cantidad) => {
    for (const zonas of [ZONAS_ANCHAS, ZONAS_VERTICALES]) {
      for (const propia of [true, false]) {
        const { paso, escala } = distribuirMano(zonas, cantidad, propia);
        expect(escala).toBeGreaterThan(0);
        expect(paso).toBeGreaterThan(escala);
        expect((cantidad - 1) * paso + escala).toBeLessThanOrEqual(zonas.anchoMano);
      }
    }
  });
});

describe("magia de la mesa", () => {
  it("retira las mallas al terminar y libera los prismas al desmontar", () => {
    const escena = new Scene();
    const auras = new Auras(escena, false);
    const inicial = escena.children.length;
    auras.emitir("barrera", new Vector3(), "#85deff", 1, 900);
    auras.emitir("ascenso", new Vector3(), "#ffd899", 1, 900);
    auras.animar(performance.now() + 300);
    expect(escena.children.length).toBe(inicial + 2);
    auras.animar(performance.now() + 1000);
    expect(escena.children.length).toBe(inicial);
    auras.destruir();
    expect(escena.children).toHaveLength(0);
  });

  it("omite las ráfagas con movimiento reducido", () => {
    const escena = new Scene();
    const auras = new Auras(escena, true);
    const inicial = escena.children.length;
    auras.emitir("portal", new Vector3(), "#ffd899", 1, 900);
    expect(escena.children.length).toBe(inicial);
    auras.destruir();
  });
});

describe("destino del ataque al apuntar y soltar", () => {
  it("golpea al bloqueante elegido", () => {
    expect(destinoDeAtaque(["a", "b"], "b", -1)).toBe("b");
  });

  it("prioriza la carta aunque se pueda atacar a los PV", () => {
    expect(destinoDeAtaque(["a", null], "a", -1)).toBe("a");
  });

  it("solo dirige el ataque a los PV en el lado rival sin bloqueantes", () => {
    expect(destinoDeAtaque(["a", null], null, -1)).toBeNull();
    expect(destinoDeAtaque(["a", null], null, 1)).toBeUndefined();
    expect(destinoDeAtaque(["a"], null, -1)).toBeUndefined();
    expect(destinoDeAtaque(["a"], "b", -1)).toBeUndefined();
  });
});
