// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
"use client";
/**
 * Constructor de mazos: a la izquierda TUS cartas (VTubers y apoyo, con búsqueda), a la derecha el mazo. Solo se
 * arma con cartas propias (mad, 2026-12-24): las del mazo inicial y las que salen en los sobres, y de cada una
 * hasta las copias que se tengan. Un invitado no tiene colección: se le invita a entrar.
 *
 * Se guarda solo a cada cambio (por slug y código, ver `mazo-guardado.ts`): en el navegador y en la cuenta, donde
 * caben varios (`cuenta-tcg.ts`). Las miniaturas son el MISMO dibujo 2D de la mesa (`dibujarCarta`), así la
 * carta que eliges es la que ves al jugar. Sin WebGL: es una página de listas.
 *
 * Al crear un mazo se elige el modo: **Indie** (todas) o **Facción** (primero una carta
 * insignia; luego solo salen las VTubers que comparten alguna de sus facciones). El filtro se vuelve a
 * comprobar al validar el mazo, en el menú y en el servidor de salas (`problemasDelMazo`).
 *
 * Los VTubers CREADOS en el mantenedor (`VTC-<id>`) llegan con las cartas de apoyo (no son fichas del
 * catálogo) pero se ofrecen en la pestaña VTubers, con el mismo filtro de Facción y de búsqueda; en el mazo se guardan por código, en `apoyo`.
 *
 * Tocar una carta (colección, apoyo, insignia o la lista del mazo) la AMPLÍA (`CartaAmpliada`) para leer
 * su efecto, con los botones para añadirla, quitarla o elegirla como insignia y la descarga en PNG.
 * Para armar rápido, cada miniatura lleva además su botón «+». La lista del mazo enseña un recorte de cada carta y la
 * carta entera al pasar el puntero (`vista-de-carta.tsx`).
 *
 * Los filtros y el orden (`filtro-cartas.ts`) se aplican sobre lo que ya deja ver el modo, junto con la búsqueda y antes
 * de repartir en páginas.
 */
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { cartaDeFicha, cartasDeApoyo, type ApoyoTcg, type FichaTcg } from "@/lib/tcg/cartas";
import { cartasQueFaltan, problemaDeColeccion, soloPropias, type Coleccion } from "@/lib/tcg/coleccion";
import { compartenFaccion, linajeDeFicha, nombreDeFaccion } from "@/lib/tcg/facciones";
import { filtrarCartas, opcionesDeEfecto, opcionesDeFaccion, SIN_FILTRO, type FiltroDeCartas } from "@/lib/tcg/filtro-cartas";
import {
  creadosFueraDeFaccion,
  encajaEnMazo,
  fueraDeFaccion,
  legendariasDeMas,
  mazoVacio,
  modoDe,
  problemasDelMazo,
  sinLegendariasDeMas,
  totalDe,
  type MazoGuardado,
} from "@/lib/tcg/mazo-guardado";
import { MAZOS_POR_CUENTA } from "@/lib/tcg/mazos-cuenta";
import { copiasPermitidas, REGLAS_POR_DEFECTO } from "@/lib/tcg/reglas";
import type { DefCarta } from "@/lib/tcg/tipos";

import { CartaAmpliada, type AccionCarta } from "./carta-ampliada";
import { pedirCuenta, useCuentaTcg } from "./cuenta-tcg";
import { FiltrosCartas } from "./filtros-cartas";
import { MiniCarta } from "./mini-carta";
import { SinCuenta } from "./sin-cuenta";
import { Miniatura, VistaDeCarta } from "./vista-de-carta";

/** Lo que responde `/api/game/coleccion`. */
type MisCartas = { fichas: FichaTcg[]; apoyo: ApoyoTcg; coleccion: Coleccion };

/** Una carta que se puede poner en el mazo; `ficha`, si es una VTuber del catálogo. */
type Ofrecida = { tipo: "vtubers" | "apoyo"; clave: string; def: DefCarta; ficha?: FichaTcg };

const POR_PAGINA = 24;

export function ConstructorMazo() {
  const cuentaTcg = useCuentaTcg();
  const [borrando, setBorrando] = useState(false);
  const [mazo, setMazo] = useState<MazoGuardado>(mazoVacio);
  const [cargado, setCargado] = useState(false);
  /** Pantalla previa al constructor: elegir modo o carta insignia. */
  const [eligiendo, setEligiendo] = useState<null | "modo" | "insignia">(null);
  const [pestana, setPestana] = useState<"vtubers" | "apoyo">("vtubers");
  const [q, setQ] = useState("");
  const [busqueda, setBusqueda] = useState("");
  const [filtros, setFiltros] = useState<FiltroDeCartas>(SIN_FILTRO);
  const [page, setPage] = useState(1);
  const [mias, setMias] = useState<MisCartas | null>(null);
  const [error, setError] = useState<string | null>(null);
  /** Carta abierta en grande: qué lista (vtubers/apoyo/insignia) y su clave. */
  const [ampliada, setAmpliada] = useState<null | { tipo: "vtubers" | "apoyo" | "insignia"; clave: string; def: DefCarta; ficha?: FichaTcg }>(null);
  /** Fila del mazo bajo el puntero (o con el foco del teclado) y dónde está: enseña su carta entera. */
  const [asomada, setAsomada] = useState<null | { fila: string; caja: DOMRect }>(null);
  const cerrarAmpliada = useCallback(() => setAmpliada(null), []);
  const conocidas = useMemo(() => new Map((mias?.fichas ?? []).map((f) => [f.slug, f])), [mias]);
  /** Todas las cartas de apoyo, con lo del mantenedor; en el catálogo solo se ofrecen las que se tienen. */
  const apoyos = useMemo(() => cartasDeApoyo(mias?.apoyo), [mias]);
  const tengo: Coleccion = mias?.coleccion ?? { vtubers: {}, apoyo: {} };
  /** Las cartas propias, ya dibujables. Se hacen una vez: ordenar y filtrar las mira todas, y son cientos. */
  const cartas = useMemo(() => {
    const mejoradas = new Set(mias?.coleccion.mejoradas);
    const comoLaTengo = (def: DefCarta): DefCarta => (mejoradas.has(def.slug ?? def.codigo) ? { ...def, mejorada: true } : def);
    return {
      vtubers: new Map([...conocidas].map(([clave, ficha]) => [clave, { tipo: "vtubers" as const, clave, ficha, def: comoLaTengo(cartaDeFicha(ficha)) }])),
      apoyo: new Map(apoyos.map((def) => [def.codigo, { tipo: "apoyo" as const, clave: def.codigo, def: comoLaTengo(def) }])),
    };
  }, [conocidas, apoyos, mias]);

  // Abre el mazo que toca (al cargar o al cambiar de mazo). Sin mazo (o vacío y sin modo) se empieza eligiendo el modo.
  const { abierto, guardar, cuenta } = cuentaTcg;
  /** Lo último abierto o guardado, para no volver a subir un mazo que nadie tocó. */
  const conocido = useRef("");
  useEffect(() => {
    if (!abierto) {
      return;
    }
    const guardado = abierto.mazo ?? mazoVacio();
    conocido.current = JSON.stringify(guardado);
    setMazo(guardado);
    setPage(1);
    // Otro mazo puede ser de otra facción: lo filtrado antes no estaría ni en el menú.
    setFiltros(SIN_FILTRO);
    setEligiendo(!guardado.modo && totalDe(guardado) === 0 ? "modo" : null);
    setCargado(true);
  }, [abierto]);

  const conCuenta = cuenta !== null;
  useEffect(() => {
    if (!conCuenta) {
      return;
    }
    let vivo = true;
    pedirCuenta<MisCartas>("GET", "/api/game/coleccion")
      .then((r) => vivo && setMias(r))
      .catch((e: Error) => vivo && setError(e.message));
    return () => {
      vivo = false;
    };
  }, [conCuenta]);

  useEffect(() => {
    const texto = JSON.stringify(mazo);
    if (cargado && texto !== conocido.current) {
      conocido.current = texto;
      guardar(mazo);
    }
  }, [mazo, cargado, guardar]);

  const modo = modoDe(mazo);
  const insignia = mazo.insignia ? conocidas.get(mazo.insignia) : undefined;
  // Con sus madres: una subfacción cuenta como su facción madre.
  const filtro = modo === "faccion" && insignia ? linajeDeFicha(insignia) : null;
  const texto = busqueda.toLowerCase();
  const seBusca = (nombre: string) => !texto || nombre.toLowerCase().includes(texto);
  const apoyosMios: Ofrecida[] = [...cartas.apoyo.values()].filter((c) => tengo.apoyo[c.clave]);
  /**
   * Las VTubers que deja ver el modo: candidatas a insignia (con facción), las de la facción de la insignia o todas. Las creadas
   * en el mantenedor van primero, salvo al elegir insignia: no pueden serlo.
   */
  const vtubers: Ofrecida[] =
    eligiendo === "insignia"
      ? [...cartas.vtubers.values()].filter((c) => c.ficha.facciones.length > 0)
      : [
          ...apoyosMios.filter((c) => c.def.tipo === "vtuber" && (modo !== "faccion" || (filtro !== null && compartenFaccion(filtro, c.def.facciones)))),
          ...[...cartas.vtubers.values()].filter((c) => modo !== "faccion" || (filtro !== null && encajaEnMazo(c.ficha, filtro))),
        ];
  const enApoyo = eligiendo !== "insignia" && pestana === "apoyo";
  const delModo = enApoyo ? apoyosMios.filter((c) => c.def.tipo !== "vtuber") : vtubers;
  const ofrecidas = filtrarCartas(enApoyo ? delModo : delModo.filter((c) => seBusca(c.def.nombre)), filtros);
  const paginas = enApoyo ? 1 : Math.max(1, Math.ceil(ofrecidas.length / POR_PAGINA));
  const enPagina = enApoyo ? ofrecidas : ofrecidas.slice((page - 1) * POR_PAGINA, page * POR_PAGINA);
  const faccionesCreadas = new Map((mias?.apoyo.armas ?? []).map((c) => [c.codigo, c.facciones ?? []]));
  const filtrando = Boolean(filtros.faccion || filtros.efecto);

  const cambiarFiltros = (f: FiltroDeCartas) => {
    setPage(1);
    setFiltros(f);
  };

  const irAPestana = (t: "vtubers" | "apoyo") => {
    setPestana(t);
    // Cada pestaña tiene sus facciones y efectos: lo elegido en una puede no existir en la otra. El orden sí vale.
    cambiarFiltros({ ...filtros, faccion: "", efecto: "" });
  };

  const reiniciarCatalogo = () => {
    setPage(1);
    setFiltros(SIN_FILTRO);
    setQ("");
    setBusqueda("");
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
    setMazo((m) => ({ ...m, modo: "faccion", insignia: f.slug, vtubers: { ...m.vtubers, [f.slug]: Math.max(1, m.vtubers[f.slug] ?? 0) } }));
    reiniciarCatalogo();
    setEligiendo(null);
  };

  /** Copias que se pueden poner: las que se tienen, hasta 3 (1 si es Legendaria). */
  const topeDe = (tipo: "vtubers" | "apoyo", clave: string) => {
    return Math.min(copiasPermitidas(cartas[tipo].get(clave)?.def.rareza), tengo[tipo][clave] ?? 0);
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
  // Una carta que no se tiene se avisa con su propio mensaje; las reglas de Facción se miran sobre las demás.
  const sinTener = cartasQueFaltan(mazo, tengo);
  const nombreDe = (clave: string) => conocidas.get(clave)?.nombre ?? apoyos.find((c) => c.codigo === clave)?.nombre;
  const noTengo = problemaDeColeccion(mazo, tengo, nombreDe);
  const problemas = [...(noTengo ? [noTengo] : []), ...problemasDelMazo(mazo, REGLAS_POR_DEFECTO, apoyos, conocidas.values())];
  const fuera = new Set([...fueraDeFaccion(mazo, conocidas.values()), ...creadosFueraDeFaccion(mazo, conocidas.values(), apoyos)]);
  const legendariasSobrantes = legendariasDeMas(mazo, conocidas.values(), apoyos);
  const filas = (["vtubers", "apoyo"] as const)
    .flatMap((tipo) => Object.entries(mazo[tipo]).map(([clave, n]) => ({ id: `${tipo}-${clave}`, tipo, clave, n, def: cartas[tipo].get(clave)?.def ?? null })))
    .sort((a, b) => (a.def?.coste ?? 99) - (b.def?.coste ?? 99));
  // Si se quitó su última copia, la fila ya no está y nadie avisó de que salió el puntero.
  const filaAsomada = ampliada ? undefined : filas.find((f) => f.id === asomada?.fila);
  const curva = Array.from({ length: 8 }, (_, i) => filas.filter((f) => f.def?.coste === i + 1).reduce((a, f) => a + f.n, 0));
  const maxCurva = Math.max(1, ...curva);
  const etiquetasFaccion = (f: FichaTcg) => f.facciones.map(nombreDeFaccion).join(" · ");

  const tarjeta = (tipo: "vtubers" | "apoyo", clave: string, def: DefCarta) => {
    const n = mazo[tipo][clave] ?? 0;
    const tope = topeDe(tipo, clave);
    const lleno = n >= tope;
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
        <span
          className={`pointer-events-none absolute bottom-2 left-1 rounded-full px-2 text-xs font-black ${n ? "bg-teal-400 text-slate-950" : "bg-slate-950/85 text-slate-200"}`}
        >
          {n} / {tope}
          <span className="sr-only"> en el mazo</span>
        </span>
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
    const tope = topeDe(a.tipo, a.clave);
    const copias = tengo[a.tipo][a.clave] ?? 0;
    const esInsignia = a.tipo === "vtubers" && modo === "faccion" && mazo.insignia === a.clave;
    return {
      acciones: [
        { etiqueta: "Añadir al mazo", principal: true, alHacer: () => cambiar(a.tipo as "vtubers" | "apoyo", a.clave, 1), deshabilitada: n >= tope },
        { etiqueta: "Quitar una", alHacer: () => cambiar(a.tipo as "vtubers" | "apoyo", a.clave, -1), deshabilitada: n === 0 || (esInsignia && n <= 1) },
      ],
      nota: `Tienes ${copias} · en este mazo: ${n} de ${tope}${esInsignia ? " · insignia" : ""}`,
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

  const menuDeFiltros = (
    <FiltrosCartas
      filtro={filtros}
      cambiar={cambiarFiltros}
      facciones={enApoyo ? [] : opcionesDeFaccion(delModo.flatMap((c) => c.ficha?.facciones ?? faccionesCreadas.get(c.clave) ?? []))}
      efectos={opcionesDeEfecto(delModo.map((c) => c.def))}
      total={ofrecidas.length}
    />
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

  if (abierto && !cuenta) {
    return <SinCuenta titulo="Arma tu propio mazo" error={cuentaTcg.error} />;
  }
  // Hasta tener la cuenta y sus cartas no se enseña nada que se pueda tocar: se perdería al llegar su mazo.
  if (!abierto || !cuenta || !mias) {
    return (
      <main className="grid min-h-screen place-items-center bg-[#05060c] p-6 text-center text-slate-300">
        {error ? (
          <p role="alert">
            {error}{" "}
            <Link href="/game" className="font-semibold text-teal-300 underline">
              Volver al juego
            </Link>
          </p>
        ) : (
          <p role="status">Abriendo tu colección…</p>
        )}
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
              <span className="text-sm text-slate-300">Todas tus cartas. Mezcla VTubers de cualquier facción.</span>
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
          {menuDeFiltros}
          <p className="text-sm text-slate-300">
            Sus facciones definen el mazo: solo podrás añadir VTubers que compartan alguna de ellas (las subfacciones cuentan como su facción madre). La insignia entra en el mazo con una copia.
          </p>
          {ofrecidas.length ? null : (
            <p className="rounded-xl bg-slate-900 p-4 text-sm text-slate-300">
              {filtrando ? "Ninguna VTuber tuya con facción cumple esos filtros." : texto ? "Ninguna VTuber tuya con facción se llama así." : "Todavía no tienes VTubers con facción. Pueden salirte en los sobres."}
            </p>
          )}
          <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-6">
            {enPagina.map(({ ficha, def }) => ficha && (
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
                ) : (
                  "Ya no tienes la carta insignia: elige otra."
                )}
              </span>
            ) : (
              <span className="min-w-0 flex-1">Todas tus cartas.</span>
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
                onClick={() => irAPestana(t)}
                className={`rounded-full px-4 py-1.5 text-sm font-semibold ${pestana === t ? "bg-teal-400 text-slate-950" : "border border-white/15 hover:bg-slate-800"}`}
              >
                {t === "vtubers" ? "VTubers" : "Apoyo"}
              </button>
            ))}
            {pestana === "vtubers" ? buscador : null}
          </div>
          {menuDeFiltros}
          <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-6">
            {enPagina.map((c) => tarjeta(c.tipo, c.clave, c.def))}
          </ul>
          {!enPagina.length && (filtrando || !enApoyo) ? (
            <p className="rounded-xl bg-slate-900 p-4 text-sm text-slate-300">
              {filtrando ? "Ninguna carta tuya cumple esos filtros." : texto ? "Ninguna VTuber tuya se llama así." : "No tienes más VTubers de esta facción. Pueden salirte en los sobres."}
            </p>
          ) : null}
          {paginas > 1 ? paginador : null}
        </section>

        <aside className="w-full shrink-0 rounded-2xl border border-white/10 bg-slate-950/80 p-4 lg:sticky lg:top-4 lg:max-h-[calc(100vh-2rem)] lg:w-80 lg:overflow-y-auto">
          <div className="mb-3 flex flex-col gap-2 border-b border-white/10 pb-3 text-sm">
            <label htmlFor="mis-mazos" className="text-xs uppercase tracking-widest text-slate-400">
              Mazos de {cuenta.nombre} ({cuentaTcg.mazos.length}/{MAZOS_POR_CUENTA})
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
          {problemas.length ? (
            <ul className="mt-2 list-disc pl-4 text-xs text-amber-200">
              {problemas.map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-xs text-teal-200">Listo para jugar: el menú del juego lo usará.</p>
          )}
          {sinTener.length ? (
            <button
              type="button"
              onClick={() => setMazo((m) => soloPropias(m, tengo))}
              className="mt-2 w-full rounded-full border border-amber-300/40 py-1.5 text-xs font-semibold text-amber-200 hover:bg-amber-950/50"
            >
              Quitar las que no tengo ({sinTener.reduce((a, c) => a + c.faltan, 0)})
            </button>
          ) : null}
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
                  key={f.id}
                  onPointerEnter={(e) => e.pointerType === "mouse" && setAsomada({ fila: f.id, caja: e.currentTarget.getBoundingClientRect() })}
                  onPointerLeave={() => setAsomada(null)}
                  onFocus={(e) => e.target.matches(":focus-visible") && setAsomada({ fila: f.id, caja: e.currentTarget.getBoundingClientRect() })}
                  onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && setAsomada((a) => (a?.fila === f.id ? null : a))}
                  className={`flex items-center gap-2 rounded-lg px-2 py-1 ${noEncaja ? "bg-rose-950/70 ring-1 ring-rose-400/50" : esInsignia ? "bg-fuchsia-950/70 ring-1 ring-fuchsia-300/50" : "bg-slate-900/80"}`}
                  title={noEncaja ? "No comparte facción con la insignia" : esInsignia ? "Carta insignia" : undefined}
                >
                  <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-teal-950 text-xs font-black text-teal-200">{f.def?.coste ?? "?"}</span>
                  {f.def ? (
                    <button
                      type="button"
                      onClick={() => f.def && setAmpliada({ tipo: f.tipo, clave: f.clave, def: f.def })}
                      className="flex min-w-0 flex-1 items-center gap-2 text-left hover:text-teal-200 hover:underline"
                      aria-label={`Ver ${f.def.nombre} en grande`}
                    >
                      <Miniatura def={f.def} />
                      <span className="min-w-0 truncate">
                        {esInsignia ? <span aria-label="Insignia">★ </span> : null}
                        {f.def.nombre}
                      </span>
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
          </div>
        </aside>
      </div>
      {filaAsomada?.def && asomada ? <VistaDeCarta def={filaAsomada.def} fila={asomada.caja} /> : null}
      {ventanaAmpliada}
    </main>
  );
}
