// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/**
 * La Copa del sábado en marcha: apuntarse, el cuadro y entrar en tu duelo.
 *
 * No hay ningún proceso programado: el cuadro avanza cada vez que alguien lo mira (`avanzar`), igual que el reloj de una
 * partida. Si nadie mira, espera; las rondas tienen hora de cierre, así que al volver se resuelve lo que quedó.
 */
import { ejecutorDeSolicitudes } from "@/lib/solicitudes.mjs";
import { armarCuadro, campeonDe, conSiguienteRonda, copaDe, cruceDe, inicioDe, JUGADORES_MAXIMOS, origenesDeLaCopa, sobresDe, type Cruce, type Cuadro } from "@/lib/tcg/copa";
import { diaDe, huella } from "@/lib/tcg/misiones";
import { atenderSala, crearDueloDeCopa, ErrorDeSala, tokenDeCuenta, zanjarSala, type MazoDeSala } from "@/lib/tcg/salas";
import type { DefCarta } from "@/lib/tcg/tipos";
import { fichasDeCuenta } from "@/server/src/tcg-cuentas.mjs";
import { anotarEntrada, apuntadosDe, apuntarACopa, borrarDeCopa, guardarCuadro, leerCuadro } from "@/server/src/tcg-copa.mjs";
import { darSobre, origenesPorDar } from "@/server/src/tcg-sobres.mjs";

import { catalogo } from "./coleccion";
import { mazoParaSala } from "./mazos";
import { darPremio, guardarSala, recuperarSala } from "./salas-guardadas";

type Apuntado = { cuenta: string; nombre: string; slug: string; mazo: string; entro: boolean };
type Jugador = { cuenta: string; fichas: number[]; ficha: { name: string; slug: string } };

const apuntados = async (copa: string) => (await apuntadosDe(await ejecutorDeSolicitudes(), copa)) as Apuntado[];

// --- cuadro ---------------------------------------------------------------------------------

/** Uno a la vez: dos que miran al mismo tiempo crearían dos salas para el mismo cruce. */
const memoria = globalThis as unknown as { __vtdTcgCopa?: Promise<unknown> };

function avanzar(copa: string, ahora: number): Promise<Cuadro | null> {
  const turno = (memoria.__vtdTcgCopa ?? Promise.resolve()).catch(() => undefined).then(() => paso(copa, ahora));
  memoria.__vtdTcgCopa = turno;
  return turno;
}

async function paso(copa: string, ahora: number): Promise<Cuadro | null> {
  if (ahora < inicioDe(copa)) {
    return null;
  }
  const e = await ejecutorDeSolicitudes();
  const guardado = (await leerCuadro(e, copa)) as Cuadro | null;
  if (guardado && campeonDe(guardado) !== null) {
    return guardado;
  }
  const lista = await apuntados(copa);
  if (!lista.length) {
    return null;
  }
  // Empieza con el primero que mira: si nadie estaba a la hora en punto, sus duelos no nacen ya caducados.
  let cuadro = guardado ?? armarCuadro(copa, lista, ahora);
  const antes = JSON.stringify(guardado);
  for (;;) {
    const ronda = cuadro.rondas[cuadro.rondas.length - 1];
    if (ahora < ronda.abre) {
      break;
    }
    for (const cruce of ronda.cruces.filter((c) => c.ganador === null)) {
      await resolver(cuadro, cruce, lista, ahora);
    }
    const sigue = conSiguienteRonda(cuadro, ahora);
    if (!sigue) {
      break;
    }
    cuadro = sigue;
  }
  if (campeonDe(cuadro) !== null) {
    await premiar(copa, cuadro, lista);
  }
  // Los premios van antes: si fallan, el cuadro sigue sin campeón guardado y se repite.
  if (JSON.stringify(cuadro) !== antes) {
    await guardarCuadro(e, copa, cuadro);
  }
  return cuadro;
}

/** Abre la sala de un cruce, o mira si ya terminó. */
async function resolver({ jugadores }: Cuadro, cruce: Cruce, lista: Apuntado[], ahora: number) {
  const [a, b] = cruce.j.map((i) => jugadores[i]);
  if (a.cuenta === null) {
    cruce.ganador = cruce.j[huella(cruce.j.join(":") + ahora) % 2];
    return;
  }
  if (!cruce.sala) {
    cruce.sala = crearDueloDeCopa([await mazoDe(a.cuenta, lista), await mazoDe(b.cuenta, lista)], [a.cuenta, b.cuenta], [a.nombre, b.nombre], ahora);
    await guardarSala(cruce.sala);
    return;
  }
  await recuperarSala(cruce.sala);
  let marcha = atenderSala(cruce.sala, ahora);
  if (marcha && !marcha.terminada && ahora >= cruce.hasta) {
    zanjarSala(cruce.sala, ahora);
    marcha = atenderSala(cruce.sala, ahora);
  }
  await guardarSala(cruce.sala);
  if (!marcha) {
    // La sala caducó (nadie la tocó en dos horas): pasa el primero, que siempre es una persona.
    cruce.ganador = cruce.j[0];
  } else if (marcha.terminada) {
    await darPremio(cruce.sala);
    if (marcha.ganador === null) {
      // Un empate se repite, con lo que quede de ronda.
      cruce.sala = null;
    } else {
      cruce.ganador = cruce.j[marcha.ganador];
    }
  }
}

/** El mazo con que se apuntó. Si ya no vale (recicló una carta, se retiró otra) juega con uno prestado en vez de quedar fuera. */
async function mazoDe(cuenta: string | null, lista: Apuntado[]): Promise<MazoDeSala> {
  const suyo = lista.find((x) => x.cuenta === cuenta);
  if (!suyo) {
    return mazoParaSala(null, null, null);
  }
  const yo = { cuenta: suyo.cuenta, fichas: (await fichasDeCuenta(await ejecutorDeSolicitudes(), suyo.cuenta)) as number[] };
  try {
    return await mazoParaSala(null, JSON.parse(suyo.mazo), yo);
  } catch (error) {
    if (!(error instanceof ErrorDeSala)) {
      throw error;
    }
    return mazoParaSala(null, null, yo);
  }
}

/** Solo a quien se presentó: apuntarse y no venir no da nada. */
async function premiar(copa: string, cuadro: Cuadro, lista: Apuntado[]) {
  const e = await ejecutorDeSolicitudes();
  for (const { cuenta } of lista.filter((x) => x.entro)) {
    const puesto = cuadro.jugadores.findIndex((j) => j.cuenta === cuenta);
    for (const origen of (await origenesPorDar(e, cuenta, puesto < 0 ? [] : origenesDeLaCopa(copa, sobresDe(cuadro, puesto)))) as string[]) {
      await darSobre(e, { cuenta, origen, tope: Number.MAX_SAFE_INTEGER });
    }
  }
}

// --- lo que se ve -----------------------------------------------------------------------------

export type CruceVisible = { j: [number, number]; ganador: number | null; /** Los PV de cada uno, mientras juegan. */ pv?: [number, number] };
export type CopaDeLaSemana = {
  id: string;
  /** Cuándo empieza (ms). */
  inicio: number;
  /** `desierta`: llegó la hora y no se apuntó nadie. */
  fase: "inscripcion" | "jugando" | "terminada" | "desierta";
  apuntados: { nombre: string; slug: string }[];
  lleno: boolean;
  apuntado: boolean;
  /** `yo`: su puesto en el cuadro. */
  cuadro?: { jugadores: { nombre: string; slug: string | null }[]; rondas: { abre: number; cruces: CruceVisible[] }[]; yo: number | null };
  /** Contra quién le toca jugar ahora mismo. */
  duelo?: { rival: string };
  campeon?: { nombre: string; slug: string | null; carta: DefCarta | null };
  /** Los sobres que ganó. */
  premio?: number;
};

export async function copaDeLaSemana(cuenta: string | null, ahora = Date.now()): Promise<CopaDeLaSemana> {
  const id = copaDe(diaDe(ahora));
  const cuadro = await avanzar(id, ahora);
  const lista = await apuntados(id);
  const comun = {
    id,
    inicio: inicioDe(id),
    apuntados: lista.map(({ nombre, slug }) => ({ nombre, slug })),
    lleno: lista.length >= JUGADORES_MAXIMOS,
    apuntado: lista.some((x) => x.cuenta === cuenta),
  };
  if (!cuadro) {
    return { ...comun, fase: ahora < comun.inicio ? "inscripcion" : "desierta" };
  }
  const { jugadores, rondas } = cuadro;
  const puesto = cuenta ? jugadores.findIndex((j) => j.cuenta === cuenta) : -1;
  const yo = puesto < 0 ? null : puesto;
  const ganador = campeonDe(cuadro);
  const cruce = yo === null ? undefined : cruceDe(cuadro, yo);
  const visible = ({ j, ganador: g, sala }: Cruce): CruceVisible => {
    const marcha = g === null && sala ? atenderSala(sala, ahora) : null;
    return { j, ganador: g, ...(marcha ? { pv: marcha.pv } : {}) };
  };
  const { cartas, claveDe } = await catalogo();
  const slug = ganador === null ? null : jugadores[ganador].slug;
  return {
    ...comun,
    fase: ganador === null ? "jugando" : "terminada",
    cuadro: { jugadores: jugadores.map(({ nombre, slug: s }) => ({ nombre, slug: s })), rondas: rondas.map((r) => ({ abre: r.abre, cruces: r.cruces.map(visible) })), yo },
    ...(cruce?.sala ? { duelo: { rival: jugadores[cruce.j[0] === yo ? cruce.j[1] : cruce.j[0]].nombre } } : {}),
    ...(ganador === null ? {} : { campeon: { nombre: jugadores[ganador].nombre, slug, carta: cartas.get(claveDe.get(slug ?? "") ?? "")?.def ?? null } }),
    ...(ganador !== null && yo !== null && lista.find((x) => x.cuenta === cuenta)?.entro ? { premio: sobresDe(cuadro, yo) } : {}),
  };
}

export type CopaEnMenu = Pick<CopaDeLaSemana, "inicio" | "fase" | "apuntado"> & { cuantos: number; tuTurno: boolean; campeon?: string };

/** `null` si falló: la Copa crea salas y mueve premios, y un tropiezo ahí no puede dejar a nadie sin menú. */
export async function copaParaMenu(cuenta: string): Promise<CopaEnMenu | null> {
  const c = await copaDeLaSemana(cuenta).catch((error: Error) => console.error(`[game] copa: ${error.message}`));
  if (!c) {
    return null;
  }
  return { inicio: c.inicio, fase: c.fase, apuntado: c.apuntado, cuantos: c.apuntados.length, tuTurno: Boolean(c.duelo), ...(c.campeon ? { campeon: c.campeon.nombre } : {}) };
}

/** Con ese mazo, que tiene que valer ya. Repetirlo cambia el mazo. */
export async function apuntarse(yo: Jugador, mazo: unknown, ahora = Date.now()): Promise<CopaDeLaSemana> {
  const c = await copaDeLaSemana(yo.cuenta, ahora);
  if (c.fase !== "inscripcion") {
    throw new ErrorDeSala("copa_empezada", 409, "La Copa de esta semana ya empezó. El lunes se abre la siguiente.");
  }
  if (c.lleno && !c.apuntado) {
    throw new ErrorDeSala("copa_llena", 409, "Ya no quedan puestos en la Copa de esta semana.");
  }
  if (!mazo) {
    throw new ErrorDeSala("mazo_invalido", 400, "Elige un mazo para apuntarte.");
  }
  await mazoParaSala(null, mazo, yo);
  await apuntarACopa(await ejecutorDeSolicitudes(), { copa: c.id, cuenta: yo.cuenta, nombre: yo.ficha.name, slug: yo.ficha.slug, mazo: JSON.stringify(mazo) });
  return copaDeLaSemana(yo.cuenta, ahora);
}

export async function borrarse(cuenta: string, ahora = Date.now()): Promise<CopaDeLaSemana> {
  const c = await copaDeLaSemana(cuenta, ahora);
  if (c.fase === "inscripcion") {
    await borrarDeCopa(await ejecutorDeSolicitudes(), { copa: c.id, cuenta });
  }
  return copaDeLaSemana(cuenta, ahora);
}

/** El sitio en su duelo de ahora. */
export async function entrarEnDuelo(cuenta: string, ahora = Date.now()): Promise<{ codigo: string; token: string }> {
  const id = copaDe(diaDe(ahora));
  const cuadro = await avanzar(id, ahora);
  const codigo = cuadro && cruceDe(cuadro, cuadro.jugadores.findIndex((j) => j.cuenta === cuenta))?.sala;
  const token = codigo && tokenDeCuenta(codigo, cuenta);
  if (!codigo || !token) {
    throw new ErrorDeSala("sin_duelo", 409, "Ahora mismo no tienes ningún duelo de la Copa.");
  }
  await anotarEntrada(await ejecutorDeSolicitudes(), { copa: id, cuenta });
  await guardarSala(codigo);
  return { codigo, token };
}
