// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
"use client";
/**
 * `/game/sobres`: abrir los sobres ganados. El sobre se rasga arrastrando el dedo por él (o con el botón); la luz
 * que sale es del color de su mejor carta, y las cartas llegan boca abajo, la mejor al final.
 *
 * El sorteo es del servidor (`/api/game/sobres`) y ocurre al terminar de rasgar. Si alguien cierra la página a
 * medio descubrir no pierde nada: las cartas ya están en su colección.
 */
import Link from "next/link";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";

import { CARTAS_POR_SOBRE, PROBABILIDADES, SOBRES_SIN_LEGENDARIA } from "@/lib/tcg/coleccion";
import type { DefCarta, Rareza } from "@/lib/tcg/tipos";

import { CartaAmpliada } from "./carta-ampliada";
import { crearChispas } from "./chispas";
import { type ErrorDeCuenta, pedirCuenta, type RespuestaDeCuenta } from "./cuenta-tcg";
import { Dorso, MiniCarta } from "./mini-carta";
import { SinCuenta } from "./sin-cuenta";
import { conectarSonido, detenerCierre, sonar } from "./sonidos";
import "./sobres-tcg.css";

type Salida = { carta: DefCarta; copias: number; nueva: boolean };
type Fase = "cerrado" | "abriendo" | "abierto" | "cartas";

const RAREZA: Record<Rareza, { nombre: string; color: string; chispas: string[] }> = {
  normal: { nombre: "Común", color: "#c9bdf5", chispas: ["#c9bdf5", "#f3efff"] },
  rara: { nombre: "Rara", color: "#4ff0c8", chispas: ["#4ff0c8", "#d9fff5", "#1a9e82"] },
  epica: { nombre: "Épica", color: "#ff5c8a", chispas: ["#ff5c8a", "#ffc2d3", "#b03ef0"] },
  legendaria: { nombre: "Legendaria", color: "#ffd27a", chispas: ["#ffd27a", "#fff6cb", "#ffffff", "#ff9d4d"] },
};
const ORDEN: Rareza[] = ["normal", "rara", "epica", "legendaria"];

const espera = (ms: number) => new Promise<void>((ok) => setTimeout(ok, ms));
const sinMovimiento = () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;

/** El dibujo del sobre. Se pinta dos veces, recortado por la misma línea de rasgado: la tira y el cuerpo. */
function Papel() {
  return (
    <div className="sbr-papel">
      <svg viewBox="0 0 300 440" aria-hidden="true">
        <defs>
          <linearGradient id="sbr-oro" x2=".25" y2="1">
            <stop stopColor="#fffbe2" />
            <stop offset=".4" stopColor="#ffcc65" />
            <stop offset=".6" stopColor="#ffeaa7" />
            <stop offset="1" stopColor="#b35b29" />
          </linearGradient>
          <radialGradient id="sbr-foco" cx=".5" cy=".42" r=".6">
            <stop stopColor="#8d5be0" />
            <stop offset=".55" stopColor="#452a7c" />
            <stop offset="1" stopColor="#1f1140" />
          </radialGradient>
          <pattern id="sbr-prensa" width="6" height="8" patternUnits="userSpaceOnUse">
            <path d="M1.5 0V8" stroke="#fff" strokeOpacity=".28" />
            <path d="M4 0V8" stroke="#0a0412" strokeOpacity=".5" />
          </pattern>
        </defs>
        <rect width="300" height="440" fill="url(#sbr-foco)" />
        {/* Pliegues del papel metalizado. */}
        <path d="M0 96L300 40V74L0 168Z" fill="#fff" opacity=".07" />
        <path d="M0 330L300 210V262L0 420Z" fill="#fff" opacity=".06" />
        <path d="M0 236L300 150V160L0 262Z" fill="#ff5c8a" opacity=".16" />
        <path d="M0 262L300 160V172L0 290Z" fill="#4ff0c8" opacity=".16" />
        {/* Tres cartas que asoman, los colores del abanico del menú. */}
        <g stroke="#120b24" strokeWidth="3">
          <rect x="98" y="150" width="104" height="146" rx="10" fill="#4ff0c8" transform="rotate(-17 150 300)" />
          <rect x="98" y="150" width="104" height="146" rx="10" fill="#ff5c8a" transform="rotate(17 150 300)" />
          <rect x="98" y="142" width="104" height="146" rx="10" fill="url(#sbr-oro)" />
        </g>
        <rect x="106" y="150" width="88" height="130" rx="6" fill="#1b1030" />
        <g fill="none" stroke="url(#sbr-oro)" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round">
          <path d="M122 214A28 28 0 0 1 178 214" />
          <path d="M127 192L124 172L142 184M173 192L176 172L158 184" />
        </g>
        <rect x="115" y="208" width="13" height="26" rx="6" fill="url(#sbr-oro)" />
        <rect x="172" y="208" width="13" height="26" rx="6" fill="url(#sbr-oro)" />
        <path d="M142 205L164 219L142 233Z" fill="#4ff0c8" />
        <rect width="300" height="30" fill="url(#sbr-prensa)" />
        <rect y="410" width="300" height="30" fill="url(#sbr-prensa)" />
      </svg>
      <p className="sbr-marca">VTuberDex</p>
      <p className="sbr-cuantas">{CARTAS_POR_SOBRE} cartas</p>
      <div className="sbr-brillo" />
    </div>
  );
}

function Sobre({ abrir, fase, luz, alRasgar }: Readonly<{ abrir: () => void; fase: Fase; luz: string; alRasgar: () => void }>) {
  const ref = useRef<HTMLDivElement>(null);
  const p = useRef(0);
  const arrastre = useRef<{ x: number; p: number } | null>(null);
  const cuadro = useRef(0);

  const poner = useCallback(
    (valor: number) => {
      if (Math.floor(valor * 14) !== Math.floor(p.current * 14)) {
        alRasgar();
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
        style={{ "--luz": luz } as CSSProperties}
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
        <div className="sbr-haz" aria-hidden="true" />
        <div className="sbr-cuerpo">
          <Papel />
        </div>
        <div className="sbr-rendija" aria-hidden="true" />
        <div className="sbr-tira sbr-suelta">
          <Papel />
        </div>
        <div className="sbr-tira sbr-unida">
          <Papel />
        </div>
      </div>
      {cerrado ? (
        <div className="sbr-abrir">
          <button type="button" className="sbr-boton sbr-principal" onClick={() => llevar(1, abrir)}>
            Abrir sobre
          </button>
          <p>o rásgalo arrastrando de izquierda a derecha</p>
        </div>
      ) : null}
    </div>
  );
}

function Naipe({
  salida,
  i,
  vuelta,
  descubrir,
  ver,
}: Readonly<{ salida: Salida; i: number; vuelta: boolean; descubrir: (i: number) => void; ver: () => void }>) {
  const { carta, copias, nueva } = salida;
  const { nombre, color } = RAREZA[carta.rareza];
  return (
    <li className="sbr-naipe" data-rareza={carta.rareza} data-vuelta={vuelta} style={{ "--color": color } as CSSProperties}>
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
            <span>{nueva ? "Nueva" : `Tienes ${copias}`}</span>
          </>
        ) : null}
      </p>
    </li>
  );
}

export function SobresTcg() {
  /** `undefined` = cargando, `null` = invitado. */
  const [sobres, setSobres] = useState<string[] | null>();
  const [fase, setFase] = useState<Fase>("cerrado");
  const [salidas, setSalidas] = useState<Salida[]>([]);
  const [vueltas, setVueltas] = useState<boolean[]>([]);
  const [ampliada, setAmpliada] = useState<DefCarta | null>(null);
  /** Cada sobre estrena su papel: sin rasgar. */
  const [ronda, setRonda] = useState(0);
  const [estelar, setEstelar] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const lienzo = useRef<HTMLCanvasElement>(null);
  const chispas = useRef<ReturnType<typeof crearChispas> | null>(null);
  const mesa = useRef<HTMLUListElement>(null);
  const vivo = useRef(true);

  useEffect(() => {
    vivo.current = true;
    const soltar = conectarSonido();
    if (lienzo.current && !sinMovimiento()) {
      chispas.current = crearChispas(lienzo.current);
    }
    pedirCuenta<RespuestaDeCuenta>("GET", "/api/game/cuenta")
      .then((r) => vivo.current && setSobres(r.cuenta ? (r.sobres ?? []) : null))
      .catch((e: Error) => vivo.current && setError(e.message));
    return () => {
      vivo.current = false;
      chispas.current?.parar();
      soltar();
    };
  }, []);

  const mejor = salidas.reduce<Rareza>((m, s) => (ORDEN.indexOf(s.carta.rareza) > ORDEN.indexOf(m) ? s.carta.rareza : m), "normal");

  const estallarEn = useCallback((nodo: Element | null | undefined, rareza: Rareza) => {
    const caja = nodo?.getBoundingClientRect();
    if (!caja || !chispas.current) {
      return;
    }
    const centro = { x: caja.left + caja.width / 2, y: caja.top + caja.height / 2 };
    const { chispas: colores } = RAREZA[rareza];
    const [n, fuerza] = { normal: [10, 260], rara: [34, 520], epica: [80, 820], legendaria: [170, 1200] }[rareza];
    chispas.current.estallar({ ...centro, colores, n, fuerza });
    if (rareza === "legendaria") {
      chispas.current.estallar({ ...centro, colores: ["#ffd27a", "#4ff0c8", "#ff5c8a", "#f3efff"], n: 120, fuerza: 1100, papel: true, hacia: "arriba" });
    }
  }, []);

  const alRasgar = useCallback(() => sonar("rasgar"), []);

  const abrir = useCallback(async () => {
    const id = sobres?.[0];
    if (!id) {
      return;
    }
    setError(null);
    setFase("abriendo");
    try {
      const r = await pedirCuenta<{ cartas: Salida[]; sobres: string[] }>("POST", "/api/game/sobres", { id });
      if (!vivo.current) {
        return;
      }
      setSalidas(r.cartas);
      setVueltas(r.cartas.map(() => false));
      setSobres(r.sobres);
      setFase("abierto");
      sonar("sobreAbierto");
      if (!sinMovimiento()) {
        await espera(900);
      }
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
      setError((e as Error).message);
    }
  }, [sobres]);

  // La luz del sobre anuncia la mejor carta con chispas de su color.
  useEffect(() => {
    if (fase === "abierto") {
      const caja = document.querySelector(".sbr-sobre")?.getBoundingClientRect();
      if (caja) {
        chispas.current?.estallar({
          x: caja.left + caja.width / 2,
          y: caja.top + caja.height * 0.12,
          colores: RAREZA[mejor].chispas,
          n: 40 + ORDEN.indexOf(mejor) * 40,
          fuerza: 900,
          hacia: "arriba",
        });
      }
    }
  }, [fase, mejor]);

  // Las cartas salen del sitio donde estaba el sobre y van a su lugar, una detrás de otra.
  useLayoutEffect(() => {
    if (fase !== "cartas" || !mesa.current || sinMovimiento()) {
      return;
    }
    const centro = { x: window.innerWidth / 2, y: window.innerHeight / 2 };
    [...mesa.current.children].forEach((li, i) => {
      const caja = li.getBoundingClientRect();
      const dx = centro.x - (caja.left + caja.width / 2);
      const dy = centro.y - (caja.top + caja.height / 2);
      li.animate?.(
        [
          { transform: `translate(${dx}px, ${dy}px) scale(.55) rotate(${(i - 2) * 4}deg)`, opacity: 0 },
          { transform: `translate(${dx}px, ${dy - 60}px) scale(.8) rotate(${(i - 2) * 7}deg)`, opacity: 1, offset: 0.3 },
          { transform: "none", opacity: 1 },
        ],
        { duration: 720, delay: i * 70, easing: "cubic-bezier(.2,.85,.25,1)", fill: "backwards" },
      );
    });
  }, [fase]);

  /** Da la vuelta a una carta. La Legendaria se lleva al centro con la mesa a oscuras antes de volver a su sitio. */
  const descubrir = useCallback(
    async (i: number) => {
      const rareza = salidas[i].carta.rareza;
      const li = mesa.current?.children[i] as HTMLElement | undefined;
      setVueltas((v) => v.map((x, j) => x || j === i));
      sonar(`revelar_${rareza}`);
      if (sinMovimiento()) {
        return;
      }
      if (rareza === "legendaria" && li?.animate) {
        setEstelar(true);
        const caja = li.getBoundingClientRect();
        const escala = Math.min(2, (window.innerHeight * 0.66) / caja.height, (window.innerWidth * 0.76) / caja.width);
        const alCentro = `translate(${window.innerWidth / 2 - (caja.left + caja.width / 2)}px, ${window.innerHeight / 2 - (caja.top + caja.height / 2)}px) scale(${escala})`;
        const vuelo = li.animate(
          [
            { transform: "none", easing: "cubic-bezier(.3,0,.2,1)" },
            { transform: alCentro, offset: 0.2 },
            { transform: alCentro, offset: 0.82, easing: "cubic-bezier(.5,0,.2,1)" },
            { transform: "none" },
          ],
          { duration: 3000 },
        );
        await espera(560);
        estallarEn(li, rareza);
        await vuelo.finished.catch(() => undefined);
        if (vivo.current) {
          setEstelar(false);
        }
        return;
      }
      await espera(230);
      estallarEn(li, rareza);
    },
    [estallarEn, salidas],
  );

  const descubrirTodas = async () => {
    for (let i = 0; i < salidas.length && vivo.current; i++) {
      if (!vueltas[i]) {
        const giro = descubrir(i);
        await (salidas[i].carta.rareza === "legendaria" ? giro : sinMovimiento() ? undefined : espera(300));
      }
    }
  };

  const otro = () => {
    detenerCierre();
    setSalidas([]);
    setFase("cerrado");
    setRonda((n) => n + 1);
  };

  if (sobres === null) {
    return <SinCuenta titulo="Gana sobres de cartas" error={error} />;
  }
  const faltan = vueltas.filter((v) => !v).length;
  const quedan = sobres?.length ?? 0;
  return (
    <main className="sbr-escena" data-estelar={estelar}>
      <div className="sbr-cono" aria-hidden="true" />
      <header className="sbr-cabecera">
        <Link href="/game" className="sbr-boton">
          Volver al juego
        </Link>
        {quedan ? <p>{quedan === 1 ? "1 sobre por abrir" : `${quedan} sobres por abrir`}</p> : null}
      </header>

      <div className="sbr-centro">
        {!sobres ? (
          error ? null : (
            <p role="status">Buscando tus sobres…</p>
          )
        ) : fase === "cartas" ? (
          <>
            <ul ref={mesa} className="sbr-mesa" aria-label="Cartas del sobre">
              {salidas.map((s, i) => (
                <Naipe key={s.carta.codigo} salida={s} i={i} vuelta={vueltas[i]} descubrir={(n) => void descubrir(n)} ver={() => setAmpliada(s.carta)} />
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
                  <Link href="/game/mazo" className={`sbr-boton ${quedan ? "" : "sbr-principal"}`}>
                    Armar mazo
                  </Link>
                </>
              )}
            </div>
          </>
        ) : quedan || fase !== "cerrado" ? (
          <Sobre key={ronda} abrir={() => void abrir()} fase={fase} luz={RAREZA[mejor].color} alRasgar={alRasgar} />
        ) : (
          <div className="sbr-vacio">
            <h1>No te quedan sobres</h1>
            <p>Cada Duelo Aleatorio que ganas te da uno, también si el rival es la IA.</p>
            <Link href="/game" className="sbr-boton sbr-principal">
              Buscar un Duelo Aleatorio
            </Link>
          </div>
        )}
        {error ? (
          <p role="alert" className="sbr-error">
            {error}
          </p>
        ) : null}
      </div>

      <details className="sbr-detalle">
        <summary>Qué trae un sobre</summary>
        <p>
          {CARTAS_POR_SOBRE} cartas distintas, al menos una Rara o mejor. Cada carta es{" "}
          {ORDEN.map((r) => `${RAREZA[r].nombre} (${Math.round(PROBABILIDADES[r] * 100)} %)`).join(", ")}. Si pasas {SOBRES_SIN_LEGENDARIA}{" "}
          sobres seguidos sin una Legendaria, el siguiente la trae seguro. No salen cartas de las que ya tengas todas las copias que
          caben en un mazo.
        </p>
      </details>

      <div className="sbr-velo" aria-hidden="true" />
      <canvas ref={lienzo} className="sbr-chispas" aria-hidden="true" />
      {ampliada ? <CartaAmpliada def={ampliada} cerrar={() => setAmpliada(null)} /> : null}
    </main>
  );
}
