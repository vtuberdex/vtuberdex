// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
"use client";
/**
 * HUD de la partida con lenguaje de overlay de directo: placas de jugador con anillo de PV,
 * contador de Viewers «en vivo», botón de fin de turno redondo y banner de turno.
 *
 * Paleta «plató» (misma que `escenario-3d.ts`): menta = tú, coral = rival, foco = avisos.
 * Las animaciones viven en `ESTILOS_HUD` y se apagan con `prefers-reduced-motion`.
 */
import { useEffect, useRef, useState } from "react";

import type { Paso } from "@/lib/tcg/guia";
import type { Estado, JugadorId } from "@/lib/tcg/tipos";

export const ESTILOS_HUD = `
@keyframes golpe{0%{opacity:0;transform:translateY(6px) scale(.8)}15%{opacity:1;transform:translateY(0) scale(1.2)}100%{opacity:0;transform:translateY(-30px) scale(1)}}
@keyframes vivo{0%,100%{opacity:1;transform:scale(1)}50%{opacity:.35;transform:scale(.7)}}
@keyframes banda{0%{transform:translateX(-110%) skewX(-12deg)}18%,78%{transform:translateX(0) skewX(-12deg)}100%{transform:translateX(110%) skewX(-12deg)}}
@keyframes letras{0%{opacity:0;letter-spacing:.4em}22%{opacity:1;letter-spacing:.02em}80%{opacity:1}100%{opacity:0}}
@keyframes vineta{0%{opacity:.95}100%{opacity:0}}
@keyframes orbe{0%,100%{box-shadow:0 0 0 0 rgba(79,240,200,.55),0 0 36px rgba(79,240,200,.45)}50%{box-shadow:0 0 0 10px rgba(79,240,200,0),0 0 52px rgba(79,240,200,.7)}}
@keyframes entrar{0%{opacity:0;transform:translateY(14px) scale(.97)}100%{opacity:1;transform:none}}
@keyframes sacudir{0%,100%{transform:translateX(0)}20%{transform:translateX(-8px)}40%{transform:translateX(7px)}60%{transform:translateX(-5px)}80%{transform:translateX(3px)}}
@keyframes latido{0%,100%{box-shadow:0 0 0 0 var(--c),0 10px 30px rgba(0,0,0,.45)}50%{box-shadow:0 0 0 8px transparent,0 10px 30px rgba(0,0,0,.45)}}
@keyframes alarma{0%,100%{opacity:.55}50%{opacity:1}}
@keyframes puntos{0%{content:""}25%{content:"."}50%{content:".."}75%{content:"..."}}
.tcg-puntos::after{content:"";display:inline-block;width:1.2em;text-align:left;animation:puntos 1.2s steps(1) infinite}
@media (prefers-reduced-motion: reduce){
  .tcg-anim{animation-duration:1ms!important;animation-iteration-count:1!important}
  .tcg-banda{animation:letras 1.6s ease-out forwards!important;transform:none!important}
}
`;

export const COLOR = {
  tinta: "#120b24",
  ciruela: "#24163f",
  menta: "#4ff0c8",
  coral: "#ff5c8a",
  foco: "#ffd27a",
  bruma: "#c9bdf5",
};

/** Icono propio de Viewers: ojo con ondas de emisión (no el de Twitch). */
export function IconoViewers({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
      <path d="M2.5 13s3.4-5.5 9.5-5.5S21.5 13 21.5 13s-3.4 5.5-9.5 5.5S2.5 13 2.5 13z" />
      <circle cx="12" cy="13" r="2.6" fill="currentColor" stroke="none" />
      <path d="M8.5 4.2a7 7 0 0 1 7 0" />
    </svg>
  );
}

function IconoMazo() {
  return (
    <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2">
      <rect x="6" y="3" width="12" height="16" rx="2" />
      <path d="M4 7v12a2 2 0 0 0 2 2h10" strokeLinecap="round" />
    </svg>
  );
}

function IconoMano() {
  return (
    <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round">
      <rect x="3" y="6" width="9" height="13" rx="1.5" transform="rotate(-12 7.5 12.5)" />
      <rect x="11" y="5" width="9" height="13" rx="1.5" transform="rotate(10 15.5 11.5)" />
    </svg>
  );
}

function IconoHiatus() {
  return (
    <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
      <circle cx="12" cy="12" r="8.5" />
      <path d="M10 9v6M14 9v6" />
    </svg>
  );
}

function Ficha({ icono, n, titulo }: { icono: React.ReactNode; n: number; titulo: string }) {
  return (
    <span title={titulo} aria-label={`${titulo}: ${n}`} className="flex items-center gap-1 rounded-md bg-white/[0.06] px-1.5 py-0.5 text-[#c9bdf5]">
      {icono}
      <span className="font-[family-name:var(--font-saira)] text-[13px] font-semibold tabular-nums text-white/85">{n}</span>
    </span>
  );
}

/** Anillo de PV: se vacía con el daño y cambia a coral cuando quedan pocos. */
function AnilloPv({ pv, max, color }: { pv: number; max: number; color: string }) {
  const r = 22;
  const c = 2 * Math.PI * r;
  const f = Math.max(0, Math.min(1, pv / max));
  const critico = f <= 0.3;
  return (
    <div className="relative h-14 w-14 shrink-0 sm:h-16 sm:w-16">
      <svg viewBox="0 0 52 52" className="h-full w-full -rotate-90" aria-hidden="true">
        <circle cx="26" cy="26" r={r} fill={COLOR.tinta} stroke="rgba(255,255,255,0.08)" strokeWidth="5" />
        <circle
          cx="26"
          cy="26"
          r={r}
          fill="none"
          stroke={critico ? COLOR.coral : color}
          strokeWidth="5"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - f)}
          style={{ transition: "stroke-dashoffset 600ms cubic-bezier(.2,.8,.2,1), stroke 300ms", filter: `drop-shadow(0 0 4px ${critico ? COLOR.coral : color})` }}
        />
      </svg>
      <span className="absolute inset-0 flex flex-col items-center justify-center leading-none">
        <span className="font-[family-name:var(--font-saira)] text-xl font-extrabold tabular-nums text-white sm:text-2xl">{pv}</span>
        <span className="text-[9px] text-white/45">PV</span>
      </span>
    </div>
  );
}

export function PanelJugador({
  estado,
  j,
  golpe,
  nombre,
}: {
  estado: Estado;
  j: JugadorId;
  golpe: { n: number; clave: number } | null;
  nombre: string;
}) {
  const jug = estado.jugadores[j];
  const activo = estado.fase === "juego" && estado.activo === j;
  const pv = Math.max(0, jug.pv);
  const color = j === 0 ? COLOR.menta : COLOR.coral;
  return (
    <div
      className="pointer-events-auto relative flex items-center gap-2.5 rounded-[18px] py-1.5 pl-1.5 pr-3 backdrop-blur-md transition-[box-shadow,background-color] duration-500 sm:gap-3"
      style={{
        background: activo ? "linear-gradient(100deg, rgba(36,22,63,0.92), rgba(18,11,36,0.82))" : "rgba(18,11,36,0.72)",
        boxShadow: activo ? `inset 0 0 0 1.5px ${color}, 0 0 28px ${color}40` : "inset 0 0 0 1px rgba(201,189,245,0.14)",
      }}
    >
      <AnilloPv pv={pv} max={estado.reglas.pvInicial} color={color} />
      <div className="flex min-w-0 flex-col gap-1">
        <span className="flex items-center gap-1.5 text-[13px] font-semibold leading-none" style={{ color }}>
          {nombre}
          {activo ? <span className="rounded-sm bg-white/10 px-1 py-px text-[10px] font-medium text-white/80">en turno</span> : null}
        </span>
        <span
          className="flex items-center gap-1.5 leading-none"
          title="Viewers disponibles de tu contador"
          aria-label={`${jug.viewers} de ${jug.contadorViewers} viewers`}
        >
          <span className="tcg-anim h-2 w-2 rounded-full" style={{ background: COLOR.coral, animation: "vivo 1.6s ease-in-out infinite" }} aria-hidden="true" />
          <IconoViewers className="h-4 w-4 text-white/80" />
          <span className="font-[family-name:var(--font-saira)] text-lg font-extrabold tabular-nums text-white">{jug.viewers}</span>
          <span className="font-[family-name:var(--font-saira)] text-xs font-semibold tabular-nums text-white/45">/ {jug.contadorViewers}</span>
        </span>
        <span className="flex gap-1">
          <Ficha icono={<IconoMazo />} n={jug.mazo.length} titulo="Mazo" />
          <Ficha icono={<IconoMano />} n={jug.mano.length} titulo="Mano" />
          <Ficha icono={<IconoHiatus />} n={jug.hiatus.length} titulo="Hiatus" />
        </span>
      </div>
      {golpe ? (
        <span
          key={golpe.clave}
          className="tcg-anim pointer-events-none absolute -top-4 left-9 font-[family-name:var(--font-saira)] text-3xl font-extrabold"
          style={{
            animation: "golpe 1.1s ease-out forwards",
            color: golpe.n < 0 ? COLOR.coral : COLOR.menta,
            textShadow: "0 2px 0 rgba(0,0,0,.6)",
          }}
        >
          {golpe.n > 0 ? `+${golpe.n}` : golpe.n}
        </span>
      ) : null}
    </div>
  );
}

/** Banda que cruza la pantalla al cambiar de turno. */
export function BannerTurno({ estado }: { estado: Estado }) {
  const [banda, setBanda] = useState<{ texto: string; mio: boolean; clave: number } | null>(null);
  const viewers = estado.jugadores[0].viewers;
  const previo = useRef<string | null>(null);
  const clave = estado.fase === "juego" ? `${estado.turno}-${estado.activo}` : null;
  useEffect(() => {
    if (!clave || clave === previo.current) {
      return;
    }
    previo.current = clave;
    const mio = estado.activo === 0;
    setBanda({ texto: mio ? "Tu turno" : "Turno del rival", mio, clave: Date.now() });
    const t = setTimeout(() => setBanda(null), 2300);
    return () => clearTimeout(t);
  }, [clave, estado.activo]);
  if (!banda) {
    return null;
  }
  const color = banda.mio ? COLOR.menta : COLOR.coral;
  return (
    <div key={banda.clave} className="pointer-events-none absolute inset-x-0 top-[38%] flex justify-center overflow-hidden py-6" aria-live="polite">
      <div
        className="tcg-anim tcg-banda flex w-[120%] flex-col items-center py-4"
        style={{
          animation: "banda 2.2s cubic-bezier(.7,0,.3,1) forwards",
          background: `linear-gradient(90deg, transparent, ${COLOR.tinta}e6 18%, ${COLOR.ciruela}f2 50%, ${COLOR.tinta}e6 82%, transparent)`,
          boxShadow: `inset 0 2px 0 ${color}, inset 0 -2px 0 ${color}`,
        }}
      >
        <span
          className="tcg-anim font-[family-name:var(--font-knewave)] text-5xl sm:text-7xl"
          style={{ color, animation: "letras 2.2s ease-out forwards", textShadow: `0 0 24px ${color}99` }}
        >
          {banda.texto}
        </span>
        <span className="tcg-anim mt-1 text-sm text-[#f3efff] sm:text-base" style={{ animation: "letras 2.2s ease-out forwards" }}>
          {banda.mio ? `Tienes ${viewers} Viewers para jugar cartas` : "Mira lo que juega; si te ataca, decides si bloqueas"}
        </span>
      </div>
    </div>
  );
}

/** Destello rojo en los bordes cuando te golpean los PV. */
export function VinetaDano({ golpe }: { golpe: { n: number; clave: number } | null }) {
  if (!golpe || golpe.n >= 0) {
    return null;
  }
  return (
    <div
      key={golpe.clave}
      className="tcg-anim pointer-events-none absolute inset-0"
      style={{
        animation: "vineta 700ms ease-out forwards",
        background: `radial-gradient(ellipse at center, transparent 55%, ${COLOR.coral}55 85%, ${COLOR.coral}aa 100%)`,
      }}
      aria-hidden="true"
    />
  );
}

/** Botón redondo de fin de turno: late cuando ya no te queda nada útil que hacer. */
export function BotonTurno({ miTurno, rivalJuega, sinJugadas, alPulsar }: { miTurno: boolean; rivalJuega: boolean; sinJugadas: boolean; alPulsar: () => void }) {
  return (
    <button
      type="button"
      disabled={!miTurno}
      onClick={alPulsar}
      aria-label={miTurno ? "Terminar turno" : rivalJuega ? "Turno rival" : "Espera"}
      className="tcg-anim group relative flex h-20 w-20 flex-col items-center justify-center rounded-full text-center leading-tight transition-transform focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white enabled:hover:scale-105 enabled:active:scale-95 sm:h-24 sm:w-24 max-sm:h-[72px] max-sm:w-[72px] [@media(max-height:500px)]:h-16 [@media(max-height:500px)]:w-16"
      style={
        miTurno
          ? {
              background: `radial-gradient(circle at 35% 30%, #b8ffeb, ${COLOR.menta} 45%, #1a9e82)`,
              color: COLOR.tinta,
              animation: sinJugadas ? "orbe 1.6s ease-in-out infinite" : undefined,
              boxShadow: sinJugadas ? undefined : `0 0 30px ${COLOR.menta}66`,
            }
          : { background: "rgba(36,22,63,0.85)", color: "rgba(201,189,245,0.7)", boxShadow: "inset 0 0 0 1.5px rgba(201,189,245,0.25)" }
      }
    >
      <span className="text-[11px] font-bold sm:text-xs">{miTurno ? "Terminar" : rivalJuega ? "Rival" : "Espera"}</span>
      <span className="text-[11px] font-bold sm:text-xs">{miTurno ? "turno" : rivalJuega ? "jugando…" : "…"}</span>
    </button>
  );
}

/**
 * Indicador FIJO de turno, arriba al centro: de quién es el turno y qué está pasando. El banner
 * que cruza la pantalla dura dos segundos; esto se queda para quien no lo vio.
 */
export function IndicadorTurno({ estado, paso, jugadaRival }: { estado: Estado; paso: Paso; jugadaRival: string | null }) {
  if (estado.fase !== "juego") {
    return null;
  }
  const atacado = paso.tipo === "bloquear";
  const mio = estado.activo === 0 && !estado.pendiente;
  const color = atacado ? COLOR.coral : mio ? COLOR.menta : COLOR.coral;
  const titulo = atacado ? "¡Te atacan!" : mio ? "Tu turno" : "Turno del rival";
  return (
    <div className="pointer-events-none absolute left-1/2 top-3 flex -translate-x-1/2 flex-col items-center gap-1 sm:top-4" aria-live="polite">
      <div
        className="tcg-anim flex items-center gap-2.5 rounded-full py-1.5 pl-3 pr-4 backdrop-blur-md"
        style={
          {
            background: `linear-gradient(90deg, ${COLOR.tinta}f0, ${COLOR.ciruela}f0)`,
            boxShadow: `inset 0 0 0 2px ${color}`,
            "--c": `${color}88`,
            animation: mio || atacado ? "latido 1.8s ease-in-out infinite" : undefined,
          } as React.CSSProperties
        }
      >
        <span className="tcg-anim h-2.5 w-2.5 rounded-full" style={{ background: color, animation: "vivo 1.2s ease-in-out infinite" }} aria-hidden="true" />
        <span className="font-[family-name:var(--font-knewave)] text-lg leading-none sm:text-2xl" style={{ color }}>
          {titulo}
        </span>
        <span className="font-[family-name:var(--font-saira)] text-sm font-semibold text-white/60">T{estado.turno}</span>
      </div>
      {!mio && !atacado ? (
        <span className="max-w-[80vw] truncate rounded-full bg-[#120b24]/85 px-3 py-1 text-xs text-[#f3efff] backdrop-blur sm:text-sm">
          {jugadaRival ?? <span className="tcg-puntos">Pensando</span>}
        </span>
      ) : null}
    </div>
  );
}

const ICONO_PASO: Record<Paso["tipo"], string> = {
  mulligan: "↻",
  jugar: "↑",
  atacar: "⚔",
  habilidad: "✦",
  terminar: "✓",
  bloquear: "!",
  esperar: "…",
  fin: "★",
};

/** Qué hacer ahora, siempre a la vista en tu turno, justo encima de tu mano. */
export function GuiaJugada({ paso }: { paso: Paso }) {
  if (!["jugar", "atacar", "habilidad", "terminar"].includes(paso.tipo)) {
    return null;
  }
  const terminar = paso.tipo === "terminar";
  return (
    <div
      key={paso.tipo}
      role="status"
      className="tcg-anim pointer-events-none absolute bottom-[31%] left-1/2 flex w-max max-w-[92vw] -translate-x-1/2 items-center gap-3 rounded-2xl px-4 py-2.5 backdrop-blur-md sm:bottom-[33%] [@media(max-height:500px)]:bottom-[36%] [@media(max-height:500px)]:py-1.5"
      style={{
        background: `${COLOR.tinta}e8`,
        boxShadow: `inset 0 0 0 1.5px ${terminar ? COLOR.foco : COLOR.menta}, 0 10px 30px rgba(0,0,0,.45)`,
        animation: "entrar .35s cubic-bezier(.2,.8,.2,1)",
      }}
    >
      <span
        className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-base font-bold"
        style={{ background: terminar ? COLOR.foco : COLOR.menta, color: COLOR.tinta }}
        aria-hidden="true"
      >
        {ICONO_PASO[paso.tipo]}
      </span>
      <span className="text-sm font-semibold text-[#f3efff] sm:text-base">{paso.texto}</span>
    </div>
  );
}

/** Te atacan: aviso grande con quién, cuánto daño y qué puedes hacer. */
export function AlertaAtaque({
  paso,
  atacante,
  conClipped,
  alNoBloquear,
}: {
  paso: Extract<Paso, { tipo: "bloquear" }>;
  atacante: string;
  conClipped: boolean;
  alNoBloquear: () => void;
}) {
  return (
    <>
      <div
        className="tcg-anim pointer-events-none absolute inset-0"
        style={{
          background: `radial-gradient(ellipse at center, transparent 50%, ${COLOR.coral}66 100%)`,
          animation: "alarma 1.1s ease-in-out infinite",
        }}
        aria-hidden="true"
      />
      <div
        role="alertdialog"
        aria-label="Te atacan"
        className="tcg-anim pointer-events-auto absolute left-1/2 top-[42%] flex w-[min(560px,92vw)] -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-3 rounded-3xl px-6 py-5 text-center backdrop-blur-md"
        style={{
          background: `linear-gradient(180deg, ${COLOR.ciruela}f5, ${COLOR.tinta}f5)`,
          boxShadow: `inset 0 0 0 2px ${COLOR.coral}, 0 20px 60px rgba(0,0,0,.6)`,
          animation: "sacudir .45s ease-out",
        }}
      >
        <p className="font-[family-name:var(--font-knewave)] text-4xl text-[#ff5c8a] sm:text-5xl">¡Te atacan!</p>
        <p className="text-base text-[#f3efff] sm:text-lg">
          <strong>{atacante}</strong> viene con{" "}
          <span className="font-[family-name:var(--font-saira)] text-2xl font-extrabold text-[#ff5c8a]">{paso.dano}</span> de daño.
        </p>
        <ul className="flex flex-col gap-1.5 text-left text-sm text-[#c9bdf5] sm:text-base">
          <li>
            <span className="mr-2 inline-block rounded-md bg-[#ffd27a] px-1.5 text-xs font-bold text-[#120b24]">Bloquear</span>
            Toca uno de tus VTubers con borde dorado.
          </li>
          {conClipped ? (
            <li>
              <span className="mr-2 inline-block rounded-md bg-[#4ff0c8] px-1.5 text-xs font-bold text-[#120b24]">Responder</span>
              Antes puedes arrastrar una carta con Clipped (las que brillan).
            </li>
          ) : null}
        </ul>
        {paso.obligado ? (
          <p className="text-sm font-semibold text-[#ffd27a]">Callout: estás obligado a bloquear.</p>
        ) : (
          <button
            type="button"
            onClick={alNoBloquear}
            className="min-h-11 rounded-full px-5 text-sm font-semibold text-[#f3efff] shadow-[inset_0_0_0_1.5px_rgba(255,92,138,0.7)] hover:bg-[#ff5c8a]/15 focus-visible:outline-2 focus-visible:outline-white"
          >
            No bloquear (pierdes {paso.dano} PV)
          </button>
        )}
      </div>
    </>
  );
}

/** Aviso de error o confirmación: grande, arriba al centro, con su motivo. */
export function Aviso({ texto, clave, tono = "error" }: { texto: string; clave: number; tono?: "error" | "ok" }) {
  const color = tono === "error" ? COLOR.coral : COLOR.menta;
  return (
    <div
      key={clave}
      role="alert"
      className="tcg-anim pointer-events-none absolute left-1/2 top-24 z-10 flex max-w-[92vw] -translate-x-1/2 items-center gap-3 rounded-2xl px-5 py-3 sm:top-28"
      style={{
        background: `${COLOR.tinta}f2`,
        boxShadow: `inset 0 0 0 2px ${color}, 0 14px 40px rgba(0,0,0,.55)`,
        animation: tono === "error" ? "sacudir .45s ease-out" : "entrar .3s ease-out",
      }}
    >
      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-lg font-black" style={{ background: color, color: COLOR.tinta }} aria-hidden="true">
        {tono === "error" ? "!" : "✓"}
      </span>
      <span className="text-base font-semibold text-[#f3efff]">{texto}</span>
    </div>
  );
}

/** Botón de icono de la barra superior. */
export function BotonIcono({
  etiqueta,
  onClick,
  children,
  activo,
  peligro,
}: {
  etiqueta: string;
  onClick: () => void;
  children: React.ReactNode;
  activo?: boolean;
  peligro?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={etiqueta}
      aria-label={etiqueta}
      aria-pressed={activo}
      className={`flex h-9 w-9 items-center sm:h-10 sm:w-10 justify-center rounded-xl backdrop-blur-md transition hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-white ${
        peligro ? "text-[#ff5c8a]" : activo ? "text-[#4ff0c8]" : "text-[#c9bdf5]"
      }`}
      style={{ background: "rgba(18,11,36,0.72)", boxShadow: "inset 0 0 0 1px rgba(201,189,245,0.14)" }}
    >
      {children}
    </button>
  );
}

export const ICONOS = {
  menu: (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
      <path d="M4 7h16M4 12h16M4 17h10" />
    </svg>
  ),
  sonido: (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" />
      <path d="M15.5 9a4 4 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11" />
    </svg>
  ),
  mudo: (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" />
      <path d="M16 9.5l5 5M21 9.5l-5 5" />
    </svg>
  ),
  registro: (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
      <path d="M8 6h12M8 12h12M8 18h8M4 6h.01M4 12h.01M4 18h.01" />
    </svg>
  ),
  reglas: (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
      <circle cx="12" cy="12" r="9" />
      <path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1 .9-1 1.6v.4M12 17h.01" />
    </svg>
  ),
  rendirse: (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M5 21V4M5 4h11l-2 4 2 4H5" />
    </svg>
  ),
};
