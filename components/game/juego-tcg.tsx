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
import dynamic from "next/dynamic";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { armarMazo, armasLegendarias, CARTAS_DE_APOYO, cartaDeFicha, type FichaTcg } from "@/lib/tcg/cartas";
import { decidirConNivel, type NivelIa } from "@/lib/tcg/niveles-ia";
import { REGLAS_RAPIDAS } from "@/lib/tcg/reglas";
import { accionesLegales, aplicarAccion, buscarEnMesa, cartasConVod, costeEfectivo, crearPartida, defDe, eleccionActual, habilidadesDe, motivoParaNoJugar } from "@/lib/tcg/motor";
import { explicacionesEnMesa, PALABRAS_CLAVE } from "@/lib/tcg/palabras-clave";
import { NOMBRE_TIPO, type Accion, type DefCarta, type Estado, type Evento, type JugadorId } from "@/lib/tcg/tipos";
import { anotarEspera } from "@/lib/anotar-espera";
import type { Logro } from "@/lib/tcg/misiones";
import type { Premio } from "@/lib/tcg/salas";
import { defParaDibujar, textoPara } from "@/lib/tcg/vista";

import { importarMesa } from "./adelantar-mesa";
import { EntradaJefe } from "./jefe-tcg";
import { ALTO, ANCHO, dibujarCarta } from "./dibujar-carta";
import { siguientePaso, ultimaJugadaRival } from "@/lib/tcg/guia";
import { arrastreDe, asegurarManoJugable, avanzarTutorial, CLAVE_TUTORIAL, partidaDeTutorial, pasoTutorial } from "@/lib/tcg/tutorial";

import { AlertaAtaque, Aviso, BannerTurno, BotonIcono, BotonTurno, ESTILOS_HUD, GuiaJugada, ICONOS, IndicadorTurno, PanelJugador, PanelMusica, RelojTurno, TarjetaTutorial, VinetaAlarma, VinetaDano } from "./hud-tcg";
import { FinalTcg } from "./final-tcg";
import { protagonistas } from "./cartel";
import { ManoGuia } from "./mano-guia";
import { useMusica } from "./musica";
import { SelectorEleccion } from "./selector-eleccion";
import { imagenesDeCarta } from "./imagenes";
import type { MesaPropia } from "./cuenta-tcg";
import type { MesaTres, Vestido } from "./mesa-3d";
import { conectarSonido, detenerCierre, fijarSilencio, silenciado, sonarEventos, sonarInteraccion } from "./sonidos";

/** La mesa sin WebGL: solo se baja donde la 3D no pudo abrirse. */
const MesaPlana = dynamic(() => import("./mesa-plana").then((m) => m.MesaPlana), { ssr: false });

/** localStorage: "no" si el jugador ocultó los tips (guía de jugada y tutorial). */
const CLAVE_TIPS = "tcg-tips";

/** Mazo propio ya resuelto (del constructor). */
/** `insignia`: código de la carta insignia del mazo de Facción (requisito «Insignia»). `mejoradas`: códigos de las que mejoraste. */
export type MazoPropio = { defs: DefCarta[]; codigos: string[]; insignia?: string; mejoradas?: string[] };
/**
 * Partida online: la sala y el token de quien juega. `azar` = Duelo Aleatorio (sin código que compartir); `ia` = la
 * eligió contra la IA, que con cuenta también se juega en el servidor para que pueda dar premios (`jefe`: la carta del de esta semana; `draft`: un duelo de la serie). `copa`: uno de la Copa.
 */
export type Online = { codigo: string; token: string; azar?: boolean; ia?: { nivel: NivelIa; rapida: boolean; jefe?: DefCarta; draft?: true }; copa?: true };

/** Respuesta de la sala (ver `lib/tcg/salas.ts`). */
type VistaSala = {
  version: number;
  /** Sin él, no cambió nada desde la versión que ya se tiene. */
  estado?: Estado | null;
  reloj: { mio: boolean; restanteMs: number } | null;
  eventos: Evento[];
  rivalConectado: boolean;
  rivalUnido: boolean;
  rivalIa: boolean;
  rival?: string;
  reversoRival?: string;
  premio?: Premio;
  logros?: Logro[] | null;
  error?: string;
  detail?: string;
};

/** La sala ya no existe o no es de quien pregunta: seguir preguntando no la va a traer de vuelta. */
export class SalaPerdida extends Error {}

const urlDeSala = (online: Online) => `/api/game/salas/${encodeURIComponent(online.codigo)}`;

/** El menú de compartir del teléfono; donde no hay, al portapapeles. */
async function compartirReto(codigo: string, avisar: (texto: string) => void) {
  const url = `${window.location.origin}/game/reto/${codigo}`;
  if (navigator.share && window.matchMedia("(pointer: coarse)").matches) {
    // Cerrarlo sin elegir a nadie también lanza un error: no hay nada que decir.
    await navigator.share({ title: "Te reto a un duelo", text: "Te reto a un duelo en el juego de cartas del VTuberDex.", url }).catch(() => undefined);
    return;
  }
  await navigator.clipboard?.writeText(url).then(
    () => avisar("Enlace copiado"),
    () => avisar(url),
  );
}

/** Avisa al servidor de que te vas. `keepalive`: la petición sobrevive aunque se cierre la página. */
function dejarSala(online: Online) {
  void fetch(urlDeSala(online), { method: "DELETE", headers: { "x-sala-token": online.token }, keepalive: true }).catch(() => {
    // Sin red: el reloj del servidor cierra la partida igual.
  });
}

export async function pedirSala(online: Online, desde: number, accion?: unknown): Promise<VistaSala> {
  const url = `${urlDeSala(online)}${accion ? "/accion" : `?desde=${desde}`}`;
  const r = await fetch(url, {
    method: accion ? "POST" : "GET",
    headers: { "x-sala-token": online.token, ...(accion ? { "content-type": "application/json" } : {}) },
    body: accion ? JSON.stringify({ accion, desde }) : undefined,
    cache: "no-store",
    // Sin tope, una petición colgada (el servidor reiniciándose) paraba el sondeo sin decir nada.
    signal: AbortSignal.timeout(ESPERA_SALA_MS),
  });
  const datos = (await r.json().catch(() => ({}))) as VistaSala;
  if (r.status === 404 || r.status === 403) {
    throw new SalaPerdida(datos.detail ?? "La sala ya cerró.");
  }
  if (!r.ok) {
    throw new Error(datos.detail ?? "Se perdió la conexión con la sala.");
  }
  return datos;
}

const SONDEO_MS = 1000;
/** Lo que el servidor busca a una persona antes de sentar a la IA (`ESPERA_RIVAL_MS` en `lib/tcg/salas.ts`). */
const ESPERA_RIVAL_S = 20;
/** Con la red caída se pregunta cada vez menos, hasta este tope. */
const SONDEO_MAXIMO_MS = 8000;
const ESPERA_SALA_MS = 10_000;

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
  rapida = false,
): Estado {
  const azar = generador(semilla);
  const cartas = fichas.map(cartaDeFicha);
  // Mezcla y reparte las fichas de la página entre los dos mazos (o todas para la IA si traes el tuyo).
  const orden = [...cartas].sort(() => azar() - 0.5);
  const mitad = Math.ceil(orden.length / 2);
  const mias = orden.slice(0, mitad);
  const suyas = mazoPropio ? orden.slice(0, 12) : orden.slice(mitad).length ? orden.slice(mitad) : mias;
  const defs = new Map<string, DefCarta>();
  for (const d of [...cartas, ...armasLegendarias(cartas), ...apoyos, ...(mazoPropio?.defs ?? [])]) {
    defs.set(d.codigo, d);
  }
  return crearPartida({
    defs: [...defs.values()],
    mazos: [mazoPropio ? [...mazoPropio.codigos] : armarMazo(mias, apoyos, azar, 40, true), armarMazo(suyas, apoyos, azar, 40, true)],
    insignias: [mazoPropio?.insignia, undefined],
    mejoradas: [mazoPropio?.mejoradas, undefined],
    semilla,
    ...(rapida ? { reglas: REGLAS_RAPIDAS } : {}),
  }).estado;
}

/** Pinta la carta (con sus stats vivos si está en mesa) en un lienzo y repinta cuando llegan imágenes. */
function useLienzoCarta(def: DefCarta, estado: Estado, uid: string) {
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
    const imgs = imagenesDeCarta(def, () => setCargadas((n) => n + 1));
    dibujarCarta(c.getContext("2d") as CanvasRenderingContext2D, def, imgs, vivo, c.width / ANCHO);
  });
  return ref;
}

function VistaCarta({ def, estado, uid }: { def: DefCarta; estado: Estado; uid: string }) {
  const ref = useLienzoCarta(def, estado, uid);
  const claves = explicacionesEnMesa(def, buscarEnMesa(estado, uid)?.v);
  return (
    <div className="relative flex flex-col items-center gap-2">
      <canvas
        ref={ref}
        width={ANCHO * 2}
        height={ALTO * 2}
        className="h-auto w-[min(400px,41vw,45dvh)] rounded-[6%] shadow-[0_24px_60px_#080417cc,0_0_28px_#ffdd993d]"
        aria-label={`${def.nombre}: ${def.texto}`}
        role="img"
      />
      {claves.length ? (
        <dl className="absolute left-[calc(100%+12px)] top-0 flex w-[min(230px,22vw)] flex-col gap-2 rounded-xl border border-[#ffdba580] bg-[#120b24]/95 p-3 text-sm leading-snug text-[#e8defc] shadow-lg">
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

const TIPO_LEGIBLE: Record<DefCarta["tipo"], string> = NOMBRE_TIPO;

/**
 * Carta AMPLIADA para leerla en el teléfono (mad: «en celular es imposible leer qué hace cada
 * carta»). Se abre manteniendo pulsada una carta (o tocándola si no tiene otra acción): entra
 * girando desde su sitio, con su texto en letra grande y el glosario de sus palabras clave.
 */
function InspectorCarta({ def, estado, uid, cerrar }: { def: DefCarta; estado: Estado; uid: string; cerrar: () => void }) {
  const ref = useLienzoCarta(def, estado, uid);
  const claves = explicacionesEnMesa(def, buscarEnMesa(estado, uid)?.v);
  const boton = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    boton.current?.focus();
    const tecla = (ev: KeyboardEvent) => ev.key === "Escape" && cerrar();
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  }, [cerrar]);
  const lineas = def.texto.split("\n").filter(Boolean);
  return (
    <div
      className="tcg-anim pointer-events-auto absolute inset-0 z-20 flex items-center justify-center bg-[#120b24]/75 p-4 backdrop-blur-md [animation:velo_.25s_ease-out]"
      role="dialog"
      aria-modal="true"
      aria-label={def.nombre}
      onClick={cerrar}
    >
      <div
        className="flex max-h-full w-full max-w-3xl flex-col items-center gap-4 overflow-y-auto sm:flex-row sm:items-center sm:justify-center sm:gap-6 [@media(max-height:500px)]:flex-row [@media(max-height:500px)]:gap-4"
        onClick={(ev) => ev.stopPropagation()}
      >
        <div className="shrink-0 [perspective:1200px]">
          <canvas
            ref={ref}
            width={ANCHO * 2}
            height={ALTO * 2}
            className="tcg-anim h-auto w-[min(300px,64vw,calc(52dvh*0.714))] drop-shadow-[0_30px_60px_rgba(0,0,0,0.75)] [animation:girar_.55s_cubic-bezier(.2,1.2,.3,1)] [@media(max-height:500px)]:w-[calc(82dvh*0.714)]"
            aria-hidden="true"
          />
        </div>
        <div className="tcg-anim flex w-full max-w-sm flex-col gap-3 text-left [animation:caer_.45s_cubic-bezier(.2,1.3,.4,1)_.12s_both]">
          <div>
            <p className="text-xs font-semibold text-[#c9bdf5]">
              {TIPO_LEGIBLE[def.tipo]} · Coste {costeEfectivo(estado, 0, def)}
              {def.tipo === "vtuber" ? ` · Salud ${def.salud} · Ataque ${def.ataque} · Defensa ${def.defensa}` : ""}
            </p>
            <h2 className="font-[family-name:var(--font-knewave)] text-3xl leading-tight text-[#f3efff]">{def.nombre}</h2>
          </div>
          {lineas.length ? (
            <ul className="flex flex-col gap-1.5 text-base leading-snug text-[#f3efff]">
              {lineas.map((l) => (
                <li key={l}>{l}</li>
              ))}
            </ul>
          ) : null}
          {claves.length ? (
            <dl className="flex flex-col gap-2 rounded-xl bg-white/[0.05] p-3 text-sm leading-snug text-[#c9bdf5] shadow-[inset_0_0_0_1px_rgba(201,189,245,0.18)]">
              {claves.map((c) => (
                <div key={c.titulo}>
                  <dt className="font-bold text-[#ffd27a]">{c.titulo}</dt>
                  <dd>{c.efecto}</dd>
                </div>
              ))}
            </dl>
          ) : null}
          <button
            ref={boton}
            type="button"
            onClick={cerrar}
            className="min-h-11 self-start rounded-full bg-[#4ff0c8] px-6 font-bold text-[#120b24] transition hover:bg-[#8ff6dc] active:scale-95"
          >
            Cerrar
          </button>
        </div>
      </div>
    </div>
  );
}

/** Una carta que el jugador puede ver (todo menos la mano del rival), con su definición. */
function cartaVisible(estado: Estado | null, uid: string | null) {
  if (!estado || !uid) {
    return null;
  }
  // Lo que estás eligiendo (cartas de un mazo, o la mano rival que te deja mirar un efecto) también
  // se puede ampliar. El resto de la mano rival, no.
  const eligiendo = estado.elecciones?.[0]?.jugador === 0 ? (estado.elecciones[0].cartas ?? []) : [];
  if (!eligiendo.some((c) => c.uid === uid) && estado.jugadores[1].mano.some((c) => c.uid === uid)) {
    return null;
  }
  const todas = [
    ...eligiendo,
    ...estado.jugadores.flatMap((p) => [...p.mano, ...p.hiatus, ...(p.escenario ? [p.escenario] : [])]),
    ...estado.jugadores.flatMap((p) =>
      p.mesa.flatMap((v) => [{ uid: v.uid, def: v.def }, ...(v.arma && v.armaDef ? [{ uid: v.arma, def: v.armaDef }] : [])]),
    ),
  ];
  const c = todas.find((x) => x.uid === uid);
  return c ? { def: defParaDibujar(estado, c.def, c.uid), uid: c.uid } : null;
}

type PropsPartida = {
  fichas: FichaTcg[];
  /** Cartas de apoyo con lo asignado en el mantenedor (`cartasDeApoyo`); sin ellas, las de diseño. */
  apoyos?: DefCarta[];
  mazoPropio: MazoPropio | null;
  online: Online | null;
  alSalir: () => void;
  /** Contra la IA: cómo juega, y la oferta de subir de nivel tras ganarle. */
  nivel?: NivelIa;
  subir?: { texto: string; hacer: () => void };
  rapida?: boolean;
  /** En el servidor contra la IA: empezar otra igual. */
  otra?: () => void;
  /** La primera partida: mazos preparados, corta y explicada paso a paso. Al terminarla se avisa; devuelve qué ganó. */
  aprender?: () => Promise<Logro[]>;
  /** Nombre de quien juega, para la imagen de la victoria; un invitado no tiene. */
  jugador?: string;
  /** Los cosméticos que lleva puestos quien juega. */
  mesaPropia?: MesaPropia | null;
};

export function Partida({ fichas, apoyos, mazoPropio, online, alSalir, nivel = "normal", subir, rapida = false, otra, aprender, jugador, mesaPropia }: PropsPartida) {
  const [estado, setEstado] = useState<Estado | null>(null);
  const [aviso, setAvisoCrudo] = useState<string | null>(null);
  const [avisoClave, setAvisoClave] = useState(0);
  // Cada aviso lleva su clave: el mismo error dos veces vuelve a sacudirse (si no, React no lo repinta).
  const setAviso = useCallback((t: string | null) => {
    setAvisoCrudo(t);
    if (t) {
      setAvisoClave((k) => k + 1);
    }
  }, []);
  const [encima, setEncima] = useState<{ uid: string; x: number; y: number } | null>(null);
  const [inspeccion, setInspeccion] = useState<string | null>(null);
  const [opciones, setOpciones] = useState(false);
  // Tutorial de la primera partida (solo contra la IA): pasos hechos, o null si no hay tutorial.
  const [tutorial, setTutorial] = useState<ReadonlySet<string> | null>(null);
  const tutorialMostrado = useRef<string | null>(null);
  useEffect(() => {
    if (!online && (aprender || !localStorage.getItem(CLAVE_TUTORIAL))) {
      setTutorial(new Set());
    }
  }, [online, aprender]);
  useEffect(() => {
    if (estado) {
      setTutorial((h) => (h ? avanzarTutorial(estado, h, tutorialMostrado.current) : h));
    }
  }, [estado]);
  // En el tutorial, la mano inicial (y la que sale al cambiarla) trae un VTuber de 1 Viewer.
  useEffect(() => {
    if (tutorial && estado && !online) {
      const arreglado = asegurarManoJugable(estado);
      if (arreglado !== estado) {
        estadoRef.current = arreglado;
        setEstado(arreglado);
      }
    }
  }, [tutorial, estado, online]);
  const cerrarTutorial = useCallback(() => {
    localStorage.setItem(CLAVE_TUTORIAL, "1");
    setTutorial(null);
  }, []);
  const [golpes, setGolpes] = useState<[{ n: number; clave: number } | null, { n: number; clave: number } | null]>([null, null]);
  const [ayuda, setAyuda] = useState(false);
  const [registro, setRegistro] = useState(false);
  /** `plana`: sin WebGL se juega en 2D. `error`: no se pudo bajar la mesa. */
  const [respaldo, setRespaldo] = useState<"plana" | "error" | null>(null);
  const contenedor = useRef<HTMLDivElement>(null);
  const mesa = useRef<MesaTres | null>(null);
  const [reversoRival, setReversoRival] = useState<string | null>(null);
  const vestido = useMemo<Vestido>(() => ({ tablero: mesaPropia?.tablero ?? null, reversos: [mesaPropia?.reverso ?? null, reversoRival] }), [mesaPropia, reversoRival]);
  const vestidoRef = useRef(vestido);
  useEffect(() => {
    vestidoRef.current = vestido;
    mesa.current?.vestir(vestido);
  }, [vestido]);
  const estadoRef = useRef<Estado | null>(null);
  const eventosPendientes = useRef<Evento[]>([]);
  const version = useRef(0);
  const [rivalConectado, setRivalConectado] = useState(true);
  const [rivalIa, setRivalIa] = useState(false);
  const [nombreRival, setNombreRival] = useState<string | null>(null);
  const [premio, setPremio] = useState<Premio>();
  const [logros, setLogros] = useState<Logro[]>([]);
  const [reloj, setReloj] = useState<{ mio: boolean; vence: number } | null>(null);
  const [salaPerdida, setSalaPerdida] = useState(false);
  const [saliendo, setSaliendo] = useState(false);
  const [mudo, setMudo] = useState(false);
  // Tips (guía de jugada y tutorial): mad pidió poder desactivarlos. Se recuerda en este navegador.
  const [tips, setTips] = useState(true);
  useEffect(() => {
    setTips(localStorage.getItem(CLAVE_TIPS) !== "no");
  }, []);
  const alternarTips = useCallback(() => {
    setTips((v) => {
      localStorage.setItem(CLAVE_TIPS, v ? "no" : "si");
      return !v;
    });
  }, []);

  const suficientes = online ? true : fichas.length >= 4;

  useEffect(() => {
    setMudo(silenciado());
    return conectarSonido();
  }, []);
  // Música de fondo en bucle (arranca con el primer toque; el altavoz la silencia con todo lo demás).
  const musica = useMusica(mudo || estado?.fase === "fin");
  const [panelMusica, setPanelMusica] = useState(false);

  const nueva = useCallback(() => {
    if (online) {
      return;
    }
    detenerCierre();
    const semilla = Math.floor(Math.random() * 2 ** 31);
    const e = aprender ? partidaDeTutorial(fichas.map(cartaDeFicha), semilla) : partidaNueva(fichas, semilla, mazoPropio, apoyos, rapida);
    eventosPendientes.current = [];
    setGolpes([null, null]);
    setLogros([]);
    setEstado(e);
  }, [fichas, mazoPropio, online, apoyos, rapida, aprender]);

  useEffect(() => {
    if (suficientes && !online) {
      nueva();
    }
  }, [nueva, suficientes, online]);

  // Terminar la primera partida cuenta, se gane o se pierda: quien aprende no tiene por qué ganarla.
  const aprendio = Boolean(aprender) && estado?.fase === "fin";
  useEffect(() => {
    if (!aprendio || !aprender) {
      return;
    }
    cerrarTutorial();
    let vivo = true;
    void aprender().then((l) => vivo && setLogros(l));
    return () => {
      vivo = false;
    };
  }, [aprendio, aprender, cerrarTutorial]);

  const premioPendiente = useRef(false);
  /** Aplica lo que respondió la sala si es más nuevo que lo que ya se ve. */
  const recibir = useCallback((v: VistaSala) => {
    setRivalConectado(v.rivalConectado);
    setRivalIa(v.rivalIa);
    setNombreRival(v.rival ?? null);
    setReversoRival(v.reversoRival ?? null);
    // Una respuesta vieja que llega tarde (de antes del final) no borra el premio.
    if (v.version >= version.current) {
      setPremio(v.premio);
      setLogros(v.logros ?? []);
      premioPendiente.current = v.premio === "pendiente" || v.logros === null;
    }
    const vence = v.reloj ? Date.now() + v.reloj.restanteMs : 0;
    // El viaje por la red mueve la hora unos milisegundos en cada respuesta: solo se cambia si es otro reloj.
    setReloj((r) => (!v.reloj ? null : r && r.mio === v.reloj.mio && Math.abs(r.vence - vence) < 700 ? r : { mio: v.reloj.mio, vence }));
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
    // Cada definición de carta viaja una sola vez: las nuevas se suman a las que ya se tenían.
    const nuevo = { ...v.estado, defs: { ...estadoRef.current?.defs, ...v.estado.defs } };
    estadoRef.current = nuevo;
    setEstado(nuevo);
  }, []);

  // Online: se pregunta a la sala cada segundo (la jugada propia responde al instante) hasta que la partida
  // termina (y el sobre ganado queda guardado) o la sala se pierde.
  useEffect(() => {
    if (!online) {
      return;
    }
    let vivo = true;
    let t: ReturnType<typeof setTimeout>;
    let fallos = 0;
    const sondear = async () => {
      try {
        const v = await pedirSala(online, version.current);
        fallos = 0;
        if (vivo) {
          recibir(v);
        }
      } catch (error) {
        if (!vivo) {
          return;
        }
        if (error instanceof SalaPerdida) {
          setSalaPerdida(true);
          return;
        }
        fallos += 1;
        // Un fallo suelto se arregla solo en el siguiente intento; a partir del segundo, se dice.
        if (fallos > 1) {
          setAviso("Sin conexión con la sala. Reintentando…");
        }
      }
      if (vivo && (estadoRef.current?.fase !== "fin" || premioPendiente.current)) {
        t = setTimeout(sondear, Math.min(SONDEO_MS * 2 ** fallos, SONDEO_MAXIMO_MS));
      }
    };
    void sondear();
    return () => {
      vivo = false;
      clearTimeout(t);
    };
  }, [online, recibir, setAviso]);

  useEffect(() => {
    estadoRef.current = estado;
  }, [estado]);

  const aplicar = useCallback((accion: Accion | { tipo: "reclamar"; jugador: JugadorId }) => {
    const actual = estadoRef.current;
    if (!actual) {
      return;
    }
    if (accion.jugador === 0 && ["aceptar_mano", "pasar", "terminar_turno"].includes(accion.tipo)) {
      sonarInteraccion("confirmar");
    }
    if (online) {
      if (accion.jugador !== 0) {
        return;
      }
      pedirSala(online, version.current, accion)
        .then((v) => {
          if (v.error) {
            sonarInteraccion("error");
            setAviso(v.error);
          }
          recibir(v);
        })
        .catch((error: Error) => {
          if (error instanceof SalaPerdida) {
            setSalaPerdida(true);
          } else {
            setAviso(error.name === "TimeoutError" ? "La sala no respondió. Inténtalo otra vez." : error.message);
          }
        });
      return;
    }
    if (accion.tipo === "reclamar") {
      return;
    }
    const r = aplicarAccion(actual, accion);
    if (r.error) {
      if (accion.jugador === 0) {
        sonarInteraccion("error");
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
  }, [online, recibir, setAviso]);

  // Monta la mesa 3D una vez (three.js en un chunk aparte).
  useEffect(() => {
    if (!suficientes || !contenedor.current) {
      return;
    }
    let cancelado = false;
    const inicio = performance.now();
    importarMesa()
      .then(({ MesaTres }) => {
        if (cancelado || !contenedor.current) {
          return;
        }
        try {
          mesa.current = new MesaTres(contenedor.current, {
            jugar: (uid, objetivo) => aplicar({ tipo: "jugar", jugador: 0, uid, objetivo }),
            atacar: (uid, objetivo) => aplicar(objetivo ? { tipo: "atacar", jugador: 0, uid, objetivo } : { tipo: "atacar", jugador: 0, uid }),
            habilidad: (uid) => {
              const e = estadoRef.current;
              const v = e?.jugadores[0].mesa.find((x) => x.uid === uid);
              if (!e || !v) {
                return;
              }
              // La primera «1 vez por turno» sin usar (la del VTuber o, detrás, la de su Arma).
              const lista = habilidadesDe(e, v);
              const libre = lista.findIndex((h, i) => h.activador === "una_vez_por_turno" && !v.habilidadesUsadas.includes(i));
              const indice = libre >= 0 ? libre : lista.findIndex((h) => h.activador === "una_vez_por_turno");
              if (indice >= 0) {
                aplicar({ tipo: "habilidad", jugador: 0, uid, indice });
              } else {
                setInspeccion(uid);
              }
            },
            encima: setEncima,
            tomar: () => sonarInteraccion("tomar"),
            inspeccionar: setInspeccion,
          });
          mesa.current.vestir(vestidoRef.current);
          if (estadoRef.current) {
            mesa.current.actualizar(estadoRef.current, []);
          }
          anotarEspera("mesa", inicio);
          if (process.env.NODE_ENV !== "production") {
            // Gancho para las pruebas de navegador (Playwright): estado y posiciones en pantalla.
            (window as unknown as { __tcg?: unknown }).__tcg = {
              mesa: mesa.current,
              estado: () => estadoRef.current,
              // Llena la mesa con VTubers del mazo (solo para capturas de prueba).
              demo: () => {
                const e = estadoRef.current ? (structuredClone(estadoRef.current) as Estado) : null;
                if (!e) {
                  return;
                }
                for (const jug of e.jugadores) {
                  for (const c of jug.mazo.filter((x) => defDe(e, x.def).tipo === "vtuber").slice(0, 4)) {
                    const d = defDe(e, c.def);
                    jug.mesa.push({ uid: c.uid, def: c.def, salud: d.salud, ataque: d.ataque, defensa: d.defensa, ataqueTemporal: 0, agotado: false, enPreparacion: false, arma: null, armaDef: null, habilidadesUsadas: [] });
                    jug.mazo = jug.mazo.filter((x) => x.uid !== c.uid);
                  }
                }
                estadoRef.current = e;
                setEstado(e);
              },
              // Pone un estado a mano (con sus eventos para animar): capturas de estados y efectos.
              fijar: (e: Estado, eventos: Evento[] = []) => {
                eventosPendientes.current.push(...eventos);
                estadoRef.current = e;
                setEstado(e);
              },
            };
          }
        } catch (error) {
          console.warn("[game] sin WebGL: mesa en 2D", error);
          setRespaldo("plana");
        }
      })
      .catch(() => !cancelado && setRespaldo("error"));
    return () => {
      cancelado = true;
      mesa.current?.destruir();
      mesa.current = null;
    };
  }, [aplicar, suficientes]);

  // Cada estado nuevo va a la mesa con los eventos que lo produjeron.
  useEffect(() => {
    if (estado) {
      const eventos = eventosPendientes.current;
      eventosPendientes.current = [];
      mesa.current?.actualizar(estado, eventos);
      sonarEventos(eventos, 0);
    }
  }, [estado]);

  // La IA juega cuando le toca (mulligan, su turno o su respuesta a un ataque).
  useEffect(() => {
    if (!estado || estado.fase === "fin" || online) {
      return;
    }
    const cabeza = estado.elecciones?.[0];
    const leToca =
      (estado.fase === "mulligan" && !estado.jugadores[1].manoAceptada) ||
      (estado.fase === "juego" &&
        (cabeza
          ? cabeza.jugador === 1
          : (estado.pendiente?.tipo === "respuesta" && estado.pendiente.defensor === 1) ||
            (!estado.pendiente && estado.activo === 1)));
    if (!leToca) {
      return;
    }
    const t = setTimeout(() => {
      const actual = estadoRef.current;
      if (!actual) {
        return;
      }
      const accion = decidirConNivel(actual, 1, nivel);
      if (accion) {
        aplicar(accion);
      }
    }, estado.fase === "mulligan" ? 300 : PAUSA_IA_MS);
    return () => clearTimeout(t);
  }, [estado, aplicar, online, nivel]);

  useEffect(() => {
    if (!aviso) {
      return;
    }
    const t = setTimeout(() => setAviso(null), 3800);
    return () => clearTimeout(t);
  }, [aviso, avisoClave, setAviso]);

  /** Volver al menú: con una partida online en curso es rendirse, así que se pregunta antes. */
  const pedirSalida = useCallback(() => {
    if (online && estadoRef.current && estadoRef.current.fase !== "fin") {
      setSaliendo(true);
    } else {
      alSalir();
    }
  }, [online, alSalir]);

  const vista = useMemo(() => cartaVisible(estado, encima?.uid ?? null), [estado, encima]);
  const inspeccionada = useMemo(() => cartaVisible(estado, inspeccion), [estado, inspeccion]);

  if (!suficientes) {
    return (
      <Pantalla>
        <h1 className="text-2xl font-black">No hay cartas para jugar</h1>
        <p className="max-w-md text-slate-300">No se pudieron cargar las fichas del catálogo. Recarga la página en un momento.</p>
      </Pantalla>
    );
  }

  // Lo que te toca elegir (descartar, buscar, ordenar el tope…): mientras tanto no se juega nada más.
  const eleccion = estado ? eleccionActual(estado) : null;
  const miEleccion = eleccion?.jugador === 0 ? eleccion : null;
  const eligiendo = Boolean(estado?.elecciones?.length);
  const bloqueo = !eligiendo && estado?.pendiente?.tipo === "respuesta" && estado.pendiente.defensor === 0 ? estado.pendiente : null;
  const atacante = bloqueo && estado ? buscarEnMesa(estado, bloqueo.atacante) : null;
  const miTurno = estado?.fase === "juego" && estado.activo === 0 && !estado.pendiente && !eligiendo;
  const paso = estado ? siguientePaso(estado, 0) : null;
  const pasoTuto = estado && tutorial && tips ? pasoTutorial(estado, tutorial) : null;
  // El último paso mostrado (aunque ahora no aplique): su «hecho» se comprueba con la jugada siguiente.
  if (pasoTuto) {
    tutorialMostrado.current = pasoTuto.id;
  }
  const gesto = estado && pasoTuto && !inspeccion ? arrastreDe(estado, pasoTuto.id) : null;
  const conClipped = Boolean(bloqueo && estado?.jugadores[0].mano.some((c) => !motivoParaNoJugar(estado, 0, c.uid)));
  const vods = miTurno && estado ? cartasConVod(estado, 0).filter((c) => defDe(estado, c.def).objetivo === "ninguno") : [];
  const yo = estado?.jugadores[0];
  // Solo queda terminar el turno: el botón late para decirlo.
  const sinJugadas = miTurno && estado ? accionesLegales(estado, 0).every((a) => a.tipo === "terminar_turno" || a.tipo === "rendirse") : false;

  return (
    <div className="fixed inset-0 overflow-hidden bg-[#120b24] text-slate-100 select-none">
      <style>{ESTILOS_HUD}</style>
      <div ref={contenedor} className="absolute inset-0" aria-label="Mesa de juego" />

      {gesto ? <ManoGuia key={`${gesto.carta}>${gesto.hasta}`} mesa={mesa} {...gesto} /> : null}

      {respaldo === "plana" && estado ? <MesaPlana estado={estado} aplicar={aplicar} inspeccionar={setInspeccion} vestido={vestido} /> : null}
      {respaldo === "error" ? (
        <Pantalla>
          <h1 className="text-2xl font-black">No se pudo cargar la mesa</h1>
          <p className="max-w-md text-slate-300">Revisa tu conexión y recarga la página.</p>
        </Pantalla>
      ) : null}

      {estado ? (
        <>
          <VinetaDano golpe={golpes[0]} />
          <BannerTurno estado={estado} />
          {bloqueo && paso?.tipo === "responder" ? <VinetaAlarma /> : null}
          {/*
            Turno y guía de jugada AL COSTADO (mad: «ensucian e invaden mucho»): en escritorio, a la
            izquierda entre los dos Escenarios; en el teléfono, arriba entre el panel rival y el menú.
          */}
          <div className="pointer-events-none absolute left-[172px] right-[56px] top-2 z-10 flex flex-col items-start gap-1 sm:left-4 sm:right-auto sm:top-[41%] sm:w-[min(16vw,224px)] sm:-translate-y-1/2 sm:gap-1.5 [@media(max-height:500px)]:w-[25vw]">
            {paso ? <IndicadorTurno estado={estado} paso={paso} jugadaRival={ultimaJugadaRival(estado)} /> : null}
            {online && reloj && estado.fase !== "fin" ? <RelojTurno mio={reloj.mio} vence={reloj.vence} /> : null}
            {!pasoTuto && tips && paso && paso.tipo !== "responder" && !inspeccion ? <GuiaJugada paso={paso} /> : null}
          </div>
          {/* Arriba al centro solo lo urgente: te atacan, el tutorial (sobre la mano rival, para no tapar su mesa) y los errores. */}
          <div className={`${pasoTuto && !bloqueo ? "xl:top-2 " : ""}pointer-events-none absolute left-1/2 top-[66px] z-10 flex w-max max-w-[96vw] -translate-x-1/2 flex-col items-center gap-1.5 sm:top-[76px] sm:max-w-[min(560px,56vw)] [@media(max-height:500px)]:left-auto [@media(max-height:500px)]:right-20 [@media(max-height:500px)]:top-[64px] [@media(max-height:500px)]:max-w-[56vw] [@media(max-height:500px)]:translate-x-0 [@media(max-height:500px)]:items-end`}>
            {bloqueo && atacante && paso?.tipo === "responder" ? (
              <AlertaAtaque
                paso={paso}
                atacante={defDe(estado, atacante.v.def).nombre}
                conClipped={conClipped}
                alPasar={() => aplicar({ tipo: "pasar", jugador: 0 })}
              />
            ) : null}
            {pasoTuto ? (
              <TarjetaTutorial
                paso={pasoTuto}
                alSaltar={cerrarTutorial}
                alSiguiente={() => setTutorial((h) => (h ? new Set([...h, pasoTuto.id]) : h))}
              />
            ) : null}
            {aviso ? <Aviso texto={aviso} clave={avisoClave} tono={aviso === "Enlace copiado" ? "ok" : "error"} /> : null}
          </div>
          <div className="pointer-events-none absolute left-2 top-2 origin-top-left scale-[0.7] sm:left-4 sm:top-4 sm:scale-[0.76] xl:left-[17%] xl:scale-[0.82] 2xl:scale-[0.93] [@media(max-height:500px)]:scale-[0.72]">
            <PanelJugador estado={estado} j={1} golpe={golpes[1]} nombre={nombreRival ?? (online && !rivalIa ? "Rival" : "Rival (IA)")} />
          </div>
          <div className={`${pasoTuto?.foco === "viewers" ? "tcg-foco rounded-[18px] " : ""}pointer-events-none absolute bottom-2 left-2 origin-bottom-left scale-[0.8] sm:bottom-4 sm:left-4 sm:scale-[0.76] xl:scale-[0.82] 2xl:scale-[0.93] [@media(max-height:500px)]:scale-[0.72]`}>
            <PanelJugador estado={estado} j={0} golpe={golpes[0]} nombre="Tú" />
          </div>

          <div className="pointer-events-auto absolute right-2 top-2 flex flex-col items-end gap-1.5 sm:right-4 sm:top-4 sm:flex-row sm:gap-2">
            {/* En el teléfono las opciones van plegadas en un solo botón: la esquina queda libre. */}
            <span className="sm:hidden">
              <BotonIcono etiqueta={opciones ? "Cerrar opciones" : "Opciones"} activo={opciones} onClick={() => setOpciones((v) => !v)}>
                {opciones ? ICONOS.cerrar : ICONOS.opciones}
              </BotonIcono>
            </span>
            <div
              className={`${opciones ? "flex" : "hidden"} tcg-anim flex-col gap-1.5 rounded-2xl bg-[#120b24]/80 p-1.5 backdrop-blur-md [animation:caer_.3s_cubic-bezier(.2,1.3,.4,1)] sm:flex sm:flex-row sm:gap-2 sm:bg-transparent sm:p-0 sm:[animation:none]`}
              onClick={() => setOpciones(false)}
            >
            <BotonIcono etiqueta="Volver al menú" onClick={pedirSalida}>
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
            <BotonIcono etiqueta={tips ? "Ocultar tips" : "Mostrar tips"} activo={tips} onClick={alternarTips}>
              {tips ? ICONOS.tips : ICONOS.sinTips}
            </BotonIcono>
            <BotonIcono etiqueta="Música" activo={panelMusica} onClick={() => setPanelMusica((v) => !v)}>
              {ICONOS.musica}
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
          </div>

          {panelMusica ? (
            <div className="pointer-events-none absolute right-2 top-14 z-30 sm:right-4 sm:top-16">
              <PanelMusica musica={musica} mudo={mudo} alCerrar={() => setPanelMusica(false)} />
            </div>
          ) : null}

          {estado.fase === "juego" ? (
            <div className={`${pasoTuto?.foco === "boton" ? "tcg-foco rounded-full " : ""}pointer-events-auto absolute bottom-2 right-2 sm:bottom-auto sm:right-6 sm:top-[44%] sm:-translate-y-1/2`}>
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

          {vista && encima && !inspeccion && !miEleccion && !ayuda && estado.fase !== "fin" ? (
            <div
              key={vista.uid}
              className="tcg-lectura pointer-events-none absolute inset-0 z-20 hidden place-items-center"
              style={{ transformOrigin: `${encima.x}px ${encima.y}px` }}
            >
              <VistaCarta def={vista.def} estado={estado} uid={vista.uid} />
            </div>
          ) : null}

          {estado.fase === "mulligan" && online?.ia?.jefe ? <EntradaJefe carta={online.ia.jefe} /> : null}
          {estado.fase === "mulligan" && yo && !yo.manoAceptada ? (
            <div className="tcg-anim pointer-events-auto absolute bottom-[34%] left-1/2 flex w-[min(440px,92vw)] -translate-x-1/2 flex-col items-center gap-3 rounded-3xl border-2 border-[#eac28f] bg-linear-to-br from-[#33233ef7] to-[#0c1025fa] px-5 py-4 text-center shadow-[inset_0_0_0_1.5px_rgba(79,240,200,0.6),0_20px_50px_rgba(0,0,0,0.55)] backdrop-blur-md [animation:caer_.45s_cubic-bezier(.2,1.3,.4,1)] [@media(max-height:500px)]:bottom-[38%] [@media(max-height:500px)]:gap-2 [@media(max-height:500px)]:py-2.5">
              <p className="font-[family-name:var(--font-knewave)] text-2xl leading-none text-[#4ff0c8] sm:text-3xl [@media(max-height:500px)]:text-xl">Tu mano inicial</p>
              <p className="text-sm text-slate-200">
                {estado.primero === 0 ? "Empiezas tú (no robas en tu primer turno)." : "Empieza el rival."} ¿Te quedas con estas cartas?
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
            <FinalTcg
              ganador={estado.ganador}
              motivo={estado.motivoFin ? textoPara(estado.motivoFin) : null}
              turno={estado.turno}
              revancha={online ? otra : nueva}
              salir={alSalir}
              premio={premio}
              logros={logros}
              cartel={
                estado.ganador === 0
                  ? {
                      titulo: "¡Victoria!",
                      jugador,
                      detalle: `${nombreRival ? `Duelo contra ${nombreRival}` : online?.azar && !online.ia ? "Duelo Aleatorio" : "Duelo"} ganado en ${estado.turno === 1 ? "1 turno" : `${estado.turno} turnos`}`,
                      cartas: protagonistas(estado),
                      colores: ["#ffd27a", "#ff5c8a", "#4ff0c8"],
                    }
                  : undefined
              }
              subir={estado.ganador === 0 || aprender || online?.ia?.draft || online?.copa ? subir : undefined}
            />
          ) : null}

          {online && !rivalConectado && estado.fase !== "fin" ? (
            <div className="pointer-events-auto absolute left-1/2 top-16 flex -translate-x-1/2 items-center gap-3 rounded-full border border-[#ffd27a]/40 bg-[#120b24]/92 px-4 py-2 text-sm">
              <span>Tu rival se desconectó.</span>
              <button type="button" onClick={() => aplicar({ tipo: "reclamar", jugador: 0 })} className="rounded-full bg-[#ffd27a] px-3 py-1 font-bold text-[#120b24]">
                Reclamar victoria
              </button>
            </div>
          ) : null}

          {miEleccion && estado.fase === "juego" ? (
            <SelectorEleccion
              estado={estado}
              eleccion={miEleccion}
              inspeccionar={setInspeccion}
              responder={(uids, fondo) => aplicar({ tipo: "elegir", jugador: 0, id: miEleccion.id, uids, fondo })}
            />
          ) : null}

          {inspeccionada ? (
            <InspectorCarta def={inspeccionada.def} estado={estado} uid={inspeccionada.uid} cerrar={() => setInspeccion(null)} />
          ) : null}

          {ayuda ? (
            <Ayuda
              estado={estado}
              cerrar={() => setAyuda(false)}
              repetirTutorial={
                online
                  ? undefined
                  : () => {
                      localStorage.removeItem(CLAVE_TUTORIAL);
                      setTutorial(new Set(estado.fase === "mulligan" ? [] : ["mano"]));
                      setAyuda(false);
                    }
              }
            />
          ) : null}
        </>
      ) : null}

      {online && !estado ? (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 bg-black/70 p-6 text-center backdrop-blur-sm">
          {online.ia ? (
            <p role="status" className="animate-pulse text-slate-300">
              Preparando la mesa…
            </p>
          ) : online.azar ? (
            <>
              <h1 className="font-[family-name:var(--font-knewave)] text-4xl text-[#4ff0c8] [text-shadow:0_0_30px_rgba(79,240,200,.45)] sm:text-5xl">Buscando rival</h1>
              <div className="h-1.5 w-56 overflow-hidden rounded-full bg-white/10" aria-hidden="true">
                <div className="h-full w-full origin-left bg-[#4ff0c8]" style={{ animation: `buscar ${ESPERA_RIVAL_S}s linear forwards` }} />
              </div>
              <p role="status" className="max-w-sm text-slate-300">
                En cuanto alguien más busque duelo, empiezan. Si en {ESPERA_RIVAL_S} segundos no aparece nadie, juegas contra la IA.
              </p>
            </>
          ) : (
            <>
              <h1 className="font-[family-name:var(--font-knewave)] text-4xl text-[#ff8fb0] [text-shadow:0_0_30px_rgba(255,92,138,.45)] sm:text-5xl">Reto listo</h1>
              <p className="max-w-sm text-slate-300">Manda el enlace a tu rival y deja esta página abierta: el duelo empieza en cuanto lo acepte.</p>
              <p className="text-[#c9bdf5]">
                Código <strong className="ml-1 font-[family-name:var(--font-saira)] text-3xl tracking-[0.14em] text-white">{online.codigo}</strong>
              </p>
            </>
          )}
          <div className="flex flex-wrap justify-center gap-2">
            {online.azar ? null : (
              <button
                type="button"
                onClick={() => void compartirReto(online.codigo, setAviso)}
                className="min-h-11 rounded-full bg-[#4ff0c8] px-5 font-bold text-[#120b24] hover:bg-[#8ff6dc]"
              >
                Compartir enlace
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                dejarSala(online);
                alSalir();
              }}
              className="min-h-11 rounded-full border border-[#c9bdf5]/30 px-5 font-semibold hover:bg-white/10"
            >
              Cancelar
            </button>
          </div>
          {online.azar ? null : <p className="animate-pulse text-sm text-slate-400">Esperando rival…</p>}
          {aviso ? <p className="text-sm text-[#ffd27a]">{aviso}</p> : null}
        </div>
      ) : null}

      {online && saliendo && estado?.fase !== "fin" && !salaPerdida ? (
        <Dialogo id="titulo-salir" titulo="¿Salir de la partida?" texto={rivalIa ? "La partida cuenta como perdida." : "Tu rival gana el duelo."}>
          <button
            type="button"
            onClick={() => {
              dejarSala(online);
              alSalir();
            }}
            className="min-h-11 rounded-full bg-[#ff5c8a] px-5 font-bold text-[#120b24] hover:bg-[#ff8fb0]"
          >
            Salir y perder
          </button>
          <button type="button" autoFocus onClick={() => setSaliendo(false)} className="min-h-11 rounded-full border border-[#c9bdf5]/30 px-5 font-semibold hover:bg-white/10">
            Seguir jugando
          </button>
        </Dialogo>
      ) : null}

      {salaPerdida && estado?.fase !== "fin" ? (
        <Dialogo id="titulo-perdida" titulo="Esta sala ya no existe" texto="Se cerró o pasó demasiado tiempo sin movimiento.">
          <button type="button" autoFocus onClick={alSalir} className="min-h-11 rounded-full bg-[#4ff0c8] px-5 font-bold text-[#120b24] hover:bg-[#8ff6dc]">
            Volver al menú
          </button>
        </Dialogo>
      ) : null}
    </div>
  );
}

function Dialogo({ id, titulo, texto, children }: { id: string; titulo: string; texto: string; children: React.ReactNode }) {
  return (
    <div className="absolute inset-0 z-40 flex items-center justify-center bg-black/70 p-4" role="alertdialog" aria-modal="true" aria-labelledby={id} aria-describedby={`${id}-texto`}>
      <div className="flex w-full max-w-sm flex-col gap-4 rounded-2xl border border-[#c9bdf5]/20 bg-[#120b24] p-6 text-center">
        <h2 id={id} className="text-xl font-black text-slate-100">
          {titulo}
        </h2>
        <p id={`${id}-texto`} className="text-sm text-slate-300">
          {texto}
        </p>
        <div className="flex flex-wrap justify-center gap-2">{children}</div>
      </div>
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

function Ayuda({ estado, cerrar, repetirTutorial }: { estado: Estado; cerrar: () => void; repetirTutorial?: () => void }) {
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
          <li>
            Stats del VTuber: <strong className="text-[#f43f5e]">♥ Vida</strong>, <strong className="text-[#f59e0b]">Ataque</strong> (espada) y <strong className="text-[#38bdf8]">Defensa</strong> (escudo). En la mesa, la Vida es la barra roja de abajo: si llega a 0, el VTuber va al Hiatus. La Defensa se gasta antes que la Vida.
          </li>
          <li>Un VTuber recién jugado no ataca ese turno (salvo con Debut). <strong>Quien ataca elige el blanco</strong>: arrastra tu VTuber y suéltalo sobre un VTuber rival (los dos se golpean a la vez) o en su lado para ir a sus PV.</li>
          <li><strong>Bloqueantes</strong>: los VTubers con marco de metal (los que no atacaron en su turno) protegen a su dueño. Mientras el rival tenga alguno, solo puedes atacar a esos; cuando no le queda ninguno, eliges cualquier carta o sus PV. Shadowban y Callout cambian esta regla.</li>
          <li>Accesorios (Armas) se unen a un VTuber propio (las Legendarias, solo a su VTuber); Escenarios dan efectos continuos (uno por jugador); Canjes se resuelven y van al Hiatus.</li>
          <li>Habilidades «Indie» funcionan siempre. Las de «Facción» se activan cuando tienes en mesa otro VTuber que comparta alguna de sus facciones (cada VTuber tiene hasta 2; una subfacción cuenta como su facción madre). Las de «Insignia», con la VTuber insignia de tu mazo de Facción en tu mesa. Las de «Una vez por turno» se activan tocando al VTuber (brillo lila).</li>
          <li>
            Mesa: hasta {r.mesaMaxima} VTubers. Mano: hasta {r.manoMaxima} cartas; si al terminar el turno tienes más, eliges cuáles sobrantes van al Hiatus.
          </li>
          <li>
            Mazo: hasta {r.copiasMaximas} copias de cada carta, y {r.copiasLegendarias ?? 1} de cada Legendaria (puedes llevar varias Legendarias distintas).
          </li>
        </ul>
        <h3 className="mb-2 mt-5 font-bold text-slate-100">Palabras clave</h3>
        <dl className="grid gap-2">
          {Object.values(PALABRAS_CLAVE).map((p) => (
            <div key={p.nombre}>
              <dt className="inline font-bold text-slate-100">{p.nombre}{p.numero ? " N" : ""}: </dt>
              <dd className="inline">
                {p.efecto} <span className="text-xs text-slate-400">({p.excepcion} · {p.velocidad})</span>
              </dd>
            </div>
          ))}
        </dl>
        <div className="mt-5 flex flex-wrap gap-2">
          <button type="button" onClick={cerrar} className="min-h-11 rounded-full bg-[#4ff0c8] px-5 font-bold text-[#120b24] hover:bg-[#8ff6dc]">
            Entendido
          </button>
          {repetirTutorial ? (
            <button type="button" onClick={repetirTutorial} className="min-h-11 rounded-full border border-[#ffd27a]/50 px-5 font-semibold text-[#ffd27a] hover:bg-[#ffd27a]/10">
              Ver el tutorial
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
}
