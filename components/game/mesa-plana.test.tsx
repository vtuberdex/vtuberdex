// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, test, vi } from "vitest";

import { armarMazo, CARTAS_DE_APOYO, cartaDeFicha, type FichaTcg } from "@/lib/tcg/cartas";
import { accionesLegales, aplicarAccion, crearPartida, defDe } from "@/lib/tcg/motor";
import type { Accion, Estado, VtuberEnMesa } from "@/lib/tcg/tipos";

import { Partida } from "./juego-tcg";
import type { Vestido } from "./mesa-3d";
import { MesaPlana } from "./mesa-plana";

vi.mock("./mini-carta", () => ({ MiniCarta: () => null, Dorso: ({ reverso }: { reverso?: string }) => reverso ?? "dorso", FondoDeTablero: ({ tablero }: { tablero: string }) => tablero }));
// Lo que hace three.js cuando el navegador no da un contexto WebGL.
vi.mock("./mesa-3d", () => ({
  MesaTres: class {
    constructor() {
      throw new Error("A WebGL context could not be created.");
    }
  },
}));

function ficha(i: number): FichaTcg {
  return { slug: `v-${i}`, nombre: `V${i}`, dex: i, color: null, imagen: null, facciones: [], stats: null, powerScore: null, premium: null, habilidades: [] };
}
const fichas = Array.from({ length: 12 }, (_, i) => ficha(i + 1));

/** Mi segundo turno, con Viewers de sobra y un VTuber listo para atacar por lado. */
function partida(): Estado {
  const vt = fichas.map(cartaDeFicha);
  let x = 7;
  const azar = () => ((x = (x * 16807) % 2147483647) / 2147483647);
  let e = crearPartida({
    defs: [...vt, ...CARTAS_DE_APOYO],
    mazos: [armarMazo(vt, CARTAS_DE_APOYO, azar), armarMazo(vt, CARTAS_DE_APOYO, azar)],
    semilla: 99,
    primero: 0,
  }).estado;
  const da = (a: Accion) => (e = aplicarAccion(e, a).estado);
  da({ tipo: "aceptar_mano", jugador: 0 });
  da({ tipo: "aceptar_mano", jugador: 1 });
  da({ tipo: "terminar_turno", jugador: 0 });
  da({ tipo: "terminar_turno", jugador: 1 });
  e = structuredClone(e);
  for (const jug of e.jugadores) {
    const c = jug.mazo.find((k) => defDe(e, k.def).tipo === "vtuber")!;
    const d = defDe(e, c.def);
    jug.mazo = jug.mazo.filter((k) => k !== c);
    jug.mesa = [{ uid: c.uid, def: c.def, salud: d.salud, ataque: d.ataque, defensa: d.defensa, ataqueTemporal: 0, agotado: false, enPreparacion: false, arma: null, armaDef: null, habilidadesUsadas: [] } as VtuberEnMesa];
    jug.viewers = jug.contadorViewers = 10;
  }
  return e;
}

afterEach(cleanup);

describe("Mesa 2D", () => {
  const monta = (e = partida(), vestido: Vestido = { tablero: null, reversos: [null, null] }) => {
    const aplicar = vi.fn();
    const inspeccionar = vi.fn();
    render(<MesaPlana estado={e} aplicar={aplicar} inspeccionar={inspeccionar} vestido={vestido} />);
    const zona = (n: string) => within(screen.getByRole("region", { name: n }));
    return { e, aplicar, inspeccionar, zona };
  };

  test("se juega en el tablero propio, y la mano del rival lleva el reverso del rival", () => {
    monta(partida(), { tablero: "tablero:luna", reversos: ["reverso:luna", "reverso:eclipse"] });
    expect(screen.getByText("tablero:luna")).toBeTruthy();
    expect(screen.getByRole("img", { name: /El rival tiene/ }).textContent).toMatch(/^(reverso:eclipse)+$/);
  });

  test("una carta de la mano se toca y se juega con su botón", () => {
    const { e, aplicar, zona } = monta();
    const jugada = accionesLegales(e, 0).find((a) => a.tipo === "jugar" && !a.objetivo) as Extract<Accion, { tipo: "jugar" }>;
    const i = e.jugadores[0].mano.findIndex((c) => c.uid === jugada.uid);
    fireEvent.click(zona("Tu mano").getAllByRole("button")[i]);
    fireEvent.click(screen.getByRole("button", { name: "Jugar" }));
    expect(aplicar).toHaveBeenCalledExactlyOnceWith(jugada);
  });

  test("se ataca tocando tu VTuber y luego un blanco permitido", () => {
    const { e, aplicar, zona } = monta();
    const [mio, suyo] = e.jugadores.map((j) => j.mesa[0].uid);
    fireEvent.click(zona("Tu mesa").getAllByRole("button")[0]);
    expect(aplicar).not.toHaveBeenCalled();
    fireEvent.click(zona("Mesa del rival").getAllByRole("button")[0]);
    expect(aplicar).toHaveBeenCalledExactlyOnceWith({ tipo: "atacar", jugador: 0, uid: mio, objetivo: suyo });
  });

  test("arrastrar con el ratón también ataca", () => {
    const { e, aplicar, zona } = monta();
    const [mio, suyo] = e.jugadores.map((j) => j.mesa[0].uid);
    fireEvent.dragStart(zona("Tu mesa").getAllByRole("button")[0]);
    fireEvent.drop(zona("Mesa del rival").getAllByRole("button")[0]);
    expect(aplicar).toHaveBeenCalledExactlyOnceWith({ tipo: "atacar", jugador: 0, uid: mio, objetivo: suyo });
  });

  test("ofrece exactamente las jugadas legales: sin rivales en mesa, el ataque va a sus PV", () => {
    const e = partida();
    e.jugadores[1].mesa = [];
    const { aplicar, zona } = monta(e);
    fireEvent.click(zona("Tu mesa").getAllByRole("button")[0]);
    fireEvent.click(screen.getByRole("button", { name: "Atacar al rival" }));
    expect(aplicar).toHaveBeenCalledExactlyOnceWith({ tipo: "atacar", jugador: 0, uid: e.jugadores[0].mesa[0].uid });
  });

  test("clic derecho o mantener pulsada la abre ampliada aunque se pueda jugar", () => {
    const { e, aplicar, inspeccionar, zona } = monta();
    fireEvent.contextMenu(zona("Tu mesa").getAllByRole("button")[0]);
    expect(inspeccionar).toHaveBeenCalledWith(e.jugadores[0].mesa[0].uid);
    expect(aplicar).not.toHaveBeenCalled();
  });

  test("una carta sin jugadas se abre ampliada", () => {
    const { e, aplicar, inspeccionar, zona } = monta();
    fireEvent.click(zona("Mesa del rival").getAllByRole("button")[0]);
    expect(inspeccionar).toHaveBeenCalledWith(e.jugadores[1].mesa[0].uid);
    expect(aplicar).not.toHaveBeenCalled();
  });
});

test("sin WebGL la partida se abre en la mesa 2D y se puede empezar", async () => {
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
  render(<Partida fichas={fichas} apoyos={CARTAS_DE_APOYO} mazoPropio={null} online={null} alSalir={() => undefined} />);
  expect(await screen.findByRole("region", { name: "Tu mano" })).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Aceptar mano" }));
  expect(screen.queryByText("Tu mano inicial")).toBeNull();
  expect(screen.queryByText(/necesita WebGL/)).toBeNull();
});
