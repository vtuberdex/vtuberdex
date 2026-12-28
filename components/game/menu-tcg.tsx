// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
"use client";
/**
 * Entrada de `/game`: menú (Duelo Aleatorio, contra la IA, sala online, constructor de mazos) y la partida elegida.
 *
 * Con cuenta se juega con un mazo propio, hecho solo con cartas de la colección; un invitado, con uno prestado al
 * azar. Las cartas del mazo propio se recalculan aquí (contra la IA) o en el servidor (online: la sala vuelve a
 * validarlo todo). `?sala=CÓDIGO` en la URL abre el menú con el código puesto.
 */
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";

import { cartasDeApoyo, type ApoyoTcg, type FichaTcg } from "@/lib/tcg/cartas";
import { problemaDeColeccion, type Coleccion } from "@/lib/tcg/coleccion";
import { mazoDesdeGuardado, problemasDelMazo, totalDe, type MazoGuardado } from "@/lib/tcg/mazo-guardado";
import { fetchConSesion } from "@/lib/sesion-cliente";
import { NIVELES_IA, type NivelIa } from "@/lib/tcg/niveles-ia";
import { REGLAS_POR_DEFECTO } from "@/lib/tcg/reglas";
import type { Logro } from "@/lib/tcg/misiones";
import { DIVISIONES, FANS, mesDe, nivelDeDivision } from "@/lib/tcg/temporadas";
import { CLAVE_TUTORIAL } from "@/lib/tcg/tutorial";
import type { DefCarta } from "@/lib/tcg/tipos";

import { adelantarMesa } from "./adelantar-mesa";
import { CLAVE_SALA, pedirCuenta, useCuentaTcg } from "./cuenta-tcg";
import { AccesoCopa } from "./copa-tcg";
import { CupoSobres } from "./cupo-sobres";
import { DestacadaTcg } from "./destacada-tcg";
import { EventosTcg } from "./eventos-tcg";
import { AccesoDraft } from "./draft-tcg";
import { Partida, type MazoPropio, type Online } from "./juego-tcg";
import { AvisoDeGuerra, GuerraTcg } from "./guerra-tcg";
import { CartelJefe } from "./jefe-tcg";
import { MetasTcg } from "./metas-tcg";
import { AccesoTienda } from "./tienda-tcg";

type Modo = { tipo: "menu" } | { tipo: "aprender" } | { tipo: "ia"; mazo: MazoPropio | null; clave: number; nivel: NivelIa; rapida: boolean } | { tipo: "online"; online: Online };

const CLAVE_NIVEL = "tcg-nivel";
const CLAVE_RAPIDA = "tcg-rapida";

/** Los VTubers que hacen falta para los mazos de la primera partida (`partidaDeTutorial`). */
const FICHAS_PARA_APRENDER = 14;

/** Avisa que terminó la primera partida; a un invitado, o si falla la red, no le llega ningún sobre. */
async function cobrarTutorial(): Promise<Logro[]> {
  const r = await pedirCuenta<{ nuevo: boolean }>("POST", "/api/game/tutorial").catch(() => null);
  return r?.nuevo ? [{ tipo: "sobre", texto: "Tu primera partida" }] : [];
}

async function cargarMazoPropio(m: MazoGuardado, apoyos: DefCarta[]): Promise<MazoPropio> {
  const { fichas, coleccion } = await pedirCuenta<{ fichas: FichaTcg[]; coleccion: Coleccion }>("GET", "/api/game/coleccion");
  const problemas = problemasDelMazo(m, REGLAS_POR_DEFECTO, apoyos, fichas);
  if (problemas.length) {
    throw new Error(`${problemas[0]} Corrígelo en el constructor.`);
  }
  return mazoDesdeGuardado(m, fichas, apoyos, coleccion.mejoradas);
}

/** Cambiarla monta la partida de nuevo. */
const claveNueva = () => Date.now();

export async function postJson(url: string, cuerpo: unknown): Promise<{ codigo: string; token: string }> {
  const r = await fetchConSesion(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(cuerpo) });
  const datos = (await r.json().catch(() => ({}))) as { codigo?: string; token?: string; detail?: string };
  if (!r.ok || !datos.codigo || !datos.token) {
    throw new Error(datos.detail ?? "No se pudo conectar con la sala.");
  }
  return { codigo: datos.codigo, token: datos.token };
}

export function JuegoTcg({
  fichas,
  esperaS,
  apoyo,
}: {
  fichas: FichaTcg[];
  esperaS: number | null;
  /** Lo del mantenedor para las cartas de apoyo: asignaciones y cartas creadas. */
  apoyo?: ApoyoTcg;
}) {
  const apoyos = useMemo(() => cartasDeApoyo(apoyo), [apoyo]);
  const router = useRouter();
  const [modo, setModo] = useState<Modo>({ tipo: "menu" });
  const cuentaTcg = useCuentaTcg();
  const { cuenta, coleccion, sobres, cupos, fragmentos, progreso, temporada, cierre, titulos, jefe, guerra, finDeGuerra, draft, copa, destacada, eventos, refrescar } = cuentaTcg;
  // Lo que un invitado tenga guardado en el navegador no se juega: solo cuentan las cartas de una colección.
  const mazo = cuenta ? (cuentaTcg.abierto?.mazo ?? null) : null;
  const [codigo, setCodigo] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => adelantarMesa(), []);

  const [nivel, setNivel] = useState<NivelIa>("normal");
  const [rapida, setRapida] = useState(false);
  const [yaAprendio, setYaAprendio] = useState(true);
  useEffect(() => {
    // Quien no ha jugado nunca empieza en Fácil; después manda lo último que eligió.
    const guardado = NIVELES_IA.find((n) => n.id === localStorage.getItem(CLAVE_NIVEL))?.id;
    setNivel(guardado ?? (localStorage.getItem(CLAVE_TUTORIAL) ? "normal" : "facil"));
    setRapida(localStorage.getItem(CLAVE_RAPIDA) === "si");
  }, []);
  useEffect(() => {
    if (modo.tipo === "menu") {
      setYaAprendio(localStorage.getItem(CLAVE_TUTORIAL) !== null);
    }
  }, [modo]);
  const elegirNivel = (n: NivelIa) => {
    localStorage.setItem(CLAVE_NIVEL, n);
    setNivel(n);
  };

  useEffect(() => {
    const sala = new URLSearchParams(window.location.search).get("sala");
    if (sala) {
      setCodigo(sala.toUpperCase());
    }
    // Volver a una sala tras recargar la página.
    try {
      const guardada = JSON.parse(sessionStorage.getItem(CLAVE_SALA) ?? "null") as Online | null;
      if (guardada?.codigo && guardada.token) {
        setModo({ tipo: "online", online: guardada });
      }
    } catch {
      // nada guardado
    }
  }, []);

  // Con las cartas de apoyo VIGENTES (las Armas creadas en el mantenedor incluidas): con las de diseño
  // solas, un mazo con un Arma del admin se daba por «incompleto» y se jugaba con VTubers al azar.
  const nombreDe = (codigo: string) => apoyos.find((c) => c.codigo === codigo)?.nombre;
  const problema = mazo ? ((coleccion && problemaDeColeccion(mazo, coleccion, nombreDe)) ?? problemasDelMazo(mazo, REGLAS_POR_DEFECTO, apoyos)[0]) : null;
  const mazoListo = mazo && !problema ? mazo : null;
  // Con cuenta hace falta un mazo propio que valga; un invitado siempre puede jugar con uno prestado.
  const cargando = !cuentaTcg.abierto;
  const bloqueado = ocupado || cargando || (cuenta !== null && !mazoListo);

  const salir = () => {
    sessionStorage.removeItem(CLAVE_SALA);
    setModo({ tipo: "menu" });
    if (cuenta) {
      void refrescar();
    }
  };

  const entrarOnline = (online: Online) => {
    sessionStorage.setItem(CLAVE_SALA, JSON.stringify(online));
    setModo({ tipo: "online", online });
  };

  const accion = async (fn: () => Promise<void>) => {
    setOcupado(true);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setOcupado(false);
    }
  };

  const jugarContraIa = async (n: NivelIa, conRapida: boolean) => {
    // Un invitado juega en su navegador: no tiene dónde guardar premios.
    if (cuenta) {
      entrarOnline({ ...(await postJson("/api/game/ia", { mazo: mazoListo, nivel: n, rapida: conRapida })), azar: true, ia: { nivel: n, rapida: conRapida } });
      return;
    }
    const propio = mazoListo ? await cargarMazoPropio(mazoListo, apoyos) : null;
    setModo({ tipo: "ia", mazo: propio, clave: claveNueva(), nivel: n, rapida: conRapida });
  };
  const retarAlJefe = async (carta: DefCarta) =>
    entrarOnline({ ...(await postJson("/api/game/ia", { mazo: mazoListo, jefe: true })), azar: true, ia: { nivel: "dificil", rapida: false, jefe: carta } });
  /** El botón de subir de nivel tras ganarle, si queda uno más difícil. */
  const subirDesde = (n: NivelIa, empezar: (nivel: NivelIa) => void) => {
    const siguiente = NIVELES_IA[NIVELES_IA.findIndex((x) => x.id === n) + 1];
    return (
      siguiente && {
        texto: `Probar en ${siguiente.nombre}`,
        hacer: () => {
          elegirNivel(siguiente.id);
          empezar(siguiente.id);
        },
      }
    );
  };

  const buscarDuelo = () => accion(async () => entrarOnline({ ...(await postJson("/api/game/duelo", { mazo: mazoListo })), azar: true }));

  if (modo.tipo === "aprender") {
    const duelo = bloqueado
      ? undefined
      : {
          texto: "Duelo Aleatorio",
          hacer: () => {
            salir();
            void buscarDuelo();
          },
        };
    return <Partida fichas={fichas} apoyos={apoyos} mazoPropio={null} online={null} alSalir={salir} jugador={cuenta?.nombre} mesaPropia={cuentaTcg.mesa} nivel="facil" subir={duelo} aprender={cobrarTutorial} />;
  }
  if (modo.tipo === "ia") {
    const subir = subirDesde(modo.nivel, (n) => setModo({ ...modo, nivel: n, clave: claveNueva() }));
    return <Partida key={modo.clave} fichas={fichas} apoyos={apoyos} mazoPropio={modo.mazo} online={null} alSalir={salir} jugador={cuenta?.nombre} mesaPropia={cuentaTcg.mesa} nivel={modo.nivel} subir={subir} rapida={modo.rapida} />;
  }
  if (modo.tipo === "online") {
    const contraIa = modo.online.ia;
    const volverA = (texto: string, ruta: string) => ({
      texto,
      hacer: () => {
        sessionStorage.removeItem(CLAVE_SALA);
        router.push(ruta);
      },
    });
    const otra = (n: NivelIa) => {
      if (ocupado) {
        return;
      }
      void accion(async () => {
        try {
          await (contraIa?.jefe ? retarAlJefe(contraIa.jefe) : jugarContraIa(n, contraIa?.rapida ?? false));
        } catch (e) {
          // El mazo cambió, la sesión terminó…: el motivo se lee en el menú.
          salir();
          throw e;
        }
      });
    };
    return (
      <Partida
        key={modo.online.codigo}
        fichas={[]}
        mazoPropio={null}
        online={modo.online}
        alSalir={salir}
        jugador={cuenta?.nombre}
        mesaPropia={cuentaTcg.mesa}
        {...(modo.online.copa ? { subir: volverA("Ver el cuadro", "/game/copa") } : contraIa?.draft ? { subir: volverA("Volver al draft", "/game/draft") } : contraIa ? { otra: () => otra(contraIa.nivel), subir: contraIa.jefe ? undefined : subirDesde(contraIa.nivel, otra) } : {})}
      />
    );
  }

  return (
    <main className="fixed inset-0 overflow-y-auto bg-[#120b24] text-[#f3efff]">
      <style>{ESTILOS_MENU}</style>
      <Escenario />
      <div className="relative mx-auto grid min-h-full max-w-5xl items-center gap-8 p-6 md:grid-cols-[1.1fr_1fr] md:gap-x-12">
        <header className={`flex items-center ${progreso ? "gap-2 md:self-end" : "flex-col gap-6 text-center md:items-start md:text-left"}`}>
          {/* Con las misiones debajo, el abanico se encoge para que todo quepa sin desplazarse. */}
          <div className={progreso ? "[zoom:.6]" : undefined}>
            <Abanico />
          </div>
          <div>
            <h1 className={`font-[family-name:var(--font-knewave)] ${progreso ? "text-4xl sm:text-5xl" : "text-5xl"} leading-[0.95] text-[#f3efff] [text-shadow:0_0_40px_rgba(255,92,138,.35)] ${progreso ? "" : "sm:text-6xl"}`}>
              VTuberDex
              <span className="block text-[#4ff0c8] [text-shadow:0_0_40px_rgba(79,240,200,.4)]">TCG</span>
            </h1>
            {progreso ? null : <p className="mt-3 max-w-xs text-[15px] text-[#c9bdf5]">Arma tu mesa, gasta tus Viewers y gana el directo.</p>}
          </div>
        </header>

        <div className="flex flex-col gap-4 md:col-start-2 md:row-span-2 md:row-start-1">
          {cuentaTcg.abierto ? (
            <p className="flex items-center justify-between gap-3 text-sm text-[#c9bdf5]">
              {cuenta ? (
                <>
                  <span className="min-w-0 truncate">
                    Juegas como{" "}
                    <Link href="/game/perfil" className="font-bold text-[#f3efff] underline decoration-[#4ff0c8] decoration-2 underline-offset-4 hover:text-[#4ff0c8]">
                      {cuenta.nombre}
                    </Link>
                  </span>
                  <button type="button" onClick={() => void cuentaTcg.salir()} className="shrink-0 underline hover:text-white">
                    Salir
                  </button>
                </>
              ) : (
                <>
                  <span>Juegas como invitado.</span>
                  <Link href="/game/entrar" className="shrink-0 font-semibold text-[#4ff0c8] underline hover:text-white">
                    Entrar con mi ficha
                  </Link>
                </>
              )}
            </p>
          ) : null}

          {esperaS && !cuenta ? (
            <p className="rounded-xl border border-[#ffd27a]/30 bg-[#ffd27a]/10 p-3 text-sm text-[#ffe2a6]">
              Tu red ya vio muchas fichas en poco tiempo. Vuelve en unos {Math.ceil(esperaS / 60)} minutos para jugar contra la IA.
            </p>
          ) : null}

          {!cargando && fichas.length >= FICHAS_PARA_APRENDER && (cuenta ? cuentaTcg.tutorial : !yaAprendio) ? (
            <button
              type="button"
              onClick={() => setModo({ tipo: "aprender" })}
              className="flex min-h-16 items-center justify-between gap-4 rounded-2xl px-5 py-3 text-left shadow-[inset_0_0_0_1.5px_#ffd27a,0_0_30px_rgba(255,210,122,0.18)] transition hover:bg-[#ffd27a]/10 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white"
            >
              <span>
                <span className="block text-lg font-bold text-[#ffe2a6]">Tu primera partida</span>
                <span className="block text-sm text-[#c9bdf5]">{cuenta ? "Un duelo corto para aprender, y un sobre" : "Un duelo corto para aprender"}</span>
              </span>
              <span className="shrink-0 rounded-full bg-[#ffd27a] px-4 py-1.5 text-sm font-bold text-[#120b24]">Empezar</span>
            </button>
          ) : null}
          <button
            type="button"
            disabled={bloqueado}
            onClick={() => void buscarDuelo()}
            className="group relative flex min-h-20 flex-col items-center justify-center overflow-hidden rounded-2xl bg-[radial-gradient(circle_at_30%_20%,#b8ffeb,#4ff0c8_45%,#1a9e82)] text-[#120b24] shadow-[0_0_40px_rgba(79,240,200,0.35)] transition hover:-translate-y-0.5 hover:shadow-[0_0_56px_rgba(79,240,200,0.55)] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white disabled:opacity-50"
          >
            <span className="text-xl font-bold">{ocupado ? "Preparando la mesa…" : "Duelo Aleatorio"}</span>
            <span className="text-sm">{cuenta ? "Si ganas, te llevas un sobre de cartas" : "Contra quien esté buscando rival ahora"}</span>
          </button>
          <button
            type="button"
            disabled={bloqueado || (!mazoListo && fichas.length < 4)}
            onClick={() => void accion(() => jugarContraIa(nivel, rapida))}
            className="min-h-14 rounded-full font-semibold text-[#4ff0c8] shadow-[inset_0_0_0_1.5px_rgba(79,240,200,0.6)] hover:bg-[#4ff0c8]/10 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white disabled:opacity-50"
          >
            Jugar contra la IA
            {cuenta ? (
              <span className="block text-sm font-normal text-[#c9bdf5]">
                {nivel === "facil" ? `Si ganas, ${FANS.facil} fans` : `Si ganas, un sobre y ${nivel === "normal" ? FANS.ia : FANS.dificil} fans`}
              </span>
            ) : null}
          </button>
          <div className="-mt-1 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-1 text-sm">
            <div role="group" aria-label="Nivel de la IA" className="flex rounded-full shadow-[inset_0_0_0_1px_rgba(201,189,245,0.25)]">
              {NIVELES_IA.map((n) => (
                <button
                  key={n.id}
                  type="button"
                  aria-pressed={nivel === n.id}
                  onClick={() => elegirNivel(n.id)}
                  className="min-h-10 rounded-full px-4 text-[#c9bdf5] transition hover:text-white focus-visible:outline-2 focus-visible:outline-white aria-pressed:bg-[#4ff0c8] aria-pressed:font-bold aria-pressed:text-[#120b24]"
                >
                  {n.nombre}
                </button>
              ))}
            </div>
            <label className="flex min-h-10 cursor-pointer items-center gap-2" title="20 PV y 3 Viewers de inicio">
              <input
                type="checkbox"
                checked={rapida}
                onChange={(e) => {
                  localStorage.setItem(CLAVE_RAPIDA, e.target.checked ? "si" : "no");
                  setRapida(e.target.checked);
                }}
                className="h-5 w-5 accent-[#4ff0c8]"
              />
              Partida rápida
            </label>
          </div>
          {cupos ? <CupoSobres {...cupos} /> : null}
          {jefe ? <CartelJefe jefe={jefe} bloqueado={bloqueado} retar={() => void accion(() => retarAlJefe(jefe.carta))} /> : null}
          {copa ? <AccesoCopa copa={copa} /> : null}
          {draft ? <AccesoDraft draft={draft} /> : null}
          {guerra ? <GuerraTcg inicial={guerra} /> : null}

          {destacada ? <DestacadaTcg carta={destacada} copias={coleccion?.vtubers[destacada.slug ?? ""] ?? 0} /> : null}
          {eventos.length ? <EventosTcg cartas={eventos} tengo={coleccion?.apoyo ?? {}} /> : null}

          {finDeGuerra ? <AvisoDeGuerra fin={finDeGuerra} /> : null}
          {cierre ? (
            <p role="status" className="rounded-2xl p-4 text-center font-semibold text-[#fff1c4] shadow-[inset_0_0_0_1.5px_#ffd27a]">
              Cerraste {mesDe(cierre.temporada)} en {cierre.division}: te llevas {cierre.sobres === 1 ? "1 sobre" : `${cierre.sobres} sobres`}.
            </p>
          ) : null}

          {titulos.length ? (
            <Link
              href="/game/perfil"
              className="rounded-2xl bg-[linear-gradient(100deg,#ff5c8a,#8d5be0)] p-4 text-center font-semibold text-white shadow-[0_0_30px_rgba(255,92,138,0.35)] transition hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white"
            >
              {titulos.length === 1 ? `Conseguiste el título «${titulos[0].titulo}»` : `Conseguiste ${titulos.length} títulos nuevos`}
              {titulos.some((t) => t.sobre) ? ", con sobre" : ""}. Elige cuál llevar.
            </Link>
          ) : null}

          {cuenta && sobres.length ? (
            <Link
              href="/game/sobres"
              className="flex min-h-14 items-center justify-between gap-3 rounded-2xl bg-[linear-gradient(100deg,#ffd27a,#fff1c4_48%,#ffb85c)] px-5 font-bold text-[#120b24] shadow-[0_0_34px_rgba(255,210,122,0.35)] transition hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white"
            >
              <span>{sobres.length === 1 ? "Tienes 1 sobre por abrir" : `Tienes ${sobres.length} sobres por abrir`}</span>
              <span className="rounded-full bg-[#120b24] px-4 py-1.5 text-sm text-[#ffd27a]">Abrir</span>
            </Link>
          ) : null}
          {fragmentos ? <AccesoTienda fragmentos={fragmentos} /> : null}
          {cuenta ? (
            <Link href="/game/sobres?codigo=" className="text-center text-sm text-[#c9bdf5] underline underline-offset-4 hover:text-white">
              ¿Te dieron un código en un directo? Canjéalo
            </Link>
          ) : null}

          <section className="rounded-2xl bg-[#24163f]/80 p-4 shadow-[inset_0_0_0_1px_rgba(201,189,245,0.14)] backdrop-blur">
            <div className="flex items-center justify-between gap-3">
              <div className="text-sm">
                {cuentaTcg.mazos.length > 1 && cuentaTcg.activo ? (
                  <select
                    aria-label="Mazo con el que juegas"
                    value={cuentaTcg.activo}
                    onChange={(e) => void cuentaTcg.elegir(e.target.value)}
                    className="mb-1 min-h-9 w-full max-w-56 rounded-lg bg-[#120b24] px-2 font-semibold shadow-[inset_0_0_0_1px_rgba(201,189,245,0.3)]"
                  >
                    {cuentaTcg.mazos.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.mazo.nombre}
                      </option>
                    ))}
                  </select>
                ) : (
                  <p className="font-semibold">{cuenta ? (mazo?.nombre ?? "Sin mazo") : "Mazo prestado"}</p>
                )}
                <p className="text-[#c9bdf5]/80">
                  {mazoListo
                    ? `${totalDe(mazoListo)} cartas, listo para jugar`
                    : cuenta
                      ? (problema ?? "Arma uno con tus cartas para jugar.")
                      : "Uno distinto cada vez. Con tu ficha tienes el tuyo y ganas sobres."}
                </p>
              </div>
              <Link href={cuenta ? "/game/mazo" : "/game/entrar"} className="shrink-0 rounded-full px-4 py-2 text-sm font-semibold shadow-[inset_0_0_0_1px_rgba(201,189,245,0.3)] hover:bg-white/10">
                {cuenta ? (mazo ? "Editar mazo" : "Armar mazo") : "Entrar"}
              </Link>
            </div>
            {coleccion ? (
              <Link
                href="/game/album"
                className="mt-3 flex min-h-11 items-center justify-between border-t border-[#c9bdf5]/15 pt-3 text-sm font-semibold hover:text-[#4ff0c8]"
              >
                Mi álbum
                <span className="font-normal text-[#c9bdf5]">{Object.keys(coleccion.vtubers).length + Object.keys(coleccion.apoyo).length} cartas distintas</span>
              </Link>
            ) : null}
            <Link
              href="/game/clasificacion"
              className={`flex min-h-11 items-center justify-between text-sm font-semibold hover:text-[#4ff0c8] ${coleccion ? "" : "mt-3 border-t border-[#c9bdf5]/15 pt-3"}`}
            >
              Clasificación
              <span className="font-normal text-[#c9bdf5]">
                {temporada?.puesto ? `${DIVISIONES[nivelDeDivision(temporada.fans)].nombre}, vas ${temporada.puesto}.º` : "Temporada de este mes"}
              </span>
            </Link>
          </section>

          <section className="flex flex-col gap-3 rounded-2xl bg-[#24163f]/80 p-4 shadow-[inset_0_0_0_1px_rgba(201,189,245,0.14)] backdrop-blur">
            <h2 className="flex items-center gap-2 font-semibold">
              <span className="tcg-vivo h-2 w-2 rounded-full bg-[#ff5c8a]" aria-hidden="true" />
              Con un amigo
            </h2>
            <button
              type="button"
              disabled={bloqueado}
              onClick={() => void accion(async () => entrarOnline(await postJson("/api/game/salas", { mazo: mazoListo, rapida })))}
              className="min-h-11 rounded-full font-semibold text-[#ff8fb0] shadow-[inset_0_0_0_1.5px_rgba(255,92,138,0.6)] hover:bg-[#ff5c8a]/10 disabled:opacity-50"
            >
              {rapida ? "Retar con un enlace (partida rápida)" : "Retar con un enlace"}
            </button>
            <form
              className="flex gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                void accion(async () =>
                  entrarOnline(await postJson(`/api/game/salas/${encodeURIComponent(codigo.trim())}`, { mazo: mazoListo })),
                );
              }}
            >
              <label className="sr-only" htmlFor="codigo-sala">
                Código de la sala
              </label>
              <input
                id="codigo-sala"
                value={codigo}
                onChange={(e) => setCodigo(e.target.value.toUpperCase())}
                placeholder="Código de sala"
                maxLength={12}
                autoComplete="off"
                className="min-h-11 min-w-0 flex-1 rounded-full bg-[#120b24] px-4 font-[family-name:var(--font-saira)] text-lg font-semibold tracking-widest uppercase shadow-[inset_0_0_0_1px_rgba(201,189,245,0.2)] placeholder:text-sm placeholder:font-normal placeholder:tracking-normal placeholder:normal-case placeholder:text-[#c9bdf5]/50 focus:outline-none focus:shadow-[inset_0_0_0_1.5px_#4ff0c8]"
              />
              <button type="submit" disabled={bloqueado || codigo.trim().length < 4} className="min-h-11 rounded-full bg-[#f3efff] px-5 font-semibold text-[#120b24] hover:bg-white disabled:opacity-40">
                Unirme
              </button>
            </form>
          </section>

          {(error ?? cuentaTcg.error) ? (
            <p role="alert" className="rounded-xl bg-[#ff5c8a]/15 p-3 text-sm text-[#ffc2d3]">
              {error ?? cuentaTcg.error}
            </p>
          ) : null}

          <Link href="/" className="text-center text-sm text-[#c9bdf5]/70 hover:text-[#f3efff]">
            Volver al VTuberDex
          </Link>
        </div>

        {progreso ? (
          <div className="flex justify-center self-start md:justify-start">
            <MetasTcg progreso={progreso} />
          </div>
        ) : null}
      </div>
    </main>
  );
}

const ESTILOS_MENU = `
@keyframes eq{0%,100%{transform:scaleY(.25)}50%{transform:scaleY(1)}}
@keyframes flotar{0%,100%{transform:translateY(0) rotate(var(--r))}50%{transform:translateY(-10px) rotate(var(--r))}}
@keyframes vivoMenu{0%,100%{opacity:1}50%{opacity:.3}}
.tcg-eq{animation:eq var(--d) ease-in-out infinite;animation-delay:var(--a);transform-origin:bottom}
.tcg-flota{animation:flotar 5s ease-in-out infinite;animation-delay:var(--a)}
.tcg-vivo{animation:vivoMenu 1.6s ease-in-out infinite}
@media (prefers-reduced-motion: reduce){.tcg-eq,.tcg-flota,.tcg-vivo{animation:none}}
`;

/** Fondo de plató: foco cenital y un ecualizador LED al pie (el mismo de la mesa 3D). */
function Escenario() {
  const barras = Array.from({ length: 48 }, (_, i) => i);
  return (
    <div className="pointer-events-none fixed inset-0" aria-hidden="true">
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_70%_55%_at_50%_0%,rgba(185,165,255,0.22),transparent_70%)]" />
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_60%_40%_at_20%_100%,rgba(79,240,200,0.12),transparent_70%),radial-gradient(ellipse_60%_40%_at_80%_100%,rgba(255,92,138,0.14),transparent_70%)]" />
      <div className="absolute inset-x-0 bottom-0 flex h-40 items-end gap-[3px] px-2 opacity-60 [mask-image:linear-gradient(to_top,black,transparent)]">
        {barras.map((i) => {
          const h = 30 + ((i * 37) % 70);
          return (
            <span
              key={i}
              className="tcg-eq flex-1 rounded-t-sm"
              style={
                {
                  height: `${h}%`,
                  background: `linear-gradient(to top, ${i < 24 ? "#4ff0c8" : "#ff5c8a"}, transparent)`,
                  "--d": `${1.1 + ((i * 13) % 9) / 10}s`,
                  "--a": `${-((i * 7) % 10) / 10}s`,
                } as React.CSSProperties
              }
            />
          );
        })}
      </div>
    </div>
  );
}

/** Tres dorsos en abanico: lo primero que ves es una mano de cartas, no un formulario. */
function Abanico() {
  const cartas = [
    { r: "-14deg", x: "-58px", c: "#4ff0c8", a: "0s" },
    { r: "0deg", x: "0px", c: "#ffd27a", a: "-1.6s" },
    { r: "14deg", x: "58px", c: "#ff5c8a", a: "-3.2s" },
  ];
  return (
    <div className="relative h-44 w-56" aria-hidden="true">
      {cartas.map((k) => (
        <div key={k.r} className="absolute left-1/2 top-2 -ml-[52px]" style={{ transform: `translateX(${k.x})` }}>
          <div
            className="tcg-flota flex h-[146px] w-[104px] items-center justify-center rounded-xl"
            style={
              {
                "--r": k.r,
                "--a": k.a,
                background: `radial-gradient(circle at 50% 38%, ${k.c}55, transparent 60%), linear-gradient(160deg, #3a2a5e, #1b1030)`,
                boxShadow: `inset 0 0 0 2px ${k.c}aa, inset 0 0 0 6px #120b24, inset 0 0 0 7px ${k.c}44, 0 18px 40px rgba(0,0,0,.55)`,
              } as React.CSSProperties
            }
          >
            <span className="font-[family-name:var(--font-knewave)] text-3xl" style={{ color: k.c, textShadow: `0 0 18px ${k.c}` }}>
              V
            </span>
          </div>
        </div>
      ))}
    </div>
  );
}
