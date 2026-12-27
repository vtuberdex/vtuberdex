// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
"use client";
/**
 * `/game/album`: la colección en un álbum de bolsillos. Cada carta del juego tiene su sitio; las que faltan son un
 * bolsillo vacío con su número.
 *
 * El libro es de hojas de verdad: cada una tiene dos caras y gira por el lomo, así que pasar la página solo cambia un
 * ángulo y las cartas no se vuelven a pintar a mitad del giro. Solo existen las hojas vecinas a la que se ve. En un
 * teléfono se ve una página, y el dorso de la hoja es papel.
 */
import Link from "next/link";
import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";

import { avancePorRareza, enPaginas, filtrar, HUECOS_POR_PAGINA, mejorable, reciclables, type Hueco, type Muestra } from "@/lib/tcg/album";
import { copiasPermitidas } from "@/lib/tcg/reglas";
import { FABRICAR, RECICLAR, sePuedeFabricar } from "@/lib/tcg/taller";
import type { DefCarta, Rareza } from "@/lib/tcg/tipos";
import { fechaLarga } from "@/shared/tcg-dias.mjs";
import { FRAGMENTOS_POR_SOBRE, LUNARES_POR_COPIA } from "@/shared/tcg-fragmentos.mjs";

import { CartaAmpliada, type AccionCarta } from "./carta-ampliada";
import { type ErrorDeCuenta, pedirCuenta } from "./cuenta-tcg";
import { Estrellas } from "./estrellas";
import { MiniCarta } from "./mini-carta";
import { SinCuenta } from "./sin-cuenta";
import { conectarSonido, sonar } from "./sonidos";
import { brillos as enBrillos, Forja, IconoBrillo, UNA } from "./taller-tcg";
import "./album-tcg.css";

const RAREZAS: { id: Rareza; nombre: string; color: string }[] = [
  { id: "normal", nombre: "Comunes", color: "#c9bdf5" },
  { id: "rara", nombre: "Raras", color: "#4ff0c8" },
  { id: "epica", nombre: "Épicas", color: "#ff5c8a" },
  { id: "legendaria", nombre: "Legendarias", color: "#ffd27a" },
];
const COLOR = Object.fromEntries(RAREZAS.map((r) => [r.id, r.color])) as Record<Rareza, string>;
/** `corto`: en un teléfono, donde los cinco no caben enteros en una línea. */
const MUESTRAS: { id: Muestra; nombre: string; corto: string }[] = [
  { id: "todas", nombre: "Todas", corto: "Todas" },
  { id: "tengo", nombre: "Las que tengo", corto: "Tengo" },
  { id: "faltan", nombre: "Las que faltan", corto: "Faltan" },
  { id: "extra", nombre: "Con copia extra", corto: "Extra" },
  { id: "evento", nombre: "De evento", corto: "Evento" },
];
/** Estas dos solo se ofrecen si hay alguna carta que enseñar. */
const A_VECES: Muestra[] = ["extra", "evento"];
/** Con esto en la dirección se abre en las de evento: es adonde lleva el aviso del menú. */
const ANCLA_DE_EVENTO = "#evento";
const NADA: Record<Muestra, string> = {
  todas: "Todavía no tienes ninguna de estas. Salen en los sobres.",
  tengo: "Todavía no tienes ninguna de estas. Salen en los sobres.",
  faltan: "No te falta ninguna de estas. Colección completa.",
  extra: "No tienes copia extra de ninguna de estas. Son las que ya no caben en un mazo.",
  evento: "No hay ninguna de estas. Las cartas de evento salen en los sobres mientras duran sus fechas.",
};
type Album = { huecos: Hueco[]; brillos: number };
/** Un arrastre más corto que esto es un toque. */
const ARRASTRE_PX = 45;
const ESPERA_PORTADA_MS = 500;

function Bolsillo({ hueco, ver, activo }: Readonly<{ hueco: Hueco; ver: (h: Hueco) => void; activo: boolean }>) {
  const { carta, copias = 0, maestria = 0, numero } = hueco;
  const estilo = { "--color": COLOR[hueco.rareza] } as CSSProperties;
  if (!carta && hueco.hasta) {
    return (
      <li className="alb-hueco" data-evento style={estilo}>
        <button type="button" onClick={() => ver(hueco)} tabIndex={activo ? 0 : -1} aria-label={`Fabricar una carta de evento, ${UNA[hueco.rareza]}, hasta el ${fechaLarga(hueco.hasta)}`}>
          Evento
          <small>Hasta el {fechaLarga(hueco.hasta)}</small>
        </button>
      </li>
    );
  }
  if (!carta) {
    return (
      <li className="alb-hueco" style={estilo}>
        <button type="button" onClick={() => ver(hueco)} tabIndex={activo ? 0 : -1} aria-label={`Fabricar ${numero === null ? "una carta de apoyo" : `la carta ${numero}`}, ${UNA[hueco.rareza]}`}>
          {numero === null ? "Apoyo" : String(numero).padStart(3, "0")}
        </button>
      </li>
    );
  }
  return (
    <li className="alb-carta" style={estilo} data-rareza={hueco.rareza} data-mejorable={mejorable(hueco) || undefined}>
      <button
        type="button"
        onClick={() => ver(hueco)}
        tabIndex={activo ? 0 : -1}
        aria-label={`Ver ${carta.nombre}, ${copias === 1 ? "1 copia" : `${copias} copias`}${carta.mejorada ? ", mejorada" : mejorable(hueco) ? ", se puede mejorar" : ""}`}
      >
        <MiniCarta def={carta} />
      </button>
      {copias > 1 ? <b aria-hidden="true">×{copias}</b> : null}
      {maestria ? <Estrellas nivel={maestria} /> : null}
    </li>
  );
}

function Pagina({ huecos, n, ver, activo }: Readonly<{ huecos?: Hueco[]; n: number; ver: (h: Hueco) => void; activo: boolean }>) {
  if (!huecos) {
    return null;
  }
  const completa = huecos.length === HUECOS_POR_PAGINA && huecos.every((h) => h.carta);
  return (
    <div className="alb-pagina" data-completa={completa || undefined}>
      <ul>
        {huecos.map((h, i) => (
          <Bolsillo key={i} hueco={h} ver={ver} activo={activo} />
        ))}
      </ul>
      <p>{completa ? `Página ${n + 1} completa` : n + 1}</p>
    </div>
  );
}

/** Por delante de la primera hoja: la portada, que se abre al llegar. */
function Portada() {
  return (
    <div className="alb-portada" aria-hidden="true">
      <svg viewBox="-12 -16 24 32">
        <path d="M0 -15Q2 -2 11 0Q2 2 0 15Q-2 2 -11 0Q-2 -2 0 -15Z" />
      </svg>
      <span>VTuberDex</span>
    </div>
  );
}

/** `vista` es el pliego abierto (-1 = cerrado). `doble`: dos páginas a la vez. */
function Libro({ paginas, vista, doble, ver }: Readonly<{ paginas: Hueco[][]; vista: number; doble: boolean; ver: (h: Hueco) => void }>) {
  // La hoja `k` está entre el pliego k-1 y el k: por delante, la página derecha del anterior; por detrás, la izquierda de este.
  const hojas = [vista - 1, vista, vista + 1, vista + 2].filter((k) => k >= 0 && (doble ? 2 * k - 1 : k - 1) < paginas.length);
  return (
    <div className="alb-libro" data-doble={doble || undefined}>
      {hojas.map((k) => {
        const [frente, dorso] = doble ? [2 * k - 1, 2 * k] : [k - 1, -1];
        const pasada = k <= vista;
        return (
          <div key={k} className="alb-hoja" data-pasada={pasada || undefined} style={{ "--z": pasada ? k - vista - 1 : vista - k } as CSSProperties}>
            <div className="alb-cara" inert={pasada || k !== vista + 1}>
              {frente < 0 ? <Portada /> : <Pagina huecos={paginas[frente]} n={frente} ver={ver} activo={k === vista + 1} />}
            </div>
            <div className="alb-cara alb-dorso" inert={k !== vista}>
              <Pagina huecos={paginas[dorso]} n={dorso} ver={ver} activo={k === vista} />
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function AlbumTcg() {
  /** `undefined` = cargando, `null` = invitado. */
  const [huecos, setHuecos] = useState<Hueco[] | null>();
  const [brillos, setBrillos] = useState(0);
  const [forjando, setForjando] = useState<Hueco | null>(null);
  const [confirmar, setConfirmar] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [muestra, setMuestra] = useState<Muestra>("todas");
  const [rareza, setRareza] = useState<Rareza | null>(null);
  const [vista, setVista] = useState(0);
  const [abierto, setAbierto] = useState(false);
  const [doble, setDoble] = useState(true);
  const [ampliada, setAmpliada] = useState<Hueco | null>(null);
  /** Lo que dio cambiar la última copia, mientras siga abierta esa carta (`clave`). */
  const [cambio, setCambio] = useState<{ clave: string; dados: number; lunares: number } | null>(null);
  const arrastre = useRef<number | null>(null);
  const arrastrado = useRef(false);

  useEffect(() => {
    let vivo = true;
    const soltar = conectarSonido();
    const ancho = window.matchMedia("(min-width: 900px)");
    const medir = () => {
      setDoble(ancho.matches);
      // El mismo sitio del álbum, contado en pliegos o en páginas.
      setVista((v) => (ancho.matches ? Math.floor(v / 2) : v * 2));
    };
    setDoble(ancho.matches);
    ancho.addEventListener("change", medir);
    pedirCuenta<Album>("GET", "/api/game/album")
      .then((r) => {
        if (vivo) {
          setHuecos(r.huecos);
          setBrillos(r.brillos);
          if (window.location.hash === ANCLA_DE_EVENTO) {
            setMuestra("evento");
          }
        }
      })
      .catch((e: ErrorDeCuenta) => {
        if (vivo && e.status === 401) {
          setHuecos(null);
        } else if (vivo) {
          setError(e.message);
        }
      });
    return () => {
      vivo = false;
      soltar();
      ancho.removeEventListener("change", medir);
    };
  }, []);

  const listo = Boolean(huecos);
  useEffect(() => {
    if (listo) {
      const t = setTimeout(() => {
        sonar("giro");
        setAbierto(true);
      }, ESPERA_PORTADA_MS);
      return () => clearTimeout(t);
    }
  }, [listo]);

  const avance = useMemo(() => avancePorRareza(huecos ?? []), [huecos]);
  const paginas = useMemo(() => enPaginas(filtrar(huecos ?? [], muestra, rareza)), [huecos, muestra, rareza]);
  const ultima = Math.max(0, Math.ceil(paginas.length / (doble ? 2 : 1)) - 1);
  // Al gastar la última copia extra (o fabricar la última que faltaba) de una página, esa página deja de existir.
  if (huecos && vista > ultima) {
    setVista(ultima);
  }

  const ir = (a: number) => {
    const destino = Math.min(ultima, Math.max(0, a));
    if (destino !== vista) {
      sonar("giro");
      setVista(destino);
    }
  };
  const irRef = useRef(ir);
  useEffect(() => {
    irRef.current = ir;
  });
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      const paso = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
      if (paso && !(e.target instanceof HTMLInputElement) && !document.querySelector('[role="dialog"]')) {
        irRef.current(vista + paso);
      }
    };
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  }, [vista]);

  if (huecos === null) {
    return <SinCuenta titulo="Tu álbum de cartas" />;
  }
  const tengo = huecos?.filter((h) => h.carta).length ?? 0;
  const sobran = huecos?.reduce((a, h) => a + reciclables(h), 0) ?? 0;
  const darian = huecos?.reduce((a, h) => a + reciclables(h) * RECICLAR[h.rareza], 0) ?? 0;
  const porMejorar = huecos?.filter(mejorable).length ?? 0;
  const taller = async (cuerpo: object) => {
    const r = await pedirCuenta<Album & { carta?: DefCarta; lunares?: number }>("POST", "/api/game/album", cuerpo);
    setHuecos(r.huecos);
    setBrillos(r.brillos);
    return r;
  };
  /** `mejora`: la carta que se mejora, que se celebra como al salir de un sobre. */
  const usar = async (cuerpo: object, { mejora, cambia }: { mejora?: Hueco; cambia?: Hueco } = {}) => {
    setOcupado(true);
    setError(null);
    try {
      const r = await taller(cuerpo);
      sonar(mejora ? `revelar_${mejora.rareza}` : "aterriza");
      setCambio(cambia && r.lunares !== undefined ? { clave: cambia.clave, dados: LUNARES_POR_COPIA[cambia.rareza], lunares: r.lunares } : null);
      setAmpliada((a) => r.huecos.find((h) => h.clave === a?.clave) ?? null);
    } catch (e) {
      setAmpliada(null);
      setError((e as Error).message);
    } finally {
      setOcupado(false);
      setConfirmar(false);
    }
  };
  const ver = (h: Hueco | null) => {
    setCambio(null);
    setAmpliada(h);
  };
  const acciones = (h: Hueco): AccionCarta[] => [
    ...(mejorable(h) ? [{ etiqueta: "Mejorarla con la copia extra", alHacer: () => void usar({ mejorar: h.clave, copias: h.copias }, { mejora: h }), deshabilitada: ocupado, principal: true }] : []),
    ...(h.extra
      ? [
          {
            etiqueta: `Cambiar una por ${LUNARES_POR_COPIA[h.rareza]} fragmentos lunares`,
            alHacer: () => void usar({ cambiar: h.clave, copias: h.copias }, { cambia: h }),
            deshabilitada: ocupado,
            principal: !mejorable(h),
          },
        ]
      : []),
    ...(h.sobran ? [{ etiqueta: `Reciclar una por ${enBrillos(RECICLAR[h.rareza])}`, alHacer: () => void usar({ reciclar: h.clave, copias: h.copias }), deshabilitada: ocupado, principal: !h.extra }] : []),
    ...(!h.falta && sePuedeFabricar(h.copias ?? 0, h.rareza, Boolean(h.carta?.mejorada)) && brillos >= FABRICAR[h.rareza]
      ? [
          {
            etiqueta: `Fabricar ${h.copias === copiasPermitidas(h.rareza) ? "la que falta para mejorarla" : "otra"} por ${enBrillos(FABRICAR[h.rareza])}`,
            alHacer: () => {
              ver(null);
              setForjando(h);
            },
            deshabilitada: ocupado,
          },
        ]
      : []),
  ];
  const nota = ({ clave, copias = 0, carta, extra, falta, rareza: r }: Hueco) => {
    const caben = copiasPermitidas(r);
    return (
      <>
        Tienes {copias === 1 ? "1 copia" : `${copias} copias`}
        {extra ? ` y en un mazo ${caben === 1 ? "cabe 1" : `caben ${caben}`}.` : copias === caben && !carta?.mejorada && !falta ? ". Con una más puedes mejorarla." : null}
        {cambio?.clave === clave ? (
          <span role="status" className="alb-cambio">
            Te llevas {cambio.dados} fragmentos lunares y ya tienes {cambio.lunares.toLocaleString("es-CL")}.{" "}
            {cambio.lunares >= FRAGMENTOS_POR_SOBRE.lunar ? <Link href="/game/tienda">Canjéalos por un sobre</Link> : `Con ${FRAGMENTOS_POR_SOBRE.lunar} abres un sobre.`}
          </span>
        ) : null}
      </>
    );
  };
  const elegir = (m: Muestra, r: Rareza | null) => {
    setMuestra(m);
    setRareza(r);
    setVista(0);
  };
  return (
    <main className="alb">
      <header className="alb-cabecera">
        <Link href="/game">Volver al juego</Link>
        <h1>Álbum</h1>
        {huecos ? (
          <p>
            <strong>{tengo}</strong> de {huecos.length} cartas
          </p>
        ) : null}
        {huecos ? (
          <p className="alb-brillos" aria-label={enBrillos(brillos)}>
            <IconoBrillo />
            <strong>{brillos.toLocaleString("es-CL")}</strong>
          </p>
        ) : null}
        {sobran ? (
          <button type="button" className="alb-reciclar" onClick={() => setConfirmar(true)}>
            Reciclar {sobran === 1 ? "1 repetida" : `${sobran} repetidas`}
          </button>
        ) : null}
      </header>
      {error ? <p role="alert">{error}</p> : !huecos ? <p role="status">Abriendo el álbum…</p> : null}
      {huecos ? (
        <>
          <div className="alb-filtros">
            <div className="alb-rarezas" role="group" aria-label="Rareza">
              {RAREZAS.filter((r) => avance[r.id].total).map((r) => (
                <button key={r.id} type="button" aria-pressed={rareza === r.id} style={{ "--color": r.color, "--p": avance[r.id].tengo / avance[r.id].total } as CSSProperties} onClick={() => elegir(muestra, rareza === r.id ? null : r.id)}>
                  {r.nombre}
                  <span>
                    {avance[r.id].tengo} de {avance[r.id].total}
                  </span>
                </button>
              ))}
            </div>
            <div className="alb-muestra" role="group" aria-label="Qué cartas ver">
              {MUESTRAS.filter(({ id }) => !A_VECES.includes(id) || muestra === id || filtrar(huecos, id, null).length).map((m) => (
                <button key={m.id} type="button" aria-label={m.nombre} aria-pressed={muestra === m.id} data-corto={m.corto} onClick={() => elegir(m.id, rareza)}>
                  <span>{m.nombre}</span>
                </button>
              ))}
            </div>
          </div>

          {paginas.length ? (
            <>
              <div
                className="alb-mesa"
                onPointerDown={(e) => {
                  arrastre.current = e.clientX;
                  arrastrado.current = false;
                }}
                onPointerUp={(e) => {
                  const dx = arrastre.current === null ? 0 : e.clientX - arrastre.current;
                  arrastre.current = null;
                  if (Math.abs(dx) > ARRASTRE_PX) {
                    arrastrado.current = true;
                    ir(vista + (dx < 0 ? 1 : -1));
                  }
                }}
                onPointerCancel={() => {
                  arrastre.current = null;
                }}
                onClickCapture={(e) => {
                  // Pasar la página arrastrando sobre una carta no la abre.
                  if (arrastrado.current) {
                    arrastrado.current = false;
                    e.stopPropagation();
                  }
                }}
              >
                <Libro key={`${muestra}-${rareza}-${doble}`} paginas={paginas} vista={abierto ? vista : -1} doble={doble} ver={(h) => (h.carta ? ver(h) : setForjando(h))} />
              </div>
              <nav className="alb-paso" aria-label="Páginas del álbum">
                <button type="button" onClick={() => ir(vista - 1)} disabled={vista === 0} aria-label="Página anterior">
                  <svg viewBox="0 0 24 24" width="22" aria-hidden="true"><path d="M15 4l-8 8 8 8" /></svg>
                </button>
                <input type="range" min={0} max={ultima} value={vista} onChange={(e) => ir(Number(e.target.value))} aria-label="Ir a una página" aria-valuetext={`${vista + 1} de ${ultima + 1}`} />
                <button type="button" onClick={() => ir(vista + 1)} disabled={vista === ultima} aria-label="Página siguiente">
                  <svg viewBox="0 0 24 24" width="22" aria-hidden="true"><path d="M9 4l8 8-8 8" /></svg>
                </button>
              </nav>
            </>
          ) : (
            <p className="alb-nada">{NADA[muestra]}</p>
          )}
        </>
      ) : null}
      {ampliada?.carta ? (
        <CartaAmpliada def={ampliada.carta} acciones={acciones(ampliada)} cerrar={() => ver(null)} nota={nota(ampliada)} />
      ) : null}
      {forjando ? (
        <Forja
          hueco={forjando}
          tengo={brillos}
          color={COLOR[forjando.rareza]}
          fabricar={async () => (await taller({ fabricar: forjando.clave, copias: forjando.copias ?? 0 })).carta as DefCarta}
          cerrar={() => setForjando(null)}
        />
      ) : null}
      {confirmar ? (
        <div className="alb-velo" role="dialog" aria-modal="true" aria-labelledby="alb-confirmar">
          <div>
            <h2 id="alb-confirmar">¿Reciclar {sobran === 1 ? "1 copia" : `${sobran} copias`}?</h2>
            <p>
              Te dan {enBrillos(darian)}. Conservas una de cada carta y todas las que usan tus mazos
              {porMejorar ? (porMejorar === 1 ? ", y las de la carta que puedes mejorar" : `, y las de las ${porMejorar} cartas que puedes mejorar`) : ""}. No se puede deshacer.
            </p>
            <button type="button" disabled={ocupado} onClick={() => void usar({ reciclar: "todas" })}>
              Reciclar
            </button>
            <button type="button" autoFocus onClick={() => setConfirmar(false)}>
              No, me las quedo
            </button>
          </div>
        </div>
      ) : null}
    </main>
  );
}
