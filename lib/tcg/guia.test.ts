// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
import { describe, expect, it } from "vitest";

import { CARTAS_DE_APOYO } from "./cartas";
import { siguientePaso, ultimaJugadaRival } from "./guia";
import { aplicarAccion, crearPartida } from "./motor";
import type { Accion, DefCarta, Estado, JugadorId } from "./tipos";

const vt = (codigo: string, coste: number, extra: Partial<DefCarta> = {}): DefCarta => ({
  codigo,
  tipo: "vtuber",
  nombre: codigo,
  coste,
  rareza: "normal",
  salud: 3,
  ataque: 2,
  defensa: 0,
  facciones: [],
  habilidades: [],
  palabrasClave: [],
  objetivo: "ninguno",
  efectos: [],
  texto: "",
  ...extra,
});

function hacer(e: Estado, a: Accion): Estado {
  const r = aplicarAccion(e, a);
  if (r.error) {
    throw new Error(r.error);
  }
  return r.estado;
}

function partida(): Estado {
  const defs = [vt("B", 1), vt("CARA", 9)];
  return crearPartida({ defs, mazos: [Array(40).fill("B"), Array(40).fill("B")], semilla: 3, primero: 0, reglas: { copiasMaximas: 99 } })
    .estado;
}

function enMesa(e: Estado, j: JugadorId, codigo = "B") {
  const d = e.defs[codigo];
  const uid = `m${e.siguienteUid++}`;
  e.jugadores[j].mesa.push({
    uid,
    def: codigo,
    salud: d.salud,
    ataque: d.ataque,
    defensa: d.defensa,
    ataqueTemporal: 0,
    agotado: false,
    enPreparacion: false,
    arma: null,
    armaDef: null,
    habilidadesUsadas: [],
  });
  return uid;
}

describe("guía de la partida", () => {
  it("en el mulligan pide elegir la mano y luego espera al rival", () => {
    let e = partida();
    expect(siguientePaso(e).tipo).toBe("mulligan");
    e = hacer(e, { tipo: "aceptar_mano", jugador: 0 });
    expect(siguientePaso(e).tipo).toBe("esperar");
  });

  it("en tu turno sugiere jugar, luego atacar y por último terminar", () => {
    let e = partida();
    e = hacer(hacer(e, { tipo: "aceptar_mano", jugador: 0 }), { tipo: "aceptar_mano", jugador: 1 });
    const jugar = siguientePaso(e);
    expect(jugar.tipo).toBe("jugar");
    expect(jugar.texto).toContain("Arrastra");

    e.jugadores[0].mano = e.jugadores[0].mano.map((c) => ({ ...c, def: "CARA" })); // nada pagable
    enMesa(e, 0);
    const atacar = siguientePaso(e);
    expect(atacar).toMatchObject({ tipo: "atacar", n: 1 });

    e.jugadores[0].mesa[0].agotado = true;
    expect(siguientePaso(e).tipo).toBe("terminar");
  });

  it("en el turno rival espera, y si te atacan con una Clipped en mano dice a qué y con cuánto", () => {
    let e = partida();
    e = hacer(hacer(e, { tipo: "aceptar_mano", jugador: 0 }), { tipo: "aceptar_mano", jugador: 1 });
    e = hacer(e, { tipo: "terminar_turno", jugador: 0 });
    expect(siguientePaso(e).tipo).toBe("esperar");
    expect(ultimaJugadaRival(e)).toBeNull(); // aún no jugó nada
    e = hacer(e, { tipo: "jugar", jugador: 1, uid: e.jugadores[1].mano[0].uid });
    expect(ultimaJugadaRival(e)).toMatch(/B/);

    const atacante = enMesa(e, 1);
    const mio = enMesa(e, 0);
    const clip = CARTAS_DE_APOYO.find((c) => c.codigo === "SUP-H3") as DefCarta;
    e.defs[clip.codigo] = clip;
    e.jugadores[0].mano.push({ uid: "clip", def: clip.codigo, dueno: 0 });
    e.jugadores[0].viewers = 5;
    e = hacer(e, { tipo: "atacar", jugador: 1, uid: atacante, objetivo: mio });
    const paso = siguientePaso(e);
    expect(paso).toMatchObject({ tipo: "responder", dano: 2, blanco: "B" });
    expect(paso.texto).toContain("ataca a tu B con 2");
    // El rival, mientras tanto, espera tu decisión.
    expect(siguientePaso(e, 1).tipo).toBe("esperar");
  });
});
