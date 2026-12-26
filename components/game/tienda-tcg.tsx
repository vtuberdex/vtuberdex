// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
"use client";
/**
 * `/game/tienda`: los fragmentos lunares y solares, cambiarlos por sobres y comprar solares con PayPal.
 *
 * La luna se llena con los lunares: llena, da un sobre. El sol enciende un rayo por cada 50 solares y, al comprar, sube por
 * el cielo cuanto más se elige, hasta pasar por los regalos. Los números están en `shared/tcg-fragmentos.mjs`.
 *
 * Al volver de PayPal (`?pago=vuelta&token=…`) se termina la compra. La dirección se limpia cuando el servidor contesta: desde
 * ahí, lo que quede a medias lo recuerda él (`enElAire`). Pedir el dinero (`cobrar`) solo ocurre al volver de PayPal o con un
 * botón que dice cuánto se paga; mirar cómo va (`leer`) no cobra nada.
 */
import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";

import type { CompraVisible, EstadoDeTienda } from "@/app/game/_servidor/tienda";
import { SOBRES } from "@/lib/tcg/coleccion";
import type { Rareza } from "@/lib/tcg/tipos";
import {
  CENTAVOS_POR_PAQUETE,
  enDolares,
  FRAGMENTOS_POR_SOBRE,
  LUNARES_POR_DIA,
  LUNARES_POR_VICTORIA,
  PAQUETES_MAXIMOS,
  regaloPor,
  REGALOS,
  solaresPor,
  type ClaseDeSobre,
  type TipoDeFragmento,
} from "@/shared/tcg-fragmentos.mjs";
import { TERMINOS_VERSION } from "@/shared/terminos-version.mjs";

import { animar, espera, sinMovimiento } from "./animar";
import { ErrorDeCuenta, type FragmentosEnMenu, pedirCuenta } from "./cuenta-tcg";
import { Papel } from "./papel-sobre";
import { SinCuenta } from "./sin-cuenta";
import { conectarSonido, sonar } from "./sonidos";
import "./tienda-tcg.css";

const RUTA = "/api/game/tienda";
/** La orden que se fue a pagar, por si PayPal volviera sin decir cuál era. */
const CLAVE_ORDEN = "vtd-tcg-compra";
/** Los avisos de compras que no se completaron y ya se leyeron. */
const CLAVE_VISTAS = "vtd-tcg-compras-vistas";
/** Si PayPal no contestó, el cobro puede terminar allí unos segundos después: se espera antes de mirar cómo quedó. */
const ESPERA_COBRO_MS = 4000;
const MAXIMO = CENTAVOS_POR_PAQUETE * PAQUETES_MAXIMOS;
const CARTA = { epica: "una carta Épica", legendaria: "una carta Legendaria" } as const;
const RAREZAS: readonly { id: Rareza; nombre: string }[] = [
  { id: "normal", nombre: "Común" },
  { id: "rara", nombre: "Rara" },
  { id: "epica", nombre: "Épica" },
  { id: "legendaria", nombre: "Legendaria" },
];

const miles = (n: number) => n.toLocaleString("es-CL");
const cuantos = (n: number) => (n === 1 ? "1 sobre" : `${n} sobres`);
const porciento = (n: number) => `${Math.round(n * 100)} %`;
/** Olvida la vuelta de PayPal: recargar o volver atrás ya no la repite. */
function limpiar() {
  sessionStorage.removeItem(CLAVE_ORDEN);
  window.history.replaceState(null, "", window.location.pathname);
}
/** Probabilidad de que en un sobre salga al menos una carta Épica o Legendaria. */
const algunaBuena = (clase: ClaseDeSobre) => {
  const { cartas, probabilidades: p } = SOBRES[clase];
  return 1 - (1 - p.epica - p.legendaria) ** cartas;
};

/** El número que se ve mientras camina hacia el de verdad: así se nota cuánto subió o bajó. */
function useCamino(meta: number, ms = 800): number {
  const [visto, setVisto] = useState(meta);
  const desde = useRef(meta);
  useEffect(() => {
    if (desde.current === meta || sinMovimiento()) {
      desde.current = meta;
      setVisto(meta);
      return;
    }
    const [inicio, salida] = [performance.now(), desde.current];
    let cuadro = requestAnimationFrame(function paso(ahora) {
      const t = Math.min(1, Math.max(0, (ahora - inicio) / ms));
      desde.current = t === 1 ? meta : salida + (meta - salida) * (1 - (1 - t) ** 3);
      setVisto(desde.current);
      if (t < 1) {
        cuadro = requestAnimationFrame(paso);
      }
    });
    return () => cancelAnimationFrame(cuadro);
  }, [meta, ms]);
  return visto;
}

/** La luna con esa parte iluminada (0 = nueva, 1 = llena). */
export function Luna({ parte }: Readonly<{ parte: number }>) {
  const f = Math.min(1, Math.max(0, parte));
  // El borde es media circunferencia; la línea de sombra, media elipse que pasa de un lado al otro a mitad de camino.
  const fase = `M0 -90A90 90 0 0 1 0 90A${Math.abs(1 - 2 * f) * 90} 90 0 0 ${f < 0.5 ? 0 : 1} 0 -90Z`;
  return (
    <svg className="tda-luna" viewBox="-110 -110 220 220" aria-hidden="true" data-llena={f === 1 || undefined}>
      <defs>
        <radialGradient id="tda-luz" cx=".38" cy=".34" r=".8">
          <stop stopColor="#ffffff" />
          <stop offset=".55" stopColor="#d5dcff" />
          <stop offset="1" stopColor="#8f9ce6" />
        </radialGradient>
        <clipPath id="tda-fase">
          <path d={fase} />
        </clipPath>
      </defs>
      <circle r="90" fill="#231c4a" stroke="#8f9ce6" strokeOpacity=".5" strokeWidth="1.5" />
      <g fill="#181238">
        <Mares />
      </g>
      {f > 0 ? (
        <g clipPath="url(#tda-fase)">
          <circle r="90" fill="url(#tda-luz)" />
          <g fill="#7f8bd8" opacity=".42">
            <Mares />
          </g>
        </g>
      ) : null}
    </svg>
  );
}

const Mares = () => (
  <>
    <path d="M-52 -38Q-30 -66 -4 -52Q14 -40 2 -24Q-18 -4 -40 -12Q-62 -20 -52 -38Z" />
    <path d="M18 8Q44 -6 58 14Q62 40 38 48Q14 46 12 26Z" />
    <circle cx="-36" cy="34" r="15" />
    <circle cx="-6" cy="58" r="8" />
    <circle cx="42" cy="-40" r="10" />
    <circle cx="66" cy="-14" r="5" />
  </>
);

const RAYOS_DEL_SOL = 10;

/** El sol, con un rayo encendido por cada décima parte de un sobre. */
export function Sol({ parte }: Readonly<{ parte: number }>) {
  const encendidos = Math.floor(Math.min(1, Math.max(0, parte)) * RAYOS_DEL_SOL + 1e-6);
  return (
    <svg className="tda-sol" viewBox="-110 -110 220 220" aria-hidden="true" data-lleno={encendidos === RAYOS_DEL_SOL || undefined}>
      <defs>
        <radialGradient id="tda-brasa" cx=".42" cy=".38" r=".75">
          <stop stopColor="#fffbe2" />
          <stop offset=".5" stopColor="#ffcf5c" />
          <stop offset="1" stopColor="#ff7a2f" />
        </radialGradient>
      </defs>
      {Array.from({ length: RAYOS_DEL_SOL }, (_, i) => (
        <path key={i} d="M-13 -68L0 -106L13 -68Q0 -74 -13 -68Z" transform={`rotate(${(i * 360) / RAYOS_DEL_SOL})`} fill={i < encendidos ? "#ffc14a" : "#5b2a45"} />
      ))}
      <circle r="58" fill="url(#tda-brasa)" />
    </svg>
  );
}

/** Los fragmentos de un tipo: cuántos hay, cuánto falta y el botón de canjear. `astro` se cambia por el sobre recién hecho. */
function Fragmentos({
  tipo,
  saldo,
  ocupado,
  recien,
  canjear,
  seguir,
  children,
}: Readonly<{ tipo: TipoDeFragmento; saldo: number; ocupado: boolean; recien: boolean; canjear: () => void; seguir: () => void; children: ReactNode }>) {
  const precio = FRAGMENTOS_POR_SOBRE[tipo];
  const visto = useCamino(saldo);
  const parte = visto / precio;
  const sobre = useRef<HTMLDivElement>(null);
  const titulo = useRef<HTMLHeadingElement>(null);
  const cambiar = useRef<HTMLButtonElement>(null);
  const abrir = useRef<HTMLAnchorElement>(null);
  const clase: ClaseDeSobre = tipo === "solar" ? "solar" : "estandar";
  const nombre = tipo === "solar" ? "solares" : "lunares";
  // Los botones se cambian por otros: el foco va al que ocupa su lugar para no perderlo con el teclado.
  const venia = useRef(false);
  useEffect(() => {
    if (recien) {
      abrir.current?.focus({ preventScroll: true });
    } else if (venia.current) {
      (cambiar.current?.disabled ? titulo.current : cambiar.current)?.focus({ preventScroll: true });
    }
    venia.current = recien;
  }, [recien]);
  useEffect(() => {
    if (recien && !sinMovimiento()) {
      sonar("caeSobre");
      void animar(
        sobre.current,
        [
          { transform: "translateY(0) scale(.1) rotate(-220deg)", opacity: 0, easing: "cubic-bezier(.1,.8,.3,1)" },
          { transform: "translateY(-14%) scale(1.12) rotate(6deg)", opacity: 1, offset: 0.62, easing: "ease-in" },
          { transform: "none", opacity: 1 },
        ],
        { duration: 760, fill: "backwards" },
      );
    }
  }, [recien]);
  return (
    <section className="tda-astro" data-tipo={tipo} aria-labelledby={`tda-${tipo}`}>
      <div className="tda-cielo">
        {recien ? (
          <div ref={sobre} className="tda-sobre">
            <Papel clase={clase} />
          </div>
        ) : tipo === "lunar" ? (
          <Luna parte={parte} />
        ) : (
          <Sol parte={parte} />
        )}
      </div>
      <h2 id={`tda-${tipo}`} ref={titulo} tabIndex={-1}>
        Fragmentos {nombre}
      </h2>
      <p role="status" className="sr-only">
        {recien ? `Conseguiste un sobre${tipo === "solar" ? " solar" : ""}. Te quedan ${miles(saldo)} fragmentos ${nombre}.` : ""}
      </p>
      <p className="tda-saldo">
        <b>{miles(Math.round(visto))}</b>
        {saldo < precio && saldo >= 0 ? <span>de {precio}</span> : null}
      </p>
      {recien ? (
        <div className="tda-botones">
          <Link ref={abrir} href="/game/sobres" className="tda-boton">
            Abrir mis sobres
          </Link>
          <button type="button" className="tda-boton" data-suave onClick={seguir}>
            Seguir aquí
          </button>
        </div>
      ) : (
        <button ref={cambiar} type="button" className="tda-boton" disabled={ocupado || saldo < precio} onClick={canjear}>
          Cambiar {precio} por {tipo === "solar" ? "un sobre solar" : "un sobre"}
        </button>
      )}
      <div className="tda-nota">{children}</div>
    </section>
  );
}

/** Altura del sol (0 a 1) cuando se ha recorrido esa parte del camino: sale rápido y arriba se frena. */
const altura = (t: number) => Math.sin((t * Math.PI) / 2);
const enElCielo = (centavos: number) => (centavos - CENTAVOS_POR_PAQUETE) / (MAXIMO - CENTAVOS_POR_PAQUETE);
const CAMINO = `M${Array.from({ length: 33 }, (_, i) => `${(i / 32) * 100} ${100 - altura(i / 32) * 100}`).join("L")}`;

function Comprar({ ocupado, pagar, pruebas }: Readonly<{ ocupado: boolean; pagar: (centavos: number) => void; pruebas: boolean }>) {
  const [centavos, setCentavos] = useState(CENTAVOS_POR_PAQUETE * 2);
  const [acepta, setAcepta] = useState(false);
  const solares = solaresPor(centavos);
  const regalo = regaloPor(centavos);
  const siguiente = [...REGALOS].reverse().find((r) => r.desde > centavos);
  const t = enElCielo(centavos);
  const sitio = (parte: number) => ({ "--x": parte, "--y": altura(parte) }) as CSSProperties;
  return (
    <section className="tda-comprar" style={{ "--t": t } as CSSProperties} aria-labelledby="tda-comprar">
      <h2 id="tda-comprar">Comprar fragmentos solares</h2>
      {pruebas ? <p className="tda-pruebas">Modo de pruebas: PayPal usa dinero de mentira.</p> : null}
      <div className="tda-amanecer">
        <div className="tda-boveda" aria-hidden="true">
          <svg viewBox="0 0 100 100" preserveAspectRatio="none">
            <path d={CAMINO} />
          </svg>
          {REGALOS.map((r) => (
            <span key={r.carta} className="tda-hito" data-ganado={centavos >= r.desde || undefined} style={sitio(enElCielo(r.desde))}>
              <span>
                <Papel clase={r.carta} />
              </span>
            </span>
          ))}
          <span className="tda-astro-rey" style={sitio(t)} />
        </div>
        <input
          type="range"
          min={CENTAVOS_POR_PAQUETE}
          max={MAXIMO}
          step={CENTAVOS_POR_PAQUETE}
          value={centavos}
          onChange={(e) => setCentavos(Number(e.target.value))}
          aria-label="Cuánto quieres comprar"
          aria-valuetext={`${enDolares(centavos)}, ${solares} fragmentos solares`}
        />
        <p className="tda-extremos" aria-hidden="true">
          <span>{enDolares(CENTAVOS_POR_PAQUETE)}</span>
          <span>{enDolares(MAXIMO)}</span>
        </p>
      </div>
      <div className="tda-pedido">
        <p className="tda-precio">{enDolares(centavos)}</p>
        <div aria-live="polite">
          <p className="tda-lleva">
            <b>{miles(solares)} fragmentos solares</b>, para {cuantos(solares / FRAGMENTOS_POR_SOBRE.solar)} {solares === FRAGMENTOS_POR_SOBRE.solar ? "solar" : "solares"}
          </p>
          <p>
            {regalo ? (
              <>
                De regalo, <b>{CARTA[regalo.carta]}</b> y {cuantos(regalo.sobres)} estándar.
              </>
            ) : null}{" "}
            {siguiente ? `Desde ${enDolares(siguiente.desde)}, ${CARTA[siguiente.carta]} y ${cuantos(siguiente.sobres)} estándar${regalo ? " en su lugar" : " de regalo"}.` : null}
          </p>
        </div>
        <div className="tda-pagar">
          <label>
            <input type="checkbox" checked={acepta} onChange={(e) => setAcepta(e.target.checked)} />
            <span>
              Tengo 18 años o más y acepto los{" "}
              <a href="/terminos#tienda" target="_blank" rel="noreferrer">
                términos de la tienda
              </a>
            </span>
          </label>
          <button type="button" className="tda-boton" disabled={ocupado || !acepta} onClick={() => pagar(centavos)}>
            Pagar {enDolares(centavos)} con PayPal
          </button>
        </div>
      </div>
      <p className="tda-letra">
        Los fragmentos llegan a tu cuenta al terminar el pago. No valen dinero y no se pueden pasar a otra cuenta. Para jugar no hace falta comprar nada: todas las cartas
        salen también en los sobres que se ganan jugando.
      </p>
    </section>
  );
}

function Probabilidades() {
  return (
    <section className="tda-tabla" aria-labelledby="tda-probabilidades">
      <h2 id="tda-probabilidades">Qué puede salir en cada carta</h2>
      <table>
        <thead>
          <tr>
            <td />
            <th scope="col">Sobre estándar</th>
            <th scope="col">Sobre solar</th>
          </tr>
        </thead>
        <tbody>
          {RAREZAS.map(({ id, nombre }) => (
            <tr key={id} data-rareza={id}>
              <th scope="row">{nombre}</th>
              {(["estandar", "solar"] as const).map((clase) => (
                <td key={clase} style={{ "--parte": SOBRES[clase].probabilidades[id] } as CSSProperties}>
                  {porciento(SOBRES[clase].probabilidades[id])}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <p>
        Los dos traen {SOBRES.solar.cartas} cartas y al menos una Rara o mejor. Sale alguna Épica o Legendaria en {Math.round(algunaBuena("solar") * 10)} de cada 10 sobres
        solares y en {Math.round(algunaBuena("estandar") * 10)} de cada 10 estándar.
      </p>
    </section>
  );
}

/** La compra recién terminada, con lo que llegó. */
function Recibo({ compra, cerrar }: Readonly<{ compra: CompraVisible; cerrar: () => void }>) {
  const cosas = useRef<HTMLDivElement>(null);
  useEffect(() => {
    sonar("revelar_legendaria");
    if (sinMovimiento()) {
      return;
    }
    [...(cosas.current?.children ?? [])].forEach((nodo, i) => {
      void animar(
        nodo,
        [
          { transform: "translateY(-60dvh) rotate(-40deg) scale(1.4)", opacity: 0, easing: "cubic-bezier(.5,0,.9,.6)" },
          { transform: "translateY(4%) scale(1.08, .92)", opacity: 1, offset: 0.7, easing: "ease-out" },
          { transform: "none", opacity: 1 },
        ],
        { duration: 720, delay: 160 + i * 170, fill: "backwards" },
      ).then(() => sonar("aterriza"));
    });
  }, []);
  const sobres: ClaseDeSobre[] = [...(compra.carta ? [compra.carta] : []), ...Array<ClaseDeSobre>(compra.sobres).fill("estandar")];
  return (
    <section className="tda-recibo" role="status">
      <div ref={cosas} className="tda-cosas" aria-hidden="true">
        <div>
          <Sol parte={1} />
        </div>
        {sobres.map((clase, i) => (
          <div key={i} className="tda-sobre">
            <Papel clase={clase} />
          </div>
        ))}
      </div>
      <h2>Recibiste {miles(compra.fragmentos)} fragmentos solares</h2>
      <p>
        {compra.carta ? `Y de regalo, ${CARTA[compra.carta]} y ${cuantos(compra.sobres)} estándar, que ya están con tus sobres. ` : ""}Pagaste {enDolares(compra.centavos)}.
      </p>
      <div className="tda-botones">
        {sobres.length ? (
          <Link href="/game/sobres" className="tda-boton">
            Abrir mis sobres
          </Link>
        ) : null}
        <button type="button" className="tda-boton" data-suave={sobres.length > 0 || undefined} onClick={cerrar}>
          Ver mis fragmentos
        </button>
      </div>
    </section>
  );
}

/** Cómo va una compra que no terminó en el recibo. */
function AvisoDeCompra({
  compra: { estado, centavos, fragmentos, carta, sobres },
  comprobar,
  cobrar,
  cerrar,
}: Readonly<{ compra: CompraVisible; comprobar: () => void; cobrar: () => void; cerrar: () => void }>) {
  const importe = enDolares(centavos);
  const boton = (texto: string, hacer: () => void) => (
    <button type="button" className="tda-boton" data-suave onClick={hacer}>
      {texto}
    </button>
  );
  return (
    <p className="tda-aviso" role="status">
      {estado === "pagada" ? (
        `Llegó tu compra de ${importe}: ${miles(fragmentos)} fragmentos solares${carta ? `, ${CARTA[carta]} y ${cuantos(sobres)}` : ""}.`
      ) : estado === "pendiente" ? (
        `PayPal tiene en revisión tu pago de ${importe}. Tus fragmentos llegarán solos cuando lo apruebe.`
      ) : estado === "sin_cobrar" ? (
        <>
          Aprobaste un pago de {importe} en PayPal, pero no llegó a cobrarse. Si lo dejas así, no pagas nada.
          {boton(`Pagar ${importe} ahora`, cobrar)}
        </>
      ) : estado === "revertida" ? (
        <>
          Tu pago de {importe} no se completó o PayPal lo devolvió, así que no llegaron fragmentos.
          {boton("Entendido", cerrar)}
        </>
      ) : (
        <>
          Todavía no sabemos si se cobró tu pago de {importe}. No pagues otra vez.
          {boton("Comprobar otra vez", comprobar)}
        </>
      )}
    </p>
  );
}

export function TiendaTcg() {
  /** `undefined` = cargando, `null` = sin sesión. */
  const [tienda, setTienda] = useState<EstadoDeTienda | null>();
  const [ocupado, setOcupado] = useState(false);
  const [confirmando, setConfirmando] = useState(false);
  const [recien, setRecien] = useState<TipoDeFragmento | null>(null);
  const [recibo, setRecibo] = useState<CompraVisible | null>(null);
  const [aviso, setAviso] = useState<{ malo: boolean; texto: string } | null>(null);

  /** Volvió de PayPal sin sesión: su compra lo espera en la tienda. */
  const [sinTerminar, setSinTerminar] = useState(false);
  const [vistas, setVistas] = useState<string[]>([]);

  const fallar = useCallback((e: unknown) => {
    if ((e as ErrorDeCuenta).status === 401) {
      setTienda(null);
    }
    setAviso({ malo: true, texto: e instanceof ErrorDeCuenta ? e.message : "No hay conexión. Vuelve a intentarlo en un momento." });
  }, []);
  const leer = useCallback(
    () =>
      pedirCuenta<EstadoDeTienda>("GET", RUTA).then(
        (t) => {
          setTienda(t);
          return t;
        },
        (e) => {
          fallar(e);
          return null;
        },
      ),
    [fallar],
  );

  /** Pide el dinero de una compra ya aprobada y enseña lo que llegó. `true` si el servidor contestó: ya la recuerda él. */
  const cobrar = useCallback(
    async (orden: string): Promise<boolean> => {
      setConfirmando(true);
      setAviso(null);
      try {
        const r = await pedirCuenta<{ compra: CompraVisible; tienda: EstadoDeTienda }>("POST", RUTA, { cobrar: orden });
        setTienda(r.tienda);
        if (r.compra.estado === "pagada") {
          setAviso(null);
          setRecibo(r.compra);
        } else if (r.compra.estado === "revertida") {
          setAviso({ malo: true, texto: "Ese pago no se completó o se devolvió, así que no hay fragmentos." });
        }
        return true;
      } catch (e) {
        if (!(e instanceof ErrorDeCuenta)) {
          setAviso({ malo: true, texto: "Se cortó la conexión antes de terminar tu pago. Recarga esta página para terminarlo: no se cobra dos veces." });
          return false;
        }
        if (e.status === 401) {
          fallar(e);
          setSinTerminar(true);
          return false;
        }
        if (e.status === 503) {
          await espera(ESPERA_COBRO_MS);
        }
        const compra = (await leer())?.enElAire.find((c) => c.orden === orden);
        if (compra?.estado === "pagada") {
          setRecibo(compra);
        } else if (!compra || e.status !== 503) {
          // Si no se sabe cómo acabó, el aviso de la propia compra dice más que este.
          fallar(e);
        }
        return true;
      } finally {
        setConfirmando(false);
      }
    },
    [fallar, leer],
  );

  const comprobar = async () => {
    setConfirmando(true);
    setAviso(null);
    await leer();
    setConfirmando(false);
  };
  const cerrarAviso = (orden: string) => {
    const nuevas = [...vistas, orden].slice(-20);
    localStorage.setItem(CLAVE_VISTAS, JSON.stringify(nuevas));
    setVistas(nuevas);
  };

  const empezo = useRef(false);
  useEffect(() => {
    const soltar = conectarSonido();
    if (!empezo.current) {
      empezo.current = true;
      const consulta = new URLSearchParams(window.location.search);
      const pago = consulta.get("pago");
      const orden = consulta.get("token") ?? sessionStorage.getItem(CLAVE_ORDEN);
      try {
        const guardadas: unknown = JSON.parse(localStorage.getItem(CLAVE_VISTAS) ?? "[]");
        setVistas(Array.isArray(guardadas) ? guardadas.map(String) : []);
      } catch {
        localStorage.removeItem(CLAVE_VISTAS);
      }
      if (pago === "vuelta" && orden) {
        void cobrar(orden).then((contesto) => contesto && limpiar());
      } else {
        if (pago) {
          setAviso({ malo: false, texto: "Saliste de PayPal sin pagar. No se te cobró nada." });
          limpiar();
        }
        void leer();
      }
    }
    return soltar;
  }, [cobrar, leer]);

  const canjear = async (tipo: TipoDeFragmento) => {
    if (!tienda) {
      return;
    }
    setOcupado(true);
    setAviso(null);
    try {
      setTienda(await pedirCuenta<EstadoDeTienda>("POST", RUTA, { canjear: tipo, tenia: tienda.saldo[tipo] }));
      setRecien(tipo);
    } catch (e) {
      fallar(e);
      if ((e as ErrorDeCuenta).status === 409) {
        await leer();
      }
    } finally {
      setOcupado(false);
    }
  };

  const pagar = async (centavos: number) => {
    setOcupado(true);
    setAviso(null);
    try {
      const { orden, ir } = await pedirCuenta<{ orden: string; ir: string }>("POST", RUTA, { comprar: centavos, terminos: TERMINOS_VERSION });
      // Volver atrás hasta aquí no puede repetir la compra anterior.
      limpiar();
      sessionStorage.setItem(CLAVE_ORDEN, orden);
      // Sigue ocupado: la página se va a PayPal.
      window.location.assign(ir);
    } catch (e) {
      fallar(e);
      setOcupado(false);
    }
  };
  // Volver atrás desde PayPal enseña la página como se dejó, con el botón bloqueado.
  useEffect(() => {
    const alVolver = (e: PageTransitionEvent) => e.persisted && setOcupado(false);
    window.addEventListener("pageshow", alVolver);
    return () => window.removeEventListener("pageshow", alVolver);
  }, []);

  if (tienda === null) {
    return sinTerminar ? (
      <SinCuenta titulo="Entra para terminar tu compra" error="Tu pago todavía no se cobró. Entra con tu ficha y vuelve a la tienda en las próximas 24 horas para terminarlo." />
    ) : (
      <SinCuenta titulo="Entra para ver tus fragmentos" error={aviso?.texto} />
    );
  }
  const porAbrir = tienda?.sobres.length ?? 0;
  return (
    <main className="tda">
      <header className="tda-cabecera">
        <Link href="/game">Volver al juego</Link>
        <h1 className="font-[family-name:var(--font-knewave)]">Tienda</h1>
        {porAbrir ? <Link href="/game/sobres">{porAbrir === 1 ? "1 sobre por abrir" : `${porAbrir} sobres por abrir`}</Link> : <span />}
      </header>

      {aviso ? (
        <p role={aviso.malo ? "alert" : "status"} className="tda-aviso" data-malo={aviso.malo || undefined}>
          {aviso.texto}
        </p>
      ) : null}
      {confirmando ? (
        <p role="status" className="tda-aviso">
          Confirmando tu pago con PayPal…
        </p>
      ) : null}
      {confirmando
        ? null
        : tienda?.enElAire
            .filter((c) => c.orden !== recibo?.orden && !(c.estado === "revertida" && vistas.includes(c.orden)))
            .map((c) => (
              <AvisoDeCompra key={c.orden} compra={c} comprobar={() => void comprobar()} cobrar={() => void cobrar(c.orden)} cerrar={() => cerrarAviso(c.orden)} />
            ))}

      {!tienda ? (
        aviso?.malo || confirmando ? null : (
          <p role="status" className="tda-aviso">
            Buscando tus fragmentos…
          </p>
        )
      ) : recibo ? (
        <Recibo compra={recibo} cerrar={() => setRecibo(null)} />
      ) : (
        <>
          <div className="tda-astros">
            <Fragmentos tipo="lunar" saldo={tienda.saldo.lunar} ocupado={ocupado} recien={recien === "lunar"} canjear={() => void canjear("lunar")} seguir={() => setRecien(null)}>
              <p>
                Cada victoria en el Duelo Aleatorio te da {LUNARES_POR_VICTORIA.persona}; contra la IA, {LUNARES_POR_VICTORIA.dificil}, {LUNARES_POR_VICTORIA.ia} o{" "}
                {LUNARES_POR_VICTORIA.facil} en Difícil, Normal o Fácil. Los retos a un amigo no suman.
              </p>
              <p>
                {tienda.lunaresDeHoy >= LUNARES_POR_DIA
                  ? `Ya ganaste los ${LUNARES_POR_DIA} que caben en 24 horas. Vuelve más tarde por más.`
                  : `En las últimas 24 horas ganaste ${tienda.lunaresDeHoy} de ${LUNARES_POR_DIA}.`}
              </p>
            </Fragmentos>
            <Fragmentos tipo="solar" saldo={tienda.saldo.solar} ocupado={ocupado} recien={recien === "solar"} canjear={() => void canjear("solar")} seguir={() => setRecien(null)}>
              <p>
                El sobre solar trae más Épicas: {porciento(SOBRES.solar.probabilidades.epica)} por carta en vez de {porciento(SOBRES.estandar.probabilidades.epica)}.
              </p>
              {tienda.saldo.solar < 0 ? (
                <p>Debes {miles(-tienda.saldo.solar)} porque se devolvió el dinero de una compra ya gastada.</p>
              ) : tienda.venta === "apagada" ? (
                <p>La venta no está abierta por ahora.</p>
              ) : (
                <p>
                  Se compran aquí abajo, desde {enDolares(CENTAVOS_POR_PAQUETE)}.
                </p>
              )}
            </Fragmentos>
          </div>
          {tienda.venta === "apagada" ? null : <Comprar ocupado={ocupado} pagar={(c) => void pagar(c)} pruebas={tienda.venta === "pruebas"} />}
          <Probabilidades />
        </>
      )}
    </main>
  );
}

/** La entrada desde el menú, con lo que se tiene. */
export function AccesoTienda({ fragmentos: { lunar, solar, venta } }: Readonly<{ fragmentos: FragmentosEnMenu }>) {
  const alcanza = lunar >= FRAGMENTOS_POR_SOBRE.lunar ? "lunar" : solar >= FRAGMENTOS_POR_SOBRE.solar ? "solar" : null;
  return (
    <Link href="/game/tienda" className="tda-acceso" data-lista={alcanza !== null || undefined}>
      <Luna parte={lunar / FRAGMENTOS_POR_SOBRE.lunar} />
      <strong>Tienda</strong>
      <small>
        {alcanza
          ? `Tus fragmentos ya alcanzan para un sobre${alcanza === "solar" ? " solar" : ""}`
          : `Tienes ${lunar} de ${FRAGMENTOS_POR_SOBRE.lunar} fragmentos lunares${venta || solar ? ` y ${miles(solar)} solares` : ""}`}
      </small>
    </Link>
  );
}
