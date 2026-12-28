// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
"use client";
/**
 * `/game/sobres`: abrir los sobres ganados. El sobre se rasga arrastrando el dedo por él (o con el botón); la luz
 * que sale es del color de su mejor carta, y las cartas llegan boca abajo, la mejor al final.
 *
 * El sorteo es del servidor (`/api/game/sobres`) y ocurre al terminar de rasgar. Si alguien cierra la página a
 * medio descubrir no pierde nada: las cartas ya están en su colección.
 *
 * Coreografía: el sobre cae, se rasga, se carga subiendo un escalón de color por rareza, revienta, las cartas salen en
 * remolino y cada una se descubre con más fuerza cuanto más rara es. Nunca hay más de un fogonazo por segundo (hay gente
 * con epilepsia fotosensible), y con «reducir movimiento» se salta todo.
 */
import Link from "next/link";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";

import type { SobreCerrado } from "@/app/game/_servidor/tienda";
import { PARTE_DE_EVENTO, PARTE_DESTACADA, SOBRES, SOBRES_SIN_LEGENDARIA } from "@/lib/tcg/coleccion";
import { recibirCupos, type CuposRecibidos } from "@/lib/tcg/cupo-sobres";
import { copiasPermitidas } from "@/lib/tcg/reglas";
import type { DefCarta, Rareza } from "@/lib/tcg/tipos";
import { LUNARES_POR_SOBRE, type ClaseDeSobre } from "@/shared/tcg-fragmentos.mjs";

import { animar, espera, sinMovimiento } from "./animar";
import { CanjeTcg } from "./canje-tcg";
import { CartaAmpliada } from "./carta-ampliada";
import { type ErrorDeCuenta, pedirCuenta, type RespuestaDeCuenta } from "./cuenta-tcg";
import { centroDe, crearEfectos, type Efectos, type Punto, sacudir } from "./efectos-sobres";
import { CupoSobres } from "./cupo-sobres";
import { Dorso, MiniCarta } from "./mini-carta";
import { Papel } from "./papel-sobre";
import { SinCuenta } from "./sin-cuenta";
import { conectarSonido, detenerCierre, sonar } from "./sonidos";
import { BotonCartel } from "./ver-cartel";
import "./sobres-tcg.css";

type Salida = { carta: DefCarta; copias: number; nueva: boolean };
/** `abriendo` espera al servidor; `cargando` sube la luz hasta la mejor rareza y `abierto` es el estallido. */
type Fase = "cerrado" | "abriendo" | "cargando" | "abierto" | "cartas";

const RAREZA: Record<Rareza, { nombre: string; color: string; chispas: string[] }> = {
  normal: { nombre: "Común", color: "#c9bdf5", chispas: ["#c9bdf5", "#f3efff"] },
  rara: { nombre: "Rara", color: "#4ff0c8", chispas: ["#4ff0c8", "#d9fff5", "#1a9e82"] },
  epica: { nombre: "Épica", color: "#ff5c8a", chispas: ["#ff5c8a", "#ffc2d3", "#b03ef0"] },
  legendaria: { nombre: "Legendaria", color: "#ffd27a", chispas: ["#ffd27a", "#fff6cb", "#ffffff", "#ff9d4d"] },
};
const ORDEN: Rareza[] = ["normal", "rara", "epica", "legendaria"];

const CONFETI = ["#ffd27a", "#4ff0c8", "#ff5c8a", "#f3efff"];
const PAPEL = ["#8d5be0", "#452a7c", "#ffcc65", "#c9bdf5"];
/** Lo que dura cada escalón de la carga. */
const ESCALON = 480;

/** Temblor que crece hasta el final: algo está a punto de salir. */
const tension = (px: number, pasos: number): Keyframe[] =>
  Array.from({ length: pasos + 1 }, (_, i) => {
    const f = (px * i) / pasos;
    const lado = i % 2 ? 1 : -1;
    return { transform: `translate(${lado * f}px, ${(Math.random() - 0.5) * f}px) rotate(${lado * f * 0.35}deg) scale(${1 + (0.12 * i) / pasos})` };
  });

/** Salto con `vueltas` giros completos que termina de frente. */
const giro = (vueltas: number, escala: number): Keyframe[] => [
  { transform: "translateY(0%) scale(1.02) rotateY(0deg)", easing: "cubic-bezier(.2,.7,.4,1)" },
  { transform: `translateY(-9%) scale(${escala}) rotateY(${(180 + 360 * vueltas) * 0.72}deg)`, offset: 0.5, easing: "cubic-bezier(.3,0,.3,1)" },
  { transform: `translateY(-4%) scale(${escala}) rotateY(${180 + 360 * vueltas}deg)`, offset: 0.86, easing: "cubic-bezier(.6,0,1,.6)" },
  { transform: `translateY(0%) scale(1) rotateY(${180 + 360 * vueltas}deg)` },
];

/** Grietas de luz del sobre: se alargan con cada escalón de la carga. */
const GRIETAS = [
  "M154 222L147 194L155 169L150 140L136 117L135 83L122 65L102 48",
  "M150 140L173 129L184 117L186 94",
  "M154 222L158 204L165 191L179 173L201 161L220 146L238 131L254 101",
  "M179 173L194 169L207 165L226 170",
  "M154 222L174 227L201 238L215 227L236 235L255 243L276 229L295 232",
  "M215 227L238 240L246 250L258 256",
  "M154 222L187 229L214 239L230 251L241 267L253 281L270 293L300 309",
  "M241 267L260 259L284 266L300 249",
  "M154 222L164 244L160 271L167 290L184 317L197 348L205 376L194 404",
  "M167 290L161 308L132 322L124 339",
  "M154 222L121 241L104 277L75 288L63 303L52 340L36 370L19 401",
  "M63 303L31 302L16 293L0 294",
  "M154 222L139 218L108 225L94 219L75 219L57 226L25 222L9 227",
  "M75 219L64 199L57 187L45 182",
  "M154 222L147 194L143 179L130 158L121 139L118 123L100 99L92 70",
  "M130 158L128 134L142 110L142 85",
];

function Sobre({
  abrir,
  fase,
  nivel,
  alRasgar,
  alCaer,
  destacada,
  clase,
}: Readonly<{ destacada: DefCarta | null; clase: ClaseDeSobre; abrir: () => void; fase: Fase; nivel: number; alRasgar: (sobre: HTMLElement, p: number) => void; alCaer: (sobre: HTMLElement) => void }>) {
  const ref = useRef<HTMLDivElement>(null);
  const p = useRef(0);
  const arrastre = useRef<{ x: number; p: number } | null>(null);
  const cuadro = useRef(0);

  const poner = useCallback(
    (valor: number) => {
      if (Math.floor(valor * 14) !== Math.floor(p.current * 14)) {
        if (ref.current) {
          alRasgar(ref.current, valor);
        }
      }
      p.current = valor;
      ref.current?.style.setProperty("--p", String(valor));
    },
    [alRasgar],
  );

  /** Lleva la rasgadura hasta `meta` sola: al soltar a medias, con el botón o si hay que cerrarlo de nuevo. */
  const llevar = useCallback(
    (meta: number, luego?: () => void) => {
      cancelAnimationFrame(cuadro.current);
      if (sinMovimiento()) {
        poner(meta);
        luego?.();
        return;
      }
      let antes = performance.now();
      const paso = (ahora: number) => {
        const avance = (ahora - antes) / (meta ? 420 : 220);
        antes = ahora;
        const nuevo = meta ? Math.min(1, p.current + avance) : Math.max(0, p.current - avance);
        poner(nuevo);
        if (nuevo === meta) {
          luego?.();
        } else {
          cuadro.current = requestAnimationFrame(paso);
        }
      };
      cuadro.current = requestAnimationFrame(paso);
    },
    [poner],
  );

  useEffect(() => () => cancelAnimationFrame(cuadro.current), []);
  // Un fallo del servidor deja el sobre cerrado otra vez.
  useEffect(() => {
    if (fase === "cerrado" && p.current === 1) {
      llevar(0);
    }
  }, [fase, llevar]);

  const cerrado = fase === "cerrado";
  return (
    <div className="sbr-sitio">
      <div
        ref={ref}
        className="sbr-sobre"
        data-fase={fase}
        style={{ "--nivel": nivel } as CSSProperties}
        onAnimationEnd={(e) => {
          if (e.animationName === "sbr-llega") {
            alCaer(e.currentTarget);
          }
        }}
        onPointerDown={(e) => {
          if (cerrado) {
            cancelAnimationFrame(cuadro.current);
            e.currentTarget.setPointerCapture(e.pointerId);
            arrastre.current = { x: e.clientX, p: p.current };
          }
        }}
        onPointerMove={(e) => {
          const caja = e.currentTarget.getBoundingClientRect();
          e.currentTarget.style.setProperty("--mx", String((e.clientX - caja.left) / caja.width - 0.5));
          e.currentTarget.style.setProperty("--my", String((e.clientY - caja.top) / caja.height - 0.5));
          if (arrastre.current && cerrado) {
            // El papel rasgado no se vuelve a unir: retroceder con el dedo no deshace.
            poner(Math.max(p.current, Math.min(1, arrastre.current.p + (e.clientX - arrastre.current.x) / (caja.width * 0.85))));
          }
        }}
        onPointerUp={() => {
          if (arrastre.current && cerrado) {
            if (p.current > 0.45) {
              llevar(1, abrir);
            } else {
              llevar(0);
            }
          }
          arrastre.current = null;
        }}
        onPointerCancel={() => {
          arrastre.current = null;
          if (cerrado) {
            llevar(0);
          }
        }}
        onPointerLeave={(e) => {
          e.currentTarget.style.setProperty("--mx", "0");
          e.currentTarget.style.setProperty("--my", "0");
        }}
      >
        <div className="sbr-aura" aria-hidden="true" />
        <div className="sbr-haz" aria-hidden="true" />
        <div className="sbr-cuerpo">
          <Papel destacada={destacada} clase={clase} />
          <svg className="sbr-grietas" viewBox="0 0 300 440" aria-hidden="true">
            {GRIETAS.map((d) => (
              <path key={d} d={d} pathLength={1} />
            ))}
          </svg>
        </div>
        <div className="sbr-rendija" aria-hidden="true" />
        <div className="sbr-tira sbr-suelta">
          <Papel destacada={destacada} clase={clase} />
        </div>
        <div className="sbr-tira sbr-unida">
          <Papel destacada={destacada} clase={clase} />
        </div>
      </div>
      {/* Oculto pero en su sitio: si se quitara, el sobre daría un salto al empezar a abrirse. */}
      <div className="sbr-abrir" style={{ visibility: cerrado ? "visible" : "hidden" }}>
        <button type="button" className="sbr-boton sbr-principal" onClick={() => llevar(1, abrir)}>
          Abrir sobre
        </button>
        <p>o rásgalo arrastrando de izquierda a derecha</p>
      </div>
    </div>
  );
}

function Naipe({
  salida,
  i,
  vuelta,
  foco,
  descubrir,
  ver,
  destacada,
}: Readonly<{ destacada: boolean; salida: Salida; i: number; vuelta: boolean; foco: boolean; descubrir: (i: number) => void; ver: () => void }>) {
  const { carta, copias, nueva } = salida;
  const { nombre, color } = RAREZA[carta.rareza];
  return (
    <li className="sbr-naipe" data-rareza={carta.rareza} data-vuelta={vuelta} data-foco={foco} style={{ "--color": color } as CSSProperties}>
      <div className="sbr-rayos" aria-hidden="true" />
      <button
        type="button"
        className="sbr-carta"
        onClick={() => (vuelta ? ver() : descubrir(i))}
        aria-label={vuelta ? `Ver ${carta.nombre} (${nombre}) en grande` : `Descubrir la carta ${i + 1}`}
      >
        <span className="sbr-cara sbr-atras">
          <Dorso />
        </span>
        <span className="sbr-cara sbr-frente" aria-hidden="true">
          <MiniCarta def={carta} />
          <span className="sbr-reflejo" />
        </span>
      </button>
      <p className="sbr-pie" aria-live="polite">
        {vuelta ? (
          <>
            <strong>{nombre}</strong>
            <span>{nueva ? "Nueva" : copias > copiasPermitidas(carta.rareza) ? "Copia extra" : `Tienes ${copias}`}</span>
            {destacada ? <span className="sbr-destacada">Destacada</span> : null}
          </>
        ) : null}
      </p>
    </li>
  );
}

const CLAVE_CODIGO = "vtd-tcg-codigo";

/**
 * El código del enlace (`?codigo=`; vacío abre el boleto en blanco). Se recuerda en el navegador: quien llega desde el
 * directo sin haber entrado pasa por su correo, vuelve en otra pestaña y lo encuentra escrito.
 */
function codigoPendiente(): string | null {
  const delEnlace = new URLSearchParams(window.location.search).get("codigo");
  if (delEnlace) {
    localStorage.setItem(CLAVE_CODIGO, delEnlace.slice(0, 60));
  }
  return delEnlace || localStorage.getItem(CLAVE_CODIGO) || delEnlace;
}

export function SobresTcg() {
  /** `undefined` = cargando, `null` = invitado. */
  const [sobres, setSobres] = useState<SobreCerrado[] | null>();
  const [cupos, setCupos] = useState<CuposRecibidos | null>(null);
  /** La clase del que se está abriendo: la lista ya no lo tiene. */
  const [abierto, setAbierto] = useState<ClaseDeSobre>("estandar");
  const [jugador, setJugador] = useState("");
  const [destacada, setDestacada] = useState<DefCarta | null>(null);
  const [fase, setFase] = useState<Fase>("cerrado");
  const [salidas, setSalidas] = useState<Salida[]>([]);
  const [vueltas, setVueltas] = useState<boolean[]>([]);
  const [ampliada, setAmpliada] = useState<DefCarta | null>(null);
  /** Cada sobre estrena su papel: sin rasgar. */
  const [ronda, setRonda] = useState(0);
  /** Escalón de la carga: índice en `ORDEN` de la rareza cuyo color tiene ahora la luz. */
  const [nivel, setNivel] = useState(0);
  /** La Legendaria que está en el centro, con la mesa a oscuras. */
  const [estelar, setEstelar] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  /** El boleto para escribir un código, con lo que ya trae escrito; `null` = cerrado. */
  const [canje, setCanje] = useState<string | null>(null);
  const lienzo = useRef<HTMLCanvasElement>(null);
  const efectos = useRef<Efectos | null>(null);
  const centro = useRef<HTMLDivElement>(null);
  const destello = useRef<HTMLDivElement>(null);
  /** Cartas que ya se están descubriendo: un segundo toque no repite la coreografía. */
  const enCurso = useRef(new Set<number>());
  const mesa = useRef<HTMLUListElement>(null);
  const vivo = useRef(true);

  useEffect(() => {
    vivo.current = true;
    const soltar = conectarSonido();
    if (lienzo.current && !sinMovimiento()) {
      efectos.current = crearEfectos(lienzo.current);
    }
    setCanje(codigoPendiente());
    pedirCuenta<RespuestaDeCuenta>("GET", "/api/game/cuenta")
      .then((r) => {
        if (vivo.current) {
          setJugador(r.cuenta?.nombre ?? "");
          setDestacada(r.destacada ?? null);
          setSobres(r.cuenta ? (r.sobres ?? []) : null);
          setCupos(r.cupos ? recibirCupos(r.cupos) : null);
        }
      })
      .catch((e: Error) => vivo.current && setError(e.message));
    return () => {
      vivo.current = false;
      efectos.current?.parar();
      soltar();
    };
  }, []);

  const fogonazo = useCallback((color: string, alfa: number, ms: number) => {
    if (destello.current) {
      destello.current.style.background = color;
      void animar(destello.current, [{ opacity: 0 }, { opacity: alfa, offset: 0.08 }, { opacity: 0 }], { duration: ms, easing: "ease-out" });
    }
  }, []);

  const temblar = useCallback((px: number, ms: number) => sacudir(centro.current, px, ms), []);

  const estallarEn = useCallback((punto: Punto, rareza: Rareza) => {
    const e = efectos.current;
    if (!e) {
      return;
    }
    const { chispas: colores, color } = RAREZA[rareza];
    const [n, fuerza, ondas] = { normal: [14, 320, 0], rara: [60, 760, 1], epica: [150, 1250, 2], legendaria: [260, 1900, 4] }[rareza];
    e.estallar({ ...punto, colores, n, fuerza });
    for (let i = 0; i < ondas; i++) {
      e.onda({ ...punto, color: i % 2 ? "#ffffff" : color, radio: 240 + 230 * i * ondas * 0.5, grosor: 9 + 5 * ondas, dura: 0.5 + i * 0.18 });
    }
  }, []);

  const alCaer = useCallback((sobre: HTMLElement) => {
    const caja = sobre.getBoundingClientRect();
    const suelo = { x: caja.left + caja.width / 2, y: caja.bottom };
    sonar("caeSobre");
    sacudir(centro.current, 16, 420);
    efectos.current?.onda({ ...centroDe(sobre), color: "#c9bdf5", radio: caja.height * 1.3, grosor: 16 });
    efectos.current?.estallar({ ...suelo, colores: ["#c9bdf5", "#ffcc65", "#ffffff"], n: 70, fuerza: 900, hacia: "arriba" });
  }, []);

  const alRasgar = useCallback((sobre: HTMLElement, p: number) => {
    const caja = sobre.getBoundingClientRect();
    sonar("rasgar");
    if (!sinMovimiento()) {
      sacudir(sobre, 2 + p * 7, 130);
    }
    efectos.current?.estallar({ x: caja.left + caja.width * p, y: caja.top + caja.height * 0.12, colores: ["#ffffff", "#fff6cb", "#ffcc65"], n: 12, fuerza: 420 + p * 520, hacia: "arriba" });
  }, []);

  /** Sube la luz del sobre rareza a rareza y se detiene en la mejor: cuanto más aguanta, mejor viene. */
  const cargar = useCallback(async (tope: number) => {
    const sobre = document.querySelector<HTMLElement>(".sbr-sobre");
    for (let n = 0; n <= tope && sobre && vivo.current; n++) {
      const rareza = ORDEN[n];
      const { color, chispas: colores } = RAREZA[rareza];
      const punto = centroDe(sobre);
      setNivel(n);
      sonar(`carga_${rareza}`);
      sacudir(centro.current, 4 + n * 4, 300);
      efectos.current?.onda({ ...punto, color, radio: 260 + n * 130, grosor: 10 + n * 4 });
      efectos.current?.lineas({ ...punto, color, dura: ESCALON / 1000 });
      for (let k = 0; k < 4; k++) {
        efectos.current?.absorber({ ...punto, colores, n: 16 + n * 9, radio: 340 + n * 70 });
        if (n > 1) {
          efectos.current?.descargar({ ...punto, color, n: n, largo: 240 + n * 60 });
        }
        await espera(ESCALON / 4);
      }
    }
    // Un respiro a oscuras antes del golpe.
    await espera(tope > 1 ? 260 : 120);
  }, []);

  const reventar = useCallback(
    (rareza: Rareza) => {
      const n = ORDEN.indexOf(rareza);
      const sobre = document.querySelector(".sbr-sobre");
      const punto = sobre ? centroDe(sobre) : { x: window.innerWidth / 2, y: window.innerHeight / 2 };
      sonar("sobreAbierto");
      fogonazo("#fff", 0.92, 650);
      sacudir(centro.current, 20 + n * 5, 760);
      estallarEn(punto, n > 1 ? rareza : "epica");
      efectos.current?.estallar({ ...punto, colores: RAREZA[rareza].chispas, n: 120, fuerza: 1500 });
      efectos.current?.estallar({ ...punto, colores: PAPEL, n: 90, fuerza: 1500, papel: true });
      efectos.current?.lineas({ ...punto, color: RAREZA[rareza].color, dura: 0.7 });
    },
    [estallarEn, fogonazo],
  );

  const abrir = useCallback(async () => {
    const sobre = sobres?.[0];
    if (!sobre) {
      return;
    }
    setError(null);
    setAbierto(sobre.clase);
    setFase("abriendo");
    try {
      const r = await pedirCuenta<{ cartas: Salida[]; sobres: SobreCerrado[] }>("POST", "/api/game/sobres", { id: sobre.id });
      if (!vivo.current) {
        return;
      }
      setSalidas(r.cartas);
      setVueltas(r.cartas.map(() => false));
      setSobres(r.sobres);
      if (sinMovimiento()) {
        sonar("sobreAbierto");
        setFase("cartas");
        return;
      }
      const tope = Math.max(...r.cartas.map((s) => ORDEN.indexOf(s.carta.rareza)));
      setFase("cargando");
      await cargar(tope);
      if (!vivo.current) {
        return;
      }
      setFase("abierto");
      reventar(ORDEN[tope]);
      await espera(420);
      if (vivo.current) {
        setFase("cartas");
      }
    } catch (e) {
      if (!vivo.current) {
        return;
      }
      setFase("cerrado");
      if ((e as ErrorDeCuenta).status === 401) {
        setSobres(null);
      }
      if ((e as ErrorDeCuenta).status === 409) {
        // No le queda nada que dar: se guarda al final para que no tape a los demás.
        setSobres((s) => s && [...s.slice(1), ...s.slice(0, 1)]);
      }
      setError((e as Error).message);
    }
  }, [cargar, reventar, sobres]);

  // Las cartas salen en remolino de donde estaba el sobre y cada una cae de golpe en su sitio.
  useLayoutEffect(() => {
    if (fase !== "cartas" || !mesa.current || sinMovimiento()) {
      return;
    }
    const medio = { x: window.innerWidth / 2, y: window.innerHeight / 2 };
    const radio = Math.min(window.innerWidth, window.innerHeight) * 0.34;
    const naipes = [...mesa.current.children];
    naipes.forEach((li, i) => {
      const sitio = centroDe(li);
      const [dx, dy] = [medio.x - sitio.x, medio.y - sitio.y];
      const pasos = 14;
      const remolino = Array.from({ length: pasos + 1 }, (_, k): Keyframe => {
        const t = k / pasos;
        // En contra del orden de salida: si no, el retraso de cada carta las juntaría a todas en un montón.
        const angulo = (t * 1.6 - i / naipes.length) * Math.PI * 2;
        const r = radio * Math.sin(Math.min(1, t * 1.5) * (Math.PI / 2));
        return {
          transform: `translate(${dx + Math.cos(angulo) * r * 1.5}px, ${dy + Math.sin(angulo) * r * 0.62}px) scale(${0.2 + 0.62 * t}) rotate(${t * 720}deg)`,
          opacity: Math.min(1, t * 6),
          offset: t * 0.72,
        };
      });
      void animar(
        li,
        [
          ...remolino,
          { transform: "translate(0px, -46px) scale(1.34) rotate(726deg)", opacity: 1, offset: 0.9, easing: "cubic-bezier(.7,0,1,.5)" },
          { transform: "translate(0px, 0px) scale(1) rotate(720deg)", opacity: 1 },
        ],
        { duration: 1500, delay: i * 130, fill: "backwards" },
      ).then(() => {
        if (vivo.current) {
          sonar("aterriza");
          sacudir(centro.current, 7, 200);
          efectos.current?.onda({ ...sitio, color: "#c9bdf5", radio: 190, grosor: 7, dura: 0.45 });
          efectos.current?.estallar({ ...sitio, colores: ["#c9bdf5", "#ffcc65"], n: 14, fuerza: 520 });
        }
      });
    });
  }, [fase]);

  /** La Legendaria: al centro con la mesa a oscuras, se carga, revienta de frente y vuelve a su sitio de un golpe. */
  const descubrirLegendaria = useCallback(
    async (i: number, li: HTMLElement, darVuelta: () => void) => {
      const { color, chispas: colores } = RAREZA.legendaria;
      const naipe = li.querySelector(".sbr-carta");
      const caja = li.getBoundingClientRect();
      const medio = { x: window.innerWidth / 2, y: window.innerHeight / 2 };
      const escala = Math.min(2.1, (window.innerHeight * 0.68) / caja.height, (window.innerWidth * 0.72) / caja.width);
      const alCentro = `translate(${medio.x - (caja.left + caja.width / 2)}px, ${medio.y - (caja.top + caja.height / 2)}px) scale(${escala})`;
      const total = 5400;
      setEstelar(i);
      sonar("giro");
      const vuelo = animar(
        li,
        [
          { transform: "none", easing: "cubic-bezier(.3,0,.2,1)" },
          { transform: alCentro, offset: 0.09 },
          { transform: alCentro, offset: 0.93, easing: "cubic-bezier(.7,0,1,.6)" },
          { transform: "none" },
        ],
        { duration: total },
      );
      await espera(total * 0.09);
      void animar(naipe, tension(9, 26), { duration: 1300, fill: "forwards" });
      for (let k = 0; k < 13 && vivo.current; k++) {
        if (k % 4 === 0) {
          sonar(`carga_${ORDEN[k / 4]}`);
          efectos.current?.onda({ ...medio, color, radio: 260 + k * 30, grosor: 8 + k });
        }
        efectos.current?.absorber({ ...medio, colores, n: 8 + k * 3, radio: 460 });
        if (k > 3) {
          efectos.current?.descargar({ ...medio, color, n: 1 + Math.floor(k / 4), largo: 340 });
        }
        await espera(100);
      }
      // Se encoge y calla un instante: el golpe se nota más.
      await animar(naipe, [{ transform: "scale(1.12)" }, { transform: "scale(.72)" }], { duration: 230, easing: "ease-in" });
      if (!vivo.current) {
        return;
      }
      darVuelta();
      sonar("revelar_legendaria");
      fogonazo("#fff3c4", 0.95, 800);
      sacudir(centro.current, 26, 900);
      estallarEn(medio, "legendaria");
      efectos.current?.lineas({ ...medio, color, dura: 1.1 });
      efectos.current?.descargar({ ...medio, color, n: 9, largo: 520 });
      efectos.current?.estallar({ ...medio, colores: CONFETI, n: 130, fuerza: 1900, papel: true, hacia: "arriba" });
      // El temblor quedó congelado en su último cuadro: se suelta antes de girar.
      naipe?.getAnimations?.().forEach((a) => a.cancel());
      void animar(naipe, giro(3, 1.12), { duration: 1150 });
      efectos.current?.llover(["#ffd27a", "#fff6cb", "#ff9d4d", "#ffffff"], 160);
      for (let k = 0; k < 5 && vivo.current; k++) {
        await espera(430);
        const lado = k % 2 ? 1 : -1;
        const punto = { x: medio.x + lado * window.innerWidth * (0.22 + Math.random() * 0.18), y: window.innerHeight * (0.2 + Math.random() * 0.4) };
        efectos.current?.estallar({ ...punto, colores: k % 2 ? CONFETI : colores, n: 46, fuerza: 760 });
        efectos.current?.onda({ ...punto, color, radio: 170, grosor: 6 });
      }
      await vuelo;
      if (vivo.current) {
        setEstelar(null);
        sonar("aterriza");
        sacudir(centro.current, 14, 360);
        efectos.current?.onda({ ...centroDe(li), color, radio: 320, grosor: 14 });
        efectos.current?.estallar({ ...centroDe(li), colores, n: 50, fuerza: 900 });
      }
    },
    [estallarEn, fogonazo],
  );

  /** Da la vuelta a una carta; el espectáculo crece con la rareza. */
  const descubrir = useCallback(
    async (i: number) => {
      if (enCurso.current.has(i)) {
        return;
      }
      enCurso.current.add(i);
      const rareza = salidas[i].carta.rareza;
      const li = mesa.current?.children[i] as HTMLElement | undefined;
      const darVuelta = () => setVueltas((v) => v.map((x, j) => x || j === i));
      if (sinMovimiento() || !li) {
        darVuelta();
        sonar(`revelar_${rareza}`);
        return;
      }
      if (rareza === "legendaria") {
        await descubrirLegendaria(i, li, darVuelta);
        return;
      }
      const naipe = li.querySelector(".sbr-carta");
      const { color } = RAREZA[rareza];
      const punto = centroDe(li);
      if (rareza === "epica") {
        void animar(li, [{ zIndex: 4 }, { zIndex: 4 }], { duration: 1700 });
        sonar("carga_epica");
        for (let k = 0; k < 5; k++) {
          efectos.current?.descargar({ ...punto, color, n: 2, largo: 230 });
          efectos.current?.absorber({ ...punto, colores: RAREZA.epica.chispas, n: 16, radio: 260 });
          if (k === 0) {
            void animar(naipe, tension(7, 12), { duration: 500 });
          }
          await espera(100);
        }
        if (!vivo.current) {
          return;
        }
        fogonazo(color, 0.5, 520);
        sacudir(centro.current, 17, 560);
        efectos.current?.descargar({ ...punto, color, n: 7, largo: 360 });
      } else {
        sonar("giro");
      }
      darVuelta();
      const [vueltasDeMas, escala, dura] = { normal: [0, 1.12, 480], rara: [1, 1.26, 780], epica: [2, 1.5, 1150] }[rareza];
      const gira = animar(naipe, giro(vueltasDeMas, escala), { duration: dura });
      // El golpe de la Épica es el arranque del giro; el de las demás, cuando queda de frente.
      if (rareza !== "epica") {
        await espera(dura * 0.5);
      }
      sonar(`revelar_${rareza}`);
      estallarEn(punto, rareza);
      if (rareza === "rara") {
        sacudir(centro.current, 6, 260);
      }
      await gira;
    },
    [descubrirLegendaria, estallarEn, fogonazo, salidas],
  );

  const descubrirTodas = async () => {
    for (let i = 0; i < salidas.length && vivo.current; i++) {
      if (!vueltas[i]) {
        const descubierta = descubrir(i);
        // Las comunes se pisan entre sí; una Épica o una Legendaria se queda con toda la atención.
        await (salidas[i].carta.rareza === "normal" && !sinMovimiento() ? espera(260) : descubierta);
      }
    }
  };

  const otro = () => {
    detenerCierre();
    enCurso.current.clear();
    setSalidas([]);
    setNivel(0);
    setFase("cerrado");
    setRonda((n) => n + 1);
  };

  if (sobres === null) {
    return <SinCuenta titulo={canje ? "Entra para canjear tu código" : "Gana sobres de cartas"} error={error} />;
  }
  const faltan = vueltas.filter((v) => !v).length;
  const quedan = sobres?.length ?? 0;
  const legendaria = salidas.find((s) => s.carta.rareza === "legendaria")?.carta;
  const luz = RAREZA[ORDEN[nivel]].color;
  const clase = (fase === "cerrado" && sobres?.[0]?.clase) || abierto;
  return (
    <main className="sbr-escena" data-fase={fase} data-estelar={estelar !== null} style={{ "--luz": luz } as CSSProperties}>
      <div className="sbr-cono" aria-hidden="true" />
      <header className="sbr-cabecera">
        <Link href="/game" className="sbr-boton">
          Volver al juego
        </Link>
        {quedan ? <p>{quedan === 1 ? "1 sobre por abrir" : `${quedan} sobres por abrir`}</p> : null}
        {sobres && canje === null && fase === "cerrado" ? (
          <button type="button" className="sbr-boton" onClick={() => setCanje("")}>
            Canjear un código
          </button>
        ) : null}
      </header>

      <div ref={centro} className="sbr-centro">
        {!sobres ? (
          error ? null : (
            <p role="status">Buscando tus sobres…</p>
          )
        ) : canje !== null ? (
          <CanjeTcg
            codigo={canje}
            efectos={efectos}
            fogonazo={fogonazo}
            temblar={temblar}
            alCanjear={(nuevos) => {
              localStorage.removeItem(CLAVE_CODIGO);
              setSobres(nuevos);
            }}
            cerrar={() => {
              // Quien lo cierra no quiere volver a verlo la próxima vez.
              localStorage.removeItem(CLAVE_CODIGO);
              window.history.replaceState(null, "", window.location.pathname);
              setCanje(null);
            }}
          />
        ) : fase === "cartas" ? (
          <>
            <ul ref={mesa} className="sbr-mesa" aria-label="Cartas del sobre">
              {salidas.map((s, i) => (
                <Naipe
                  key={s.carta.codigo}
                  salida={s}
                  i={i}
                  vuelta={vueltas[i]}
                  foco={estelar === i}
                  descubrir={(n) => void descubrir(n)}
                  ver={() => setAmpliada(s.carta)}
                  destacada={s.carta.codigo === destacada?.codigo}
                />
              ))}
            </ul>
            <div className="sbr-acciones">
              {faltan ? (
                <button type="button" className="sbr-boton" onClick={() => void descubrirTodas()}>
                  Descubrir todas
                </button>
              ) : (
                <>
                  {quedan ? (
                    <button type="button" className="sbr-boton sbr-principal" onClick={otro}>
                      Abrir otro sobre
                    </button>
                  ) : null}
                  {legendaria ? (
                    <BotonCartel
                      className="sbr-boton"
                      cartel={{ titulo: "¡Legendaria!", jugador, detalle: `${legendaria.nombre} salió en su sobre`, cartas: [legendaria], colores: ["#ffd27a", "#ff9d4d", "#4ff0c8"] }}
                    />
                  ) : null}
                  <Link href="/game/mazo" className={`sbr-boton ${quedan ? "" : "sbr-principal"}`}>
                    Armar mazo
                  </Link>
                </>
              )}
            </div>
          </>
        ) : quedan || fase !== "cerrado" ? (
          <Sobre key={ronda} abrir={() => void abrir()} fase={fase} nivel={nivel} alRasgar={alRasgar} alCaer={alCaer} destacada={clase === "estandar" ? destacada : null} clase={clase} />
        ) : (
          <div className="sbr-vacio">
            <h1>No te quedan sobres</h1>
            <p>
              Cada victoria en el Duelo Aleatorio te da uno, y también contra la IA en Normal y Difícil. Además suma fragmentos lunares: con {LUNARES_POR_SOBRE} te llevas
              otro.
            </p>
            {cupos ? <CupoSobres {...cupos} /> : null}
            <div className="sbr-acciones">
              <Link href="/game" className="sbr-boton sbr-principal">
                Buscar un Duelo Aleatorio
              </Link>
              <Link href="/game/tienda" className="sbr-boton">
                Ver mis fragmentos
              </Link>
            </div>
          </div>
        )}
        {error ? (
          <p role="alert" className="sbr-error">
            {error}
          </p>
        ) : null}
      </div>

      <details className="sbr-detalle">
        <summary>{clase === "solar" ? "Qué trae un sobre solar" : "Qué trae un sobre"}</summary>
        <p>
          {SOBRES[clase].cartas === 1 ? (
            `Una carta ${RAREZA[clase === "epica" ? "epica" : "legendaria"].nombre}: es el regalo de tu compra en la tienda.`
          ) : (
            <>
              {SOBRES[clase].cartas} cartas distintas, al menos una Rara o mejor. Cada carta es{" "}
              {ORDEN.map((r) => `${RAREZA[r].nombre} (${Math.round(SOBRES[clase].probabilidades[r] * 100)} %)`).join(", ")}. Si pasas {SOBRES_SIN_LEGENDARIA}{" "}
              sobres seguidos sin una Legendaria, el siguiente la trae seguro.
            </>
          )}
          {destacada ? ` Esta semana, cada carta ${RAREZA[destacada.rareza].nombre} es ${destacada.nombre} una de cada ${1 / PARTE_DESTACADA} veces.` : ""} Las cartas de evento, mientras duran
          sus fechas, salen una de cada {1 / PARTE_DE_EVENTO} veces dentro de su rareza. De cada carta puedes juntar las copias que caben en un mazo y una extra, que sirve para mejorarla o para cambiarla por
          fragmentos lunares en el álbum. Una Legendaria no sale repetida mientras te falte alguna otra.
        </p>
      </details>

      <div className="sbr-velo" aria-hidden="true">
        {estelar !== null && vueltas[estelar] ? (
          <>
            <div className="sbr-sol" />
            <div className="sbr-pilar" />
            <p className="sbr-titulo">{"Legendaria ".repeat(6)}</p>
          </>
        ) : null}
      </div>
      <canvas ref={lienzo} className="sbr-chispas" aria-hidden="true" />
      <div ref={destello} className="sbr-fogonazo" aria-hidden="true" />
      {ampliada ? <CartaAmpliada def={ampliada} cerrar={() => setAmpliada(null)} /> : null}
    </main>
  );
}
