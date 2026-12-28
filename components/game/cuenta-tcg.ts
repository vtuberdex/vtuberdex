// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
"use client";
/**
 * La cuenta del juego en el navegador, para el menú y el constructor: quién entró, sus mazos y cuál está abierto,
 * qué cartas tiene y cuántos sobres le quedan por abrir.
 *
 * El mazo abierto vive siempre en `localStorage` (así un invitado juega igual); con cuenta, además, se sube solo
 * al dejar de tocarlo. Qué copia manda al juntarlas lo decide `lib/tcg/mazos-cuenta.ts`.
 */
import { useCallback, useEffect, useRef, useState } from "react";

import type { Coleccion } from "@/lib/tcg/coleccion";
import type { CopaEnMenu } from "@/app/game/_servidor/copa";
import type { DraftEnMenu } from "@/app/game/_servidor/draft";
import type { FinDeGuerra, GuerraDeLaSemana } from "@/app/game/_servidor/guerra";
import type { JefeDeLaSemana } from "@/app/game/_servidor/jefe";
import type { Cierre, EnTemporada } from "@/app/game/_servidor/temporadas";
import type { Saldo, SobreCerrado } from "@/app/game/_servidor/tienda";
import { recibirCupos, type CuposRecibidos } from "@/lib/tcg/cupo-sobres";
import type { Progreso } from "@/lib/tcg/misiones";
import type { DefCarta } from "@/lib/tcg/tipos";
import { CLAVE_MAZO, leerMazo, mazoVacio, type MazoGuardado } from "@/lib/tcg/mazo-guardado";
import { CLAVE_VINCULO, leerVinculo, reconciliar, type MazoRemoto } from "@/lib/tcg/mazos-cuenta";

export type CuentaTcg = { nombre: string; slug: string };
/** `venta`: si la tienda vende solares ahora. */
export type FragmentosEnMenu = Saldo & { venta: boolean };
/** Un título que acaba de conseguir fuera de un duelo. */
export type TituloNuevo = { titulo: string; sobre: boolean };
/** Lo que responde `/api/game/cuenta`; un invitado solo trae `cuenta: null`. */
export type RespuestaDeCuenta = { cuenta: CuentaTcg | null; mazos: MazoRemoto[]; coleccion?: Coleccion; sobres?: SobreCerrado[]; cupos?: number[]; fragmentos?: FragmentosEnMenu; mesa?: MesaPropia; progreso?: Progreso; temporada?: EnTemporada; cierre?: Cierre; logros?: TituloNuevo[]; jefe?: JefeDeLaSemana | null; guerra?: GuerraDeLaSemana | null; finDeGuerra?: FinDeGuerra; draft?: DraftEnMenu; copa?: CopaEnMenu | null; destacada?: DefCarta | null; eventos?: DefCarta[]; tutorial?: boolean };
/** Con qué juega: los cosméticos del reverso de sus cartas y del tablero (`null` = los de siempre). */
export type MesaPropia = { reverso: string | null; tablero: string | null };
type Guardado = "si" | "guardando" | "error";

/** Dónde guarda la pestaña la partida online en curso, para volver a ella al recargar. */
export const CLAVE_SALA = "vtd-tcg-sala";

const ESPERA_GUARDAR_MS = 800;

/**
 * Escrituras en orden y de una en una. Es del módulo y no del componente: al pasar del constructor al menú, el
 * menú espera a que termine de guardarse lo último antes de preguntar qué hay en la cuenta.
 */
let cola: Promise<unknown> = Promise.resolve();
function enOrden<T>(fn: () => Promise<T>): Promise<T> {
  const p = cola.then(fn);
  cola = p.catch(() => undefined);
  return p;
}

export class ErrorDeCuenta extends Error {
  constructor(
    readonly status: number,
    mensaje: string,
  ) {
    super(mensaje);
  }
}

export async function pedirCuenta<T>(metodo: "GET" | "POST" | "DELETE", ruta: string, cuerpo?: unknown): Promise<T> {
  const r = await fetch(ruta, {
    method: metodo,
    cache: "no-store",
    // `keepalive`: lo último que se tocó se guarda aunque se cierre la página.
    ...(metodo === "GET" ? {} : { keepalive: true, headers: { "content-type": "application/json" }, body: JSON.stringify(cuerpo ?? {}) }),
  });
  const datos = (await r.json().catch(() => ({}))) as T & { detail?: string };
  if (!r.ok) {
    throw new ErrorDeCuenta(r.status, datos.detail ?? "No se pudo conectar con tu cuenta.");
  }
  return datos;
}

function escribirCopia(mazo: MazoGuardado | null, id: string | null, pendiente: boolean) {
  if (mazo) {
    localStorage.setItem(CLAVE_MAZO, JSON.stringify(mazo));
  } else {
    localStorage.removeItem(CLAVE_MAZO);
  }
  localStorage.setItem(CLAVE_VINCULO, JSON.stringify({ id, pendiente }));
}

export function useCuentaTcg() {
  const [cuenta, setCuenta] = useState<CuentaTcg | null>(null);
  const [mazos, setMazos] = useState<MazoRemoto[]>([]);
  /** Copias que tiene de cada carta (`null` = invitado). */
  const [coleccion, setColeccion] = useState<Coleccion | null>(null);
  /** Los sobres sin abrir. */
  const [sobres, setSobres] = useState<SobreCerrado[]>([]);
  /** Los sobres de duelo ya ganados hoy y cuándo vuelve cada uno (`null` = invitado). */
  const [cupos, setCupos] = useState<CuposRecibidos | null>(null);
  const [fragmentos, setFragmentos] = useState<FragmentosEnMenu | null>(null);
  const [mesa, setMesa] = useState<MesaPropia | null>(null);
  /** Misiones, racha y evento (`null` = invitado). */
  const [progreso, setProgreso] = useState<Progreso | null>(null);
  const [temporada, setTemporada] = useState<EnTemporada | null>(null);
  /** Le falta la primera partida, que da un sobre. */
  const [tutorial, setTutorial] = useState(false);
  /** La temporada que se acaba de cobrar: el servidor lo dice una sola vez. */
  const [cierre, setCierre] = useState<Cierre | null>(null);
  const [titulos, setTitulos] = useState<TituloNuevo[]>([]);
  const [jefe, setJefe] = useState<JefeDeLaSemana | null>(null);
  const [guerra, setGuerra] = useState<GuerraDeLaSemana | null>(null);
  const [draft, setDraft] = useState<DraftEnMenu | null>(null);
  const [copa, setCopa] = useState<CopaEnMenu | null>(null);
  const [destacada, setDestacada] = useState<DefCarta | null>(null);
  /** Las cartas de evento que se consiguen hoy. */
  const [eventos, setEventos] = useState<DefCarta[]>([]);
  const [finDeGuerra, setFinDeGuerra] = useState<FinDeGuerra | null>(null);
  /** Mazo que hay que mostrar; cambia al cargar o al pasar a otro, no con cada edición. `null` = cargando. */
  const [abierto, setAbierto] = useState<{ mazo: MazoGuardado | null } | null>(null);
  const [activo, setActivo] = useState<string | null>(null);
  const [guardado, setGuardado] = useState<Guardado>("si");
  const [error, setError] = useState<string | null>(null);

  const conCuenta = useRef(false);
  const id = useRef<string | null>(null);
  const porSubir = useRef<MazoGuardado | null>(null);
  const reloj = useRef<ReturnType<typeof setTimeout> | null>(null);

  const abrir = useCallback((mazo: MazoGuardado | null, nuevoId: string | null) => {
    id.current = nuevoId;
    setActivo(nuevoId);
    escribirCopia(mazo, nuevoId, false);
    setAbierto({ mazo });
  }, []);

  /** Sube lo pendiente ya, sin esperar. */
  const subir = useCallback((): Promise<void> => {
    if (reloj.current) {
      clearTimeout(reloj.current);
      reloj.current = null;
    }
    return enOrden(async () => {
      const mazo = porSubir.current;
      if (!mazo || !conCuenta.current) {
        return;
      }
      porSubir.current = null;
      try {
        const r = await pedirCuenta<{ id: string }>("POST", "/api/game/mazos", { id: id.current, mazo }).catch((e: ErrorDeCuenta) => {
          // Se borró desde otro dispositivo mientras se editaba aquí: se guarda como uno nuevo.
          if (e.status === 404 && id.current) {
            return pedirCuenta<{ id: string }>("POST", "/api/game/mazos", { mazo });
          }
          throw e;
        });
        const viejo = id.current;
        id.current = r.id;
        setActivo(r.id);
        setMazos((l) => [{ id: r.id, mazo }, ...l.filter((x) => x.id !== r.id && x.id !== viejo)]);
        localStorage.setItem(CLAVE_VINCULO, JSON.stringify({ id: r.id, pendiente: porSubir.current !== null }));
        setGuardado(porSubir.current ? "guardando" : "si");
        setError(null);
      } catch (e) {
        // Se queda marcado como pendiente en el navegador: se sube con el próximo cambio o la próxima visita.
        porSubir.current ??= mazo;
        setGuardado("error");
        setError((e as Error).message);
        if ((e as ErrorDeCuenta).status === 401) {
          conCuenta.current = false;
          setCuenta(null);
        }
      }
    });
  }, []);

  const guardar = useCallback(
    (mazo: MazoGuardado) => {
      escribirCopia(mazo, id.current, true);
      if (!conCuenta.current) {
        return;
      }
      porSubir.current = mazo;
      setGuardado("guardando");
      if (reloj.current) {
        clearTimeout(reloj.current);
      }
      reloj.current = setTimeout(() => void subir(), ESPERA_GUARDAR_MS);
    },
    [subir],
  );

  useEffect(() => {
    let vivo = true;
    const local = () => leerMazo(localStorage.getItem(CLAVE_MAZO));
    void enOrden(() => pedirCuenta<RespuestaDeCuenta>("GET", "/api/game/cuenta"))
      .then((r) => {
        if (!vivo) {
          return;
        }
        if (!r.cuenta) {
          id.current = leerVinculo(localStorage.getItem(CLAVE_VINCULO)).id;
          setAbierto({ mazo: local() });
          return;
        }
        conCuenta.current = true;
        setCuenta(r.cuenta);
        setMazos(r.mazos);
        setColeccion(r.coleccion ?? null);
        setSobres(r.sobres ?? []);
        setCupos(r.cupos ? recibirCupos(r.cupos) : null);
        setFragmentos(r.fragmentos ?? null);
        setMesa(r.mesa ?? null);
        setProgreso(r.progreso ?? null);
        setTemporada(r.temporada ?? null);
        setTutorial(r.tutorial ?? false);
        setCierre(r.cierre ?? null);
        setTitulos(r.logros ?? []);
        setJefe(r.jefe ?? null);
        setGuerra(r.guerra ?? null);
        setFinDeGuerra(r.finDeGuerra ?? null);
        setDraft(r.draft ?? null);
        setCopa(r.copa ?? null);
        setDestacada(r.destacada ?? null);
        setEventos(r.eventos ?? []);
        const q = reconciliar(local(), leerVinculo(localStorage.getItem(CLAVE_VINCULO)), r.mazos, r.coleccion);
        abrir(q.mazo, q.id);
        if (q.subir && q.mazo) {
          guardar(q.mazo);
          void subir();
        }
      })
      .catch((e: Error) => {
        // Sin conexión con la cuenta se juega como invitado, pero se dice: la copia del navegador no se toca.
        if (vivo) {
          setError(e.message);
          id.current = leerVinculo(localStorage.getItem(CLAVE_VINCULO)).id;
          setAbierto({ mazo: local() });
        }
      });
    return () => {
      vivo = false;
      if (porSubir.current) {
        void subir();
      }
    };
  }, [abrir, guardar, subir]);

  // Si lo último no se pudo subir no se cambia de mazo: lo pendiente se guardaría encima del otro.
  const elegir = useCallback(
    async (otro: string) => {
      await subir();
      if (porSubir.current) {
        return;
      }
      const m = mazos.find((x) => x.id === otro);
      if (m) {
        abrir(m.mazo, m.id);
      }
    },
    [abrir, mazos, subir],
  );

  /** Un mazo en blanco; entra en la cuenta con su primer cambio. */
  const nuevo = useCallback(async () => {
    await subir();
    if (porSubir.current) {
      return;
    }
    abrir(mazoVacio(), null);
  }, [abrir, subir]);

  const borrar = useCallback(async () => {
    const viejo = id.current;
    porSubir.current = null;
    if (viejo) {
      try {
        await enOrden(() => pedirCuenta("DELETE", "/api/game/mazos", { id: viejo }));
      } catch (e) {
        setError((e as Error).message);
        return;
      }
    }
    const quedan = mazos.filter((x) => x.id !== viejo);
    setMazos(quedan);
    abrir(quedan[0]?.mazo ?? mazoVacio(), quedan[0]?.id ?? null);
    setGuardado("si");
  }, [abrir, mazos]);

  /** Cierra la sesión y quita la copia: en un equipo compartido no se queda el mazo de quien salió. */
  const salir = useCallback(async () => {
    await subir();
    try {
      await pedirCuenta("DELETE", "/api/game/cuenta");
    } catch (e) {
      setError((e as Error).message);
      return;
    }
    conCuenta.current = false;
    setCuenta(null);
    setMazos([]);
    setColeccion(null);
    setSobres([]);
    setCupos(null);
    setFragmentos(null);
    setMesa(null);
    setProgreso(null);
    setTemporada(null);
    setCierre(null);
    setTitulos([]);
    setJefe(null);
    setGuerra(null);
    setFinDeGuerra(null);
    setDraft(null);
    setCopa(null);
    setDestacada(null);
    setEventos([]);
    setTutorial(false);
    abrir(null, null);
  }, [abrir, subir]);

  /** Vuelve a pedir la colección, los sobres y las misiones: un duelo pudo cambiarlos. Si falla se queda lo que había. */
  const refrescar = useCallback(async () => {
    const r = await pedirCuenta<RespuestaDeCuenta>("GET", "/api/game/cuenta").catch(() => null);
    if (r?.cuenta) {
      setColeccion(r.coleccion ?? null);
      setSobres(r.sobres ?? []);
      setCupos(r.cupos ? recibirCupos(r.cupos) : null);
      setFragmentos(r.fragmentos ?? null);
      setMesa(r.mesa ?? null);
      setProgreso(r.progreso ?? null);
      setTemporada(r.temporada ?? null);
      setTutorial(r.tutorial ?? false);
      setCierre((c) => r.cierre ?? c);
      setTitulos((t) => [...t, ...(r.logros ?? [])]);
      setJefe(r.jefe ?? null);
      setGuerra(r.guerra ?? null);
      setFinDeGuerra((f) => r.finDeGuerra ?? f);
      setDraft(r.draft ?? null);
      setCopa(r.copa ?? null);
      setDestacada(r.destacada ?? null);
      setEventos(r.eventos ?? []);
    }
  }, []);

  return { cuenta, mazos, coleccion, sobres, cupos, fragmentos, mesa, progreso, temporada, cierre, titulos, jefe, guerra, finDeGuerra, draft, copa, destacada, eventos, tutorial, refrescar, abierto, activo, guardado, error, guardar, elegir, nuevo, borrar, salir };
}
