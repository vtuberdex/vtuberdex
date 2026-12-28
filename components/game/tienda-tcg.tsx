// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
"use client";
/**
 * `/game/tienda`: los lunares se cambian por sobres; los solares, que se compran con PayPal, por cosméticos a precio fijo.
 *
 * La luna se llena con los lunares: llena, da un sobre. El sol enciende un rayo por cada 50 solares y, al comprar, sube por
 * el cielo cuanto más se elige. Los números están en `shared/tcg-fragmentos.mjs` y los cosméticos, en
 * `shared/tcg-cosmeticos.mjs`.
 *
 * Al volver de PayPal (`?pago=vuelta&token=…`) se termina la compra. La dirección se limpia cuando el servidor contesta: desde
 * ahí, lo que quede a medias lo recuerda él (`enElAire`). Pedir el dinero (`cobrar`) solo ocurre al volver de PayPal o con un
 * botón que dice cuánto se paga; mirar cómo va (`leer`) no cobra nada.
 */
import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { flushSync } from "react-dom";

import type { CompraVisible, EstadoDeTienda } from "@/app/game/_servidor/tienda";
import { SOBRES } from "@/lib/tcg/coleccion";
import type { Rareza } from "@/lib/tcg/tipos";
import { COLECCIONES, cosmeticoPorId, PRECIO_DE_COSMETICO, TIPOS_DE_COSMETICO, type Cosmetico } from "@/shared/tcg-cosmeticos.mjs";
import { CENTAVOS_POR_PAQUETE, enDolares, LUNARES_POR_DIA, LUNARES_POR_SOBRE, LUNARES_POR_VICTORIA, PAQUETES_MAXIMOS, solaresPor } from "@/shared/tcg-fragmentos.mjs";
import { TERMINOS_VERSION } from "@/shared/terminos-version.mjs";

import { animar, espera, sinMovimiento } from "./animar";
import { ErrorDeCuenta, type FragmentosEnMenu, pedirCuenta } from "./cuenta-tcg";
import { ConMarco } from "./marco-tcg";
import { Dorso, FondoDeTablero } from "./mini-carta";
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
const RAREZAS: readonly { id: Rareza; nombre: string }[] = [
  { id: "normal", nombre: "Común" },
  { id: "rara", nombre: "Rara" },
  { id: "epica", nombre: "Épica" },
  { id: "legendaria", nombre: "Legendaria" },
];

const miles = (n: number) => n.toLocaleString("es-CL");
const porciento = (n: number) => `${Math.round(n * 100)} %`;
/** Olvida la vuelta de PayPal: recargar o volver atrás ya no la repite. */
function limpiar() {
  sessionStorage.removeItem(CLAVE_ORDEN);
  window.history.replaceState(null, "", window.location.pathname);
}
/** Probabilidad de que en un sobre salga al menos una carta Épica o Legendaria. */
const algunaBuena = () => {
  const { cartas, probabilidades: p } = SOBRES.estandar;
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

/** El sol, con un rayo encendido por cada décima parte de lo que cuesta un marco, un reverso o un tablero. */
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

/** La luna y sus lunares, que se cambian por un sobre. Recién cambiados, el sobre ocupa el sitio de la luna. */
function Lunares({ saldo, ocupado, recien, canjear, seguir, children }: Readonly<{ saldo: number; ocupado: boolean; recien: boolean; canjear: () => void; seguir: () => void; children: ReactNode }>) {
  const visto = useCamino(saldo);
  const sobre = useRef<HTMLDivElement>(null);
  const titulo = useRef<HTMLHeadingElement>(null);
  const cambiar = useRef<HTMLButtonElement>(null);
  const abrir = useRef<HTMLAnchorElement>(null);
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
    <section className="tda-astro" data-tipo="lunar" aria-labelledby="tda-lunar">
      <div className="tda-cielo">
        {recien ? (
          <div ref={sobre} className="tda-sobre">
            <Papel clase="estandar" />
          </div>
        ) : (
          <Luna parte={visto / LUNARES_POR_SOBRE} />
        )}
      </div>
      <h2 id="tda-lunar" ref={titulo} tabIndex={-1}>
        Fragmentos lunares
      </h2>
      <p role="status" className="sr-only">
        {recien ? `Conseguiste un sobre. Te quedan ${miles(saldo)} fragmentos lunares.` : ""}
      </p>
      <p className="tda-saldo">
        <b>{miles(Math.round(visto))}</b>
        {saldo < LUNARES_POR_SOBRE ? <span>de {LUNARES_POR_SOBRE}</span> : null}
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
        <button ref={cambiar} type="button" className="tda-boton" disabled={ocupado || saldo < LUNARES_POR_SOBRE} onClick={canjear}>
          Cambiar {LUNARES_POR_SOBRE} por un sobre
        </button>
      )}
      <div className="tda-nota">{children}</div>
    </section>
  );
}

function Solares({ saldo, children }: Readonly<{ saldo: number; children: ReactNode }>) {
  const visto = useCamino(saldo);
  return (
    <section className="tda-astro" data-tipo="solar" aria-labelledby="tda-solar">
      <div className="tda-cielo">
        <Sol parte={visto / PRECIO_DE_COSMETICO.marco} />
      </div>
      <h2 id="tda-solar">Fragmentos solares</h2>
      <p className="tda-saldo">
        <b>{miles(Math.round(visto))}</b>
      </p>
      <a href="#tda-cosmeticos" className="tda-boton">
        Ver los cosméticos
      </a>
      <div className="tda-nota">{children}</div>
    </section>
  );
}

type Acciones = {
  ocupado: boolean;
  comprar: (c: Cosmetico) => Promise<boolean>;
  /** Llevarlo puesto o, con `null`, quitárselo. */
  llevar: (c: Cosmetico, id: string | null) => Promise<boolean>;
  /** Ir a comprar los solares que faltan; sin él, la venta está cerrada. */
  conseguir?: (solares: number) => void;
};

/** Lleva la vista y el foco a un título de la página. */
const irA = (id: string) => {
  const titulo = document.getElementById(id);
  titulo?.scrollIntoView({ behavior: sinMovimiento() ? "auto" : "smooth" });
  titulo?.focus({ preventScroll: true });
};

const SIN_DOBLE_CLIC_MS = 450;

const nombreDe = ({ tipo, nombre }: Cosmetico) => (tipo === "titulo" ? `Título «${nombre}»` : nombre);

/** Una pieza en la lista de su colección: qué cuesta y el botón que toca. Gastar solares pide confirmarlo. */
function Pieza({ pieza, tienda, acciones: { ocupado, comprar, llevar, conseguir }, lucir }: Readonly<{ pieza: Cosmetico; tienda: EstadoDeTienda; acciones: Acciones; lucir: () => void }>) {
  const [preguntando, setPreguntando] = useState(false);
  const boton = useRef<HTMLButtonElement>(null);
  const si = useRef<HTMLButtonElement>(null);
  const titulo = useRef<HTMLHeadingElement>(null);
  /** El foco vuelve al botón solo si la pregunta la cerró quien la contestó, y no se ha ido a otra parte mientras. */
  const contestada = useRef(false);
  useEffect(() => {
    if (preguntando) {
      si.current?.focus({ preventScroll: true });
    } else if (contestada.current && (document.activeElement ?? document.body) === document.body) {
      (boton.current?.disabled ? titulo : boton).current?.focus({ preventScroll: true });
    }
    contestada.current = false;
  }, [preguntando]);
  /** La pregunta sale donde estaba el botón: el segundo toque de un doble clic no la contesta. */
  const desde = useRef(0);
  const preguntar = () => {
    desde.current = Date.now();
    setPreguntando(true);
  };
  const contestar = (seguir: () => void) => () => {
    if (Date.now() - desde.current >= SIN_DOBLE_CLIC_MS) {
      contestada.current = true;
      seguir();
    }
  };
  const { id, tipo, precio } = pieza;
  const nombre = nombreDe(pieza);
  const suyo = tienda.cosmeticos.includes(id);
  const puesto = tienda.puesto[tipo] === id;
  /** Una devolución ya gastada: lo comprado no se puede usar hasta cubrirla, pero no se vuelve a pagar. */
  const retenido = suyo && tienda.saldo.solar < 0;
  const faltan = (suyo ? 0 : precio) - tienda.saldo.solar;
  // Comprar otra pieza puede dejar esta pregunta abierta sin saldo que gastar.
  if (preguntando && faltan > 0) {
    setPreguntando(false);
  }
  const hacer = async (algo: Promise<boolean>) => {
    if (await algo) {
      lucir();
    }
  };
  return (
    // Dejar Enter apretado no puede ir contestando lo que va saliendo.
    <li data-tipo={tipo} data-puesto={puesto || undefined} onKeyDown={(e) => e.repeat && e.key === "Enter" && e.preventDefault()}>
      <h4 ref={titulo} tabIndex={-1}>
        {nombre}
      </h4>
      <p>{puesto ? "Lo llevas puesto" : retenido ? "Es tuyo: vuelve cuando cubras lo que debes" : suyo ? "Es tuyo" : preguntando ? `Te quedarán ${miles(tienda.saldo.solar - precio)}` : `${precio} solares`}</p>
      {suyo && !(retenido && conseguir) ? (
        // `aria-disabled` y no `disabled`, que soltaría el foco en cada toque.
        <button
          ref={boton}
          type="button"
          className="tda-boton"
          data-suave={puesto || undefined}
          disabled={retenido}
          aria-disabled={ocupado || undefined}
          onClick={() => {
            if (!ocupado) {
              void hacer(llevar(pieza, puesto ? null : id));
            }
          }}
        >
          {puesto ? "Quitármelo" : "Ponérmelo"}
        </button>
      ) : preguntando ? (
        <div className="tda-seguro">
          <button
            ref={si}
            type="button"
            className="tda-boton"
            disabled={ocupado}
            aria-label={`Gastar ${precio} solares en ${nombre}`}
            onClick={contestar(() => void hacer(comprar(pieza)).then(() => setPreguntando(false)))}
          >
            Gastar {precio}
          </button>
          <button type="button" className="tda-boton" data-suave disabled={ocupado} onClick={contestar(() => setPreguntando(false))}>
            No
          </button>
        </div>
      ) : faltan > 0 && conseguir ? (
        <button ref={boton} type="button" className="tda-boton" data-suave onClick={() => conseguir(faltan)} aria-label={`Conseguir los ${miles(faltan)} solares que faltan para ${retenido ? "recuperar " : ""}${nombre}`}>
          Faltan {miles(faltan)}
        </button>
      ) : (
        <button ref={boton} type="button" className="tda-boton" disabled={ocupado || faltan > 0} onClick={preguntar} aria-label={`Comprar ${nombre}`}>
          Comprar
        </button>
      )}
    </li>
  );
}

/** Una colección: la escena con todo puesto y, al lado, sus cuatro piezas. Mirar una en la lista la destaca en la escena. */
function Coleccion({ coleccion: { id, nombre, titulo }, tienda, acciones }: Readonly<{ coleccion: (typeof COLECCIONES)[number]; tienda: EstadoDeTienda; acciones: Acciones }>) {
  const escena = useRef<HTMLDivElement>(null);
  const piezas = TIPOS_DE_COSMETICO.map((tipo) => cosmeticoPorId(`${tipo}:${id}`)).filter((c) => c !== null);
  const lucir = (tipo: string) => () => {
    sonar("aterriza");
    if (!sinMovimiento()) {
      void animar(
        escena.current?.querySelector<HTMLElement>(`[data-tipo=${tipo}]`) ?? null,
        [{ scale: 1 }, { scale: 1.1, filter: "brightness(1.5)", offset: 0.3 }, { scale: 0.98, offset: 0.7 }, { scale: 1 }],
        { duration: 620, easing: "ease-out" },
      );
    }
  };
  return (
    <section className="tda-coleccion" data-coleccion={id} aria-labelledby={`tda-${id}`}>
      <div ref={escena} className="tda-escena" aria-hidden="true">
        <span data-tipo="tablero">
          <FondoDeTablero tablero={`tablero:${id}`} />
        </span>
        <span data-tipo="marco">
          <ConMarco marco={`marco:${id}`}>
            <Dorso />
          </ConMarco>
        </span>
        <span data-tipo="reverso">
          <Dorso reverso={`reverso:${id}`} />
        </span>
        <span data-tipo="titulo">{titulo}</span>
      </div>
      <div className="tda-lista">
        <h3 id={`tda-${id}`}>{nombre}</h3>
        <ul>
          {piezas.map((c) => (
            <Pieza key={c.id} pieza={c} tienda={tienda} acciones={acciones} lucir={lucir(c.tipo)} />
          ))}
        </ul>
      </div>
    </section>
  );
}

/** Altura del sol (0 a 1) cuando se ha recorrido esa parte del camino: sale rápido y arriba se frena. */
const altura = (t: number) => Math.sin((t * Math.PI) / 2);
const enElCielo = (centavos: number) => (centavos - CENTAVOS_POR_PAQUETE) / (MAXIMO - CENTAVOS_POR_PAQUETE);
const CAMINO = `M${Array.from({ length: 33 }, (_, i) => `${(i / 32) * 100} ${100 - altura(i / 32) * 100}`).join("L")}`;

/** `cuanto`: los centavos elegidos. Los pone la tienda cuando alguien viene a por lo que le falta. */
function Comprar({ cuanto: centavos, elegir, tienda, ocupado, pagar }: Readonly<{ cuanto: number; elegir: (centavos: number) => void; tienda: EstadoDeTienda; ocupado: boolean; pagar: () => void }>) {
  const [acepta, setAcepta] = useState(false);
  const solares = solaresPor(centavos);
  const debe = Math.max(0, -tienda.saldo.solar);
  const t = enElCielo(centavos);
  const sitio = (parte: number) => ({ "--x": parte, "--y": altura(parte) }) as CSSProperties;
  return (
    <section className="tda-comprar" style={{ "--t": t } as CSSProperties} aria-labelledby="tda-comprar">
      <h2 id="tda-comprar" tabIndex={-1}>
        Comprar fragmentos solares
      </h2>
      {tienda.venta === "pruebas" ? <p className="tda-pruebas">Modo de pruebas: PayPal usa dinero de mentira.</p> : null}
      <div className="tda-amanecer">
        <div className="tda-boveda" aria-hidden="true">
          <svg viewBox="0 0 100 100" preserveAspectRatio="none">
            <path d={CAMINO} />
          </svg>
          <span className="tda-astro-rey" style={sitio(t)} />
        </div>
        <input
          type="range"
          min={CENTAVOS_POR_PAQUETE}
          max={MAXIMO}
          step={CENTAVOS_POR_PAQUETE}
          value={centavos}
          onChange={(e) => elegir(Number(e.target.value))}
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
            <b>{miles(solares)} fragmentos solares</b>
          </p>
          <p>
            {debe
              ? solares < debe
                ? `Cubren ${miles(solares)} de los ${miles(debe)} que debes. Para recuperar tus cosméticos faltarán ${miles(debe - solares)}.`
                : `Primero cubren los ${miles(debe)} que debes${solares > debe ? `. Te quedarán ${miles(solares - debe)}` : ""}.`
              : tienda.cosmeticos.length === COLECCIONES.length * TIPOS_DE_COSMETICO.length
                ? "Ya tienes todos los cosméticos: por ahora no hay en qué gastarlos."
                : `Un marco, un reverso o un tablero cuesta ${PRECIO_DE_COSMETICO.marco}, y un título, ${PRECIO_DE_COSMETICO.titulo}.`}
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
          <button type="button" className="tda-boton" disabled={ocupado || !acepta} onClick={pagar}>
            Pagar {enDolares(centavos)} con PayPal
          </button>
        </div>
      </div>
      <p className="tda-letra">
        Los fragmentos llegan a tu cuenta al terminar el pago. No valen dinero y no se pueden pasar a otra cuenta. Para jugar no hace falta comprar nada: las cartas se consiguen
        jugando, no se venden.
      </p>
    </section>
  );
}

function Probabilidades() {
  const { cartas, probabilidades } = SOBRES.estandar;
  return (
    <section className="tda-tabla" aria-labelledby="tda-probabilidades">
      <h2 id="tda-probabilidades">Qué puede salir en un sobre</h2>
      <table>
        <tbody>
          {RAREZAS.map(({ id, nombre }) => (
            <tr key={id} data-rareza={id}>
              <th scope="row">{nombre}</th>
              <td style={{ "--parte": probabilidades[id] } as CSSProperties}>{porciento(probabilidades[id])}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p>
        Es la probabilidad de cada carta. Un sobre trae {cartas}, y al menos una es Rara o mejor. Sale alguna Épica o Legendaria en {Math.round(algunaBuena() * 10)} de cada 10.
      </p>
    </section>
  );
}

/** La compra recién terminada. */
function Recibo({ compra, cerrar }: Readonly<{ compra: CompraVisible; cerrar: () => void }>) {
  const sol = useRef<HTMLDivElement>(null);
  useEffect(() => {
    sonar("revelar_legendaria");
    if (!sinMovimiento()) {
      void animar(
        sol.current,
        [
          { transform: "translateY(60dvh) scale(.7)", opacity: 0, easing: "cubic-bezier(.1,.7,.2,1)" },
          { transform: "translateY(-6%) scale(1.06)", opacity: 1, offset: 0.75, easing: "ease-in-out" },
          { transform: "none", opacity: 1 },
        ],
        { duration: 1100, fill: "backwards" },
      );
    }
  }, []);
  return (
    <section className="tda-recibo" role="status">
      <div ref={sol} aria-hidden="true">
        <Sol parte={1} />
      </div>
      <h2>Recibiste {miles(compra.fragmentos)} fragmentos solares</h2>
      <p>Pagaste {enDolares(compra.centavos)}.</p>
      <button type="button" className="tda-boton" onClick={cerrar}>
        Elegir cosméticos
      </button>
    </section>
  );
}

/** Cómo va una compra que no terminó en el recibo. */
function AvisoDeCompra({
  compra: { estado, centavos, fragmentos },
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
        `Llegó tu compra de ${importe}: ${miles(fragmentos)} fragmentos solares.`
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
  const [recien, setRecien] = useState(false);
  const [cuanto, setCuanto] = useState(CENTAVOS_POR_PAQUETE * 2);
  /** Para quien no ve la escena: qué acaba de comprar. */
  const [hecho, setHecho] = useState("");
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

  /** Una acción que gasta o cambia algo. Si el servidor dice que algo ya no es como se ve (409, 403), se vuelve a leer. */
  const hacer = async (algo: () => Promise<void>): Promise<boolean> => {
    setOcupado(true);
    setAviso(null);
    try {
      await algo();
      return true;
    } catch (e) {
      fallar(e);
      if ([403, 409].includes((e as ErrorDeCuenta).status)) {
        await leer();
      }
      return false;
    } finally {
      setOcupado(false);
    }
  };
  const canjear = () =>
    hacer(async () => {
      setTienda(await pedirCuenta<EstadoDeTienda>("POST", RUTA, { canjear: "lunar", tenia: tienda?.saldo.lunar }));
      setRecien(true);
    });
  const comprar = (pieza: Cosmetico) =>
    hacer(async () => {
      const queda = await pedirCuenta<EstadoDeTienda>("POST", RUTA, { cosmetico: pieza.id, precio: pieza.precio });
      setTienda(queda);
      // Si ya era suyo (otra pestaña, un corte), no se cobra ni se lo pone.
      setHecho(queda.puesto[pieza.tipo] === pieza.id ? `Compraste ${nombreDe(pieza)} y ya lo llevas puesto.` : `${nombreDe(pieza)} ya es tuyo.`);
    });
  const llevar = (pieza: Cosmetico, id: string | null) =>
    hacer(async () => {
      await pedirCuenta("POST", "/api/game/perfil", { [pieza.tipo]: id });
      setTienda((t) => t && { ...t, puesto: { ...t.puesto, [pieza.tipo]: id } });
      setHecho(`${id ? "Te pusiste" : "Te quitaste"} ${nombreDe(pieza)}.`);
    });
  /** Baja a la compra con el importe más pequeño que cubre lo que falta. */
  const conseguir = (solares: number) => {
    setAviso(null);
    setCuanto(CENTAVOS_POR_PAQUETE * Math.min(PAQUETES_MAXIMOS, Math.ceil(solares / solaresPor(CENTAVOS_POR_PAQUETE))));
    irA("tda-comprar");
  };

  const cerrarRecibo = () => {
    flushSync(() => setRecibo(null));
    irA("tda-cosmeticos");
  };

  const pagar = async () => {
    setOcupado(true);
    setAviso(null);
    try {
      const { orden, ir } = await pedirCuenta<{ orden: string; ir: string }>("POST", RUTA, { comprar: cuanto, terminos: TERMINOS_VERSION });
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
        <Recibo compra={recibo} cerrar={cerrarRecibo} />
      ) : (
        <>
          <div className="tda-astros">
            <Lunares saldo={tienda.saldo.lunar} ocupado={ocupado} recien={recien} canjear={() => void canjear()} seguir={() => setRecien(false)}>
              <p>
                Cada victoria en el Duelo Aleatorio te da {LUNARES_POR_VICTORIA.persona}; contra la IA, {LUNARES_POR_VICTORIA.dificil}, {LUNARES_POR_VICTORIA.ia} o{" "}
                {LUNARES_POR_VICTORIA.facil} en Difícil, Normal o Fácil. Los retos a un amigo no suman.
              </p>
              <p>
                {tienda.lunaresDeHoy >= LUNARES_POR_DIA
                  ? `Ya ganaste los ${LUNARES_POR_DIA} que caben en 24 horas. Vuelve más tarde por más.`
                  : `En las últimas 24 horas ganaste ${tienda.lunaresDeHoy} de ${LUNARES_POR_DIA}.`}
              </p>
            </Lunares>
            <Solares saldo={tienda.saldo.solar}>
              <p>Compran marcos, reversos, tableros y títulos a precio fijo. No dan cartas ni ventaja en la partida.</p>
              {tienda.saldo.solar < 0 ? (
                <p>Debes {miles(-tienda.saldo.solar)} porque se devolvió el dinero de una compra ya gastada. Tus cosméticos vuelven cuando los cubras.</p>
              ) : tienda.venta === "apagada" ? (
                <p>La venta no está abierta por ahora.</p>
              ) : (
                <p>
                  Se compran{" "}
                  <a href="#tda-comprar" className="tda-enlace">
                    más abajo
                  </a>
                  , desde {enDolares(CENTAVOS_POR_PAQUETE)}.
                </p>
              )}
            </Solares>
          </div>
          <div className="tda-cosmeticos">
            <h2 id="tda-cosmeticos" tabIndex={-1}>
              Cosméticos
            </h2>
            <p>
              El marco rodea tu carta en el perfil y en el podio, y su emblema te acompaña en la clasificación. El título va junto a tu nombre. En las partidas, tu reverso lo ve también tu
              rival; el tablero, solo tú.
            </p>
            <p role="status" className="sr-only">
              {hecho}
            </p>
            {COLECCIONES.map((c) => (
              <Coleccion key={c.id} coleccion={c} tienda={tienda} acciones={{ ocupado, comprar, llevar, conseguir: tienda.venta === "apagada" ? undefined : conseguir }} />
            ))}
          </div>
          {tienda.venta === "apagada" ? null : <Comprar cuanto={cuanto} elegir={setCuanto} tienda={tienda} ocupado={ocupado} pagar={() => void pagar()} />}
          <Probabilidades />
        </>
      )}
    </main>
  );
}

/** La entrada desde el menú, con lo que se tiene. */
export function AccesoTienda({ fragmentos: { lunar, solar, venta } }: Readonly<{ fragmentos: FragmentosEnMenu }>) {
  const alcanza = lunar >= LUNARES_POR_SOBRE;
  return (
    <Link href="/game/tienda" className="tda-acceso" data-lista={alcanza || undefined}>
      <Luna parte={lunar / LUNARES_POR_SOBRE} />
      <strong>Tienda</strong>
      <small>
        {alcanza ? "Tus lunares ya alcanzan para un sobre" : `Tienes ${lunar} de ${LUNARES_POR_SOBRE} fragmentos lunares${venta || solar ? ` y ${miles(solar)} solares` : ""}`}
      </small>
    </Link>
  );
}
