// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
"use client";
/**
 * Pantalla del TCG: HUD en DOM encima de la mesa 3D.
 *
 * El estado de la partida vive aquí (React) y se cambia SOLO con `aplicarAccion` del motor puro;
 * la escena 3D (`mesa-3d.ts`, cargada en diferido para no meter three.js en el JS de la ruta)
 * recibe cada estado nuevo con sus eventos y los anima. La IA del rival juega con pausas para que
 * se vea cada jugada. La partida se crea en un efecto (semilla del navegador): el HTML del
 * servidor no puede depender del azar o la hidratación no coincidiría.
 */
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { armarMazo, CARTAS_DE_APOYO, cartaDeFicha, type FichaTcg } from "@/lib/tcg/cartas";
import { decidirAccion } from "@/lib/tcg/ia";
import { accionesLegales, aplicarAccion, bloqueoObligatorio, buscarEnMesa, cartasConVod, costeEfectivo, crearPartida, defDe, motivoParaNoJugar } from "@/lib/tcg/motor";
import { explicaciones, PALABRAS_CLAVE } from "@/lib/tcg/palabras-clave";
import type { Accion, DefCarta, Estado, Evento, JugadorId } from "@/lib/tcg/tipos";
import { textoPara } from "@/lib/tcg/vista";

import { ALTO, ANCHO, dibujarCarta } from "./dibujar-carta";
import { BannerTurno, BotonIcono, BotonTurno, ESTILOS_HUD, ICONOS, PanelJugador, VinetaDano } from "./hud-tcg";
import { cargarImagen, imagenLista } from "./imagenes";
import type { MesaTres } from "./mesa-3d";
import { fijarSilencio, silenciado, sonarEventos } from "./sonidos";

/** Mazo propio ya resuelto (del constructor). */
export type MazoPropio = { defs: DefCarta[]; codigos: string[] };
/** Partida online: la sala y el token de quien juega. */
export type Online = { codigo: string; token: string };

/** Respuesta de la sala (ver `lib/tcg/salas.ts`). */
type VistaSala = {
  version: number;
  estado: Estado | null;
  eventos: Evento[];
  rivalConectado: boolean;
  rivalUnido: boolean;
  error?: string;
  detail?: string;
};

export async function pedirSala(online: Online, desde: number, accion?: unknown): Promise<VistaSala> {
  const url = `/api/game/salas/${encodeURIComponent(online.codigo)}${accion ? "/accion" : `?desde=${desde}`}`;
  const r = await fetch(url, {
    method: accion ? "POST" : "GET",
    headers: { "x-sala-token": online.token, ...(accion ? { "content-type": "application/json" } : {}) },
    body: accion ? JSON.stringify({ accion, desde }) : undefined,
    cache: "no-store",
  });
  const datos = (await r.json().catch(() => ({}))) as VistaSala;
  if (!r.ok) {
    throw new Error(datos.detail ?? "Se perdió la conexión con la sala.");
  }
  return datos;
}

const SONDEO_MS = 1000;

const PAUSA_IA_MS = 750;

function generador(semilla: number) {
  let s = semilla % 2147483647 || 1;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

function partidaNueva(
  fichas: FichaTcg[],
  semilla: number,
  mazoPropio: MazoPropio | null,
  apoyos: DefCarta[] = CARTAS_DE_APOYO,
): Estado {
  const azar = generador(semilla);
  const cartas = fichas.map(cartaDeFicha);
  // Mezcla y reparte las fichas de la página entre los dos mazos (o todas para la IA si traes el tuyo).
  const orden = [...cartas].sort(() => azar() - 0.5);
  const mitad = Math.ceil(orden.length / 2);
  const mias = orden.slice(0, mitad);
  const suyas = mazoPropio ? orden.slice(0, 12) : orden.slice(mitad).length ? orden.slice(mitad) : mias;
  const defs = new Map<string, DefCarta>();
  for (const d of [...cartas, ...apoyos, ...(mazoPropio?.defs ?? [])]) {
    defs.set(d.codigo, d);
  }
  return crearPartida({
    defs: [...defs.values()],
    mazos: [mazoPropio ? [...mazoPropio.codigos] : armarMazo(mias, apoyos, azar), armarMazo(suyas, apoyos, azar)],
    semilla,
  }).estado;
}

function VistaCarta({ def, estado, uid }: { def: DefCarta; estado: Estado; uid: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [, setCargadas] = useState(0);
  useEffect(() => {
    const c = ref.current;
    if (!c) {
      return;
    }
    const en = buscarEnMesa(estado, uid);
    const vivo = en
      ? {
          salud: en.v.salud,
          ataque: en.v.ataque + en.v.ataqueTemporal,
          defensa: en.v.defensa,
          base: { salud: def.salud, ataque: def.ataque, defensa: def.defensa },
        }
      : undefined;
    const arte = imagenLista(def.imagen);
    const emblemas = (def.emblemas ?? []).map((e) => imagenLista(e.icono));
    dibujarCarta(c.getContext("2d") as CanvasRenderingContext2D, def, { arte, emblemas }, vivo, c.width / ANCHO);
    if (!arte && def.imagen) {
      void cargarImagen(def.imagen).then((img) => img && setCargadas((n) => n + 1));
    }
  });
  const claves = explicaciones(def);
  return (
    <div className="flex items-start gap-3">
      <canvas
        ref={ref}
        width={ANCHO * 1.5}
        height={ALTO * 1.5}
        className="h-auto w-[min(270px,38vw)] drop-shadow-[0_20px_40px_rgba(0,0,0,0.7)]"
        aria-label={`${def.nombre}: ${def.texto}`}
        role="img"
      />
      {claves.length ? (
        <dl className="mt-2 flex w-56 flex-col gap-2 rounded-xl bg-[#120b24]/90 p-3 text-xs leading-snug text-[#c9bdf5] shadow-[inset_0_0_0_1px_rgba(201,189,245,0.18)] backdrop-blur">
          {claves.map((c) => (
            <div key={c.titulo}>
              <dt className="font-bold text-[#f3efff]">{c.titulo}</dt>
              <dd>{c.efecto}</dd>
            </div>
          ))}
        </dl>
      ) : null}
    </div>
  );
}

type PropsPartida = {
  fichas: FichaTcg[];
  /** Cartas de apoyo con lo asignado en el mantenedor (`cartasDeApoyo`); sin ellas, las de diseño. */
  apoyos?: DefCarta[];
  mazoPropio: MazoPropio | null;
  online: Online | null;
  alSalir: () => void;
};

export function Partida({ fichas, apoyos, mazoPropio, online, alSalir }: PropsPartida) {
  const [estado, setEstado] = useState<Estado | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [encima, setEncima] = useState<string | null>(null);
  const [golpes, setGolpes] = useState<[{ n: number; clave: number } | null, { n: number; clave: number } | null]>([null, null]);
  const [ayuda, setAyuda] = useState(false);
  const [registro, setRegistro] = useState(false);
  const [errorWebgl, setErrorWebgl] = useState(false);
  const contenedor = useRef<HTMLDivElement>(null);
  const mesa = useRef<MesaTres | null>(null);
  const estadoRef = useRef<Estado | null>(null);
  const eventosPendientes = useRef<Evento[]>([]);
  const version = useRef(0);
  const [rivalConectado, setRivalConectado] = useState(true);
  const [mudo, setMudo] = useState(false);

  const suficientes = online ? true : fichas.length >= 4;

  useEffect(() => {
    setMudo(silenciado());
  }, []);

  const nueva = useCallback(() => {
    if (online) {
      return;
    }
    const semilla = Math.floor(Math.random() * 2 ** 31);
    const e = partidaNueva(fichas, semilla, mazoPropio, apoyos);
    eventosPendientes.current = [];
    setGolpes([null, null]);
    setEstado(e);
  }, [fichas, mazoPropio, online, apoyos]);

  useEffect(() => {
    if (suficientes && !online) {
      nueva();
    }
  }, [nueva, suficientes, online]);

  /** Aplica lo que respondió la sala si es más nuevo que lo que ya se ve. */
  const recibir = useCallback((v: VistaSala) => {
    setRivalConectado(v.rivalConectado);
    if (!v.estado || v.version <= version.current) {
      return;
    }
    version.current = v.version;
    for (const ev of v.eventos) {
      if (ev.tipo === "dano_jugador" || ev.tipo === "curar_jugador") {
        const n = ev.tipo === "dano_jugador" ? -ev.n : ev.n;
        setGolpes((g) => {
          const copia: typeof g = [...g];
          copia[ev.jugador] = { n, clave: Date.now() + Math.random() };
          return copia;
        });
      }
    }
    eventosPendientes.current.push(...v.eventos);
    estadoRef.current = v.estado;
    setEstado(v.estado);
  }, []);

  // Online: se pregunta a la sala cada segundo (la jugada propia responde al instante).
  useEffect(() => {
    if (!online) {
      return;
    }
    let vivo = true;
    let t: ReturnType<typeof setTimeout>;
    const sondear = async () => {
      try {
        const v = await pedirSala(online, version.current);
        if (vivo) {
          recibir(v);
        }
      } catch (error) {
        if (vivo) {
          setAviso((error as Error).message);
        }
      }
      if (vivo) {
        t = setTimeout(sondear, SONDEO_MS);
      }
    };
    void sondear();
    return () => {
      vivo = false;
      clearTimeout(t);
    };
  }, [online, recibir]);

  useEffect(() => {
    estadoRef.current = estado;
  }, [estado]);

  const aplicar = useCallback((accion: Accion | { tipo: "reclamar"; jugador: JugadorId }) => {
    const actual = estadoRef.current;
    if (!actual) {
      return;
    }
    if (online) {
      if (accion.jugador !== 0) {
        return;
      }
      pedirSala(online, version.current, accion)
        .then((v) => {
          if (v.error) {
            setAviso(v.error);
          }
          recibir(v);
        })
        .catch((error: Error) => setAviso(error.message));
      return;
    }
    if (accion.tipo === "reclamar") {
      return;
    }
    const r = aplicarAccion(actual, accion);
    if (r.error) {
      if (accion.jugador === 0) {
        setAviso(r.error);
      }
      return;
    }
    for (const ev of r.eventos) {
      if (ev.tipo === "dano_jugador" || ev.tipo === "curar_jugador") {
        const n = ev.tipo === "dano_jugador" ? -ev.n : ev.n;
        setGolpes((g) => {
          const copia: typeof g = [...g];
          copia[ev.jugador] = { n, clave: Date.now() + Math.random() };
          return copia;
        });
      }
    }
    eventosPendientes.current.push(...r.eventos);
    estadoRef.current = r.estado;
    setEstado(r.estado);
  }, [online, recibir]);

  // Monta la mesa 3D una vez (three.js en un chunk aparte).
  useEffect(() => {
    if (!suficientes || !contenedor.current) {
      return;
    }
    let cancelado = false;
    import("./mesa-3d")
      .then(({ MesaTres }) => {
        if (cancelado || !contenedor.current) {
          return;
        }
        try {
          mesa.current = new MesaTres(contenedor.current, {
            jugar: (uid, objetivo) => aplicar({ tipo: "jugar", jugador: 0, uid, objetivo }),
            atacar: (uid) => aplicar({ tipo: "atacar", jugador: 0, uid }),
            bloquear: (uid) => aplicar({ tipo: "bloquear", jugador: 0, uid }),
            habilidad: (uid) => {
              const e = estadoRef.current;
              const v = e?.jugadores[0].mesa.find((x) => x.uid === uid);
              if (!e || !v) {
                return;
              }
              const indice = defDe(e, v.def).habilidades.findIndex((h) => h.activador === "una_vez_por_turno");
              if (indice >= 0) {
                aplicar({ tipo: "habilidad", jugador: 0, uid, indice });
              }
            },
            encima: setEncima,
          });
          if (estadoRef.current) {
            mesa.current.actualizar(estadoRef.current, []);
          }
          if (process.env.NODE_ENV !== "production") {
            // Gancho para las pruebas de navegador (Playwright): estado y posiciones en pantalla.
            (window as unknown as { __tcg?: unknown }).__tcg = { mesa: mesa.current, estado: () => estadoRef.current };
          }
        } catch (error) {
          console.error("[game] sin WebGL", error);
          setErrorWebgl(true);
        }
      })
      .catch(() => setErrorWebgl(true));
    return () => {
      cancelado = true;
      mesa.current?.destruir();
      mesa.current = null;
    };
  }, [aplicar, suficientes]);

  // Cada estado nuevo va a la mesa con los eventos que lo produjeron.
  useEffect(() => {
    if (estado && mesa.current) {
      const eventos = eventosPendientes.current;
      eventosPendientes.current = [];
      mesa.current.actualizar(estado, eventos);
      sonarEventos(eventos, 0);
    }
  }, [estado]);

  // La IA juega cuando le toca (mulligan, su turno o un bloqueo).
  useEffect(() => {
    if (!estado || estado.fase === "fin" || online) {
      return;
    }
    const leToca =
      (estado.fase === "mulligan" && !estado.jugadores[1].manoAceptada) ||
      (estado.fase === "juego" &&
        ((estado.pendiente?.tipo === "bloqueo" && estado.pendiente.defensor === 1) ||
          (!estado.pendiente && estado.activo === 1)));
    if (!leToca) {
      return;
    }
    const t = setTimeout(() => {
      const actual = estadoRef.current;
      if (!actual) {
        return;
      }
      const accion = decidirAccion(actual, 1);
      if (accion) {
        aplicar(accion);
      }
    }, estado.fase === "mulligan" ? 300 : PAUSA_IA_MS);
    return () => clearTimeout(t);
  }, [estado, aplicar, online]);

  useEffect(() => {
    if (!aviso) {
      return;
    }
    const t = setTimeout(() => setAviso(null), 2600);
    return () => clearTimeout(t);
  }, [aviso]);

  const vista = useMemo(() => {
    if (!estado || !encima) {
      return null;
    }
    const enMano1 = estado.jugadores[1].mano.some((c) => c.uid === encima);
    if (enMano1) {
      return null;
    }
    const todas = [
      ...estado.jugadores.flatMap((p) => [...p.mano, ...p.hiatus, ...(p.escenario ? [p.escenario] : [])]),
      ...estado.jugadores.flatMap((p) =>
        p.mesa.flatMap((v) => [{ uid: v.uid, def: v.def }, ...(v.arma && v.armaDef ? [{ uid: v.arma, def: v.armaDef }] : [])]),
      ),
    ];
    const c = todas.find((x) => x.uid === encima);
    return c ? { def: defDe(estado, c.def), uid: c.uid } : null;
  }, [estado, encima]);

  if (!suficientes) {
    return (
      <Pantalla>
        <h1 className="text-2xl font-black">No hay cartas para jugar</h1>
        <p className="max-w-md text-slate-300">No se pudieron cargar las fichas del catálogo. Recarga la página en un momento.</p>
      </Pantalla>
    );
  }

  const bloqueo = estado?.pendiente?.tipo === "bloqueo" && estado.pendiente.defensor === 0 ? estado.pendiente : null;
  const atacante = bloqueo && estado ? buscarEnMesa(estado, bloqueo.atacante) : null;
  const miTurno = estado?.fase === "juego" && estado.activo === 0 && !estado.pendiente;
  const obligado = Boolean(bloqueo && estado && bloqueoObligatorio(estado, 0, bloqueo.atacante));
  const conClipped = Boolean(bloqueo && estado?.jugadores[0].mano.some((c) => !motivoParaNoJugar(estado, 0, c.uid)));
  const vods = miTurno && estado ? cartasConVod(estado, 0).filter((c) => defDe(estado, c.def).objetivo === "ninguno") : [];
  const yo = estado?.jugadores[0];
  // Solo queda terminar el turno: el botón late para decirlo.
  const sinJugadas = miTurno && estado ? accionesLegales(estado, 0).every((a) => a.tipo === "terminar_turno" || a.tipo === "rendirse") : false;

  return (
    <div className="fixed inset-0 overflow-hidden bg-[#120b24] text-slate-100 select-none">
      <style>{ESTILOS_HUD}</style>
      <div ref={contenedor} className="absolute inset-0" aria-label="Mesa de juego" />

      {errorWebgl ? (
        <Pantalla>
          <h1 className="text-2xl font-black">No se pudo abrir la mesa 3D</h1>
          <p className="max-w-md text-slate-300">El juego necesita WebGL. Prueba con otro navegador o activa la aceleración por hardware.</p>
        </Pantalla>
      ) : null}

      {estado ? (
        <>
          <VinetaDano golpe={golpes[0]} />
          <BannerTurno estado={estado} />
          <div className="pointer-events-none absolute left-2 top-2 origin-top-left scale-[0.8] sm:left-4 sm:top-4 sm:scale-100 [@media(max-height:500px)]:scale-[0.72]">
            <PanelJugador estado={estado} j={1} golpe={golpes[1]} nombre={online ? "Rival" : "Rival (IA)"} />
          </div>
          <div className="pointer-events-none absolute bottom-2 left-2 origin-bottom-left scale-[0.8] sm:bottom-4 sm:left-4 sm:scale-100 [@media(max-height:500px)]:scale-[0.72]">
            <PanelJugador estado={estado} j={0} golpe={golpes[0]} nombre="Tú" />
          </div>

          <div className="pointer-events-auto absolute right-3 top-3 grid grid-cols-2 gap-1.5 sm:right-4 sm:top-4 sm:flex sm:gap-2">
            <BotonIcono etiqueta="Volver al menú" onClick={alSalir}>
              {ICONOS.menu}
            </BotonIcono>
            <BotonIcono
              etiqueta={mudo ? "Activar sonido" : "Silenciar"}
              activo={!mudo}
              onClick={() => {
                fijarSilencio(!mudo);
                setMudo(!mudo);
              }}
            >
              {mudo ? ICONOS.mudo : ICONOS.sonido}
            </BotonIcono>
            <BotonIcono etiqueta="Registro de jugadas" activo={registro} onClick={() => setRegistro((v) => !v)}>
              {ICONOS.registro}
            </BotonIcono>
            <BotonIcono etiqueta="Cómo se juega" onClick={() => setAyuda(true)}>
              {ICONOS.reglas}
            </BotonIcono>
            {estado.fase === "juego" ? (
              <BotonIcono etiqueta="Rendirse" peligro onClick={() => aplicar({ tipo: "rendirse", jugador: 0 })}>
                {ICONOS.rendirse}
              </BotonIcono>
            ) : null}
          </div>

          {estado.fase === "juego" ? (
            <div className="pointer-events-auto absolute bottom-2 right-2 sm:bottom-auto sm:right-6 sm:top-1/2 sm:-translate-y-1/2">
              <BotonTurno
                miTurno={miTurno}
                rivalJuega={estado.activo === 1}
                sinJugadas={sinJugadas}
                alPulsar={() => aplicar({ tipo: "terminar_turno", jugador: 0 })}
              />
            </div>
          ) : null}

          {vods.length ? (
            <div className="pointer-events-auto absolute bottom-24 left-3 flex flex-col gap-1.5 sm:bottom-28 sm:left-4">
              {vods.map((c) => {
                const d = defDe(estado, c.def);
                const coste = costeEfectivo(estado, 0, d);
                const puede = !motivoParaNoJugar(estado, 0, c.uid);
                return (
                  <button
                    key={c.uid}
                    type="button"
                    disabled={!puede}
                    onClick={() => aplicar({ tipo: "jugar", jugador: 0, uid: c.uid })}
                    title={PALABRAS_CLAVE.vod.efecto}
                    className="rounded-xl bg-[#24163f]/90 px-3 py-2 text-left text-xs shadow-[inset_0_0_0_1px_rgba(255,210,122,0.5)] backdrop-blur hover:bg-[#3a2a5e] disabled:opacity-45"
                  >
                    <span className="font-bold text-[#ffd27a]">VOD</span> · {d.nombre} ({coste})
                  </button>
                );
              })}
            </div>
          ) : null}

          {registro ? (
            <ol className="pointer-events-auto absolute right-3 top-40 max-h-[40vh] w-72 max-w-[calc(100vw-1.5rem)] sm:top-16 overflow-y-auto rounded-xl border border-white/10 bg-[#120b24]/90 p-3 text-xs text-slate-300 backdrop-blur sm:right-4">
              {estado.registro.slice(-14).map((linea, i) => (
                <li key={`${i}-${linea}`} className="border-b border-white/5 py-1 last:border-0">
                  {textoPara(linea)}
                </li>
              ))}
            </ol>
          ) : null}

          {vista ? (
            <div className="pointer-events-none absolute left-3 top-1/2 hidden -translate-y-1/2 sm:block">
              <VistaCarta def={vista.def} estado={estado} uid={vista.uid} />
            </div>
          ) : null}

          {miTurno && yo && yo.turnosJugados <= 2 && !vista ? (
            <p className="pointer-events-none absolute bottom-[34%] left-1/2 hidden -translate-x-1/2 rounded-full sm:block [@media(max-height:500px)]:hidden bg-[#120b24]/75 px-4 py-2 text-center text-xs text-slate-300">
              Arrastra una carta brillante a la mesa. Arrastra un VTuber listo hacia el rival para atacar.
            </p>
          ) : null}

          {bloqueo && atacante ? (
            <div className="pointer-events-auto absolute left-1/2 top-1/2 flex -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-2 rounded-2xl border border-[#ffd27a]/40 bg-[#120b24]/90 px-5 py-3 text-center backdrop-blur">
              <p className="text-sm">
                <strong className="text-[#ff5c8a]">{defDe(estado, atacante.v.def).nombre}</strong> te ataca. Toca un VTuber marcado para bloquear.
              </p>
              {conClipped ? <p className="text-xs text-[#c9bdf5]">Antes puedes responder: arrastra una carta con Clipped (las que brillan).</p> : null}
              {obligado ? (
                <p className="text-xs font-semibold text-[#ffd27a]">Callout: tienes que bloquear.</p>
              ) : (
                <button type="button" onClick={() => aplicar({ tipo: "bloquear", jugador: 0, uid: null })} className="min-h-11 rounded-full bg-[#ffd27a] px-5 text-sm font-bold text-[#120b24] hover:bg-[#ffe2a6]">
                  No bloquear
                </button>
              )}
            </div>
          ) : null}

          {estado.fase === "mulligan" && yo && !yo.manoAceptada ? (
            <div className="pointer-events-auto absolute bottom-[34%] left-1/2 flex -translate-x-1/2 flex-col items-center gap-3 rounded-2xl border border-[#c9bdf5]/20 bg-[#120b24]/90 px-6 py-4 text-center backdrop-blur">
              <p className="text-sm text-slate-200">
                {estado.primero === 0 ? "Empiezas tú (no robas en tu primer turno)." : "Empieza el rival."} ¿Te quedas con esta mano?
              </p>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={yo.mano.length <= 1 || yo.mulligans >= estado.reglas.mulligansMaximos}
                  onClick={() => aplicar({ tipo: "mulligan", jugador: 0 })}
                  className="min-h-11 rounded-full border border-[#c9bdf5]/30 px-4 text-sm font-semibold hover:bg-white/10 disabled:opacity-40"
                >
                  Cambiar mano ({Math.max(0, yo.mano.length - 1)} cartas)
                </button>
                <button type="button" onClick={() => aplicar({ tipo: "aceptar_mano", jugador: 0 })} className="min-h-11 rounded-full bg-[#4ff0c8] px-5 text-sm font-bold text-[#120b24] hover:bg-[#8ff6dc]">
                  Aceptar mano
                </button>
              </div>
            </div>
          ) : null}

          {estado.fase === "fin" ? (
            <div className="pointer-events-auto absolute inset-0 flex items-center justify-center bg-black/60 backdrop-blur-sm">
              <div className="tcg-anim flex flex-col items-center gap-4 rounded-3xl border border-[#c9bdf5]/20 bg-[#120b24]/92 px-10 py-8 text-center [animation:entrar_.5s_cubic-bezier(.2,.8,.2,1)]">
                <h2 className={`font-[family-name:var(--font-knewave)] text-5xl ${estado.ganador === 0 ? "text-[#4ff0c8]" : estado.ganador === 1 ? "text-[#ff5c8a]" : "text-slate-200"}`}>
                  {estado.ganador === 0 ? "¡Ganaste el directo!" : estado.ganador === 1 ? "Fin del directo" : "Empate"}
                </h2>
                <p className="text-slate-300">{estado.motivoFin ? textoPara(estado.motivoFin) : null}</p>
                <div className="flex flex-wrap justify-center gap-2">
                  {online ? null : (
                    <button type="button" onClick={nueva} className="min-h-11 rounded-full bg-[#4ff0c8] px-5 font-bold text-[#120b24] hover:bg-[#8ff6dc]">
                      Revancha
                    </button>
                  )}
                  <button type="button" onClick={alSalir} className="min-h-11 rounded-full border border-[#c9bdf5]/30 px-5 font-semibold hover:bg-white/10">
                    Volver al menú
                  </button>
                </div>
              </div>
            </div>
          ) : null}

          {online && !rivalConectado && estado.fase !== "fin" ? (
            <div className="pointer-events-auto absolute left-1/2 top-16 flex -translate-x-1/2 items-center gap-3 rounded-full border border-[#ffd27a]/40 bg-[#120b24]/92 px-4 py-2 text-sm">
              <span>Tu rival se desconectó.</span>
              <button type="button" onClick={() => aplicar({ tipo: "reclamar", jugador: 0 })} className="rounded-full bg-[#ffd27a] px-3 py-1 font-bold text-[#120b24]">
                Reclamar victoria
              </button>
            </div>
          ) : null}

          {aviso ? (
            <div role="status" className="pointer-events-none absolute left-1/2 top-4 -translate-x-1/2 rounded-full bg-[#ff5c8a]/95 px-4 py-2 text-sm font-semibold text-white shadow-lg">
              {aviso}
            </div>
          ) : null}

          {ayuda ? <Ayuda estado={estado} cerrar={() => setAyuda(false)} /> : null}
        </>
      ) : null}

      {online && !estado ? (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 bg-black/70 p-6 text-center backdrop-blur-sm">
          <p className="text-sm text-[#c9bdf5]">Sala online</p>
          <p className="font-[family-name:var(--font-saira)] text-6xl font-extrabold tracking-[0.18em] text-[#4ff0c8] [text-shadow:0_0_30px_rgba(79,240,200,.45)]">{online.codigo}</p>
          <p className="max-w-sm text-slate-300">Pásale este código a tu rival (o el enlace). La partida empieza cuando entre.</p>
          <div className="flex flex-wrap justify-center gap-2">
            <button
              type="button"
              onClick={() => {
                const enlace = `${window.location.origin}/game?sala=${online.codigo}`;
                void navigator.clipboard?.writeText(enlace).then(() => setAviso("Enlace copiado"));
              }}
              className="min-h-11 rounded-full bg-[#4ff0c8] px-5 font-bold text-[#120b24] hover:bg-[#8ff6dc]"
            >
              Copiar enlace
            </button>
            <button type="button" onClick={alSalir} className="min-h-11 rounded-full border border-[#c9bdf5]/30 px-5 font-semibold hover:bg-white/10">
              Cancelar
            </button>
          </div>
          <p className="animate-pulse text-sm text-slate-400">Esperando rival…</p>
          {aviso ? <p className="text-sm text-[#ffd27a]">{aviso}</p> : null}
        </div>
      ) : null}
    </div>
  );
}

function Pantalla({ children }: { children: React.ReactNode }) {
  return (
    <div className="fixed inset-0 z-10 flex flex-col items-center justify-center gap-3 bg-[#120b24] p-6 text-center text-slate-100">
      {children}
      <Link href="/" className="mt-2 rounded-full border border-white/20 px-4 py-2 text-sm hover:bg-white/10">
        Volver al VTuberDex
      </Link>
    </div>
  );
}

function Ayuda({ estado, cerrar }: { estado: Estado; cerrar: () => void }) {
  const r = estado.reglas;
  return (
    <div className="pointer-events-auto absolute inset-0 flex items-center justify-center bg-black/60 p-4" role="dialog" aria-modal="true" aria-labelledby="titulo-reglas">
      <div className="max-h-[85vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-[#c9bdf5]/20 bg-[#120b24] p-6 text-sm leading-relaxed text-slate-300">
        <h2 id="titulo-reglas" className="mb-3 text-xl font-black text-slate-100">
          Cómo se juega
        </h2>
        <ul className="list-disc space-y-1.5 pl-5">
          <li>Gana quien deja al rival en 0 PV (empiezan con {r.pvInicial}) o le hace robar con el mazo vacío.</li>
          <li>
            <strong className="text-[#4ff0c8]">Viewers</strong>: empiezan en {r.viewersIniciales} y suben +1 cada turno tuyo, sin límite. Pagas el Coste de cada carta con ellos.
          </li>
          <li>Stats del VTuber (arriba a la izquierda): Salud, Ataque y Defensa. La Defensa es un escudo: el daño la vacía antes de tocar la Salud.</li>
          <li>Un VTuber recién jugado no ataca ese turno (salvo con Debut). Arrástralo hacia el rival para atacar: el rival decide si bloquea.</li>
          <li>Sin bloqueo, el Ataque va a los PV del rival. Con bloqueo, los dos se golpean a la vez.</li>
          <li>Armas se unen a un VTuber propio; Escenarios dan efectos continuos (uno por jugador); Hechizos se resuelven y van al Hiatus.</li>
          <li>Habilidades «Facción N+» solo funcionan con N VTubers de esa facción en tu mesa. Las «1 vez por turno» se activan tocando al VTuber (brillo lila).</li>
          <li>Mesa: hasta {r.mesaMaxima} VTubers. Mano: al final del turno se descarta hasta {r.manoMaxima}.</li>
        </ul>
        <h3 className="mb-2 mt-5 font-bold text-slate-100">Palabras clave</h3>
        <dl className="grid gap-2">
          {Object.values(PALABRAS_CLAVE).map((p) => (
            <div key={p.nombre}>
              <dt className="inline font-bold text-slate-100">{p.nombre}{p.numero ? " N" : ""}: </dt>
              <dd className="inline">{p.efecto}</dd>
            </div>
          ))}
        </dl>
        <button type="button" onClick={cerrar} className="mt-5 min-h-11 rounded-full bg-[#4ff0c8] px-5 font-bold text-[#120b24] hover:bg-[#8ff6dc]">
          Entendido
        </button>
      </div>
    </div>
  );
}
