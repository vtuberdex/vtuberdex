// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
import { describe, expect, it } from "vitest";

import { patronDeVibracion } from "./sonidos";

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
