// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
"use client";
/**
 * Ventana para responder una elección del motor (`Eleccion`): qué cartas descartar, buscar, invocar
 * o copiar, en qué orden dejar el tope de un mazo, o solo mirar (la mano rival) (Ritcher Code, 2026-12-17: «debe ser a elección
 * del jugador»). Pinta las cartas con el mismo lienzo que la mesa (`dibujarCarta`) y responde con
 * la acción `elegir`; el motor valida la respuesta.
 */
import { useEffect, useRef, useState } from "react";

import { defDe } from "@/lib/tcg/motor";
import type { CartaEnJuego, Eleccion, Estado } from "@/lib/tcg/tipos";
import { defParaDibujar } from "@/lib/tcg/vista";

import { ALTO, ANCHO, dibujarCarta } from "./dibujar-carta";
import { imagenesDeCarta } from "./imagenes";

function MiniCarta({ estado, carta, ancho = 112 }: { estado: Estado; carta: CartaEnJuego; ancho?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [, setCargadas] = useState(0);
  const def = defParaDibujar(estado, carta.def, carta.dueno);
  useEffect(() => {
    const c = ref.current;
    if (!c) {
      return;
    }
    const imgs = imagenesDeCarta(def, () => setCargadas((n) => n + 1));
    dibujarCarta(c.getContext("2d") as CanvasRenderingContext2D, def, imgs, undefined, c.width / ANCHO);
  });
  return (
    <canvas
      ref={ref}
      width={ANCHO}
      height={ALTO}
      style={{ width: ancho }}
      className="h-auto rounded-lg drop-shadow-[0_10px_20px_rgba(0,0,0,0.6)]"
      role="img"
      aria-label={`${def.nombre}: ${def.texto}`}
    />
  );
}

type Props = {
  estado: Estado;
  eleccion: Eleccion;
  responder: (uids: string[], fondo: string[]) => void;
  inspeccionar: (uid: string) => void;
};

/** Marca entre `min` y `max` cartas (descartar, buscar, invocar, copiar, sacrificar…). */
function Marcar({ estado, eleccion, responder, inspeccionar }: Props) {
  const [marcadas, setMarcadas] = useState<string[]>([]);
  // Mirar (la mano rival): las cartas se ven, no se marcan, y se cierra con «Listo».
  const soloVer = eleccion.modo === "ver";
  const min = eleccion.min ?? 0;
  const max = eleccion.max ?? 0;
  const cartas = eleccion.cartas ?? [];
  const alternar = (uid: string) =>
    setMarcadas((m) => (m.includes(uid) ? m.filter((x) => x !== uid) : max === 1 ? [uid] : m.length < max ? [...m, uid] : m));
  const lista = marcadas.length >= min && marcadas.length <= max;
  return (
    <>
      <div className="flex max-h-[52dvh] flex-wrap justify-center gap-3 overflow-y-auto p-1">
        {cartas.map((c) => {
          const marcada = marcadas.includes(c.uid);
          return (
            <div key={c.uid} className="flex flex-col items-center gap-1">
              <button
                type="button"
                onClick={() => (soloVer ? inspeccionar(c.uid) : alternar(c.uid))}
                aria-pressed={soloVer ? undefined : marcada}
                className={`rounded-xl p-1 transition active:scale-95 ${marcada ? "bg-[#4ff0c8]/25 shadow-[0_0_0_3px_#4ff0c8]" : "hover:bg-white/10"}`}
              >
                <MiniCarta estado={estado} carta={c} />
              </button>
              <button type="button" onClick={() => inspeccionar(c.uid)} className="text-[11px] text-[#c9bdf5] underline-offset-2 hover:underline">
                Ver carta
              </button>
            </div>
          );
        })}
      </div>
      <button
        type="button"
        disabled={!lista}
        onClick={() => responder(marcadas, [])}
        className="min-h-11 rounded-full bg-[#4ff0c8] px-6 font-bold text-[#120b24] transition hover:bg-[#8ff6dc] active:scale-95 disabled:opacity-40"
      >
        {/* Con mínimo 0 (Contra-efecto) no marcar nada es una respuesta: dejarlo pasar. */}
        {soloVer ? "Listo" : min === 0 && marcadas.length === 0 ? "Dejar pasar" : `Confirmar (${marcadas.length}/${max})`}
      </button>
    </>
  );
}

/** Deja el tope en el orden que quiera; si la habilidad lo permite, baja cartas al fondo. */
function Ordenar({ estado, eleccion, responder, inspeccionar }: Props) {
  const [arriba, setArriba] = useState<CartaEnJuego[]>(eleccion.cartas ?? []);
  const [fondo, setFondo] = useState<CartaEnJuego[]>([]);
  const mover = (lista: CartaEnJuego[], i: number, d: number) => {
    const copia = [...lista];
    const j = i + d;
    if (j < 0 || j >= copia.length) {
      return lista;
    }
    [copia[i], copia[j]] = [copia[j], copia[i]];
    return copia;
  };
  const fila = (c: CartaEnJuego, i: number, enFondo: boolean, total: number) => (
    <li key={c.uid} className="flex items-center gap-3 rounded-xl bg-white/[0.05] p-2">
      <span className="w-6 text-center font-[family-name:var(--font-saira)] text-lg font-bold text-[#ffd27a]">{i + 1}</span>
      <button type="button" onClick={() => inspeccionar(c.uid)} aria-label={`Ver ${defDe(estado, c.def).nombre}`}>
        <MiniCarta estado={estado} carta={c} ancho={64} />
      </button>
      <span className="flex-1 text-sm font-semibold text-[#f3efff]">{defDe(estado, c.def).nombre}</span>
      <div className="flex gap-1">
        <button
          type="button"
          aria-label="Subir"
          disabled={i === 0}
          onClick={() => (enFondo ? setFondo((l) => mover(l, i, -1)) : setArriba((l) => mover(l, i, -1)))}
          className="min-h-9 min-w-9 rounded-full bg-white/10 font-bold hover:bg-white/20 disabled:opacity-30"
        >
          ↑
        </button>
        <button
          type="button"
          aria-label="Bajar"
          disabled={i === total - 1}
          onClick={() => (enFondo ? setFondo((l) => mover(l, i, 1)) : setArriba((l) => mover(l, i, 1)))}
          className="min-h-9 min-w-9 rounded-full bg-white/10 font-bold hover:bg-white/20 disabled:opacity-30"
        >
          ↓
        </button>
        {eleccion.alFondo ? (
          <button
            type="button"
            onClick={() => {
              if (enFondo) {
                setFondo((l) => l.filter((x) => x.uid !== c.uid));
                setArriba((l) => [...l, c]);
              } else {
                setArriba((l) => l.filter((x) => x.uid !== c.uid));
                setFondo((l) => [...l, c]);
              }
            }}
            className="min-h-9 rounded-full border border-[#c9bdf5]/30 px-3 text-xs font-semibold hover:bg-white/10"
          >
            {enFondo ? "Arriba" : "Al fondo"}
          </button>
        ) : null}
      </div>
    </li>
  );
  return (
    <>
      <div className="flex max-h-[56dvh] w-full flex-col gap-3 overflow-y-auto">
        <div>
          <p className="mb-1 text-xs font-semibold text-[#4ff0c8]">Arriba del mazo (la 1 es la próxima que se roba)</p>
          <ol className="flex flex-col gap-1.5">{arriba.map((c, i) => fila(c, i, false, arriba.length))}</ol>
          {!arriba.length ? <p className="text-xs text-slate-400">Ninguna.</p> : null}
        </div>
        {eleccion.alFondo ? (
          <div>
            <p className="mb-1 text-xs font-semibold text-[#ffd27a]">Al fondo del mazo</p>
            <ol className="flex flex-col gap-1.5">{fondo.map((c, i) => fila(c, i, true, fondo.length))}</ol>
            {!fondo.length ? <p className="text-xs text-slate-400">Ninguna.</p> : null}
          </div>
        ) : null}
      </div>
      <button
        type="button"
        onClick={() => responder(arriba.map((c) => c.uid), fondo.map((c) => c.uid))}
        className="min-h-11 rounded-full bg-[#4ff0c8] px-6 font-bold text-[#120b24] transition hover:bg-[#8ff6dc] active:scale-95"
      >
        Confirmar orden
      </button>
    </>
  );
}

export function SelectorEleccion(props: Props) {
  const { eleccion } = props;
  return (
    <div
      className="tcg-anim pointer-events-auto absolute inset-0 z-20 flex items-center justify-center bg-[#120b24]/75 p-3 backdrop-blur-md [animation:velo_.25s_ease-out]"
      role="dialog"
      aria-modal="true"
      aria-label={eleccion.texto ?? "Elige"}
    >
      <div className="tcg-anim flex w-full max-w-2xl flex-col items-center gap-3 rounded-3xl bg-[#120b24]/95 px-4 py-4 text-center shadow-[inset_0_0_0_1.5px_rgba(79,240,200,0.6),0_20px_50px_rgba(0,0,0,0.55)] [animation:caer_.45s_cubic-bezier(.2,1.3,.4,1)]">
        <p className="font-[family-name:var(--font-knewave)] text-xl leading-tight text-[#4ff0c8] sm:text-2xl">{eleccion.texto ?? "Elige"}</p>
        {/* `key`: una elección nueva empieza sin marcas. */}
        {eleccion.modo === "ordenar" ? <Ordenar key={eleccion.id} {...props} /> : <Marcar key={eleccion.id} {...props} />}
      </div>
    </div>
  );
}
