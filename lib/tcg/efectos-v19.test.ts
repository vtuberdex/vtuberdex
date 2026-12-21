// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/**
 * Catálogo v19 de mad (2026-12-21): los efectos que faltaban, sumados a la lista de efectos del
 * mantenedor (no a un glosario aparte). Un test por efecto, en partida.
 */
import { describe, expect, it } from "vitest";


import { aplicarAccion, ataqueEfectivo, crearPartida, eleccionActual, marcasDe, motivoParaNoJugar } from "./motor";
import type { Accion, Activador, DefCarta, Efecto, Estado, Habilidad, JugadorId, VtuberEnMesa } from "./tipos";

function carta(codigo: string, extra: Partial<DefCarta> = {}): DefCarta {
  return {
    codigo,
    tipo: "vtuber",
    nombre: codigo,
    coste: 1,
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
  };
}

const hab = (efectos: Efecto[], activador: Activador = "al_entrar"): Habilidad => ({
  nombre: `H-${activador}`,
  activador,
  requisito: { tipo: "indie" },
  efectos,
  texto: "",
});

const canje = (codigo: string, efectos: Efecto[], extra: Partial<DefCarta> = {}) =>
  carta(codigo, { tipo: "hechizo", salud: 0, ataque: 0, efectos, ...extra });

/** Un VTuber que gana +1 de Ataque cuando pasa `activador` (así se ve si reaccionó y cuántas veces). */
const vigia = (activador: Activador) => carta(`VIGIA-${activador}`, { habilidades: [hab([{ tipo: "ataque", n: 1, alcance: "propio" }], activador)] });

function partida(): Estado {
  const mazo = Array(40).fill("B");
  const e = crearPartida({ defs: [carta("B")], mazos: [mazo, [...mazo]], semilla: 7, primero: 0, reglas: { copiasMaximas: 99 } }).estado;
  return hacer(hacer(e, { tipo: "aceptar_mano", jugador: 0 }), { tipo: "aceptar_mano", jugador: 1 });
}

function hacer(e: Estado, a: Accion): Estado {
  const r = aplicarAccion(e, a);
  if (r.error) {
    throw new Error(r.error);
  }
  return r.estado;
}

function enMesa(e: Estado, j: JugadorId, def: DefCarta): string {
  e.defs[def.codigo] = def;
  const uid = `m${e.siguienteUid++}`;
  const v: VtuberEnMesa = {
    uid,
    def: def.codigo,
    salud: def.salud,
    ataque: def.ataque,
    defensa: def.defensa,
    ataqueTemporal: 0,
    agotado: false,
    enPreparacion: false,
    arma: null,
    armaDef: null,
    habilidadesUsadas: [],
  };
  e.jugadores[j].mesa.push(v);
  return uid;
}

function enMano(e: Estado, j: JugadorId, def: DefCarta): string {
  e.defs[def.codigo] = def;
  const uid = `h${e.siguienteUid++}`;
  e.jugadores[j].mano.push({ uid, def: def.codigo, dueno: j });
  return uid;
}

function jugar(e: Estado, j: JugadorId, def: DefCarta, objetivo?: string): Estado {
  const uid = enMano(e, j, def);
  e.jugadores[j].viewers = 10;
  return hacer(e, { tipo: "jugar", jugador: j, uid, objetivo });
}

const ataque = (e: Estado, j: JugadorId, uid: string) => e.jugadores[j].mesa.find((v) => v.uid === uid)?.ataque;

const salud = (e: Estado, j: JugadorId, uid: string) => e.jugadores[j].mesa.find((v) => v.uid === uid)?.salud;
const en = (e: Estado, j: JugadorId, uid: string) => e.jugadores[j].mesa.some((v) => v.uid === uid);

describe("Control por Coste", () => {
  it("Bloquear por Coste: no juega cartas de ese Coste", () => {
    const e = partida();
    const tras = jugar(e, 0, canje("BLOQUEO", [{ tipo: "bloquear_por_coste", n: 2, comparador: "menor_igual", lado: "propio" }]));
    const barata = enMano(tras, 0, carta("BARATA", { coste: 1 }));
    const cara = enMano(tras, 0, carta("CARA", { coste: 3 }));
    expect(motivoParaNoJugar(tras, 0, barata)).toMatch(/Bloqueado/);
    expect(motivoParaNoJugar(tras, 0, cara)).toBeNull();
  });

  it("Destruir y Desterrar por Coste solo tocan a los que pasan el filtro", () => {
    const e = partida();
    const barato = enMesa(e, 1, carta("BARATO", { coste: 1 }));
    const caro = enMesa(e, 1, carta("CARO", { coste: 5 }));
    const tras = jugar(e, 0, canje("PURGA", [{ tipo: "destruir_por_coste", n: 2, comparador: "menor_igual", alcance: "todos_rivales" }]));
    expect([en(tras, 1, barato), en(tras, 1, caro)]).toEqual([false, true]);
    const fuera = jugar(tras, 0, canje("FUERA", [{ tipo: "desterrar_por_coste", n: 5, comparador: "igual", alcance: "todos_rivales" }]));
    expect(en(fuera, 1, caro)).toBe(false);
    expect(fuera.jugadores[1].desterradas?.some((c) => c.uid === caro)).toBe(true);
  });

  it("Negar por Coste anula la próxima activación rival de ese Coste", () => {
    const e = partida();
    const v = enMesa(e, 1, vigia("al_recibir_dano_directo"));
    const tras = jugar(e, 0, canje("NIEGA", [{ tipo: "negar_por_coste", n: 3, comparador: "menor_igual" }, { tipo: "danar_jugador", n: 1 }]));
    expect(ataque(tras, 1, v)).toBe(2);
    expect(marcasDe(tras.jugadores[1]).negarCoste).toBeUndefined();
  });
});

describe("Stats y daño", () => {
  it("Aura rival: resta Ataque y Defensa a los VTubers rivales", () => {
    const e = partida();
    const v = enMesa(e, 1, carta("R", { ataque: 3, defensa: 2 }));
    e.defs.TOXICO = carta("TOXICO", {
      tipo: "escenario",
      salud: 0,
      ataque: 0,
      defensa: 0,
      habilidades: [hab([{ tipo: "aura_rival", stat: "ataque", n: 1 }, { tipo: "aura_rival", stat: "defensa", n: 1 }], "continua")],
    });
    const con = jugar(e, 0, e.defs.TOXICO);
    expect(ataqueEfectivo(con, v)).toBe(2);
    expect(con.jugadores[1].mesa[0].defensa).toBe(1);
  });

  it("Daño dividido, Escudo de un golpe y Reflejo de daño", () => {
    const e = partida();
    const r = enMesa(e, 1, carta("R", { salud: 2 }));
    const dividido = jugar(e, 0, canje("SPLIT", [{ tipo: "danar_dividido", n: 2 }]));
    expect(en(dividido, 1, r)).toBe(false);

    const f = partida();
    const v = enMesa(f, 0, carta("V"));
    const escudado = jugar(f, 0, canje("BURBUJA", [{ tipo: "escudo", alcance: "todos_propios" }, { tipo: "danar", n: 2, alcance: "todos_propios" }]));
    expect(salud(escudado, 0, v)).toBe(3);
    expect(escudado.jugadores[0].mesa[0].escudo).toBeUndefined();

    const g = partida();
    g.jugadores[0].ultimoDano = { n: 3, turno: g.turno };
    const pv = g.jugadores[1].pv;
    expect(jugar(g, 0, canje("ESPEJO", [{ tipo: "reflejar_dano" }])).jugadores[1].pv).toBe(pv - 3);
  });

  it("Golpe preventivo: si tumba al blanco, no recibe el golpe de vuelta", () => {
    const e = partida();
    const a = enMesa(e, 0, carta("A", { ataque: 3, salud: 3 }));
    const b = enMesa(e, 1, carta("B2", { ataque: 3, salud: 3 }));
    const listo = jugar(e, 0, canje("PRIMERO", [{ tipo: "primer_golpe", alcance: "todos_propios" }]));
    const tras = hacer(listo, { tipo: "atacar", jugador: 0, uid: a, objetivo: b });
    expect(en(tras, 1, b)).toBe(false);
    expect(salud(tras, 0, a)).toBe(3);
  });

  it("Pasar sus mejoras al salir (Baton Pass) y Contadores de Hype", () => {
    const e = partida();
    enMesa(e, 0, carta("RELEVO", { salud: 1, habilidades: [hab([{ tipo: "transferir_stats", alcance: "propio_aleatorio" }], "al_hiatus")] }));
    e.jugadores[0].mesa[0].ataque = 5;
    const otro = enMesa(e, 0, carta("OTRO", { salud: 9 }));
    const tras = jugar(e, 0, canje("GOLPE", [{ tipo: "danar", n: 1, alcance: "todos_propios" }]));
    expect(ataque(tras, 0, otro)).toBe(5);

    const f = partida();
    const hype = jugar(f, 0, carta("HYPE", { habilidades: [hab([{ tipo: "contador_hype", n: 2 }])] }));
    expect(hype.jugadores[0].mesa.at(-1)).toMatchObject({ ataque: 4, hype: 2 });
  });
});

describe("Viewers", () => {
  it("Subir o bajar Viewers a los dos, Reembolso y Pagar PV por Viewers", () => {
    const e = partida();
    e.jugadores[0].contadorViewers = 5;
    e.jugadores[1].contadorViewers = 5;
    const baja = jugar(e, 0, canje("CAIDA", [{ tipo: "ajustar_viewers", n: 2, quien: "ambos", sentido: "baja", modoViewers: "permanente" }]));
    expect([baja.jugadores[0].contadorViewers, baja.jugadores[1].contadorViewers]).toEqual([3, 3]);

    const f = partida();
    f.jugadores[0].contadorViewers = 10;
    const reembolso = jugar(f, 0, canje("CASHBACK", [{ tipo: "reembolso", n: 1 }], { coste: 2 }));
    expect(reembolso.jugadores[0].viewers).toBe(9);

    const g = partida();
    const pv = g.jugadores[0].pv;
    const pago = jugar(g, 0, canje("CONVERSION", [{ tipo: "pv_a_viewers", n: 2 }]));
    expect([pago.jugadores[0].pv, pago.jugadores[0].viewers]).toEqual([pv - 2, 11]);
  });
});

describe("Mesa y zonas", () => {
  const espada = () => carta("ESPADA", { tipo: "arma", salud: 0, ataque: 2, defensa: 0, objetivo: "vtuber_propio" });

  it("Quitar el Arma la devuelve a la mano de su dueño y le saca el Ataque", () => {
    const e = partida();
    const v = enMesa(e, 0, carta("V"));
    const armado = jugar(e, 0, espada(), v);
    expect(ataque(armado, 0, v)).toBe(4);
    const tras = jugar(armado, 0, canje("DESARME", [{ tipo: "quitar_arma", alcance: "todos_propios", destino: "mano" }]));
    expect(ataque(tras, 0, v)).toBe(2);
    expect(tras.jugadores[0].mano.some((c) => c.def === "ESPADA")).toBe(true);
  });

  it("Devolver o destruir el Escenario rival", () => {
    const e = partida();
    e.defs.PLAZA = carta("PLAZA", { tipo: "escenario", salud: 0, ataque: 0, defensa: 0 });
    e.jugadores[1].escenario = { uid: "esc", def: "PLAZA", dueno: 1 };
    const tras = jugar(e, 0, canje("FUERA", [{ tipo: "devolver_escenario", lado: "rival" }]));
    expect(tras.jugadores[1].escenario).toBeNull();
    expect(tras.jugadores[1].mano.some((c) => c.uid === "esc")).toBe(true);
  });

  it("Tokens Moderador 3/3/3, Revivir al portador y Recuperar un Arma", () => {
    const e = partida();
    const tokens = jugar(e, 0, canje("TOKENS", [{ tipo: "invocar_token", n: 1, token: "moderador" }]));
    expect(tokens.jugadores[0].mesa.at(-1)).toMatchObject({ ataque: 3, defensa: 3, salud: 3 });

    const f = partida();
    const portador = enMesa(f, 0, carta("PORTADOR", { salud: 1 }));
    const leal = carta("LEAL", { tipo: "arma", salud: 0, ataque: 0, defensa: 0, objetivo: "vtuber_propio", habilidades: [hab([{ tipo: "revivir_portador" }], "al_hiatus")] });
    const armado = jugar(f, 0, leal, portador);
    const tras = jugar(armado, 0, canje("GOLPE", [{ tipo: "danar", n: 5, alcance: "todos_propios" }]));
    expect(en(tras, 0, portador)).toBe(true);

    const g = partida();
    g.defs.ESPADA = espada();
    g.jugadores[0].hiatus.push({ uid: "arma1", def: "ESPADA", dueno: 0 });
    const recupera = jugar(g, 0, canje("FORJA", [{ tipo: "recuperar_arma" }]));
    expect(recupera.jugadores[0].mano.some((c) => c.uid === "arma1")).toBe(true);
  });

  it("Sellar el Hiatus frena lo que saca cartas de él", () => {
    const e = partida();
    e.defs.ESPADA = espada();
    e.jugadores[0].hiatus.push({ uid: "arma1", def: "ESPADA", dueno: 0 });
    marcasDe(e.jugadores[0]).hiatusSellado = 1;
    const tras = jugar(e, 0, canje("FORJA", [{ tipo: "recuperar_arma" }]));
    expect(tras.jugadores[0].hiatus.some((c) => c.uid === "arma1")).toBe(true);
  });
});

describe("Mano y mazo", () => {
  it("Barajar cartas de la mano rival en su mazo", () => {
    const e = partida();
    const [mano, mazo] = [e.jugadores[1].mano.length, e.jugadores[1].mazo.length];
    const tras = jugar(e, 0, canje("BARAJA", [{ tipo: "barajar_mano", n: 2, lado: "rival" }]));
    expect([tras.jugadores[1].mano.length, tras.jugadores[1].mazo.length]).toEqual([mano - 2, mazo + 2]);
  });

  it("Buscar en el mazo rival y mandarla al Hiatus: elige el jugador", () => {
    const e = partida();
    const abierta = jugar(e, 0, canje("SAQUEO", [{ tipo: "buscar_y_enviar", n: 1, lado: "rival", zona: "hiatus" }]));
    const el = eleccionActual(abierta);
    expect(el?.jugador).toBe(0);
    const elegida = el!.cartas![3].uid;
    const tras = hacer(abierta, { tipo: "elegir", jugador: 0, id: el!.id, uids: [elegida] });
    expect(tras.jugadores[1].hiatus.some((c) => c.uid === elegida)).toBe(true);
  });

  it("Adivinar el tope: si es un VTuber, va a tu mesa", () => {
    const e = partida();
    const mesa = e.jugadores[0].mesa.length;
    const tras = jugar(e, 0, canje("ADIVINA", [{ tipo: "adivinar_tope", lado: "propio", tipoCarta: "vtuber" }]));
    expect(tras.jugadores[0].mesa.length).toBe(mesa + 1);
  });

  it("Tope de mano +N (continua): no descarta al cerrar el turno", () => {
    const e = partida();
    enMesa(e, 0, carta("AMPLIA", { habilidades: [hab([{ tipo: "ampliar_mano", n: 2 }], "continua")] }));
    while (e.jugadores[0].mano.length < 10) {
      enMano(e, 0, carta("B"));
    }
    const tras = hacer(e, { tipo: "terminar_turno", jugador: 0 });
    expect(tras.activo).toBe(1);
    expect(tras.jugadores[0].mano.length).toBe(10);
  });
});

describe("Control y turno", () => {
  it("Modo lento, Alargar estados y Reiniciar «Una vez por turno»", () => {
    const e = partida();
    const r = enMesa(e, 1, carta("R"));
    e.jugadores[1].mesa[0].sellado = 1;
    const tras = jugar(e, 0, canje("LENTO", [{ tipo: "modo_lento", n: 1 }, { tipo: "extender_estados", n: 2 }]));
    expect(marcasDe(tras.jugadores[1]).maxJugadas).toBe(1);
    expect(tras.jugadores[1].mesa.find((v) => v.uid === r)?.sellado).toBe(3);

    const f = partida();
    enMesa(f, 0, carta("V"));
    f.jugadores[0].mesa[0].habilidadesUsadas = [0];
    const reinicio = jugar(f, 0, canje("OTRA", [{ tipo: "reiniciar_opt", alcance: "todos_propios" }]));
    expect(reinicio.jugadores[0].mesa[0].habilidadesUsadas).toEqual([]);
  });
});

describe("Cadena y reacción", () => {
  it("Desviar el próximo efecto rival: deja el desvío y el efecto va a otro blanco", () => {
    const e = partida();
    const mio = enMesa(e, 0, carta("MIO"));
    const prepara = jugar(e, 0, canje("DESVIO", [{ tipo: "redirigir_efecto", alcance: "propio_aleatorio", origen: "todos" }]));
    expect(marcasDe(prepara.jugadores[1]).desvio).toEqual({ hacia: mio, origen: "todos" });

    // Del otro lado: el rival (jugador 1) dejó un desvío hacia su VTuber débil.
    const f = partida();
    const fuerte = enMesa(f, 1, carta("FUERTE", { ataque: 5 }));
    const debil = enMesa(f, 1, carta("DEBIL", { ataque: 1 }));
    marcasDe(f.jugadores[0]).desvio = { hacia: debil, origen: "todos" };
    const tras = jugar(f, 0, canje("RAYO", [{ tipo: "danar", n: 2, alcance: "rival_mas_fuerte" }]));
    expect([salud(tras, 1, fuerte), salud(tras, 1, debil)]).toEqual([3, 1]);
    expect(marcasDe(tras.jugadores[0]).desvio).toBeUndefined();
  });

  it("Bloqueo de negación: el rival no puede responder con Contra-efecto", () => {
    const e = partida();
    enMano(e, 1, canje("TRAMPA", [], { palabrasClave: ["contra_efecto"] }));
    const abierta = jugar(e, 0, canje("ESCUDO", [{ tipo: "sin_negacion" }]));
    // El propio Canje sí abre ventana (todavía no hay bloqueo): la deja pasar.
    const tras = hacer(abierta, { tipo: "elegir", jugador: 1, id: eleccionActual(abierta)!.id, uids: [] });
    const roba = jugar(tras, 0, carta("ROBA2", { habilidades: [hab([{ tipo: "robar", n: 2 }])] }));
    expect(eleccionActual(roba)).toBeNull();
  });

  it("Repetir el último Canje del Hiatus y desterrarlo", () => {
    const e = partida();
    e.defs.DATO = canje("DATO", [{ tipo: "robar", n: 2 }]);
    e.jugadores[0].hiatus.push({ uid: "dato", def: "DATO", dueno: 0 });
    const mano = e.jugadores[0].mano.length;
    const tras = jugar(e, 0, canje("ECO", [{ tipo: "repetir_canje", luego: "desterrar" }]));
    expect(tras.jugadores[0].mano.length).toBe(mano + 2);
    expect(tras.jugadores[0].desterradas?.some((c) => c.uid === "dato")).toBe(true);
  });

  it("Al finalizar cadena: reacciona cuando se cierra la ventana de respuestas", () => {
    const e = partida();
    const v = enMesa(e, 0, vigia("al_finalizar_cadena"));
    enMano(e, 1, canje("TRAMPA", [], { palabrasClave: ["contra_efecto"] }));
    const abierta = jugar(e, 0, carta("ROBA2", { habilidades: [hab([{ tipo: "robar", n: 2 }])] }));
    expect(ataque(abierta, 0, v)).toBe(2);
    const cerrada = hacer(abierta, { tipo: "elegir", jugador: 1, id: eleccionActual(abierta)!.id, uids: [] });
    // La reacción también se puede contestar: el rival vuelve a tener su ventana y la deja pasar.
    expect(eleccionActual(cerrada)?.jugador).toBe(1);
    const tras = hacer(cerrada, { tipo: "elegir", jugador: 1, id: eleccionActual(cerrada)!.id, uids: [] });
    expect(ataque(tras, 0, v)).toBe(3);
    expect(tras.cadenaAbierta).toBeUndefined();
  });
});
