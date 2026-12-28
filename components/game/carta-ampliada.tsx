// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
"use client";
/**
 * Carta AMPLIADA fuera de la partida (mad, 2026-12-21: «al seleccionar la carta se agrande para ver
 * el efecto. No en partida sino en selección»). Se abre al tocar una carta en el constructor de mazos
 * (catálogo, apoyo, insignia y la lista del mazo): la carta crece desde el centro con el mismo
 * dibujo de la mesa, a la resolución de la pantalla (nítida también en teléfonos), y al lado su
 * texto en letra grande y el glosario de sus palabras clave. Abajo, lo que se puede hacer con ella
 * (añadir, quitar, elegir como insignia) y «Descargar PNG» (`exportar-carta.ts`).
 *
 * En partida sigue el inspector de `juego-tcg.tsx`, que muestra los stats vivos de la mesa.
 */
import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from "react";

import { explicaciones } from "@/lib/tcg/palabras-clave";
import { NOMBRE_TIPO, type DefCarta } from "@/lib/tcg/tipos";
import { diaDe, fechaLarga } from "@/shared/tcg-dias.mjs";

import { ALTO, ANCHO, dibujarCarta } from "./dibujar-carta";
import { descargarCartaPng } from "./exportar-carta";
import { imagenesDeCarta } from "./imagenes";

export type AccionCarta = {
  etiqueta: string;
  alHacer: () => void;
  deshabilitada?: boolean;
  /** `principal` = botón lleno; el resto, con borde. */
  principal?: boolean;
};

/** Resolución del lienzo: la de la pantalla (2× o 3×), para que la letra no se vea borrosa. */
const yaPaso = (dia: string) => diaDe(Date.now()) > dia;

function escalaDePantalla() {
  const dpr = typeof window === "undefined" ? 1 : window.devicePixelRatio || 1;
  return Math.min(3, Math.max(2, Math.ceil(dpr)));
}

/** El reflejo de una carta mejorada va donde está el puntero. */
function seguir(e: PointerEvent<HTMLElement>) {
  const r = e.currentTarget.getBoundingClientRect();
  e.currentTarget.style.setProperty("--mx", `${((e.clientX - r.left) / r.width) * 100}%`);
  e.currentTarget.style.setProperty("--my", `${((e.clientY - r.top) / r.height) * 100}%`);
}

const ESTILOS = `
@keyframes amp-velo{from{opacity:0}to{opacity:1}}
@keyframes amp-crecer{0%{opacity:0;transform:scale(.45) rotateY(28deg)}70%{opacity:1;transform:scale(1.03) rotateY(0)}100%{opacity:1;transform:none}}
@keyframes amp-caer{0%{opacity:0;transform:translateY(-12px)}100%{opacity:1;transform:none}}
@keyframes amp-barrer{from{background-position:160% 0,50% 50%}to{background-position:-60% 0,50% 50%}}
/* Una mejorada: un barrido al abrirla o mejorarla y, después, un reflejo que sigue al puntero. */
.amp-reflejo{position:absolute;inset:0;border-radius:6%;pointer-events:none;mix-blend-mode:color-dodge;
background:linear-gradient(105deg,transparent 40%,#7ff0dcb0 46%,#fff 50%,#ff9fd8b0 54%,transparent 60%) 160% 0/250% 100% no-repeat,
radial-gradient(circle at var(--mx,30%) var(--my,18%),#ffffff80,#9fd0ff40 16%,transparent 38%);animation:amp-barrer 1.3s ease-out .35s both}
@media (prefers-reduced-motion: reduce){.amp-anim{animation-duration:1ms!important}.amp-reflejo{animation:none}}
`;

export function CartaAmpliada({
  def,
  cerrar,
  acciones = [],
  nota,
}: Readonly<{ def: DefCarta; cerrar: () => void; acciones?: AccionCarta[]; nota?: ReactNode }>) {
  const ref = useRef<HTMLCanvasElement>(null);
  const primero = useRef<HTMLButtonElement>(null);
  const [, setCargadas] = useState(0);
  const [bajando, setBajando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const c = ref.current;
    if (!c) {
      return;
    }
    const escala = escalaDePantalla();
    if (c.width !== ANCHO * escala) {
      c.width = ANCHO * escala;
      c.height = ALTO * escala;
    }
    const ctx = c.getContext("2d");
    if (!ctx) {
      return;
    }
    dibujarCarta(ctx, def, imagenesDeCarta(def, () => setCargadas((n) => n + 1)), undefined, escala);
  });

  useEffect(() => {
    primero.current?.focus();
    const tecla = (ev: KeyboardEvent) => ev.key === "Escape" && cerrar();
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  }, [cerrar]);

  // Otra carta en la misma ventana: el aviso de error era de la anterior.
  useEffect(() => setError(null), [def.codigo]);

  const descargar = () => {
    setBajando(true);
    setError(null);
    descargarCartaPng(def)
      .catch((e: Error) => setError(e.message))
      .finally(() => setBajando(false));
  };

  const lineas = def.texto.split("\n").filter(Boolean);
  const claves = explicaciones(def);
  const stats = def.tipo === "vtuber" ? ` · Salud ${def.salud} · Ataque ${def.ataque} · Defensa ${def.defensa}` : "";
  const botonBase = "min-h-11 rounded-full px-5 text-sm font-bold transition active:scale-95 disabled:opacity-40";

  return (
    <div
      className="amp-anim fixed inset-0 z-50 flex items-center justify-center bg-[#05060c]/80 p-4 backdrop-blur-md [animation:amp-velo_.2s_ease-out]"
      role="dialog"
      aria-modal="true"
      aria-label={def.nombre}
      onClick={cerrar}
    >
      <style>{ESTILOS}</style>
      <div
        className="flex max-h-full w-full max-w-4xl flex-col items-center gap-4 overflow-y-auto sm:flex-row sm:justify-center sm:gap-8"
        onClick={(ev) => ev.stopPropagation()}
      >
        <div className="relative shrink-0 [perspective:1200px]" onPointerMove={def.mejorada ? seguir : undefined}>
          <canvas
            ref={ref}
            width={ANCHO * 2}
            height={ALTO * 2}
            className="amp-anim h-auto w-[min(380px,78vw,calc(62dvh*0.714))] rounded-[6%] drop-shadow-[0_30px_60px_rgba(0,0,0,0.75)] [animation:amp-crecer_.45s_cubic-bezier(.2,1.1,.3,1)]"
            role="img"
            aria-label={`${def.nombre}: ${def.texto}`}
          />
          {def.mejorada ? <div className="amp-reflejo" aria-hidden="true" /> : null}
        </div>
        <div className="amp-anim flex w-full max-w-sm flex-col gap-3 text-left text-slate-100 [animation:amp-caer_.4s_ease-out_.1s_both]">
          <div>
            <p className="text-xs font-semibold text-slate-400">
              {NOMBRE_TIPO[def.tipo]} · Coste {def.coste}
              {stats}
            </p>
            <h2 className="text-3xl font-black leading-tight">{def.nombre}</h2>
            {def.mejorada ? <p className="mt-1 text-sm font-semibold text-[#ffd9f3]">Mejorada</p> : null}
            {def.evento ? (
              <p className="mt-1 text-sm font-semibold text-[#ff7d92]">
                Carta de evento: {yaPaso(def.evento.hasta) ? "se consiguió" : "se consigue"} del {fechaLarga(def.evento.desde)} al {fechaLarga(def.evento.hasta)}
              </p>
            ) : null}
            {nota ? <div className="mt-1 text-sm font-semibold text-teal-300">{nota}</div> : null}
          </div>
          {lineas.length ? (
            <ul className="flex flex-col gap-1.5 text-base leading-snug">
              {lineas.map((l, i) => (
                <li key={`${i}-${l}`}>{l}</li>
              ))}
            </ul>
          ) : null}
          {claves.length ? (
            <dl className="flex flex-col gap-2 rounded-xl bg-white/[0.05] p-3 text-sm leading-snug text-slate-300 ring-1 ring-white/10">
              {claves.map((c) => (
                <div key={c.titulo}>
                  <dt className="font-bold text-amber-200">{c.titulo}</dt>
                  <dd>{c.efecto}</dd>
                </div>
              ))}
            </dl>
          ) : null}
          <div className="flex flex-wrap gap-2">
            {acciones.map((a, i) => (
              <button
                key={a.etiqueta}
                ref={i === 0 ? primero : undefined}
                type="button"
                onClick={a.alHacer}
                disabled={a.deshabilitada}
                className={`${botonBase} ${a.principal ? "bg-teal-400 text-slate-950 hover:bg-teal-300" : "border border-white/20 hover:bg-slate-800"}`}
              >
                {a.etiqueta}
              </button>
            ))}
            <button type="button" onClick={descargar} disabled={bajando} className={`${botonBase} border border-white/20 hover:bg-slate-800`}>
              {bajando ? "Preparando PNG…" : "Descargar PNG"}
            </button>
            <button
              ref={acciones.length ? undefined : primero}
              type="button"
              onClick={cerrar}
              className={`${botonBase} border border-white/20 hover:bg-slate-800`}
            >
              Cerrar
            </button>
          </div>
          {error ? (
            <p role="alert" className="rounded-lg bg-rose-950/60 p-2 text-sm text-rose-200">
              {error}
            </p>
          ) : null}
        </div>
      </div>
    </div>
  );
}
