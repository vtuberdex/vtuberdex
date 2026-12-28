// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
"use client";
/**
 * La mesa en 2D, para jugar donde el navegador no puede abrir WebGL (aceleración apagada o GPU bloqueada).
 *
 * Las mismas cartas y las mismas reglas: solo se ofrece lo que `accionesLegales` permite. Se toca una carta para ver qué
 * puede hacer y después su blanco; con ratón también se arrastra, que es lo que piden los tips. El resto (turno, PV,
 * avisos, elecciones) es el HUD de siempre. Sin animaciones de vuelo ni de golpe: ahí no hay GPU que las mueva.
 */
import { useMemo, useState } from "react";

import { accionesLegales, habilidadesDe } from "@/lib/tcg/motor";
import type { Accion, Estado } from "@/lib/tcg/tipos";
import { defParaDibujar } from "@/lib/tcg/vista";

import type { Vestido } from "./mesa-3d";
import { Dorso, FondoDeTablero, MiniCarta } from "./mini-carta";
import { sonarInteraccion } from "./sonidos";
import { vivoEnMesa } from "./vivo";

type DeCarta = Extract<Accion, { tipo: "jugar" | "atacar" | "habilidad" }>;
const esDeCarta = (a: Accion): a is DeCarta => a.tipo === "jugar" || a.tipo === "atacar" || a.tipo === "habilidad";
const objetivoDe = (a: DeCarta) => (a.tipo === "habilidad" ? undefined : a.objetivo);

const FILA = "relative pointer-events-auto flex min-h-0 max-w-full overflow-x-auto px-2 py-1.5 [scrollbar-width:none]";
const BOTON = "min-h-11 rounded-full px-5 text-sm font-bold";

type Props = { estado: Estado; aplicar: (a: Accion) => void; inspeccionar: (uid: string) => void; vestido: Vestido };

export function MesaPlana({ estado, aplicar, inspeccionar, vestido }: Props) {
  const [elegida, setElegida] = useState<string | null>(null);
  const legales = useMemo(() => accionesLegales(estado, 0).filter(esDeCarta), [estado]);
  const acciones = legales.filter((a) => a.uid === elegida);
  const activa = acciones.length ? elegida : null;
  const [yo, otro] = estado.jugadores;

  const hacer = (a: DeCarta) => {
    setElegida(null);
    aplicar(a);
  };
  const sobre = (uid: string) => acciones.find((a) => objetivoDe(a) === uid);
  /** Soltar en un lado de la mesa: jugar la carta (el tuyo) o ir a los PV (el del rival). */
  const alLado = (tipo: "jugar" | "atacar") => acciones.find((a) => a.tipo === tipo && !objetivoDe(a));

  const tocar = (uid: string) => {
    const a = sobre(uid);
    if (a) {
      hacer(a);
    } else if (uid !== activa && legales.some((x) => x.uid === uid)) {
      sonarInteraccion("tomar");
      setElegida(uid);
    } else if (uid === activa) {
      setElegida(null);
    } else {
      inspeccionar(uid);
    }
  };

  const zonaDeSoltar = (tipo: "jugar" | "atacar") => ({
    onDragOver: (ev: React.DragEvent) => ev.preventDefault(),
    onDrop: (ev: React.DragEvent) => {
      ev.preventDefault();
      const a = alLado(tipo);
      if (a) {
        hacer(a);
      }
    },
  });

  const carta = (uid: string, codigo: string, vivo?: ReturnType<typeof vivoEnMesa>) => {
    const def = defParaDibujar(estado, codigo, uid);
    const blanco = Boolean(sobre(uid));
    const puede = legales.some((a) => a.uid === uid);
    const halo = blanco
      ? "shadow-[0_0_0_3px_#ffd27a,0_0_22px_#ffd27a]"
      : uid === activa
        ? "-translate-y-1.5 shadow-[0_0_0_3px_#4ff0c8,0_0_22px_#4ff0c8]"
        : puede
          ? "shadow-[0_0_0_2px_rgba(79,240,200,.55),0_0_14px_rgba(79,240,200,.45)]"
          : "";
    return (
      <button
        key={uid}
        type="button"
        aria-pressed={uid === activa}
        aria-label={`${def.nombre}${blanco ? ", blanco posible" : ""}`}
        onClick={(ev) => {
          ev.stopPropagation();
          tocar(uid);
        }}
        // Clic derecho, o mantener pulsada en el teléfono: leerla en grande sin jugarla.
        onContextMenu={(ev) => {
          ev.preventDefault();
          inspeccionar(uid);
        }}
        draggable={puede}
        onDragStart={() => setElegida(uid)}
        onDragOver={(ev) => blanco && ev.preventDefault()}
        onDrop={(ev) => {
          const a = sobre(uid);
          if (a) {
            ev.preventDefault();
            ev.stopPropagation();
            hacer(a);
          }
        }}
        className={`tcg-anim w-[var(--c)] shrink-0 cursor-pointer rounded-lg transition-[transform,box-shadow] duration-150 [animation:caer_.35s_ease-out] focus-visible:outline-3 focus-visible:outline-[#ffd27a] ${halo}`}
      >
        <MiniCarta def={def} vivo={vivo} />
      </button>
    );
  };

  const lado = (j: 0 | 1) => {
    const jug = estado.jugadores[j];
    return (
      <section aria-label={j ? "Mesa del rival" : "Tu mesa"} className={FILA} {...zonaDeSoltar(j ? "atacar" : "jugar")}>
        <div className="m-auto flex w-max shrink-0 min-h-[calc(var(--c)*1.4)] min-w-[calc(var(--c)*3)] items-center justify-center gap-2 rounded-2xl border border-[#eac28f]/25 bg-white/[0.03] p-1.5 sm:gap-3">
          {jug.escenario ? <div className="mr-2 border-r border-[#eac28f]/25 pr-3">{carta(jug.escenario.uid, jug.escenario.def)}</div> : null}
          {jug.mesa.map((v) => carta(v.uid, v.def, vivoEnMesa(estado, j, v, activa)))}
        </div>
      </section>
    );
  };

  const directo = acciones.filter((a) => !objetivoDe(a));
  const vtuber = yo.mesa.find((v) => v.uid === activa);
  const habilidades = vtuber ? habilidadesDe(estado, vtuber) : [];
  const texto = (a: DeCarta) => (a.tipo === "jugar" ? "Jugar" : a.tipo === "atacar" ? "Atacar al rival" : `Usar ${habilidades[a.indice]?.nombre || "habilidad"}`);

  return (
    <div
      className="absolute inset-0 flex flex-col items-center justify-between bg-[radial-gradient(ellipse_at_50%_45%,#3b1a63,#1a0b30_55%,#0a0412)] pb-[92px] pt-[96px] [--c:min(23vw,13.5dvh)] sm:pb-3 sm:pl-[17vw] sm:pr-[130px] sm:pt-3 sm:[--c:min(9.5vw,19dvh)] [@media(max-height:500px)]:pb-1 [@media(max-height:500px)]:pl-[190px] [@media(max-height:500px)]:pr-[90px] [@media(max-height:500px)]:pt-1 [@media(max-height:500px)]:[--c:16dvh]"
      onClick={() => setElegida(null)}
    >
      {vestido.tablero ? <FondoDeTablero tablero={vestido.tablero} /> : null}
      <div className="relative flex gap-1 opacity-90 max-sm:hidden [@media(max-height:500px)]:hidden" role="img" aria-label={`El rival tiene ${otro.mano.length} cartas en la mano`}>
        {otro.mano.map((c) => (
          <div key={c.uid} className="w-[calc(var(--c)*.28)]">
            <Dorso reverso={vestido.reversos[1]} />
          </div>
        ))}
      </div>
      {lado(1)}
      <div className="pointer-events-auto z-10 flex min-h-11 flex-wrap items-center justify-center gap-2 px-2" onClick={(ev) => ev.stopPropagation()}>
        {activa ? (
          <>
            {directo.map((a) => (
              <button key={texto(a)} type="button" onClick={() => hacer(a)} className={`${BOTON} bg-[#4ff0c8] text-[#120b24] hover:bg-[#8ff6dc]`}>
                {texto(a)}
              </button>
            ))}
            {acciones.some(objetivoDe) ? <p className="text-sm font-semibold text-[#ffd27a]">{directo.length ? "o toca" : "Toca"} una carta dorada</p> : null}
            <button type="button" onClick={() => inspeccionar(activa)} className={`${BOTON} border border-[#c9bdf5]/40 hover:bg-white/10`}>
              Ver carta
            </button>
          </>
        ) : legales.length ? (
          <p className="text-sm text-[#c9bdf5]">Toca una carta que brille</p>
        ) : null}
      </div>
      {lado(0)}
      <section aria-label="Tu mano" className={FILA}>
        <div className="m-auto flex w-max shrink-0 gap-1.5 pt-1.5 sm:gap-2">{yo.mano.map((c) => carta(c.uid, c.def))}</div>
      </section>
    </div>
  );
}
