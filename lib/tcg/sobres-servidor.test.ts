// @vitest-environment node
/** Colección y sobres por sus rutas: mazo inicial, jugar solo con lo propio, premio del duelo y apertura. */
import { DatabaseSync } from "node:sqlite";

import { beforeEach, describe, expect, test, vi } from "vitest";

import type { FichaTcg } from "./cartas";

const h = vi.hoisted(() => ({ e: null as unknown, activas: new Set<number>(), falla: false, fuera: new Set<number>(), conFacciones: false, armas: [] as unknown[] }));

const ficha = (i: number): FichaTcg => ({
  slug: `v-${i}`,
  nombre: `V${i}`,
  dex: i,
  color: null,
  imagen: "x.webp",
  facciones: [],
  stats: null,
  powerScore: null,
  premium: null,
  habilidades: [],
});
const TODAS = Array.from({ length: 230 }, (_, i) => ficha(i + 1));

vi.mock("@/app/game/_servidor/fichas", () => ({
  cargarApoyoTcg: async () => ({ asignaciones: {}, armas: h.armas }),
  fichasRetiradas: async () => ({ ids: h.fuera }),
  cargarFichasTcg: async (_red: string | null, p: { tipo: string; page: number; perPage: number; slugs: string[]; cantidad: number }) => {
    const pagina =
      p.tipo === "slugs" ? TODAS.filter((f) => p.slugs.includes(f.slug)) : p.tipo === "azar" ? TODAS.slice(100, 100 + p.cantidad) : TODAS.slice((p.page - 1) * p.perPage, p.page * p.perPage);
    const fichas = pagina.filter((f) => !h.fuera.has(f.dex + 1000));
    if (h.conFacciones) {
      // Los impares son de Alba, por una subfacción; los pares, de Bruma.
      const alba = { slug: "alba-sur", label: "Alba (Sur)", icono: null, madres: ["alba"], madreLabel: "Alba" };
      const bruma = { slug: "bruma", label: "Bruma", icono: "/bruma.png" };
      return { fichas: fichas.map((f) => ({ ...f, facciones: [f.dex % 2 ? alba : bruma] })), ids: fichas.map((f) => f.dex + 1000), total: TODAS.length, esperaS: null };
    }
    return { fichas, ids: fichas.map((f) => f.dex + 1000), total: TODAS.length, esperaS: null };
  },
}));
vi.mock("@/lib/mi-ficha.mjs", () => ({
  fichaActivaPorId: (_db: unknown, id: number) => (h.activas.has(id) ? { id, slug: `v-${id - 1000}`, name: `V${id - 1000}` } : null),
  fichasDelCorreo: async () => [],
}));
vi.mock("@/lib/diario.mjs", () => ({ dbConDiario: async () => ({}) }));
vi.mock("@/lib/sesion-visitante.mjs", () => ({ exigirSesion: () => null }));
vi.mock("@/lib/solicitudes.mjs", () => ({
  ejecutorDeSolicitudes: async () => {
    if (h.falla) {
      throw new Error("base caída");
    }
    return h.e;
  },
}));

import { GET as verImagen } from "@/app/api/game/armas/[id]/imagen/route";
import { GET as verCuenta } from "@/app/api/game/cuenta/route";
import { GET as verColeccion } from "@/app/api/game/coleccion/route";
import { POST as duelo } from "@/app/api/game/duelo/route";
import { POST as contraIa } from "@/app/api/game/ia/route";
import { GET as verCopa, POST as usarCopa } from "@/app/api/game/copa/route";
import { GET as verDraft, POST as usarDraft } from "@/app/api/game/draft/route";
import { POST as elegirFaccion } from "@/app/api/game/guerra/route";
import { GET as verAlbum, POST as taller } from "@/app/api/game/album/route";
import { GET as verClasificacion } from "@/app/api/game/clasificacion/route";
import { GET as verPerfil, POST as cambiarPerfil } from "@/app/api/game/perfil/route";
import { POST as crear } from "@/app/api/game/salas/route";
import { DELETE as dejar, GET as preguntar, POST as entrarEnSala } from "@/app/api/game/salas/[codigo]/route";
import { POST as terminarTutorial } from "@/app/api/game/tutorial/route";
import { GET as verCupos, POST as abrir } from "@/app/api/game/sobres/route";
import { hoyEnElJuego } from "@/app/game/_servidor/temporadas";
import { ejecutorSqlite } from "@/server/src/solicitudes.mjs";
import { abrirSesionDeJuego, borrarMazoDeCuenta, guardarMazoDeCuenta } from "@/server/src/tcg-cuentas.mjs";
import { ponerDestacada } from "@/server/src/tcg-destacada.mjs";
import { ganarLunares } from "@/server/src/tcg-fragmentos.mjs";
import { elegirBando } from "@/server/src/tcg-guerra.mjs";
import { anotarPartida } from "@/server/src/tcg-partidas.mjs";
import { darSobre, moverEnTaller } from "@/server/src/tcg-sobres.mjs";
import { crearArma } from "@/server/src/tcg-habilidades.mjs";
import { fechaLarga } from "@/shared/tcg-dias.mjs";
import { LUNARES_POR_COPIA } from "@/shared/tcg-fragmentos.mjs";

import type { CopaDeLaSemana } from "@/app/game/_servidor/copa";

import type { Hueco } from "./album";
import { inicioDe } from "./copa";
import { FANS_PARA_EL_MARCO } from "./guerra";
import { lunesDe, sumarDias } from "./misiones";
import { problemasDelMazo, totalDe, type MazoGuardado } from "./mazo-guardado";
import { PV_DEL_JEFE, SOBRES_DEL_JEFE } from "./jefe";
import { __vaciarSalas, TURNOS_PARA_PREMIO, type VistaDeSala } from "./salas";
import { FABRICAR } from "./taller";
import type { Estado } from "./tipos";

let turno = 0;
const pedir = (method: string, cookie = "", cuerpo?: unknown, token = "") =>
  new Request("http://localhost/api/game/x?desde=0", {
    method,
    headers: { "content-type": "application/json", host: "localhost", "x-real-ip": `10.0.${++turno >> 8}.${turno % 256}`, cookie, "x-sala-token": token },
    ...(method === "GET" ? {} : { body: JSON.stringify(cuerpo ?? {}) }),
  });
const copa = (r: Request) => verCopa(r);
const draft = (r: Request) => (r.method === "GET" ? verDraft(r) : usarDraft(r));
const json = async (r: Response | Promise<Response>) => (await r).json();

async function cuentaDe(id: number) {
  h.activas.add(id);
  const { token, cuenta } = await abrirSesionDeJuego(h.e, { fichas: [id], email: `v${id}@example.com` });
  return { cookie: `vtd_tcg=${token}`, cuenta };
}

beforeEach(() => {
  h.e = ejecutorSqlite(new DatabaseSync(":memory:"));
  h.activas.clear();
  h.falla = false;
  h.fuera.clear();
  h.conFacciones = false;
  h.armas = [];
  __vaciarSalas();
  // La clasificación se guarda unos segundos en memoria: cada prueba empieza con la suya.
  (globalThis as { __vtdTcgTablas?: unknown }).__vtdTcgTablas = undefined;
});

describe("mazo inicial", () => {
  test("la primera visita da 40 cartas y un mazo listo con tu VTuber; la segunda no da más", async () => {
    const { cookie } = await cuentaDe(1005);
    const r = await json(verCuenta(pedir("GET", cookie)));
    const mazo = r.mazos[0].mazo as MazoGuardado;
    expect(mazo.nombre).toBe("Mazo inicial");
    expect(problemasDelMazo(mazo)).toEqual([]);
    expect(mazo.vtubers["v-5"]).toBeGreaterThan(0);
    expect(r.coleccion).toEqual({ vtubers: mazo.vtubers, apoyo: mazo.apoyo });
    expect(r.sobres).toEqual([]);
    expect(await json(verCuenta(pedir("GET", cookie)))).toEqual(r);
  });

  test("la primera partida da un sobre una sola vez, y a un invitado ninguno", async () => {
    const { cookie } = await cuentaDe(1005);
    expect((await json(verCuenta(pedir("GET", cookie)))).tutorial).toBe(true);
    expect(await json(terminarTutorial(pedir("POST", cookie)))).toEqual({ nuevo: true });
    expect(await json(terminarTutorial(pedir("POST", cookie)))).toEqual({ nuevo: false });
    const r = await json(verCuenta(pedir("GET", cookie)));
    expect(r.sobres).toHaveLength(1);
    expect(r.tutorial).toBe(false);
    expect((await terminarTutorial(pedir("POST"))).status).toBe(401);
  });

  test("los sobres de duelo ganados hoy dicen cuándo vuelven; los demás premios no gastan cupo, y un invitado no tiene", async () => {
    const { cookie, cuenta } = await cuentaDe(1005);
    expect((await json(verCuenta(pedir("GET", cookie)))).cupos).toEqual([]);
    const HORA = 3_600_000;
    await darSobre(h.e, { cuenta, origen: "duelo:a", tope: 10, ahora: Date.now() - 20 * HORA });
    await darSobre(h.e, { cuenta, origen: "logro:x", tope: 10 });
    for (const { cupos } of [await json(verCuenta(pedir("GET", cookie))), await json(verCupos(pedir("GET", cookie)))]) {
      expect(cupos).toHaveLength(1);
      expect(cupos[0]).toBeGreaterThan(3.99 * HORA);
      expect(cupos[0]).toBeLessThanOrEqual(4 * HORA);
    }
    expect((await json(verCuenta(pedir("GET")))).cupos).toBeUndefined();
    expect((await verCupos(pedir("GET"))).status).toBe(401);
  });

  test("el constructor recibe solo tus cartas, y un invitado ninguna", async () => {
    const { cookie } = await cuentaDe(1005);
    const r = await json(verColeccion(pedir("GET", cookie)));
    expect(r.fichas.map((f: FichaTcg) => f.slug).sort()).toEqual(Object.keys(r.coleccion.vtubers).sort());
    expect(totalDe(r.coleccion)).toBe(40);
    expect((await verColeccion(pedir("GET"))).status).toBe(401);
  });
});

describe("solo se juega con cartas propias", () => {
  test("tu mazo entra; con una carta que no tienes, no, ni en el duelo ni en una sala con amigos", async () => {
    const { cookie } = await cuentaDe(1005);
    const mazo = (await json(verCuenta(pedir("GET", cookie)))).mazos[0].mazo as MazoGuardado;
    expect((await duelo(pedir("POST", cookie, { mazo }))).status).toBe(200);
    const ajena = TODAS.find((f) => !mazo.vtubers[f.slug])!;
    const conAjena = { ...mazo, vtubers: { ...mazo.vtubers, [ajena.slug]: 1 } };
    for (const ruta of [duelo, crear]) {
      const r = await ruta(pedir("POST", cookie, { mazo: conAjena }));
      expect(r.status).toBe(400);
      expect((await r.json()).detail).toBe(`No tienes todas las cartas de este mazo: te faltan 1 de ${ajena.nombre}.`);
    }
  });

  test("el mazo que mande un invitado se ignora: juega con uno prestado", async () => {
    const mazo = { nombre: "x", vtubers: Object.fromEntries(TODAS.slice(0, 14).map((f) => [f.slug, 3])), apoyo: {} };
    const r = await json(duelo(pedir("POST", "", { mazo })));
    const rival = await json(duelo(pedir("POST", "", {})));
    expect(rival.codigo).toBe(r.codigo);
    const v = (await json(preguntar(pedir("GET", "", undefined, r.token), { params: Promise.resolve({ codigo: r.codigo }) }))) as VistaDeSala;
    const mias = v.estado!.jugadores[0].mano.map((c) => v.estado!.defs[c.def]).filter((d) => d.tipo === "vtuber");
    expect(mias.every((d) => Number(d.slug!.slice(2)) > 100)).toBe(true);
  });
});

describe("cartas que salen del juego (grado 1 y Black Label)", () => {
  /** Una carta ajena del mazo inicial, retirada después de entregarla. */
  async function retirada() {
    const yo = await cuentaDe(1005);
    const antes = await json(verCuenta(pedir("GET", yo.cookie)));
    const mazo = antes.mazos[0].mazo as MazoGuardado;
    const slug = Object.keys(mazo.vtubers).find((s) => s !== "v-5")!;
    h.fuera.add(Number(slug.slice(2)) + 1000);
    return { ...yo, mazo, slug };
  }

  test("desaparece al momento de la colección y deja un sobre a cambio, uno solo", async () => {
    const { cookie, slug } = await retirada();
    for (let i = 0; i < 2; i++) {
      const r = await json(verCuenta(pedir("GET", cookie)));
      expect(r.coleccion.vtubers[slug]).toBeUndefined();
      expect(r.sobres).toHaveLength(1);
    }
    const { fichas } = await json(verColeccion(pedir("GET", cookie)));
    expect(fichas.map((f: FichaTcg) => f.slug)).not.toContain(slug);
  });

  test("un mazo guardado que la lleve no se puede jugar, y dice qué hacer", async () => {
    const { cookie, mazo } = await retirada();
    for (const ruta of [duelo, crear]) {
      const r = await ruta(pedir("POST", cookie, { mazo }));
      expect(r.status).toBe(400);
      expect((await r.json()).detail).toBe("Este mazo tiene 1 VTuber que ya no está en el juego. Ábrelo en Armar mazo y complétalo con otras cartas.");
    }
  });

  test("no sale en ningún sobre aunque el catálogo ya estuviera cargado", async () => {
    const { cookie, cuenta } = await cuentaDe(1005);
    await verCuenta(pedir("GET", cookie));
    for (let id = 1011; id <= 1230; id++) {
      h.fuera.add(id);
    }
    for (let i = 0; i < 12; i++) {
      await darSobre(h.e, { cuenta, origen: `duelo:${i}`, tope: 99 });
    }
    const { sobres } = await json(verCuenta(pedir("GET", cookie)));
    for (const { id } of sobres.slice(0, 12)) {
      const r = await json(abrir(pedir("POST", cookie, { id })));
      for (const { carta } of r.cartas) {
        expect(carta.slug ? Number(carta.slug.slice(2)) : 0).toBeLessThanOrEqual(10);
      }
    }
  });
});

/** Lo que consigue quien gana su primer duelo. */
const DE_ESTRENO = [
  { tipo: "fans", texto: "+30 fans" },
  { tipo: "lunar", texto: "+20 fragmentos lunares" },
  { tipo: "sobre", texto: "Primera victoria del día" },
  { tipo: "titulo", texto: "Título «Recién debutado»" },
  { tipo: "titulo", texto: "Título «Primer clip»" },
];

describe("ganar el Duelo Aleatorio", () => {
  /** Duelo entre dos cuentas donde el segundo abandona ya avanzada la partida. */
  async function ganado(ana: string, beto: string) {
    const a = await json(duelo(pedir("POST", ana)));
    const b = await json(duelo(pedir("POST", beto)));
    const ctx = { params: Promise.resolve({ codigo: a.codigo }) };
    const salas = (globalThis as unknown as { __vtdSalas: { salas: Map<string, { estado: { turno: number } }> } }).__vtdSalas.salas;
    salas.get(a.codigo)!.estado.turno = TURNOS_PARA_PREMIO;
    const rendirse = () => dejar(pedir("DELETE", "", {}, b.token), ctx);
    const mirar = async (token: string) => (await json(preguntar(pedir("GET", "", undefined, token), ctx))) as VistaDeSala;
    return { a, b, rendirse, mirar };
  }

  test("da su sobre a quien gana aunque ya haya cerrado la página, más el de la primera victoria del día, una sola vez", async () => {
    const [ana, beto] = [await cuentaDe(1005), await cuentaDe(1006)];
    const d = await ganado(ana.cookie, beto.cookie);
    await d.rendirse();
    expect((await json(verCuenta(pedir("GET", ana.cookie)))).sobres).toHaveLength(2);
    expect(await d.mirar(d.a.token)).toMatchObject({ premio: "dado", logros: DE_ESTRENO });
    const deBeto = await d.mirar(d.b.token);
    expect([deBeto.premio, deBeto.logros]).toEqual([undefined, [{ tipo: "fans", texto: "+5 fans" }, { tipo: "titulo", texto: "Título «Recién debutado»" }]]);
    const cuenta = await json(verCuenta(pedir("GET", ana.cookie)));
    expect(cuenta.sobres).toHaveLength(2);
    expect(cuenta.progreso).toMatchObject({ primeraVictoria: true, racha: { dias: 1, hoy: true } });
    expect((await json(verCuenta(pedir("GET", beto.cookie)))).sobres).toHaveLength(0);
  });

  test("la segunda victoria del día da el sobre del duelo, sin repetir el de la primera", async () => {
    const [ana, beto] = [await cuentaDe(1005), await cuentaDe(1006)];
    await (await ganado(ana.cookie, beto.cookie)).rendirse();
    __vaciarSalas();
    const d = await ganado(ana.cookie, beto.cookie);
    await d.rendirse();
    expect((await d.mirar(d.a.token)).logros?.some((l) => l.texto === "Primera victoria del día")).toBe(false);
    const { progreso } = await json(verCuenta(pedir("GET", ana.cookie)));
    // Si hoy toca «Juega 2 duelos», ya la cumplió.
    expect(progreso.misiones.filter((m: { id: string; hecho: number }) => m.id === "duelos" && m.hecho !== 2)).toEqual([]);
  });

  test("contra la IA elegida también: fans y sobres, y en Fácil solo el de la primera victoria", async () => {
    const { cookie, cuenta } = await cuentaDe(1005);
    const mazo = (await json(verCuenta(pedir("GET", cookie)))).mazos[0].mazo;
    const ganar = async (nivel: string) => {
      const { codigo, token } = await json(contraIa(pedir("POST", cookie, { mazo, nivel })));
      const salas = (globalThis as unknown as { __vtdSalas: { salas: Map<string, { version: number; estado: object }> } }).__vtdSalas.salas;
      const s = salas.get(codigo)!;
      s.estado = { ...s.estado, fase: "fin", ganador: 0 };
      s.version += 1;
      const v = (await json(preguntar(pedir("GET", "", undefined, token), { params: Promise.resolve({ codigo }) }))) as VistaDeSala;
      return { premio: v.premio, logros: v.logros?.filter((l) => l.tipo !== "maestria").map((l) => l.texto) };
    };
    expect(await ganar("facil")).toEqual({ premio: "facil", logros: ["+10 fans", "+5 fragmentos lunares", "Primera victoria del día", "Título «Recién debutado»", "Título «Primer clip»"] });
    expect(await ganar("normal")).toMatchObject({ premio: "dado", logros: expect.arrayContaining(["+15 fans", "+10 fragmentos lunares"]) });
    expect(await ganar("dificil")).toMatchObject({ premio: "dado", logros: expect.arrayContaining(["+20 fans", "+15 fragmentos lunares"]) });
    expect((await json(verCuenta(pedir("GET", cookie)))).fragmentos).toEqual({ lunar: 30, solar: 0, venta: false });
    // Con lo de antes ya llega a 100: el final de la partida lo dice.
    await ganarLunares(h.e, { cuenta, duelo: "antes", cantidad: 60 });
    expect((await ganar("normal")).logros).toContain("+10 fragmentos lunares. Ya puedes cambiarlos por un sobre");
    expect((await contraIa(pedir("POST", "", { nivel: "normal" }))).status).toBe(401);
  });

  test("dos que se dejan ganar dejan de encontrarse a la cuarta, y nadie entra a mano en el duelo de otro", async () => {
    const [ana, beto] = [await cuentaDe(1005), await cuentaDe(1006)];
    for (let i = 0; i < 3; i++) {
      const d = await ganado(ana.cookie, beto.cookie);
      expect(d.b.codigo).toBe(d.a.codigo);
      await d.rendirse();
    }
    const a = await json(duelo(pedir("POST", ana.cookie)));
    expect((await json(duelo(pedir("POST", beto.cookie)))).codigo).not.toBe(a.codigo);
    const colado = await entrarEnSala(pedir("POST", beto.cookie), { params: Promise.resolve({ codigo: a.codigo }) });
    expect(colado.status).toBe(404);
    // Con los demás, como siempre.
    const carla = await cuentaDe(1007);
    expect((await json(duelo(pedir("POST", carla.cookie)))).codigo).toBe(a.codigo);
  });

  test("dos pantallas en la misma casa no se encuentran; con la base caída se juega igual", async () => {
    const desde = (ip: string) => {
      const r = pedir("POST");
      r.headers.set("x-real-ip", ip);
      return r;
    };
    const a = await json(duelo(desde("2800:150:12:ab00:1::1")));
    expect((await json(duelo(desde("2800:150:12:ab00:9c1:22:33:44")))).codigo).not.toBe(a.codigo);
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    h.falla = true;
    expect((await json(duelo(desde("2800:150:12:ab01::1")))).codigo).toBe(a.codigo);
    vi.restoreAllMocks();
  });

  test("si la base falla al terminar, el premio queda pendiente y llega después", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const [ana, beto] = [await cuentaDe(1005), await cuentaDe(1006)];
    const d = await ganado(ana.cookie, beto.cookie);
    h.falla = true;
    await d.rendirse();
    expect(await d.mirar(d.a.token)).toMatchObject({ premio: "pendiente", logros: null });
    h.falla = false;
    expect(await d.mirar(d.a.token)).toMatchObject({ premio: "dado", logros: DE_ESTRENO });
    expect((await json(verCuenta(pedir("GET", ana.cookie)))).sobres).toHaveLength(2);
    vi.restoreAllMocks();
  });
});

describe("temporadas", () => {
  const partida = (cuenta: string, duelo: string, dia: string, resultado = "victoria") =>
    anotarPartida(h.e, { duelo, cuenta, dia, resultado, ia: false, turnos: 20, conteo: {}, cartas: [] });
  const hoy = hoyEnElJuego();

  test("la tabla la ve cualquiera, marca a quien mira y no cuenta a quien ya no tiene ficha", async () => {
    const [ana, beto, caro] = [await cuentaDe(1005), await cuentaDe(1006), await cuentaDe(1007)];
    await partida(ana.cuenta, "d1", hoy, "derrota");
    await partida(beto.cuenta, "d1", hoy);
    await partida(caro.cuenta, "d2", hoy);
    await partida(caro.cuenta, "d3", hoy);
    h.activas.delete(1007);
    const r = await json(verClasificacion(pedir("GET", ana.cookie)));
    expect(r.tabla.map((f: { nombre: string; puesto: number; fans: number }) => [f.nombre, f.puesto, f.fans])).toEqual([["V6", 1, 30], ["V5", 2, 5]]);
    expect(r.yo).toMatchObject({ slug: "v-5", yo: true });
    expect(JSON.stringify(r)).not.toContain(beto.cuenta);
    expect((await json(verClasificacion(pedir("GET")))).yo).toBeNull();
  });

  test("la primera visita tras cerrar el mes cobra sus sobres, y solo esa", async () => {
    const ana = await cuentaDe(1005);
    for (let i = 0; i < 4; i++) {
      await partida(ana.cuenta, `v${i}`, "2026-01-15");
    }
    const primera = await json(verCuenta(pedir("GET", ana.cookie)));
    expect(primera.cierre).toEqual({ temporada: "2026-01", division: "Indie", sobres: 1 });
    // Uno por la división y otro por el logro de cerrar en el podio.
    expect(primera.sobres).toHaveLength(2);
    expect(primera.logros).toContainEqual({ titulo: "Sangre de podio", sobre: true });
    const segunda = await json(verCuenta(pedir("GET", ana.cookie)));
    expect(segunda.cierre).toBeUndefined();
    expect(segunda.logros).toBeUndefined();
    expect(segunda.sobres).toHaveLength(2);
  });
});

describe("guerra de facciones", () => {
  const catalogoNuevo = () => ((globalThis as { __vtdTcgCatalogo?: unknown }).__vtdTcgCatalogo = undefined);
  beforeEach(() => {
    h.conFacciones = true;
    catalogoNuevo();
    return catalogoNuevo;
  });
  const victorias = async (cuenta: string, dia: string, cuantas: number) => {
    for (let i = 0; i < cuantas; i++) {
      await anotarPartida(h.e, { duelo: `${cuenta}:${dia}:${i}`, cuenta, dia, resultado: "victoria", ia: 0, turnos: 12, conteo: {}, cartas: [] });
    }
  };

  test("se elige un bando por semana, y lo que ganas suma para él", async () => {
    const ana = await cuentaDe(1005);
    const antes = (await json(verCuenta(pedir("GET", ana.cookie)))).guerra;
    expect(antes.mio).toBeNull();
    expect(Object.fromEntries(antes.bandos.map((b: { slug: string; nombre: string; tuya: boolean }) => [b.slug, [b.nombre, b.tuya]]))).toEqual({ alba: ["Alba", true], bruma: ["Bruma", false] });
    await victorias(ana.cuenta, hoyEnElJuego(), 2);
    expect((await json(elegirFaccion(pedir("POST", ana.cookie, { faccion: "bruma" })))).mio).toEqual({ faccion: "bruma", fans: 60 });
    // Cambiarse no vale, ni ir con una que no lucha, ni sin cuenta.
    const otra = await json(elegirFaccion(pedir("POST", ana.cookie, { faccion: "alba" })));
    expect(otra.mio.faccion).toBe("bruma");
    expect(otra.bandos.find((b: { slug: string }) => b.slug === "bruma")).toMatchObject({ puntos: 60, jugadores: 1 });
    expect((await elegirFaccion(pedir("POST", ana.cookie, { faccion: "coral" }))).status).toBe(409);
    expect((await elegirFaccion(pedir("POST", "", { faccion: "alba" }))).status).toBe(401);
  });

  test("al cerrar, el marco es de quien ganó y aportó lo suyo; se cuenta una vez y se puede quitar", async () => {
    const [ana, beto, caro] = [await cuentaDe(1005), await cuentaDe(1006), await cuentaDe(1007)];
    const semana = sumarDias(lunesDe(hoyEnElJuego()), -7);
    for (const [quien, faccion, cuantas] of [[ana, "alba", 3], [beto, "bruma", 2], [caro, "alba", 1]] as const) {
      await elegirBando(h.e, { semana, cuenta: quien.cuenta, faccion, dia: semana });
      await victorias(quien.cuenta, sumarDias(semana, 2), cuantas);
    }
    expect(FANS_PARA_EL_MARCO).toBeGreaterThan(30);
    const fin = async (quien: { cookie: string }) => (await json(verCuenta(pedir("GET", quien.cookie)))).finDeGuerra;
    expect(await fin(ana)).toMatchObject({ faccion: { nombre: "Alba" }, gano: true, marco: true });
    expect(await fin(ana)).toBeUndefined();
    expect(await fin(beto)).toMatchObject({ faccion: { nombre: "Bruma" }, gano: false, marco: false });
    expect(await fin(caro)).toMatchObject({ gano: true, marco: false });

    const perfil = async () => (await json(verPerfil(pedir("GET", ana.cookie)))).perfil;
    expect(await perfil()).toMatchObject({ marco: { slug: "alba" }, marcos: [{ slug: "alba", nombre: "Alba" }] });
    expect((await cambiarPerfil(pedir("POST", ana.cookie, { marco: null }))).status).toBe(200);
    expect((await perfil()).marco).toBeNull();
    expect((await cambiarPerfil(pedir("POST", ana.cookie, { marco: "alba" }))).status).toBe(200);
    expect((await perfil()).marco.slug).toBe("alba");
    expect((await cambiarPerfil(pedir("POST", ana.cookie, { marco: "bruma" }))).status).toBe(403);
  });
});

describe("draft", () => {
  const salas = () => (globalThis as unknown as { __vtdSalas: { salas: Map<string, { version: number; estado: Estado }> } }).__vtdSalas.salas;
  const armado = async (cookie: string) => {
    let d = await json(draft(pedir("GET", cookie)));
    while (d.opciones.length) {
      d = await json(draft(pedir("POST", cookie, { paso: d.paso, codigo: d.opciones[0].codigo })));
    }
    return d;
  };
  const jugar = async (cookie: string, ganador: 0 | 1 | null) => {
    const { codigo, token } = await json(draft(pedir("POST", cookie, { jugar: true })));
    const s = salas().get(codigo)!;
    s.estado = { ...s.estado, fase: "fin", ganador };
    s.version += 1;
    return (await json(preguntar(pedir("GET", "", undefined, token), { params: Promise.resolve({ codigo }) }))) as VistaDeSala;
  };

  test("se elige una de tres, un doble toque no elige dos y las cartas no entran en la colección", async () => {
    const ana = await cuentaDe(1005);
    const { coleccion } = await json(verCuenta(pedir("GET", ana.cookie)));
    const d = await json(draft(pedir("GET", ana.cookie)));
    expect(d).toMatchObject({ paso: 0, total: 12, elegidas: [], terminado: false });
    const elegir = () => draft(pedir("POST", ana.cookie, { paso: 0, codigo: d.opciones[1].codigo }));
    expect((await json(elegir())).elegidas).toEqual([d.opciones[1]]);
    expect((await json(elegir())).paso).toBe(1);
    // Una que no se le ofreció no entra, ni se juega a medio armar.
    expect((await json(draft(pedir("POST", ana.cookie, { paso: 1, codigo: d.opciones[1].codigo })))).paso).toBe(1);
    expect((await draft(pedir("POST", ana.cookie, { jugar: true }))).status).toBe(409);
    expect((await armado(ana.cookie)).elegidas).toHaveLength(12);
    expect((await json(verCuenta(pedir("GET", ana.cookie)))).coleccion).toEqual(coleccion);
    expect((await draft(pedir("GET"))).status).toBe(401);
  });

  test("tres victorias cierran la serie con su premio, y ya no se juega más hoy", async () => {
    const ana = await cuentaDe(1005);
    await armado(ana.cookie);
    await jugar(ana.cookie, 0);
    expect(await json(draft(pedir("GET", ana.cookie)))).toMatchObject({ victorias: 1, derrotas: 0 });
    // Un empate no cuenta.
    await jugar(ana.cookie, null);
    await jugar(ana.cookie, 0);
    const ultima = await jugar(ana.cookie, 0);
    expect(ultima.logros).toContainEqual({ tipo: "sobre", texto: "Draft con 3 victorias (2 sobres)" });
    expect((await json(verCuenta(pedir("GET", ana.cookie)))).draft).toMatchObject({ victorias: 3, derrotas: 0, terminado: true });
    expect((await draft(pedir("POST", ana.cookie, { jugar: true }))).status).toBe(409);
  });

  test("dejar un duelo a medias cuenta como derrota, y lo ganado se cobra igual", async () => {
    const ana = await cuentaDe(1005);
    await armado(ana.cookie);
    await jugar(ana.cookie, 0);
    await jugar(ana.cookie, 0);
    const antes = (await json(verCuenta(pedir("GET", ana.cookie)))).sobres.length;
    for (let i = 0; i < 2; i++) {
      expect((await draft(pedir("POST", ana.cookie, { jugar: true }))).status).toBe(200);
    }
    expect(await json(draft(pedir("GET", ana.cookie)))).toMatchObject({ victorias: 2, derrotas: 2, terminado: true });
    expect((await json(verCuenta(pedir("GET", ana.cookie)))).sobres).toHaveLength(antes + 1);
  });
});

describe("la Copa", () => {
  const SABADO = "2026-12-26";
  const salas = () => (globalThis as unknown as { __vtdSalas: { salas: Map<string, { version: number; estado: Estado }> } }).__vtdSalas.salas;
  const ver = async (cookie = "") => (await json(copa(pedir("GET", cookie)))) as CopaDeLaSemana;
  const hora = (minutos: number) => vi.setSystemTime(inicioDe(SABADO) + minutos * 60_000);
  const apuntado = async (id: number) => {
    const quien = await cuentaDe(id);
    const { mazos } = await json(verCuenta(pedir("GET", quien.cookie)));
    expect((await usarCopa(pedir("POST", quien.cookie, { mazo: mazos[0].mazo }))).status).toBe(200);
    return quien;
  };
  /** Entra en su duelo y lo termina a favor o en contra de quien lo pide. */
  const jugar = async (cookie: string, gana: boolean) => {
    const { codigo, token } = await json(usarCopa(pedir("POST", cookie, { entrar: true })));
    const s = salas().get(codigo)!;
    const vista = (await json(preguntar(pedir("GET", "", undefined, token), { params: Promise.resolve({ codigo }) }))) as VistaDeSala;
    // La sala no dice en cuál de los dos asientos está: se mira por la mano que ve.
    const mano = vista.estado!.jugadores[0].mano.map((c) => c.uid).join();
    const asiento = s.estado.jugadores[0].mano.map((c) => c.uid).join() === mano ? 0 : 1;
    s.estado = { ...s.estado, fase: "fin", ganador: gana ? asiento : ((1 - asiento) as 0 | 1) };
    s.version += 1;
    return vista;
  };
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    hora(-60);
    return () => vi.useRealTimers();
  });

  test("te apuntas con tu mazo hasta la hora, y te puedes borrar", async () => {
    const ana = await apuntado(1005);
    expect(await ver(ana.cookie)).toMatchObject({ id: SABADO, fase: "inscripcion", apuntado: true, apuntados: [{ nombre: "V5" }] });
    expect(await json(usarCopa(pedir("POST", ana.cookie, { borrarme: true })))).toMatchObject({ apuntado: false, apuntados: [] });
    expect((await usarCopa(pedir("POST", ana.cookie, {}))).status).toBe(400);
    expect((await usarCopa(pedir("POST", "", {}))).status).toBe(401);
    hora(1);
    expect((await ver()).fase).toBe("desierta");
    const { mazos } = await json(verCuenta(pedir("GET", ana.cookie)));
    expect((await usarCopa(pedir("POST", ana.cookie, { mazo: mazos[0].mazo }))).status).toBe(409);
  });

  test("dos rondas hasta el campeón: cada uno entra en su duelo, y los sobres son para quien se presentó", async () => {
    const [ana, beto, caro] = [await apuntado(1005), await apuntado(1006), await apuntado(1007)];
    hora(0);
    const semis = await ver(ana.cookie);
    expect(semis).toMatchObject({ fase: "jugando", duelo: { rival: expect.any(String) } });
    expect(semis.cuadro!.jugadores).toHaveLength(4);
    expect(semis.cuadro!.jugadores.filter((j) => !j.slug)).toHaveLength(1);
    // Mirar otra vez no abre más salas.
    await ver();
    expect(salas().size).toBe(2);

    // Ana gana el suyo. En el otro cruce, o en el mismo, los demás no abren la partida y el tiempo decide.
    const vista = await jugar(ana.cookie, true);
    expect(vista.rival).toBe(semis.duelo!.rival);
    expect((await usarCopa(pedir("POST", ana.cookie, { entrar: true }))).status).toBe(409);
    hora(26);
    expect((await ver(ana.cookie)).cuadro!.rondas).toHaveLength(2);
    expect((await ver(ana.cookie)).duelo).toBeUndefined();
    hora(28);
    expect((await ver(ana.cookie)).duelo).toBeDefined();
    await jugar(ana.cookie, true);
    const final = await ver(ana.cookie);
    expect(final).toMatchObject({ fase: "terminada", campeon: { nombre: "V5", carta: { nombre: "V5" } }, premio: 5 });
    const sobres = async (q: { cuenta: string }) => ((h.e as { execute: (s: string, a: unknown[]) => Promise<{ rows: unknown[] }> }).execute("SELECT 1 FROM tcg_sobre WHERE cuenta = ? AND origen LIKE 'copa:%'", [q.cuenta]));
    expect((await sobres(ana)).rows).toHaveLength(5);
    expect([(await sobres(beto)).rows.length, (await sobres(caro)).rows.length]).toEqual([0, 0]);
    // Y el título de quien la gana.
    expect((await json(verCuenta(pedir("GET", ana.cookie)))).copa).toMatchObject({ fase: "terminada", campeon: "V5", tuTurno: false });
    expect((await json(verPerfil(pedir("GET", ana.cookie)))).perfil.logros.find((l: { id: string }) => l.id === "copa").desde).not.toBeNull();
    // El lunes se abre la siguiente.
    hora(60 * 24 * 2);
    expect(await ver(ana.cookie)).toMatchObject({ id: "2027-01-02", fase: "inscripcion", apuntado: false });
  });
});

test("la carta destacada es la del mantenedor y, sin ella, una al azar que no es el jefe", async () => {
  const ana = await cuentaDe(1005);
  const ver = async () => await json(verCuenta(pedir("GET", ana.cookie)));
  const { destacada, jefe } = await ver();
  expect(destacada.slug).toMatch(/^v-/);
  expect(destacada.slug).not.toBe(jefe.carta.slug);
  const db = { prepare: () => ({ get: () => ({ id: 1007, slug: "v-7", name: "V7" }) }) };
  await ponerDestacada(h.e as never, db, lunesDe(hoyEnElJuego()), { slug: "v-7" }, "mad");
  expect((await ver()).destacada.slug).toBe("v-7");
});

describe("jefe de la semana", () => {
  test("vencerlo da sus sobres una vez por semana, además del de la victoria", async () => {
    const ana = await cuentaDe(1005);
    const antes = await json(verCuenta(pedir("GET", ana.cookie)));
    expect(antes.jefe).toMatchObject({ carta: { rareza: "legendaria" }, sobres: SOBRES_DEL_JEFE, vencido: false });
    const vencer = async () => {
      const { codigo, token } = await json(contraIa(pedir("POST", ana.cookie, { mazo: antes.mazos[0].mazo, jefe: true })));
      const salas = (globalThis as unknown as { __vtdSalas: { salas: Map<string, { version: number; estado: Estado }> } }).__vtdSalas.salas;
      const s = salas.get(codigo)!;
      expect(s.estado.jugadores.map((j) => j.pv)).toEqual([30, PV_DEL_JEFE]);
      s.estado = { ...s.estado, fase: "fin", ganador: 0 };
      s.version += 1;
      return (await json(preguntar(pedir("GET", "", undefined, token), { params: Promise.resolve({ codigo }) }))) as VistaDeSala;
    };
    const texto = `Venciste a ${antes.jefe.carta.nombre} (${SOBRES_DEL_JEFE} sobres)`;
    expect(await vencer()).toMatchObject({ rival: antes.jefe.carta.nombre, premio: "dado", logros: expect.arrayContaining([{ tipo: "sobre", texto }]) });
    const despues = await json(verCuenta(pedir("GET", ana.cookie)));
    expect(despues.jefe.vencido).toBe(true);
    // Los tres del jefe, el del duelo y el de la primera victoria del día.
    expect(despues.sobres).toHaveLength(SOBRES_DEL_JEFE + 2);
    expect((await vencer()).logros?.some((l) => l.texto === texto)).toBe(false);
  });
});

describe("taller", () => {
  const album = async (r: Response | Promise<Response>) => (await json(r)) as { huecos: Hueco[]; brillos: number; carta?: { slug: string } };

  test("no se recicla lo que usa un mazo; sin ese mazo sí, y con los brillos se fabrica una que falta", async () => {
    const ana = await cuentaDe(1005);
    const { mazos } = await json(verCuenta(pedir("GET", ana.cookie)));
    // Todas las repetidas del mazo inicial las usa el mazo inicial.
    expect((await album(verAlbum(pedir("GET", ana.cookie)))).huecos.filter((x) => x.sobran)).toEqual([]);
    expect((await taller(pedir("POST", ana.cookie, { reciclar: "todas" }))).status).toBe(409);
    await borrarMazoDeCuenta(h.e, { cuenta: ana.cuenta, id: mazos[0].id });

    const antes = await album(verAlbum(pedir("GET", ana.cookie)));
    const tras = await album(taller(pedir("POST", ana.cookie, { reciclar: "todas" })));
    expect(antes.brillos).toBe(0);
    expect(tras.brillos).toBeGreaterThan(0);
    expect(tras.huecos.every((x) => !x.carta || x.copias === 1)).toBe(true);
    expect(tras.huecos.filter((x) => x.carta)).toHaveLength(antes.huecos.filter((x) => x.carta).length);

    await moverEnTaller(h.e, { cuenta: ana.cuenta, carta: "x", copias: 0, brillos: 5000, tenia: 0 });
    const falta = tras.huecos.find((x) => !x.carta && x.numero)!;
    const hecha = await album(taller(pedir("POST", ana.cookie, { fabricar: falta.clave, copias: 0 })));
    expect(hecha.carta).toMatchObject({ slug: `v-${falta.numero}` });
    expect(hecha.huecos.find((x) => x.clave === falta.clave)).toMatchObject({ copias: 1 });
    expect(hecha.brillos).toBe(tras.brillos + 5000 - FABRICAR[falta.rareza]);
    // Un doble toque trae las copias viejas: no se cobra otra vez.
    expect((await taller(pedir("POST", ana.cookie, { fabricar: falta.clave, copias: 0 }))).status).toBe(409);
  });

  test("una copia extra mejora la carta una sola vez, y las siguientes se cambian por lunares", async () => {
    const ana = await cuentaDe(1005);
    // Una que el mazo inicial, que es al azar, no trajo.
    const { clave, numero } = (await album(verAlbum(pedir("GET", ana.cookie)))).huecos.find((x) => !x.carta && x.numero)!;
    const slug = `v-${numero}`;
    const poner = (copias: number, tenia: number) => moverEnTaller(h.e, { cuenta: ana.cuenta, carta: clave, copias, brillos: 0, tenia });
    const usar = (que: string, copias: number) => taller(pedir("POST", ana.cookie, { [que]: clave, copias }));
    const hueco = (a: { huecos: Hueco[] }) => a.huecos.find((x) => x.clave === clave)!;
    await poner(3, 0);
    expect(hueco(await album(verAlbum(pedir("GET", ana.cookie)))).extra).toBeUndefined();
    expect([(await usar("mejorar", 3)).status, (await usar("cambiar", 3)).status]).toEqual([409, 409]);

    await poner(2, 3);
    const { rareza } = hueco(await album(verAlbum(pedir("GET", ana.cookie))));
    // Juntar repetidas no gasta la que la mejora.
    expect((await taller(pedir("POST", ana.cookie, { reciclar: "todas" }))).status).toBe(409);
    const mejorada = hueco(await album(usar("mejorar", 5)));
    expect(mejorada).toMatchObject({ copias: 4, extra: true, carta: { mejorada: true } });
    expect((await usar("mejorar", 5)).status).toBe(409);
    expect((await usar("mejorar", 4)).status).toBe(409);
    const cambio = await json(usar("cambiar", 4));
    expect(cambio.lunares).toBe(LUNARES_POR_COPIA[rareza]);
    expect(hueco(cambio)).toMatchObject({ copias: 3, carta: { mejorada: true } });
    expect(hueco(cambio).extra).toBeUndefined();
    const { fragmentos, coleccion } = await json(verCuenta(pedir("GET", ana.cookie)));
    expect([fragmentos.lunar, coleccion.vtubers[slug], coleccion.mejoradas]).toEqual([cambio.lunares, 3, [slug]]);
    // Otra copia de una mejorada se ve mejorada también al hacerla.
    await album(taller(pedir("POST", ana.cookie, { reciclar: clave, copias: 3 })));
    await moverEnTaller(h.e, { cuenta: ana.cuenta, carta: "x", copias: 0, brillos: 5000, tenia: 0 });
    expect((await album(taller(pedir("POST", ana.cookie, { fabricar: clave, copias: 2 })))).carta).toMatchObject({ slug, mejorada: true });
    // Ya mejorada, no se fabrica otra que no cabe en un mazo.
    expect(await json(taller(pedir("POST", ana.cookie, { fabricar: clave, copias: 3 })))).toMatchObject({ detail: "Ya tienes todas las copias que caben en un mazo." });
    expect((await taller(pedir("POST", "", { mejorar: clave, copias: 3 }))).status).toBe(401);
  });

  test("sin brillos dice cuántos faltan; un invitado no entra", async () => {
    const ana = await cuentaDe(1005);
    const { huecos } = await album(verAlbum(pedir("GET", ana.cookie)));
    const falta = huecos.find((x) => !x.carta && x.numero)!;
    const r = await taller(pedir("POST", ana.cookie, { fabricar: falta.clave, copias: 0 }));
    expect([r.status, (await r.json()).detail]).toEqual([409, `Te faltan ${FABRICAR[falta.rareza]} brillos. Salen de reciclar repetidas.`]);
    expect((await taller(pedir("POST", "", { reciclar: "todas" }))).status).toBe(401);
  });
});

describe("logros", () => {
  test("solo se lleva el título de un logro conseguido, y sale en el perfil y en la clasificación", async () => {
    const ana = await cuentaDe(1005);
    await anotarPartida(h.e, { duelo: "d1", cuenta: ana.cuenta, dia: hoyEnElJuego(), resultado: "victoria", ia: 0, turnos: 20, conteo: {}, cartas: [] });
    expect((await json(verCuenta(pedir("GET", ana.cookie)))).logros).toEqual([
      { titulo: "Recién debutado", sobre: false },
      { titulo: "Primer clip", sobre: false },
    ]);
    expect((await cambiarPerfil(pedir("POST", ana.cookie, { titulo: "veterano" }))).status).toBe(403);
    expect((await cambiarPerfil(pedir("POST", "", { titulo: "clip" }))).status).toBe(401);
    expect(await json(cambiarPerfil(pedir("POST", ana.cookie, { titulo: "clip" })))).toEqual({ titulo: "clip" });
    const { perfil } = await json(verPerfil(pedir("GET", ana.cookie)));
    expect(perfil.titulo).toBe("clip");
    expect(perfil.logros.filter((l: { desde: number | null }) => l.desde).map((l: { id: string }) => l.id).sort()).toEqual(["clip", "debut"]);
    expect((await json(verClasificacion(pedir("GET")))).tabla[0]).toMatchObject({ nombre: "V5", titulo: "Primer clip" });
    expect(await json(cambiarPerfil(pedir("POST", ana.cookie, { titulo: null })))).toEqual({ titulo: null });
  });

  test("un logro con sobre lo da una sola vez", async () => {
    const ana = await cuentaDe(1005);
    for (let i = 0; i < 25; i++) {
      await anotarPartida(h.e, { duelo: `d${i}`, cuenta: ana.cuenta, dia: "2026-12-01", resultado: i % 2 ? "victoria" : "derrota", ia: 2, turnos: 20, conteo: { dano: 40, hiatus: 1 }, cartas: [] });
    }
    // Líder de raid: 25 × 40 PV.
    expect((await json(verCuenta(pedir("GET", ana.cookie)))).sobres).toHaveLength(1);
    expect((await json(verCuenta(pedir("GET", ana.cookie)))).sobres).toHaveLength(1);
  });
});

describe("álbum", () => {
  test("hay un hueco por carta; de las que faltan no dice cuáles son", async () => {
    const ana = await cuentaDe(1005);
    const { huecos } = (await json(verAlbum(pedir("GET", ana.cookie)))) as { huecos: Hueco[] };
    expect(huecos.filter((x) => x.numero !== null).map((x) => x.numero)).toEqual(TODAS.map((f) => f.dex));
    expect(huecos[4]).toMatchObject({ numero: 5, carta: { slug: "v-5" }, copias: expect.any(Number) });
    const faltan = huecos.filter((x) => !x.carta);
    expect(faltan.length).toBeGreaterThan(100);
    expect(faltan.every((x) => Object.keys(x).every((k) => ["clave", "falta", "numero", "rareza"].includes(k)))).toBe(true);
    expect((await verAlbum(pedir("GET"))).status).toBe(401);
  });
});

describe("cartas de evento", () => {
  const deEvento = (id: number, desde: number, hasta: number) => {
    const hoy = hoyEnElJuego();
    return {
      id,
      codigo: `CNJ-${id}`,
      tipo: "hechizo",
      nombre: `Evento ${id}`,
      rareza: "rara",
      coste: 2,
      salud: 0,
      ataque: 0,
      defensa: 0,
      efectos: [{ tipo: "robar", n: 1 }],
      habilidades: [],
      claves: [],
      portador: null,
      portadorNombre: null,
      facciones: [],
      imagen: null,
      evento: { desde: sumarDias(hoy, desde), hasta: sumarDias(hoy, hasta) },
    };
  };

  test("la que está en fechas se anuncia, sale en los sobres y tiene su hueco; la que terminó, solo para quien la tiene", async () => {
    h.armas = [deEvento(901, -3, 0), deEvento(902, -9, -1)];
    const [ana, beto] = [await cuentaDe(1005), await cuentaDe(1006)];
    const cuenta = await json(verCuenta(pedir("GET", ana.cookie)));
    expect(cuenta.eventos.map((c: { codigo: string }) => c.codigo)).toEqual(["CNJ-901"]);
    expect(Object.keys(cuenta.coleccion.apoyo)).not.toContain("CNJ-901");
    await json(verCuenta(pedir("GET", beto.cookie)));
    await moverEnTaller(h.e, { cuenta: beto.cuenta, carta: "a:CNJ-902", copias: 1, brillos: 0, tenia: 0 });

    const huecosDe = async (cookie: string) => ((await json(verAlbum(pedir("GET", cookie)))).huecos as Hueco[]).filter((x) => x.clave.startsWith("a:CNJ-9"));
    expect(await huecosDe(ana.cookie)).toEqual([{ clave: "a:CNJ-901", numero: null, rareza: "rara", hasta: hoyEnElJuego() }]);
    expect(await huecosDe(beto.cookie)).toMatchObject([{ clave: "a:CNJ-901" }, { clave: "a:CNJ-902", copias: 1, falta: "Su evento ya terminó." }]);
    expect((await taller(pedir("POST", ana.cookie, { fabricar: "a:CNJ-902", copias: 0 }))).status).toBe(409);
    expect(await json(taller(pedir("POST", beto.cookie, { fabricar: "a:CNJ-902", copias: 1 })))).toMatchObject({ detail: "Su evento ya terminó." });

    const salieron = new Set<string>();
    for (let i = 0; i < 25; i++) {
      await darSobre(h.e, { cuenta: ana.cuenta, origen: `duelo:${i}`, tope: 100 });
      const [{ id }] = (await json(verCuenta(pedir("GET", ana.cookie)))).sobres;
      for (const { carta } of (await json(abrir(pedir("POST", ana.cookie, { id })))).cartas) {
        salieron.add(carta.codigo);
      }
    }
    expect([salieron.has("CNJ-901"), salieron.has("CNJ-902")]).toEqual([true, false]);
  });

  test("la que vuelve otro año no se consigue todavía, pero quien la tiene la conserva y sabe cuándo vuelve", async () => {
    const vuelve = deEvento(903, 30, 40);
    h.armas = [{ ...vuelve, evento: { ...vuelve.evento, yaSalio: true } }];
    const [ana, beto] = [await cuentaDe(1005), await cuentaDe(1006)];
    expect((await json(verCuenta(pedir("GET", ana.cookie)))).eventos).toEqual([]);
    await json(verCuenta(pedir("GET", beto.cookie)));
    await moverEnTaller(h.e, { cuenta: beto.cuenta, carta: "a:CNJ-903", copias: 1, brillos: 0, tenia: 0 });
    const huecoDe = async (cookie: string) => ((await json(verAlbum(pedir("GET", cookie)))).huecos as Hueco[]).find((x) => x.clave === "a:CNJ-903");
    expect(await huecoDe(ana.cookie)).toBeUndefined();
    expect(await huecoDe(beto.cookie)).toMatchObject({ copias: 1, falta: `Se vuelve a conseguir el ${fechaLarga(vuelve.evento.desde)}.` });
    expect((await json(verCuenta(pedir("GET", beto.cookie)))).coleccion.apoyo["CNJ-903"]).toBe(1);
  });

  test("el dibujo de una sin estrenar solo sale con su versión, que conoce el mantenedor", async () => {
    const hoy = hoyEnElJuego();
    const carta = { tipo: "hechizo", nombre: "Secreta", rareza: "rara", coste: 2, efectos: [{ tipo: "robar", n: 1 }] };
    const webp = Buffer.from("UklGRiQAAABXRUJQVlA4IBgAAAAwAQCdASoBAAEAAwA0JaQAA3AA/vuUAAA=", "base64");
    const poner = async (desde: number) => {
      const { id } = await crearArma(h.e, { ...carta, evento: { desde: sumarDias(hoy, desde), hasta: sumarDias(hoy, 9) } });
      // El arte se guarda a mano: lo que se prueba es quién lo puede pedir.
      await (h.e as { execute: (sql: string, args: unknown[]) => Promise<unknown> }).execute("UPDATE tcg_arma SET imagen = ?, imagen_version = 'v1' WHERE id = ?", [webp, id]);
      return String(id);
    };
    const pide = async (id: string, v = "") => (await verImagen(new Request(`http://localhost/api/game/armas/${id}/imagen${v}`), { params: Promise.resolve({ id }) })).status;
    const [secreta, abierta] = [await poner(5), await poner(0)];
    expect([await pide(secreta), await pide(secreta, "?v=v0"), await pide(secreta, "?v=v1"), await pide(abierta)]).toEqual([404, 404, 200, 200]);
  });
});

describe("perfil de jugador", () => {
  const perfil = (cookie: string, de = "") =>
    verPerfil(new Request(`http://localhost/api/game/perfil${de && `?de=${de}`}`, { headers: { host: "localhost", cookie } }));
  const jugada = (cuenta: string, duelo: string, resultado: string, cartas: string[], ahora: number) =>
    anotarPartida(h.e, { duelo, cuenta, dia: "2026-12-24", resultado, ia: true, turnos: 20, conteo: {}, cartas, ahora });

  test("cuenta la marca, la maestría y cómo le va a tu carta con los demás", async () => {
    const [ana, beto] = [await cuentaDe(1005), await cuentaDe(1006)];
    await jugada(ana.cuenta, "d1", "derrota", ["v:1010"], 1);
    await jugada(ana.cuenta, "d2", "victoria", ["v:1010", "v:1011", "v:9999"], 2);
    await jugada(beto.cuenta, "d3", "victoria", ["v:1005"], 3);
    await darSobre(h.e, { cuenta: beto.cuenta, origen: "duelo:x", tope: 9 });
    await guardarMazoDeCuenta(h.e, { cuenta: beto.cuenta, datos: JSON.stringify({ vtubers: { "v-5": 2 }, apoyo: {} }) });
    await jugada(beto.cuenta, "d4", "derrota", ["v:1005", "v:1006"], 4);

    const r = await json(perfil(ana.cookie));
    expect(r).toMatchObject({ slug: "v-5", propio: true });
    expect(r.perfil).toMatchObject({ victorias: 1, derrotas: 1, empates: 0, rachas: { actual: 1, mejor: 1 }, ultimas: ["derrota", "victoria"] });
    // La que ya no está en el juego (v:9999) no sale.
    expect(r.perfil.cartas.map((c: { carta: { slug: string }; puntos: number }) => [c.carta.slug, c.puntos])).toEqual([["v-10", 3], ["v-11", 2]]);
    expect(r.perfil.propias).toMatchObject([{ carta: { slug: "v-5" }, mazos: 1, partidas: 2, victorias: 1, sobres: 0 }]);
  });

  test("otro jugador lo ve por su slug; sin cuenta no, y quien no juega no tiene", async () => {
    const [ana, beto] = [await cuentaDe(1005), await cuentaDe(1006)];
    await jugada(beto.cuenta, "d3", "victoria", [], 3);
    expect(await json(perfil(ana.cookie, "v-6"))).toMatchObject({ nombre: "V6", propio: false, perfil: { victorias: 1 } });
    expect((await perfil(ana.cookie, "v-7")).status).toBe(404);
    expect((await perfil("", "v-6")).status).toBe(401);
  });
});

describe("abrir un sobre", () => {
  test("da 5 cartas que entran en la colección; repetir la petición no da otras", async () => {
    const { cookie, cuenta } = await cuentaDe(1005);
    await verCuenta(pedir("GET", cookie));
    await darSobre(h.e, { cuenta, origen: "duelo:x", tope: 10 });
    const antes = await json(verCuenta(pedir("GET", cookie)));
    const { id } = antes.sobres[0];
    const r = await json(abrir(pedir("POST", cookie, { id })));
    expect(r.cartas).toHaveLength(5);
    expect(r.sobres).toEqual([]);
    for (const c of r.cartas) {
      const previas = antes.coleccion.vtubers[c.carta.slug] ?? antes.coleccion.apoyo[c.carta.codigo] ?? 0;
      expect([c.copias, c.nueva]).toEqual([previas + 1, previas === 0]);
    }
    expect(await json(abrir(pedir("POST", cookie, { id })))).toEqual(r);
    expect(totalDe((await json(verCuenta(pedir("GET", cookie)))).coleccion)).toBe(45);
    // Si ya mejoró una de esas cartas, la copia nueva sale con ese aspecto.
    const [{ carta }] = r.cartas;
    const clave = carta.slug ? `v:${Number(carta.slug.slice(2)) + 1000}` : `a:${carta.codigo}`;
    await (h.e as { execute: (sql: string, args: unknown[]) => Promise<unknown> }).execute("INSERT INTO tcg_extra (cuenta, carta, fecha) VALUES (?, ?, 1)", [cuenta, clave]);
    const otra = (await json(abrir(pedir("POST", cookie, { id })))).cartas as typeof r.cartas;
    expect(otra.map((c: { carta: { mejorada?: boolean } }) => c.carta.mejorada)).toEqual([true, undefined, undefined, undefined, undefined]);
  });

  test("la Carta Legendaria nunca trae otra cosa: sin ninguna que dar, el sobre se guarda y lo dice", async () => {
    const { cookie, cuenta } = await cuentaDe(1005);
    let r: Response;
    let id = "";
    let abiertas = 0;
    do {
      await darSobre(h.e, { cuenta, origen: `legendaria:O${abiertas}`, tope: 1000 });
      [{ id }] = (await json(verCuenta(pedir("GET", cookie)))).sobres;
      // Una pestaña vieja manda el sobre entero en vez de su id.
      r = await abrir(pedir("POST", cookie, { id: abiertas % 2 ? id : { id, clase: "legendaria" } }));
      if (r.status === 200) {
        expect((await r.clone().json()).cartas.map((c: { carta: { rareza: string } }) => c.carta.rareza)).toEqual(["legendaria"]);
      }
    } while (r.status === 200 && ++abiertas < 100);
    expect(abiertas).toBeGreaterThan(0);
    expect(r.status).toBe(409);
    expect((await r.json()).detail).toContain("Ya tienes todas las cartas Legendarias");
    expect((await json(verCuenta(pedir("GET", cookie)))).sobres).toEqual([{ id, clase: "legendaria" }]);
  });

  test("sin sesión o con el sobre de otro no se abre nada", async () => {
    const [ana, beto] = [await cuentaDe(1005), await cuentaDe(1006)];
    await darSobre(h.e, { cuenta: ana.cuenta, origen: "duelo:x", tope: 10 });
    const [{ id }] = (await json(verCuenta(pedir("GET", ana.cookie)))).sobres;
    expect((await abrir(pedir("POST", "", { id }))).status).toBe(401);
    expect((await abrir(pedir("POST", beto.cookie, { id }))).status).toBe(404);
    expect((await json(verCuenta(pedir("GET", ana.cookie)))).sobres).toEqual([{ id, clase: "estandar" }]);
  });
});
