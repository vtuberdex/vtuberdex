// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
"use client";
/**
 * Constructor de mazos: catálogo paginado (con búsqueda) + cartas de apoyo a la izquierda, el mazo
 * a la derecha. Se guarda solo a cada cambio (por slug y código, ver `mazo-guardado.ts`): en el
 * navegador y, con cuenta, también en ella, donde caben varios (`cuenta-tcg.ts`). Las miniaturas son el MISMO dibujo 2D de la mesa (`dibujarCarta`), así la
 * carta que eliges es la que ves al jugar. Sin WebGL: es una página de listas.
 *
 * Al crear un mazo se elige el modo: **Indie** (todo el catálogo) o **Facción** (primero una carta
 * insignia; luego solo salen las VTubers que comparten alguna de sus facciones). El filtro se vuelve a
 * comprobar al validar el mazo, en el menú y en el servidor de salas (`problemasDelMazo`).
 *
 * Los VTubers CREADOS en el mantenedor (`VTC-<id>`) llegan con las cartas de apoyo (no son fichas del
 * catálogo) pero se ofrecen en la pestaña VTubers, en la primera página y con el mismo filtro de Facción
 * y de búsqueda; en el mazo se guardan por código, en `apoyo`.
 *
 * Tocar una carta (catálogo, apoyo, insignia o la lista del mazo) la AMPLÍA (`CartaAmpliada`) para leer
 * su efecto, con los botones para añadirla, quitarla o elegirla como insignia y la descarga en PNG.
 * Para armar rápido, cada miniatura del catálogo lleva además su botón «+».
 */
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { fetchConSesion } from "@/lib/sesion-cliente";
import { cartaDeFicha, cartasDeApoyo, type ApoyoTcg, type FichaTcg } from "@/lib/tcg/cartas";
import { compartenFaccion, linajeDeFicha, nombreDeFaccion } from "@/lib/tcg/facciones";
import {
  creadosFueraDeFaccion,
  fueraDeFaccion,
  legendariasDeMas,
  mazoVacio,
  modoDe,
  problemasDelMazo,
  sinFichasRetiradas,
  sinLegendariasDeMas,
  totalDe,
  type MazoGuardado,
} from "@/lib/tcg/mazo-guardado";
import { MAZOS_POR_CUENTA } from "@/lib/tcg/mazos-cuenta";
import { copiasPermitidas, REGLAS_POR_DEFECTO } from "@/lib/tcg/reglas";
import type { DefCarta } from "@/lib/tcg/tipos";

import { CartaAmpliada, type AccionCarta } from "./carta-ampliada";
import { useCuentaTcg } from "./cuenta-tcg";
import { ALTO, ANCHO, dibujarCarta } from "./dibujar-carta";
import { imagenesDeCarta } from "./imagenes";

/**
 * Resolución de las miniaturas. Se ven a ~150-220 px de ancho; a 0.5 (180 px) el texto salía
 * estirado y borroso en pantallas de alta densidad, así que se pintan a tamaño completo (360 px).
 */
const ESCALA_MINI = 1;

function MiniCarta({ def }: { def: DefCarta }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [, setCargadas] = useState(0);
  useEffect(() => {
    const c = ref.current;
    if (!c) {
      return;
    }
    const imgs = imagenesDeCarta(def, () => setCargadas((n) => n + 1));
    dibujarCarta(c.getContext("2d") as CanvasRenderingContext2D, def, imgs, undefined, ESCALA_MINI);
  });
  return (
    <canvas
      ref={ref}
      width={ANCHO * ESCALA_MINI}
      height={ALTO * ESCALA_MINI}
      className="h-auto w-full rounded-lg"
      role="img"
      aria-label={`${def.nombre} (coste ${def.coste}): ${def.texto}`}
    />
  );
}

type Pagina = { fichas: FichaTcg[]; total: number; porPagina: number; apoyo?: ApoyoTcg };

async function pedirCartas(params: string): Promise<Pagina> {
  const r = await fetchConSesion(`/api/game/cartas?${params}`, { cache: "no-store" });
  if (r.status === 429) {
    throw new Error("Tu red vio muchas fichas en poco tiempo. Espera unos minutos.");
  }
  if (!r.ok) {
    throw new Error("No se pudieron cargar las cartas.");
  }
  return (await r.json()) as Pagina;
}

export function ConstructorMazo() {
  const cuentaTcg = useCuentaTcg();
  const [borrando, setBorrando] = useState(false);
  const [mazo, setMazo] = useState<MazoGuardado>(mazoVacio);
  const [cargado, setCargado] = useState(false);
  /** Fichas del mazo guardado ya traídas (hasta entonces no se juzga el filtro de Facción). */
  const [fichasDelMazo, setFichasDelMazo] = useState(false);
  /** Pantalla previa al constructor: elegir modo o carta insignia. */
  const [eligiendo, setEligiendo] = useState<null | "modo" | "insignia">(null);
  const [pestana, setPestana] = useState<"vtubers" | "apoyo">("vtubers");
  const [q, setQ] = useState("");
  const [busqueda, setBusqueda] = useState("");
  const [page, setPage] = useState(1);
  const [pagina, setPagina] = useState<Pagina | null>(null);
  const [error, setError] = useState<string | null>(null);
  /** Aviso de una vez: cartas que se quitaron del mazo guardado al abrirlo. */
  const [aviso, setAviso] = useState<string | null>(null);
  /** Carta abierta en grande: qué lista (vtubers/apoyo/insignia) y su clave. */
  const [ampliada, setAmpliada] = useState<null | { tipo: "vtubers" | "apoyo" | "insignia"; clave: string; def: DefCarta; ficha?: FichaTcg }>(null);
  const cerrarAmpliada = useCallback(() => setAmpliada(null), []);
  /** Fichas conocidas (de las páginas vistas y del mazo guardado), por slug. */
  const [conocidas, setConocidas] = useState<Map<string, FichaTcg>>(new Map());
  // Cartas de apoyo con lo del mantenedor (asignaciones y cartas creadas; llega con cada página de /api/game/cartas).
  const apoyos = useMemo(() => cartasDeApoyo(pagina?.apoyo), [pagina?.apoyo]);

  const recordar = useCallback((fichas: FichaTcg[]) => {
    setConocidas((m) => {
      const copia = new Map(m);
      for (const f of fichas) {
        copia.set(f.slug, f);
      }
      return copia;
    });
  }, []);

  // Abre el mazo que toca (al cargar o al cambiar de mazo) y trae sus fichas. Sin mazo (o vacío y sin modo)
  // se empieza eligiendo el modo.
  const { abierto, guardar } = cuentaTcg;
  /** Lo último abierto o guardado, para no volver a subir un mazo que nadie tocó. */
  const conocido = useRef("");
  useEffect(() => {
    if (!abierto) {
      return;
    }
    let vivo = true;
    const guardado = abierto.mazo ?? mazoVacio();
    conocido.current = JSON.stringify(guardado);
    setMazo(guardado);
    setAviso(null);
    setPage(1);
    setFichasDelMazo(false);
    setEligiendo(!guardado.modo && totalDe(guardado) === 0 ? "modo" : null);
    const slugs = Object.keys(guardado.vtubers);
    if (slugs.length) {
      pedirCartas(`slugs=${encodeURIComponent(slugs.join(","))}`)
        .then((p) => {
          if (!vivo) {
            return;
          }
          recordar(p.fichas);
          // Las que ya no están en el juego (Black Label de VTubers fallecidos, bajas) salen del mazo guardado.
          const { mazo: limpio, quitadas } = sinFichasRetiradas(guardado, p.fichas.map((f) => f.slug));
          if (quitadas) {
            setMazo(limpio);
            setAviso(`Quité ${quitadas} ${quitadas === 1 ? "carta" : "cartas"} de tu mazo que ya no están en el juego.`);
          }
          setFichasDelMazo(true);
        })
        .catch((e: Error) => vivo && setError(e.message));
    } else {
      setFichasDelMazo(true);
    }
    setCargado(true);
    return () => {
      vivo = false;
    };
  }, [abierto, recordar]);

  useEffect(() => {
    const texto = JSON.stringify(mazo);
    if (cargado && texto !== conocido.current) {
      conocido.current = texto;
      guardar(mazo);
    }
  }, [mazo, cargado, guardar]);

  const modo = modoDe(mazo);
  const insignia = mazo.insignia ? conocidas.get(mazo.insignia) : undefined;
  // Con sus madres: el servidor trae además las subfacciones de cada una (una hija cuenta como su madre).
  const filtro = modo === "faccion" && insignia ? linajeDeFicha(insignia) : null;
  // Qué pedir al catálogo: candidatas a insignia, las de las facciones de la insignia o todo (Indie).
  // `null` = aún no se sabe (la insignia guardada no ha llegado): no se pide nada.
  const consulta =
    eligiendo === "modo"
      ? null
      : eligiendo === "insignia"
        ? "insignias=1"
        : modo === "faccion"
          ? filtro?.length
            ? `facciones=${encodeURIComponent(filtro.join(","))}`
            : null
          : "";

  useEffect(() => {
    if (consulta === null) {
      return;
    }
    let vivo = true;
    pedirCartas(`q=${encodeURIComponent(busqueda)}&page=${page}${consulta ? `&${consulta}` : ""}`)
      .then((p) => {
        if (vivo) {
          setPagina(p);
          recordar(p.fichas);
          setError(null);
        }
      })
      .catch((e: Error) => vivo && setError(e.message));
    return () => {
      vivo = false;
    };
  }, [busqueda, page, consulta, recordar]);

  const defsPagina = useMemo(() => (pagina?.fichas ?? []).map((f) => ({ ficha: f, def: cartaDeFicha(f) })), [pagina]);

  const reiniciarCatalogo = () => {
    setPage(1);
    setQ("");
    setBusqueda("");
    setPagina(null);
    setPestana("vtubers");
  };

  const elegirModo = (nuevo: "indie" | "faccion") => {
    reiniciarCatalogo();
    if (nuevo === "indie") {
      setMazo((m) => ({ ...m, modo: "indie", insignia: undefined }));
      setEligiendo(null);
    } else {
      setEligiendo("insignia");
    }
  };

  const elegirInsignia = (f: FichaTcg) => {
    recordar([f]);
    setMazo((m) => ({ ...m, modo: "faccion", insignia: f.slug, vtubers: { ...m.vtubers, [f.slug]: Math.max(1, m.vtubers[f.slug] ?? 0) } }));
    reiniciarCatalogo();
    setEligiendo(null);
  };

  /** Copias que caben de esa carta: 3, o 1 si es Legendaria. */
  const topeDe = (tipo: "vtubers" | "apoyo", clave: string) => {
    const f = tipo === "vtubers" ? conocidas.get(clave) : undefined;
    const def = f ? cartaDeFicha(f) : apoyos.find((c) => c.codigo === clave);
    return copiasPermitidas(def?.rareza);
  };

  const cambiar = (tipo: "vtubers" | "apoyo", clave: string, delta: number) => {
    const tope = topeDe(tipo, clave);
    setMazo((m) => {
      const lista = { ...m[tipo] };
      // La insignia no se quita del todo: es la carta que define el mazo de Facción.
      const minimo = tipo === "vtubers" && modoDe(m) === "faccion" && m.insignia === clave ? 1 : 0;
      // Al quitar no se aplica el tope: un mazo viejo con 3 Legendarias baja de a una.
      const n = Math.max(minimo, delta > 0 ? Math.min(tope, (lista[clave] ?? 0) + delta) : (lista[clave] ?? 0) + delta);
      if (n === 0) {
        delete lista[clave];
      } else {
        lista[clave] = n;
      }
      return { ...m, [tipo]: lista };
    });
  };

  const quitarFueraDeFaccion = () => {
    setMazo((m) => {
      const fuera = new Set([...fueraDeFaccion(m, conocidas.values()), ...creadosFueraDeFaccion(m, conocidas.values(), apoyos)]);
      return {
        ...m,
        vtubers: Object.fromEntries(Object.entries(m.vtubers).filter(([slug]) => !fuera.has(slug))),
        apoyo: Object.fromEntries(Object.entries(m.apoyo).filter(([codigo]) => !fuera.has(codigo))),
      };
    });
  };

  const dejarLegendariasEnSuTope = () => setMazo((m) => sinLegendariasDeMas(m, conocidas.values(), apoyos));

  const total = totalDe(mazo);
  const problemas = problemasDelMazo(mazo, REGLAS_POR_DEFECTO, apoyos, fichasDelMazo ? conocidas.values() : undefined);
  const fuera = new Set([...fueraDeFaccion(mazo, conocidas.values()), ...creadosFueraDeFaccion(mazo, conocidas.values(), apoyos)]);
  const legendariasSobrantes = legendariasDeMas(mazo, conocidas.values(), apoyos);
  // VTubers creados en el mantenedor: van en la pestaña VTubers (primera página), con el filtro de
  // Facción de la insignia y la búsqueda por nombre; el resto del apoyo, en su pestaña.
  const texto = busqueda.toLowerCase();
  const vtubersCreados =
    page === 1
      ? apoyos.filter(
          (c) =>
            c.tipo === "vtuber" &&
            (modo !== "faccion" || (filtro !== null && compartenFaccion(filtro, c.facciones))) &&
            (!texto || c.nombre.toLowerCase().includes(texto)),
        )
      : [];
  const apoyoSinVtubers = apoyos.filter((c) => c.tipo !== "vtuber");
  const filas = [
    ...Object.entries(mazo.vtubers).map(([slug, n]) => {
      const f = conocidas.get(slug);
      return { tipo: "vtubers" as const, clave: slug, n, def: f ? cartaDeFicha(f) : null };
    }),
    ...Object.entries(mazo.apoyo).map(([codigo, n]) => ({
      tipo: "apoyo" as const,
      clave: codigo,
      n,
      def: apoyos.find((c) => c.codigo === codigo) ?? null,
    })),
  ].sort((a, b) => (a.def?.coste ?? 99) - (b.def?.coste ?? 99));
  const curva = Array.from({ length: 8 }, (_, i) => filas.filter((f) => f.def?.coste === i + 1).reduce((a, f) => a + f.n, 0));
  const maxCurva = Math.max(1, ...curva);
  const paginas = pagina ? Math.max(1, Math.ceil(pagina.total / pagina.porPagina)) : 1;
  const insigniaPerdida = modo === "faccion" && fichasDelMazo && (!mazo.insignia || !insignia);

  const etiquetasFaccion = (f: FichaTcg) => f.facciones.map(nombreDeFaccion).join(" · ");

  const tarjeta = (tipo: "vtubers" | "apoyo", clave: string, def: DefCarta) => {
    const n = mazo[tipo][clave] ?? 0;
    const lleno = n >= copiasPermitidas(def.rareza);
    return (
      <li key={clave} className="relative">
        <button
          type="button"
          onClick={() => setAmpliada({ tipo, clave, def })}
          className={`block w-full rounded-lg transition hover:-translate-y-1 ${lleno ? "opacity-60" : ""}`}
          aria-label={`Ver ${def.nombre} en grande`}
        >
          <MiniCarta def={def} />
        </button>
        {n ? (
          <span className="pointer-events-none absolute right-1 top-1 rounded-full bg-teal-400 px-2 text-xs font-black text-slate-950">×{n}</span>
        ) : null}
        <button
          type="button"
          onClick={() => cambiar(tipo, clave, 1)}
          disabled={lleno}
          className="absolute bottom-1 right-1 grid h-8 w-8 place-items-center rounded-full bg-teal-400 text-lg font-black text-slate-950 shadow-lg transition hover:bg-teal-300 active:scale-90 disabled:hidden"
          aria-label={`Añadir ${def.nombre} al mazo`}
        >
          +
        </button>
      </li>
    );
  };

  /** Botones de la carta ampliada según de dónde se abrió. */
  const accionesAmpliada = (a: NonNullable<typeof ampliada>): { acciones: AccionCarta[]; nota?: string } => {
    if (a.tipo === "insignia") {
      return {
        acciones: [
          {
            etiqueta: mazo.insignia === a.clave ? "Seguir con esta insignia" : "Elegir como insignia",
            principal: true,
            alHacer: () => {
              if (a.ficha) {
                elegirInsignia(a.ficha);
              }
              setAmpliada(null);
            },
            deshabilitada: !a.ficha,
          },
        ],
        nota: a.ficha ? `Facciones: ${etiquetasFaccion(a.ficha)}` : undefined,
      };
    }
    const n = mazo[a.tipo][a.clave] ?? 0;
    const tope = copiasPermitidas(a.def.rareza);
    const esInsignia = a.tipo === "vtubers" && modo === "faccion" && mazo.insignia === a.clave;
    return {
      acciones: [
        { etiqueta: "Añadir al mazo", principal: true, alHacer: () => cambiar(a.tipo as "vtubers" | "apoyo", a.clave, 1), deshabilitada: n >= tope },
        { etiqueta: "Quitar una", alHacer: () => cambiar(a.tipo as "vtubers" | "apoyo", a.clave, -1), deshabilitada: n === 0 || (esInsignia && n <= 1) },
      ],
      nota: `En tu mazo: ${n} de ${tope}${esInsignia ? " · insignia" : ""}`,
    };
  };

  const ventanaAmpliada = ampliada ? <CartaAmpliada def={ampliada.def} cerrar={cerrarAmpliada} {...accionesAmpliada(ampliada)} /> : null;

  const buscador = (
    <form
      className="ml-auto flex gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        setPage(1);
        setBusqueda(q.trim());
      }}
    >
      <label htmlFor="buscar-carta" className="sr-only">
        Buscar VTuber
      </label>
      <input
        id="buscar-carta"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="Buscar VTuber"
        className="min-h-9 rounded-full border border-white/15 bg-slate-900 px-4 text-sm"
      />
      <button type="submit" className="rounded-full bg-slate-200 px-4 text-sm font-bold text-slate-950">
        Buscar
      </button>
    </form>
  );

  const paginador = (
    <nav className="mt-3 flex items-center justify-center gap-3 text-sm" aria-label="Páginas">
      <button type="button" disabled={page <= 1} onClick={() => setPage((p) => p - 1)} className="rounded-full border border-white/15 px-3 py-1 disabled:opacity-40">
        Anterior
      </button>
      <span>
        {page} / {paginas}
      </span>
      <button type="button" disabled={page >= paginas} onClick={() => setPage((p) => p + 1)} className="rounded-full border border-white/15 px-3 py-1 disabled:opacity-40">
        Siguiente
      </button>
    </nav>
  );

  // Hasta saber si hay cuenta no se enseña nada que se pueda tocar: se perdería al llegar su mazo.
  if (!abierto) {
    return (
      <main className="grid min-h-screen place-items-center bg-[#05060c] text-slate-300">
        <p role="status">Abriendo tu mazo…</p>
      </main>
    );
  }

  if (eligiendo === "modo") {
    const puedeVolver = Boolean(mazo.modo) || total > 0;
    return (
      <main className="min-h-screen bg-[#05060c] text-slate-100">
        <div className="mx-auto flex max-w-3xl flex-col gap-6 p-4 pt-10">
          <header className="flex flex-wrap items-center gap-3">
            <Link href="/game" className="rounded-full border border-white/20 px-3 py-1.5 text-sm hover:bg-slate-800">
              ← Juego
            </Link>
            <h1 className="text-2xl font-black">¿Qué mazo quieres armar?</h1>
          </header>
          <div className="grid gap-4 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => elegirModo("indie")}
              className="flex flex-col gap-2 rounded-2xl border border-teal-300/30 bg-teal-950/40 p-6 text-left transition hover:-translate-y-1 hover:border-teal-300"
            >
              <span className="text-xs font-bold uppercase tracking-widest text-teal-300">Libre</span>
              <span className="text-2xl font-black">Indie</span>
              <span className="text-sm text-slate-300">Todas las cartas del catálogo. Mezcla VTubers de cualquier facción.</span>
            </button>
            <button
              type="button"
              onClick={() => elegirModo("faccion")}
              className="flex flex-col gap-2 rounded-2xl border border-fuchsia-300/30 bg-fuchsia-950/40 p-6 text-left transition hover:-translate-y-1 hover:border-fuchsia-300"
            >
              <span className="text-xs font-bold uppercase tracking-widest text-fuchsia-300">Temático</span>
              <span className="text-2xl font-black">Facción</span>
              <span className="text-sm text-slate-300">
                Elige una carta insignia: solo verás VTubers que compartan alguna de sus 2 facciones. Ideal para las habilidades de Facción.
              </span>
            </button>
          </div>
          {puedeVolver ? (
            <p className="text-sm text-slate-400">
              Las cartas que ya tienes se quedan; si alguna no encaja en el modo nuevo, te lo marcaremos.{" "}
              <button type="button" onClick={() => setEligiendo(null)} className="font-semibold text-teal-300 underline">
                Volver sin cambiar
              </button>
            </p>
          ) : null}
        </div>
      </main>
    );
  }

  if (eligiendo === "insignia") {
    return (
      <main className="min-h-screen bg-[#05060c] text-slate-100">
        <div className="mx-auto flex max-w-7xl flex-col gap-3 p-4">
          <header className="flex flex-wrap items-center gap-3">
            <button type="button" onClick={() => setEligiendo("modo")} className="rounded-full border border-white/20 px-3 py-1.5 text-sm hover:bg-slate-800">
              ← Modo
            </button>
            <h1 className="text-2xl font-black">Elige tu carta insignia</h1>
            {buscador}
          </header>
          <p className="text-sm text-slate-300">
            Sus facciones definen el mazo: solo podrás añadir VTubers que compartan alguna de ellas (las subfacciones cuentan como su facción madre). La insignia entra en el mazo con una copia.
          </p>
          {error ? <p className="rounded-xl bg-rose-950/60 p-3 text-sm text-rose-200">{error}</p> : null}
          <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-6">
            {defsPagina.map(({ ficha, def }) => (
              <li key={ficha.slug}>
                <button
                  type="button"
                  onClick={() => setAmpliada({ tipo: "insignia", clave: ficha.slug, def, ficha })}
                  className={`block w-full rounded-lg transition hover:-translate-y-1 ${mazo.insignia === ficha.slug ? "ring-2 ring-fuchsia-300" : ""}`}
                  aria-label={`Ver ${def.nombre} en grande para elegirla como insignia (${etiquetasFaccion(ficha)})`}
                >
                  <MiniCarta def={def} />
                </button>
                <p className="mt-1 truncate text-center text-[11px] text-fuchsia-200" title={etiquetasFaccion(ficha)}>
                  {etiquetasFaccion(ficha)}
                </p>
              </li>
            ))}
          </ul>
          {paginador}
        </div>
        {ventanaAmpliada}
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[#05060c] text-slate-100">
      <div className="mx-auto flex max-w-7xl flex-col gap-4 p-4 lg:flex-row">
        <section className="flex-1">
          <header className="mb-3 flex flex-wrap items-center gap-3">
            <Link href="/game" className="rounded-full border border-white/20 px-3 py-1.5 text-sm hover:bg-slate-800">
              ← Juego
            </Link>
            <h1 className="text-2xl font-black">Armar mazo</h1>
          </header>
          <div
            className={`mb-3 flex flex-wrap items-center gap-2 rounded-xl border p-3 text-sm ${modo === "faccion" ? "border-fuchsia-300/30 bg-fuchsia-950/30" : "border-teal-300/30 bg-teal-950/30"}`}
          >
            <span className={`rounded-full px-3 py-0.5 text-xs font-black uppercase tracking-widest ${modo === "faccion" ? "bg-fuchsia-300 text-slate-950" : "bg-teal-300 text-slate-950"}`}>
              {modo === "faccion" ? "Facción" : "Indie"}
            </span>
            {modo === "faccion" ? (
              <span className="min-w-0 flex-1">
                {insignia ? (
                  <>
                    Insignia: <strong>{insignia.nombre}</strong> · solo VTubers de <strong>{etiquetasFaccion(insignia)}</strong>
                  </>
                ) : insigniaPerdida ? (
                  "La carta insignia ya no está en el juego: elige otra."
                ) : (
                  "Cargando la insignia…"
                )}
              </span>
            ) : (
              <span className="min-w-0 flex-1">Todas las cartas del catálogo.</span>
            )}
            {modo === "faccion" ? (
              <button type="button" onClick={() => setEligiendo("insignia")} className="rounded-full border border-white/20 px-3 py-1 hover:bg-slate-800">
                Cambiar insignia
              </button>
            ) : null}
            <button type="button" onClick={() => setEligiendo("modo")} className="rounded-full border border-white/20 px-3 py-1 hover:bg-slate-800">
              Cambiar modo
            </button>
          </div>
          <div className="mb-3 flex flex-wrap gap-2" role="tablist">
            {(["vtubers", "apoyo"] as const).map((t) => (
              <button
                key={t}
                type="button"
                role="tab"
                aria-selected={pestana === t}
                onClick={() => setPestana(t)}
                className={`rounded-full px-4 py-1.5 text-sm font-semibold ${pestana === t ? "bg-teal-400 text-slate-950" : "border border-white/15 hover:bg-slate-800"}`}
              >
                {t === "vtubers" ? "VTubers" : "Apoyo"}
              </button>
            ))}
            {pestana === "vtubers" ? buscador : null}
          </div>
          {error ? <p className="mb-3 rounded-xl bg-rose-950/60 p-3 text-sm text-rose-200">{error}</p> : null}
          <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-6">
            {pestana === "vtubers"
              ? consulta === null
                ? null
                : [
                    ...vtubersCreados.map((def) => tarjeta("apoyo", def.codigo, def)),
                    ...defsPagina.map(({ ficha, def }) => tarjeta("vtubers", ficha.slug, def)),
                  ]
              : apoyoSinVtubers.map((def) => tarjeta("apoyo", def.codigo, def))}
          </ul>
          {pestana === "vtubers" && consulta !== null ? paginador : null}
        </section>

        <aside className="w-full shrink-0 rounded-2xl border border-white/10 bg-slate-950/80 p-4 lg:sticky lg:top-4 lg:max-h-[calc(100vh-2rem)] lg:w-80 lg:overflow-y-auto">
          {cuentaTcg.cuenta ? (
            <div className="mb-3 flex flex-col gap-2 border-b border-white/10 pb-3 text-sm">
              <label htmlFor="mis-mazos" className="text-xs uppercase tracking-widest text-slate-400">
                Mazos de {cuentaTcg.cuenta.nombre} ({cuentaTcg.mazos.length}/{MAZOS_POR_CUENTA})
              </label>
              <select
                id="mis-mazos"
                value={cuentaTcg.activo ?? ""}
                onChange={(e) => void cuentaTcg.elegir(e.target.value)}
                className="min-h-10 w-full rounded-lg border border-white/15 bg-slate-900 px-2"
              >
                {cuentaTcg.activo ? null : <option value="">Mazo nuevo</option>}
                {cuentaTcg.mazos.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.id === cuentaTcg.activo ? mazo.nombre : m.mazo.nombre}
                  </option>
                ))}
              </select>
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <button
                  type="button"
                  disabled={!cuentaTcg.activo || cuentaTcg.mazos.length >= MAZOS_POR_CUENTA}
                  onClick={() => void cuentaTcg.nuevo()}
                  className="min-h-8 rounded-full border border-white/20 px-3 hover:bg-slate-800 disabled:opacity-40"
                >
                  Nuevo mazo
                </button>
                {borrando ? (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setBorrando(false);
                        void cuentaTcg.borrar();
                      }}
                      className="min-h-8 rounded-full bg-rose-400 px-3 font-bold text-slate-950"
                    >
                      Sí, borrarlo
                    </button>
                    <button type="button" onClick={() => setBorrando(false)} className="min-h-8 rounded-full border border-white/20 px-3 hover:bg-slate-800">
                      No
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    disabled={!cuentaTcg.activo}
                    onClick={() => setBorrando(true)}
                    className="min-h-8 rounded-full border border-white/20 px-3 hover:bg-slate-800 disabled:opacity-40"
                  >
                    Borrar mazo
                  </button>
                )}
              </div>
              <p role="status" className={`text-xs ${cuentaTcg.guardado === "error" ? "text-amber-200" : "text-slate-400"}`}>
                {cuentaTcg.guardado === "error"
                  ? `Sin guardar en tu cuenta: ${cuentaTcg.error ?? ""}`
                  : cuentaTcg.guardado === "guardando"
                    ? "Guardando…"
                    : cuentaTcg.activo
                      ? "Guardado en tu cuenta."
                      : "Se guarda en tu cuenta en cuanto lo cambies."}
              </p>
            </div>
          ) : (
            <p className="mb-3 border-b border-white/10 pb-3 text-xs text-slate-400">
              Este mazo está solo en este navegador.{" "}
              <Link href="/game/entrar" className="font-semibold text-teal-300 underline">
                Entra con tu ficha
              </Link>{" "}
              para tenerlo en tu cuenta.
            </p>
          )}
          <label htmlFor="nombre-mazo" className="text-xs uppercase tracking-widest text-slate-400">
            Nombre del mazo
          </label>
          <input
            id="nombre-mazo"
            value={mazo.nombre}
            maxLength={40}
            onChange={(e) => setMazo((m) => ({ ...m, nombre: e.target.value }))}
            className="mt-1 w-full rounded-lg border border-white/15 bg-slate-900 px-3 py-2 font-bold"
          />
          <p className={`mt-3 text-sm font-bold ${problemas.length ? "text-amber-300" : "text-teal-300"}`}>
            {total} / {REGLAS_POR_DEFECTO.mazoMinimo}–{REGLAS_POR_DEFECTO.mazoMaximo} cartas
          </p>
          <div className="mt-2 flex h-16 items-end gap-1" aria-label="Curva de costes">
            {curva.map((n, i) => (
              <div key={i} className="flex flex-1 flex-col items-center gap-0.5 text-[10px] text-slate-400">
                <div className="w-full rounded-t bg-teal-400/70" style={{ height: `${(n / maxCurva) * 44}px` }} />
                {i + 1}
              </div>
            ))}
          </div>
          {aviso ? <p className="mt-2 rounded-lg bg-amber-950/60 p-2 text-xs text-amber-100">{aviso}</p> : null}
          {problemas.length ? (
            <ul className="mt-2 list-disc pl-4 text-xs text-amber-200">
              {problemas.map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-xs text-teal-200">Listo para jugar: el menú del juego lo usará.</p>
          )}
          {fuera.size ? (
            <button type="button" onClick={quitarFueraDeFaccion} className="mt-2 w-full rounded-full border border-rose-300/40 py-1.5 text-xs font-semibold text-rose-200 hover:bg-rose-950/50">
              Quitar las que no encajan ({fuera.size})
            </button>
          ) : null}
          {legendariasSobrantes.length ? (
            <button
              type="button"
              onClick={dejarLegendariasEnSuTope}
              className="mt-2 w-full rounded-full border border-amber-300/40 py-1.5 text-xs font-semibold text-amber-200 hover:bg-amber-950/50"
            >
              Dejar 1 copia de cada Legendaria ({legendariasSobrantes.length})
            </button>
          ) : null}
          <ul className="mt-3 flex flex-col gap-1 text-sm">
            {filas.map((f) => {
              const esInsignia = f.tipo === "vtubers" && modo === "faccion" && f.clave === mazo.insignia;
              const noEncaja = fuera.has(f.clave);
              return (
                <li
                  key={`${f.tipo}-${f.clave}`}
                  className={`flex items-center gap-2 rounded-lg px-2 py-1 ${noEncaja ? "bg-rose-950/70 ring-1 ring-rose-400/50" : esInsignia ? "bg-fuchsia-950/70 ring-1 ring-fuchsia-300/50" : "bg-slate-900/80"}`}
                  title={noEncaja ? "No comparte facción con la insignia" : esInsignia ? "Carta insignia" : undefined}
                >
                  <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-teal-950 text-xs font-black text-teal-200">{f.def?.coste ?? "?"}</span>
                  {f.def ? (
                    <button
                      type="button"
                      onClick={() => f.def && setAmpliada({ tipo: f.tipo, clave: f.clave, def: f.def })}
                      className="min-w-0 flex-1 truncate text-left hover:text-teal-200 hover:underline"
                      aria-label={`Ver ${f.def.nombre} en grande`}
                    >
                      {esInsignia ? <span aria-label="Insignia">★ </span> : null}
                      {f.def.nombre}
                    </button>
                  ) : (
                    <span className="min-w-0 flex-1 truncate">{f.clave}</span>
                  )}
                  <button
                    type="button"
                    onClick={() => cambiar(f.tipo, f.clave, -1)}
                    disabled={esInsignia && f.n <= 1}
                    className="h-7 w-7 rounded-full border border-white/15 disabled:opacity-40"
                    aria-label={`Quitar una copia de ${f.def?.nombre ?? f.clave}`}
                  >
                    −
                  </button>
                  <span className="w-5 text-center font-bold">{f.n}</span>
                  <button
                    type="button"
                    onClick={() => cambiar(f.tipo, f.clave, 1)}
                    disabled={f.n >= topeDe(f.tipo, f.clave)}
                    className="h-7 w-7 rounded-full border border-white/15 disabled:opacity-40"
                    aria-label={`Añadir una copia de ${f.def?.nombre ?? f.clave}`}
                  >
                    +
                  </button>
                </li>
              );
            })}
          </ul>
          <div className="mt-4 flex gap-2">
            <Link href="/game" className="flex-1 rounded-full bg-teal-400 py-2 text-center font-bold text-slate-950 hover:bg-teal-300">
              Jugar
            </Link>
            {/* Vacía el mazo abierto. Con cuenta no se ofrece: borraría el guardado, y arriba se crea otro aparte. */}
            {cuentaTcg.cuenta ? null : (
              <button
                type="button"
                onClick={() => {
                  setMazo(mazoVacio());
                  reiniciarCatalogo();
                  setEligiendo("modo");
                }}
                className="rounded-full border border-white/20 px-4 py-2 text-sm hover:bg-slate-800"
              >
                Nuevo mazo
              </button>
            )}
          </div>
        </aside>
      </div>
      {ventanaAmpliada}
    </main>
  );
}
