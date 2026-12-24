// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
import { afterEach, describe, expect, it } from "vitest";

import { armarMazo, CARTAS_DE_APOYO, cartaDeFicha, type FichaTcg } from "./cartas";
import {
  __vaciarSalas,
  accionValida,
  actuarEnSala,
  buscarDuelo,
  crearSala,
  DESCONECTADO_MS,
  ESPERA_RIVAL_MS,
  esperaIa,
  exportarSala,
  FALTAS_MAXIMAS,
  importarSala,
  leerSala,
  marcarGuardada,
  PAUSA_IA_MS,
  salirDeSala,
  sentarIa,
  TIEMPOS,
  unirseASala,
  type MazoDeSala,
} from "./salas";
import { CARTA_OCULTA } from "./vista";

const ficha = (i: number): FichaTcg => ({
  slug: `v-${i}`,
  nombre: `V${i}`,
  dex: i,
  color: null,
  imagen: null,
  facciones: [],
  stats: null,
  powerScore: null,
  premium: null,
  habilidades: [],
});

function azar(semilla: number) {
  let x = semilla;
  return () => (x = (x * 16807) % 2147483647) / 2147483647;
}

function mazo(desde: number): MazoDeSala {
  const vt = Array.from({ length: 12 }, (_, i) => cartaDeFicha(ficha(desde + i)));
  return { defs: [...vt, ...CARTAS_DE_APOYO], codigos: armarMazo(vt, CARTAS_DE_APOYO, azar(desde)) };
}

afterEach(() => __vaciarSalas());

describe("salas online", () => {
  it("crear, esperar, unirse y ver cada uno su lado sin la mano del otro", () => {
    const a = crearSala(mazo(1), 1000);
    const espera = leerSala(a.codigo, a.token, 0, 1000);
    expect(espera.estado).toBeNull();
    expect(espera.rivalUnido).toBe(false);

    const b = unirseASala(a.codigo.toLowerCase(), mazo(50), 2000, 7);
    const va = leerSala(a.codigo, a.token, 0, 2100);
    const vb = leerSala(a.codigo, b.token, 0, 2100);
    expect(va.estado?.fase).toBe("mulligan");
    expect(va.rivalUnido && vb.rivalUnido).toBe(true);
    // Cada uno ve su mano y la del otro oculta; las manos son distintas.
    expect(va.estado?.jugadores[0].mano.some((c) => c.def === CARTA_OCULTA)).toBe(false);
    expect(va.estado?.jugadores[1].mano.every((c) => c.def === CARTA_OCULTA)).toBe(true);
    expect(va.estado?.jugadores[0].mano.map((c) => c.uid)).toEqual(vb.estado?.jugadores[1].mano.map((c) => c.uid));
    expect(() => unirseASala(a.codigo, mazo(80), 2200)).toThrow(/dos jugadores/);
  });

  it("la acción se aplica como el jugador del token y devuelve los eventos nuevos", () => {
    const a = crearSala(mazo(1), 0);
    const b = unirseASala(a.codigo, mazo(50), 0, 3);
    const v0 = leerSala(a.codigo, b.token, 0, 10).version;
    const r = actuarEnSala(a.codigo, b.token, { tipo: "aceptar_mano", jugador: 0 }, v0, 20);
    expect(r.error).toBeUndefined();
    expect(r.version).toBe(v0 + 1);
    // Desde el lado de A, quien aceptó es el rival (1).
    const va = leerSala(a.codigo, a.token, 0, 30);
    expect(va.estado?.jugadores[1].manoAceptada).toBe(true);
    expect(va.estado?.jugadores[0].manoAceptada).toBe(false);
    expect(() => leerSala(a.codigo, "token-falso-del-mismo-largo-xxxxx", 0, 40)).toThrow(/no es tuya/);
  });

  it("solo se reclama la victoria con el rival desconectado", () => {
    const a = crearSala(mazo(1), 0);
    const b = unirseASala(a.codigo, mazo(50), 0, 3);
    leerSala(a.codigo, b.token, 0, 100);
    expect(() => actuarEnSala(a.codigo, a.token, { tipo: "reclamar" }, 0, 200)).toThrow(/sigue conectado/);
    const r = actuarEnSala(a.codigo, a.token, { tipo: "reclamar" }, 0, 100 + DESCONECTADO_MS + 1);
    expect(r.estado?.fase).toBe("fin");
    expect(r.estado?.ganador).toBe(0);
  });

  it("accionValida solo deja pasar los campos de cada tipo", () => {
    expect(accionValida({ tipo: "jugar", uid: "c3", jugador: 1, extra: true })).toEqual({ tipo: "jugar", jugador: 0, uid: "c3", objetivo: undefined });
    expect(accionValida({ tipo: "hackear" })).toBeNull();
    expect(accionValida({ tipo: "habilidad", uid: "c1", indice: -1 })).toBeNull();
    expect(accionValida({ tipo: "pasar" })).toEqual({ tipo: "pasar", jugador: 0 });
    expect(accionValida({ tipo: "atacar", uid: "a", objetivo: "b", x: 1 })).toEqual({ tipo: "atacar", jugador: 0, uid: "a", objetivo: "b" });
    expect(accionValida({ tipo: "elegir", id: 4, uids: ["c1"], fondo: ["c2"], jugador: 1 })).toEqual({ tipo: "elegir", jugador: 0, id: 4, uids: ["c1"], fondo: ["c2"] });
    expect(accionValida({ tipo: "elegir", id: 4, uids: ["c1"] })).toEqual({ tipo: "elegir", jugador: 0, id: 4, uids: ["c1"] });
    expect(accionValida({ tipo: "elegir", id: "4", uids: [] })).toBeNull();
    expect(accionValida({ tipo: "elegir", id: 4, uids: [3] })).toBeNull();
    expect(accionValida({ tipo: "elegir", id: 4, uids: Array(41).fill("c") })).toBeNull();
  });

  it("sin cambios no se vuelve a mandar la partida", () => {
    const a = crearSala(mazo(1), 0);
    unirseASala(a.codigo, mazo(50), 0, 3);
    const v = leerSala(a.codigo, a.token, 0, 10);
    const igual = leerSala(a.codigo, a.token, v.version, 20);
    expect(igual.sinCambios).toBe(true);
    expect(igual.estado).toBeUndefined();
    expect(igual.rivalConectado).toBe(true);
    expect(JSON.stringify(igual).length).toBeLessThan(400);
  });

  it("cada definición de carta viaja una vez, y las del rival solo al verse", () => {
    const a = crearSala(mazo(1), 0);
    const b = unirseASala(a.codigo, mazo(50), 0, 3);
    const v0 = leerSala(a.codigo, a.token, 0, 10);
    const delRival = new Set(mazo(50).defs.filter((d) => d.tipo === "vtuber").map((d) => d.codigo));
    expect(Object.keys(v0.estado?.defs ?? {}).some((c) => delRival.has(c))).toBe(false);
    actuarEnSala(a.codigo, b.token, { tipo: "aceptar_mano", jugador: 0 }, 0, 20);
    const v1 = leerSala(a.codigo, a.token, v0.version, 30);
    expect(v1.estado?.jugadores[1].manoAceptada).toBe(true);
    expect(v1.estado?.defs).toEqual({});
    // Quien entra de cero (recargó la página) las recibe todas otra vez.
    expect(Object.keys(leerSala(a.codigo, a.token, 0, 40).estado?.defs ?? {})).toEqual(Object.keys(v0.estado?.defs ?? {}));
  });
});

/** Sala con los dos dentro y la mano aceptada: turno 1 de quien empieza. */
function enJuego(semilla = 3) {
  const a = crearSala(mazo(1), 0);
  const b = unirseASala(a.codigo, mazo(50), 0, semilla);
  actuarEnSala(a.codigo, a.token, { tipo: "aceptar_mano", jugador: 0 }, 0, 0);
  const v = actuarEnSala(a.codigo, b.token, { tipo: "aceptar_mano", jugador: 0 }, 0, 0);
  const activoB = v.estado?.activo === 0;
  return { codigo: a.codigo, activo: activoB ? b.token : a.token, otro: activoB ? a.token : b.token };
}

describe("reloj de la partida online", () => {
  it("cada uno ve cuánto queda y a quién le toca", () => {
    const s = enJuego();
    const mio = leerSala(s.codigo, s.activo, 0, 10_000).reloj;
    const suyo = leerSala(s.codigo, s.otro, 0, 10_000).reloj;
    expect(mio).toEqual({ mio: true, restanteMs: TIEMPOS.turno - 10_000 });
    expect(suyo).toEqual({ mio: false, restanteMs: TIEMPOS.turno - 10_000 });
  });

  it("al agotarse, el turno pasa solo aunque quien juega no pregunte", () => {
    const s = enJuego();
    const antes = leerSala(s.codigo, s.otro, 0, TIEMPOS.turno).estado;
    expect(antes?.activo).toBe(1);
    const v = leerSala(s.codigo, s.otro, 0, TIEMPOS.turno + TIEMPOS.gracia + 1);
    expect(v.estado?.activo).toBe(0);
    expect(v.reloj).toEqual({ mio: true, restanteMs: TIEMPOS.turno });
    expect(v.eventos.some((ev) => ev.tipo === "aviso" && /tiempo/.test(ev.texto))).toBe(false); // desde = 0: sin eventos viejos
  });

  it("sin aceptar la mano a tiempo, se acepta sola", () => {
    const a = crearSala(mazo(1), 0);
    unirseASala(a.codigo, mazo(50), 0, 3);
    const v = leerSala(a.codigo, a.token, 0, TIEMPOS.mulligan + TIEMPOS.gracia + 1);
    expect(v.estado?.fase).toBe("juego");
  });

  it("quien deja pasar el tiempo varias veces seguidas pierde; jugar limpia la cuenta", () => {
    const s = enJuego();
    let t = 0;
    const salto = TIEMPOS.turno + TIEMPOS.gracia + 1;
    for (let i = 0; i < FALTAS_MAXIMAS; i++) {
      t += salto;
      const v = leerSala(s.codigo, s.otro, 0, t); // se le acaba al activo
      if (i < FALTAS_MAXIMAS - 1) {
        expect(v.estado?.fase).toBe("juego");
        t += 1;
        actuarEnSala(s.codigo, s.otro, { tipo: "terminar_turno", jugador: 0 }, 0, t);
      } else {
        expect(v.estado?.fase).toBe("fin");
        expect(v.estado?.ganador).toBe(0);
        expect(v.reloj).toBeNull();
      }
    }
  });
});

describe("salir de la sala", () => {
  it("en partida, quien sale pierde y el rival gana en el acto", () => {
    const s = enJuego();
    expect(salirDeSala(s.codigo, s.activo, 50)).toBe("rendido");
    const v = leerSala(s.codigo, s.otro, 0, 60);
    expect(v.estado?.fase).toBe("fin");
    expect(v.estado?.ganador).toBe(0);
    expect(v.estado?.motivoFin).toMatch(/Abandono/);
  });

  it("esperando rival, la sala se cierra", () => {
    const a = crearSala(mazo(1), 0);
    expect(salirDeSala(a.codigo, a.token, 10)).toBe("cerrada");
    expect(() => leerSala(a.codigo, a.token, 0, 20)).toThrow(/No existe/);
  });

  it("nadie saca a otro sin su token", () => {
    const s = enJuego();
    expect(() => salirDeSala(s.codigo, "x".repeat(32), 10)).toThrow(/no es tuya/);
  });
});

describe("guardar y recuperar una sala (reinicio del servidor)", () => {
  it("la partida sigue igual, con los mismos tokens y el reloj de cero", () => {
    const s = enJuego();
    const antes = leerSala(s.codigo, s.activo, 0, 100);
    const guardada = exportarSala(s.codigo);
    expect(guardada?.version).toBe(antes.version);
    __vaciarSalas();
    expect(() => leerSala(s.codigo, s.activo, 0, 200)).toThrow(/No existe/);
    expect(importarSala(guardada?.datos ?? "", 500_000)).toBe(true);
    const despues = leerSala(s.codigo, s.activo, 0, 500_000);
    expect(despues.estado).toEqual(antes.estado);
    expect(despues.rivalConectado).toBe(true);
    expect(despues.reloj?.restanteMs).toBe(TIEMPOS.turno);
    actuarEnSala(s.codigo, s.activo, { tipo: "terminar_turno", jugador: 0 }, 0, 500_100);
    expect(leerSala(s.codigo, s.otro, 0, 500_200).estado?.activo).toBe(0);
  });

  it("una sala que espera rival también vuelve y se puede entrar", () => {
    const a = crearSala(mazo(1), 0);
    const datos = exportarSala(a.codigo)?.datos ?? "";
    __vaciarSalas();
    importarSala(datos, 10);
    expect(unirseASala(a.codigo, mazo(50), 20, 3).token).toBeTruthy();
  });

  it("no guarda los tokens en claro ni reescribe lo que no cambió", () => {
    const a = crearSala(mazo(1), 0);
    const g = exportarSala(a.codigo);
    expect(g?.datos).not.toContain(a.token);
    marcarGuardada(a.codigo, g?.version ?? 0);
    expect(exportarSala(a.codigo)).toBeNull();
  });

  it("no pisa la sala viva ni acepta datos de otro formato", () => {
    const s = enJuego();
    const viejo = exportarSala(s.codigo)?.datos ?? "";
    actuarEnSala(s.codigo, s.activo, { tipo: "terminar_turno", jugador: 0 }, 0, 100);
    const v = leerSala(s.codigo, s.activo, 0, 110).version;
    importarSala(viejo, 120);
    expect(leerSala(s.codigo, s.activo, 0, 130).version).toBe(v);
    expect(importarSala('{"formato":0}', 0)).toBe(false);
    expect(importarSala("no es json", 0)).toBe(false);
  });
});

describe("Duelo Aleatorio", () => {
  it("empareja a dos personas que buscan a la vez", () => {
    const a = buscarDuelo(mazo(1), null, 1000);
    expect(leerSala(a.codigo, a.token, 0, 2000)).toMatchObject({ estado: null, rivalUnido: false });
    const b = buscarDuelo(mazo(50), null, 2500);
    expect(b.codigo).toBe(a.codigo);
    expect(leerSala(a.codigo, a.token, 0, 3000)).toMatchObject({ rivalUnido: true, rivalIa: false });
    // La sala ya está llena: el tercero espera en otra.
    expect(buscarDuelo(mazo(90), null, 3000).codigo).not.toBe(a.codigo);
  });

  it("no empareja con quien cerró la página, ni con una sala de amigos, ni a una cuenta consigo misma", () => {
    const amigos = crearSala(mazo(1), 1000);
    const ido = buscarDuelo(mazo(1), "luna", 1000);
    expect(ido.codigo).not.toBe(amigos.codigo);
    const sola = buscarDuelo(mazo(1), "luna", 60_000);
    expect(sola.codigo).not.toBe(ido.codigo);
    expect(buscarDuelo(mazo(1), "luna", 60_500).codigo).not.toBe(sola.codigo);
    expect(buscarDuelo(mazo(1), "sol", 60_600).codigo).toBe(sola.codigo);
  });

  it("quien cancela la búsqueda deja de ser rival de nadie", () => {
    const a = buscarDuelo(mazo(1), null, 1000);
    salirDeSala(a.codigo, a.token, 1500);
    expect(buscarDuelo(mazo(50), null, 1600).codigo).not.toBe(a.codigo);
  });

  it("sin nadie, la IA se sienta pasado el plazo, y no antes ni si llegó una persona", () => {
    const a = buscarDuelo(mazo(1), null, 1000);
    expect(esperaIa(a.codigo, 1000 + ESPERA_RIVAL_MS - 1)).toBe(false);
    expect(esperaIa(a.codigo, 1000 + ESPERA_RIVAL_MS)).toBe(true);
    leerSala(a.codigo, a.token, 0, 20_000);
    const b = buscarDuelo(mazo(50), null, 21_000);
    sentarIa(a.codigo, mazo(90), 21_100, 7);
    expect(leerSala(a.codigo, b.token, 0, 21_200)).toMatchObject({ rivalUnido: true, rivalIa: false });
    // Una sala de amigos nunca recibe a la IA.
    expect(esperaIa(crearSala(mazo(1), 0).codigo, 10 ** 9)).toBe(false);
  });

  it("la IA juega sola una partida entera, de a una jugada por consulta, y sobrevive a un reinicio", () => {
    const a = buscarDuelo(mazo(1), null, 0);
    sentarIa(a.codigo, mazo(50), 20_000, 7);
    let ahora = 20_000;
    let v = leerSala(a.codigo, a.token, 0, ahora);
    expect(v).toMatchObject({ rivalIa: true, rivalConectado: true });
    expect(v.estado?.jugadores[1].manoAceptada).toBe(true);
    expect(v.estado?.jugadores[1].mano.every((c) => c.def === CARTA_OCULTA)).toBe(true);
    let vistas = 0;
    for (let i = 0; i < 2000 && v.estado?.fase !== "fin"; i++) {
      ahora += 1000;
      if (i === 30) {
        const copia = exportarSala(a.codigo)!;
        __vaciarSalas();
        expect(importarSala(copia.datos, ahora)).toBe(true);
      }
      const antes = v.version;
      v = leerSala(a.codigo, a.token, 0, ahora);
      vistas = Math.max(vistas, v.version - antes);
      if (v.reloj?.mio && v.estado) {
        const e = v.estado;
        const tipo = e.fase === "mulligan" ? "aceptar_mano" : e.pendiente ? "pasar" : "terminar_turno";
        v = actuarEnSala(a.codigo, a.token, { tipo, jugador: 0 }, 0, ahora);
        if (v.estado?.elecciones?.length) {
          ahora += TIEMPOS.turno + TIEMPOS.respuesta;
        }
      }
    }
    expect(v.estado).toMatchObject({ fase: "fin", ganador: 1 });
    // El tiempo agotado del jugador puede sumar otra versión en la misma consulta.
    expect(vistas).toBeLessThanOrEqual(2);
  });

  it("la IA no pierde por tiempo ni se puede reclamar su ausencia", () => {
    const a = buscarDuelo(mazo(1), null, 0);
    sentarIa(a.codigo, mazo(50), 20_000, 7);
    actuarEnSala(a.codigo, a.token, { tipo: "aceptar_mano", jugador: 0 }, 0, 20_100);
    let v = leerSala(a.codigo, a.token, 0, 20_200);
    if (v.reloj?.mio) {
      v = actuarEnSala(a.codigo, a.token, { tipo: "terminar_turno", jugador: 0 }, 0, 20_300);
    }
    expect(v.reloj).toBeNull();
    // Una hora fuera: al volver, la IA sigue donde iba y hace UNA jugada.
    const antes = v.version;
    v = leerSala(a.codigo, a.token, 0, 3_600_000);
    expect(v.version).toBe(antes + 1);
    expect(v.estado?.fase).toBe("juego");
    expect(() => actuarEnSala(a.codigo, a.token, { tipo: "reclamar" }, 0, 3_600_000 + PAUSA_IA_MS)).toThrow(/conectado/);
  });
});
