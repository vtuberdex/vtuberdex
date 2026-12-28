// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
import { afterEach, describe, expect, it } from "vitest";

import { armarMazo, CARTAS_DE_APOYO, cartaDeFicha, type FichaTcg } from "./cartas";
import {
  __vaciarSalas,
  accionValida,
  actuarEnSala,
  buscarDuelo,
  crearDueloDeCopa,
  crearDueloIa,
  crearSala,
  DESCONECTADO_MS,
  ESPERA_RIVAL_MS,
  esperaIa,
  exportarSala,
  fijarLogros,
  fijarPremio,
  FALTAS_MAXIMAS,
  identidadesDelCruce,
  importarSala,
  leerSala,
  marcarGuardada,
  PAUSA_IA_MS,
  partidasPorAnotar,
  premioPorDar,
  retoDe,
  salirDeSala,
  sentarIa,
  TIEMPOS,
  tokenDeCuenta,
  TURNOS_PARA_PREMIO,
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

describe("el reverso que lleva cada uno", () => {
  const con = (desde: number, reverso?: string) => ({ ...mazo(desde), reverso });

  it("lo ve su rival, no él mismo, también tras un reinicio del servidor", () => {
    const a = crearSala(con(1, "reverso:luna"), 0);
    expect(retoDe(a.codigo, 10)?.reverso).toBe("reverso:luna");
    const b = unirseASala(a.codigo, con(50, "reverso:eclipse"), 20, 3);
    const comprobar = () => {
      expect(leerSala(a.codigo, a.token, 0, 30).reversoRival).toBe("reverso:eclipse");
      expect(leerSala(a.codigo, b.token, 0, 30).reversoRival).toBe("reverso:luna");
    };
    comprobar();
    const { datos } = exportarSala(a.codigo)!;
    __vaciarSalas();
    importarSala(datos, 25);
    comprobar();
  });

  it("también en el Duelo Aleatorio y la Copa; quien no lleva ninguno no manda nada", () => {
    const a = buscarDuelo(mazo(1), "ana", 0);
    const b = buscarDuelo(con(50, "reverso:luna"), "beto", 20);
    expect(leerSala(a.codigo, a.token, 0, 30).reversoRival).toBe("reverso:luna");
    expect(leerSala(a.codigo, b.token, 0, 30)).not.toHaveProperty("reversoRival");
    const codigo = crearDueloDeCopa([con(1, "reverso:luna"), mazo(50)], ["ana", "beto"], ["Ana", "Beto"], 0);
    expect(leerSala(codigo, tokenDeCuenta(codigo, "beto")!, 0, 30).reversoRival).toBe("reverso:luna");
  });

  it("una sala guardada antes de los cosméticos se abre con los de siempre", () => {
    const a = crearSala(mazo(1), 0);
    const { reversos, ...vieja } = JSON.parse(exportarSala(a.codigo)!.datos);
    expect(reversos).toEqual([null, null]);
    __vaciarSalas();
    expect(importarSala(JSON.stringify(vieja), 10)).toBe(true);
    unirseASala(a.codigo, con(50, "reverso:luna"), 20, 3);
    expect(leerSala(a.codigo, a.token, 0, 30).reversoRival).toBe("reverso:luna");
  });
});

describe("reto por enlace", () => {
  it("dice quién reta y si está; se conserva tras un reinicio y desaparece al aceptarse", () => {
    const retador = { nombre: "Ana", slug: "ana" };
    const a = crearSala(mazo(1), 1000, { rapida: true, retador });
    expect(retoDe(a.codigo.toLowerCase(), 1500)).toEqual({ codigo: a.codigo, retador, reverso: null, rapida: true, presente: true });
    expect(retoDe(a.codigo, 1000 + DESCONECTADO_MS + 1)?.presente).toBe(false);
    const copia = exportarSala(a.codigo)!;
    __vaciarSalas();
    expect(retoDe(a.codigo)).toBeNull();
    importarSala(copia.datos, 2000);
    expect(retoDe(a.codigo, 2100)).toMatchObject({ retador, rapida: true });

    const b = unirseASala(a.codigo, mazo(50), 3000, 3);
    expect(retoDe(a.codigo, 3000)).toBeNull();
    // Rápida: 20 PV y 3 Viewers en el primer turno.
    expect(leerSala(a.codigo, b.token, 0, 3100).estado?.jugadores.map((j) => j.pv)).toEqual([20, 20]);
  });

  it("quien busca Duelo Aleatorio no aparece como reto, y su partida es normal", () => {
    const a = buscarDuelo(mazo(1), "ana", 0);
    expect(retoDe(a.codigo, 10)).toBeNull();
    buscarDuelo(mazo(50), "beto", 20);
    expect(leerSala(a.codigo, a.token, 0, 30).estado?.jugadores[0].pv).toBe(30);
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

  it("no empareja a dos de la misma red, ni a quienes ya se cruzaron demasiado hoy", () => {
    const a = buscarDuelo(mazo(1), "ana", 1000, { red: "casa" });
    expect(buscarDuelo(mazo(50), null, 1100, { red: "casa" }).codigo).not.toBe(a.codigo);
    expect(buscarDuelo(mazo(50), "beto", 1200, { red: "otra", vetados: ["cuenta:ana"] }).codigo).not.toBe(a.codigo);
    expect(buscarDuelo(mazo(50), "beto", 1300, { red: "otra", vetados: ["red:casa"] }).codigo).not.toBe(a.codigo);
    expect(identidadesDelCruce(a.codigo)).toBeNull();
    const c = buscarDuelo(mazo(50), null, 1400, { red: "tercera" });
    expect(c.codigo).toBe(a.codigo);
    expect(identidadesDelCruce(a.codigo)?.identidades).toEqual([["cuenta:ana", "red:casa"], ["red:tercera"]]);
  });

  it("a una sala del Duelo Aleatorio no se entra con su código: solo empareja el servidor", () => {
    const a = buscarDuelo(mazo(1), "ana", 1000);
    expect(() => unirseASala(a.codigo, mazo(50), 1100)).toThrow(/No existe/);
    expect(leerSala(a.codigo, a.token, 0, 1200).rivalUnido).toBe(false);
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

describe("premio del Duelo Aleatorio", () => {
  /** Los dos dejan pasar los turnos hasta `turnos` o hasta que a uno se le acaba el mazo. */
  function jugar(cuentas: [string | null, string | null], turnos = Infinity) {
    const a = buscarDuelo(mazo(1), cuentas[0], 0);
    const b = buscarDuelo(mazo(50), cuentas[1], 100);
    const tokens = [a.token, b.token];
    for (let i = 0; i < 2000; i++) {
      const v = leerSala(a.codigo, a.token, 0, 200);
      if (v.estado?.fase === "fin" || (v.estado?.turno ?? 0) >= turnos) {
        break;
      }
      for (const token of tokens) {
        const e = leerSala(a.codigo, token, 0, 200).estado!;
        const mia = e.elecciones?.[0];
        if (mia?.jugador === 0) {
          actuarEnSala(a.codigo, token, { tipo: "elegir", jugador: 0, id: mia.id, uids: e.jugadores[0].mano.slice(0, mia.min).map((c) => c.uid) }, 0, 200);
        } else if (!mia && e.fase === "mulligan" && !e.jugadores[0].manoAceptada) {
          actuarEnSala(a.codigo, token, { tipo: "aceptar_mano", jugador: 0 }, 0, 200);
        } else if (!mia && e.fase === "juego" && e.activo === 0) {
          actuarEnSala(a.codigo, token, { tipo: "terminar_turno", jugador: 0 }, 0, 200);
        }
      }
    }
    const premio = (i: 0 | 1) => leerSala(a.codigo, tokens[i], 0, 300).premio;
    return { codigo: a.codigo, tokens, premio, ganador: () => leerSala(a.codigo, a.token, 0, 300).estado?.ganador as 0 | 1 };
  }

  it("quien gana con cuenta tiene un sobre por recibir; quien pierde, nada", () => {
    const p = jugar(["ana", "beto"]);
    const g = p.ganador();
    expect(premioPorDar(p.codigo)).toEqual({ cuenta: ["ana", "beto"][g], origen: expect.stringMatching(/^duelo:.{20,}/) });
    expect([p.premio(g), p.premio(g === 0 ? 1 : 0)]).toEqual(["pendiente", undefined]);
    fijarPremio(p.codigo, "dado");
    expect(premioPorDar(p.codigo)).toBeNull();
    expect(p.premio(g)).toBe("dado");
  });

  it("lo que se dio se guarda con la sala: tras un reinicio no se vuelve a dar", () => {
    const p = jugar(["ana", "beto"]);
    marcarGuardada(p.codigo, leerSala(p.codigo, p.tokens[0], 0, 300).version);
    fijarPremio(p.codigo, "tope");
    const copia = exportarSala(p.codigo)!;
    __vaciarSalas();
    importarSala(copia.datos, 400);
    expect(premioPorDar(p.codigo)).toBeNull();
    expect(p.premio(p.ganador())).toBe("tope");
  });

  it("la partida terminada se anota para los dos, con lo que hizo cada uno, y sobrevive a un reinicio", () => {
    const p = jugar(["ana", "beto"]);
    marcarGuardada(p.codigo, leerSala(p.codigo, p.tokens[0], 0, 300).version - 1);
    const copia = exportarSala(p.codigo)!;
    __vaciarSalas();
    importarSala(copia.datos, 400);
    const g = p.ganador();
    const filas = partidasPorAnotar(p.codigo);
    expect(filas.map((f) => [f.cuenta, f.resultado])).toEqual([
      ["ana", g === 0 ? "victoria" : "derrota"],
      ["beto", g === 1 ? "victoria" : "derrota"],
    ]);
    expect(filas[0]).toMatchObject({ ia: 0, conteo: { cartas: 0 } });
    expect(leerSala(p.codigo, p.tokens[0], 0, 500).logros).toBeNull();
    fijarLogros(p.codigo, [[{ tipo: "sobre", texto: "Primera victoria del día" }], []]);
    expect(partidasPorAnotar(p.codigo)).toEqual([]);
    expect(leerSala(p.codigo, p.tokens[0], 0, 500).logros).toEqual([{ tipo: "sobre", texto: "Primera victoria del día" }]);
  });

  it("no se anota ni para un invitado, ni si alguien abandonó enseguida, ni en salas de amigos", () => {
    expect(partidasPorAnotar(jugar([null, null]).codigo)).toEqual([]);
    const corta = jugar(["ana", "beto"], 2);
    actuarEnSala(corta.codigo, corta.tokens[1], { tipo: "rendirse", jugador: 0 }, 0, 250);
    expect(partidasPorAnotar(corta.codigo)).toEqual([]);
    expect(leerSala(corta.codigo, corta.tokens[0], 0, 300).logros).toBeUndefined();
    const a = crearSala(mazo(1), 0, { cuenta: "ana" });
    const b = unirseASala(a.codigo, mazo(50), 0, 3);
    actuarEnSala(a.codigo, b.token, { tipo: "rendirse", jugador: 0 }, 0, 10);
    expect(partidasPorAnotar(a.codigo)).toEqual([]);
  });

  it("a un invitado que gana se le dice qué se perdió, sin dar nada", () => {
    const p = jugar([null, null]);
    expect(premioPorDar(p.codigo)).toBeNull();
    expect(p.premio(p.ganador())).toBe("invitado");
  });

  it("que el rival abandone enseguida no premia; tras una partida de verdad, sí", () => {
    const corta = jugar(["ana", "beto"], 3);
    salirDeSala(corta.codigo, corta.tokens[1], 250);
    expect(premioPorDar(corta.codigo)).toBeNull();
    expect(corta.premio(0)).toBe("corta");

    const larga = jugar(["ana", "beto"], TURNOS_PARA_PREMIO);
    actuarEnSala(larga.codigo, larga.tokens[1], { tipo: "rendirse", jugador: 0 }, 0, 250);
    expect(premioPorDar(larga.codigo)).toMatchObject({ cuenta: "ana" });
  });

  it("rendirse enseguida tampoco premia al rival, y las salas de amigos nunca", () => {
    const p = jugar(["ana", "beto"], 2);
    actuarEnSala(p.codigo, p.tokens[1], { tipo: "rendirse", jugador: 0 }, 0, 250);
    expect(p.premio(0)).toBe("corta");

    const a = crearSala(mazo(1), 0, { cuenta: "ana" });
    const b = unirseASala(a.codigo, mazo(50), 0, 3);
    actuarEnSala(a.codigo, b.token, { tipo: "rendirse", jugador: 0 }, 0, 10);
    expect(premioPorDar(a.codigo)).toBeNull();
    expect(leerSala(a.codigo, a.token, 0, 20).premio).toBeUndefined();
  });

  it("elegida contra la IA premia según el nivel, sin reloj, y sobrevive a un reinicio", () => {
    const ganada = (nivel: "facil" | "normal" | "dificil") => {
      const { codigo, token } = crearDueloIa(mazo(1), mazo(50), { cuenta: "ana", nivel }, 0, 3);
      expect(leerSala(codigo, token, 0, 60 * 60_000)).toMatchObject({ rivalIa: true, reloj: null });
      const copia = JSON.parse(exportarSala(codigo)!.datos);
      copia.estado = { ...copia.estado, fase: "fin", ganador: 0 };
      __vaciarSalas();
      expect(importarSala(JSON.stringify(copia), 60 * 60_000)).toBe(true);
      return { premio: leerSala(codigo, token, 0, 60 * 60_000).premio, sobre: premioPorDar(codigo)?.cuenta, ia: partidasPorAnotar(codigo)[0].ia };
    };
    expect(ganada("normal")).toEqual({ premio: "pendiente", sobre: "ana", ia: 1 });
    expect(ganada("dificil")).toEqual({ premio: "pendiente", sobre: "ana", ia: 3 });
    // La fácil no da el sobre del duelo, pero la partida se anota: suma fans, misiones y la primera victoria del día.
    expect(ganada("facil")).toEqual({ premio: "facil", sobre: undefined, ia: 2 });
  });

  it("si gana la IA no hay premio", () => {
    const a = buscarDuelo(mazo(1), "ana", 0);
    sentarIa(a.codigo, mazo(50), 20_000, 7);
    actuarEnSala(a.codigo, a.token, { tipo: "rendirse", jugador: 0 }, 0, 21_000);
    expect(premioPorDar(a.codigo)).toBeNull();
    expect(leerSala(a.codigo, a.token, 0, 21_100).premio).toBeUndefined();
  });
});
