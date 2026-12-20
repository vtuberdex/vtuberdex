// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
import { describe, expect, it } from "vitest";

import { partitura, patronDeVibracion } from "./sonidos";

describe("vibración", () => {
  it("solo vibra con lo que te afecta, y el final manda", () => {
    expect(patronDeVibracion([{ tipo: "ataque", jugador: 0, atacante: "a", objetivo: null }], 0)).toBeNull();
    expect(patronDeVibracion([{ tipo: "ataque", jugador: 1, atacante: "a", objetivo: null }], 0)).toEqual([25, 40, 25]);
    expect(patronDeVibracion([{ tipo: "dano_jugador", jugador: 0, n: 3 }], 0)).toEqual([70, 40, 110]);
    expect(patronDeVibracion([{ tipo: "dano_jugador", jugador: 1, n: 3 }], 0)).toBeNull();
    expect(
      patronDeVibracion(
        [
          { tipo: "dano_jugador", jugador: 0, n: 9 },
          { tipo: "fin", ganador: 1, motivo: "" },
        ],
        0,
      ),
    ).toEqual([220]);
  });
});

describe("partitura de combate", () => {
  it("separa el escudo del impacto en salud y agrupa los golpes simultáneos", () => {
    const dano = { tipo: "dano_vtuber", uid: "a", aDefensa: 2, aSalud: 3 } as const;
    const sonidos = partitura([dano, { ...dano, uid: "b" }], 0);
    expect(sonidos.map((s) => s.tipo)).toEqual(["escudo", "golpeFuerte"]);
    expect(sonidos[0].demora).toBeLessThan(sonidos[1].demora);
  });

  it("distingue el ataque propio del aviso de ataque rival", () => {
    const ataque = { tipo: "ataque", jugador: 0, atacante: "a", objetivo: null } as const;
    expect(partitura([ataque], 0)[0].tipo).toBe("ataque");
    expect(partitura([ataque], 1)[0].tipo).toBe("alarma");
  });
});
