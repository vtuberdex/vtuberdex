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

import { marcasVisibles } from "@/lib/tcg/motor";
import type { Paso } from "@/lib/tcg/guia";
import { PASOS_TUTORIAL, type PasoTutorial } from "@/lib/tcg/tutorial";
import { PISTAS, type ControlMusica } from "./musica";
import type { Estado, JugadorId } from "@/lib/tcg/tipos";

export const ESTILOS_HUD = `
@keyframes tcg-acercar{from{opacity:0;transform:scale(.28)}to{opacity:1;transform:scale(1)}}
@media (min-width: 768px) and (hover: hover) and (pointer: fine){
  .tcg-lectura{display:grid;animation:tcg-acercar 190ms cubic-bezier(.2,.8,.2,1) 150ms both}
}
@media (prefers-reduced-motion: reduce){
  .tcg-lectura{animation:none}
}
@keyframes golpe{0%{opacity:0;transform:translateY(6px) scale(.8)}15%{opacity:1;transform:translateY(0) scale(1.2)}100%{opacity:0;transform:translateY(-30px) scale(1)}}
@keyframes vivo{0%,100%{opacity:1;transform:scale(1)}50%{opacity:.35;transform:scale(.7)}}
@keyframes banda{0%{transform:translateY(10px) scale(.92);opacity:0}18%,78%{transform:translateY(0);opacity:1}100%{transform:translateY(-10px);opacity:0}}
@keyframes letras{0%{opacity:0;letter-spacing:.4em}22%{opacity:1;letter-spacing:.02em}80%{opacity:1}100%{opacity:0}}
@keyframes vineta{0%{opacity:.95}100%{opacity:0}}
@keyframes orbe{0%,100%{box-shadow:0 0 0 0 rgba(79,240,200,.55),0 0 36px rgba(79,240,200,.45)}50%{box-shadow:0 0 0 10px rgba(79,240,200,0),0 0 52px rgba(79,240,200,.7)}}
@keyframes entrar{0%{opacity:0;transform:translateY(14px) scale(.97)}100%{opacity:1;transform:none}}
@keyframes sacudir{0%,100%{transform:translateX(0)}20%{transform:translateX(-8px)}40%{transform:translateX(7px)}60%{transform:translateX(-5px)}80%{transform:translateX(3px)}}
@keyframes latido{0%,100%{box-shadow:0 0 0 0 var(--c),0 10px 30px rgba(0,0,0,.45)}50%{box-shadow:0 0 0 8px transparent,0 10px 30px rgba(0,0,0,.45)}}
@keyframes foco{0%,100%{box-shadow:0 0 0 2px #ffd27a,0 0 0 6px rgba(255,210,122,.35),0 0 28px rgba(255,210,122,.45)}50%{box-shadow:0 0 0 2px #ffd27a,0 0 0 14px rgba(255,210,122,0),0 0 40px rgba(255,210,122,.7)}}
.tcg-foco{animation:foco 1.4s ease-in-out infinite}
@keyframes trazo{0%{opacity:0;letter-spacing:.3em}100%{opacity:1;letter-spacing:normal}}
@keyframes confeti{0%{transform:translate3d(0,-10vh,0) rotate(0)}100%{transform:translate3d(var(--dx),110vh,0) rotate(var(--giro))}}
@keyframes coronar{0%{opacity:0;transform:scale(.4) rotate(-6deg)}60%{opacity:1;transform:scale(1.12) rotate(2deg)}100%{transform:none}}
@keyframes velo{0%{opacity:0}100%{opacity:1}}
@keyframes girar{0%{opacity:0;transform:rotateY(80deg) scale(.6)}100%{opacity:1;transform:none}}
@keyframes caer{0%{opacity:0;transform:translateY(-14px) scale(.92)}100%{opacity:1;transform:none}}
@keyframes pildora{0%{opacity:0;transform:scale(.6)}100%{opacity:1;transform:none}}
@keyframes eq{0%,100%{transform:scaleY(.25)}50%{transform:scaleY(1)}}
@keyframes icono{0%,100%{transform:scale(1)}50%{transform:scale(1.12)}}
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
      <span className="font-[family-name:var(--font-saira)] text-[13px] font-semibold tabular-nums text-white/85 sm:text-[15px]">{n}</span>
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
        border: "3px solid transparent",
        background: "linear-gradient(125deg,#302340f7,#101127fa 65%,#241831f7) padding-box, linear-gradient(135deg,#fff0c1,#a46345 30%,#ffeab9 58%,#9e5b44 83%,#ffdca0) border-box",
        boxShadow: `inset 0 0 0 2px #160d26, inset 0 0 18px ${color}${activo ? "44" : "12"}, 0 4px 0 #693c37, 0 9px 16px #05051cc9`,
      }}
    >
      <AnilloPv pv={pv} max={estado.reglas.pvInicial} color={color} />
      <div className="flex min-w-0 flex-col gap-1">
        <span className="flex items-center gap-1.5 text-[13px] font-semibold leading-none sm:text-[15px]" style={{ color }}>
          {nombre}
          {activo ? <span className="rounded-sm bg-white/10 px-1 py-px text-[10px] font-medium text-white/80">en turno</span> : null}
        </span>
        <ContadorViewers viewers={jug.viewers} contador={jug.contadorViewers} propio={j === 0} activo={activo} />
        <span className="flex gap-1">
          <Ficha icono={<IconoMazo />} n={jug.mazo.length} titulo="Mazo" />
          <Ficha icono={<IconoMano />} n={jug.mano.length} titulo="Mano" />
          <Ficha icono={<IconoHiatus />} n={jug.hiatus.length} titulo="Hiatus" />
        </span>
        {marcasVisibles(jug).length ? (
          // Efectos que pesan sobre este jugador hasta el final de su turno (Impuesto, Ceguera, Restringir…).
          <span className="flex max-w-[12rem] flex-wrap gap-1" aria-label="Efectos activos">
            {marcasVisibles(jug).map((t) => (
              <span key={t} className="rounded-full bg-[#96142f]/90 px-1.5 py-px text-[10px] font-bold leading-tight text-white">
                {t}
              </span>
            ))}
          </span>
        ) : null}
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

/** Color propio de los Viewers: violeta «en vivo», distinto del menta (tú) y el coral (rival). */
export const COLOR_VIEWERS = "#b98cff";

/**
 * Contador de Viewers bien visible: chip «EN VIVO» con el ojo, la cifra grande y una fila de
 * puntos (uno por Viewer del contador; llenos los que aún puedes gastar). La cifra rebota al
 * cambiar y salta «+1» cuando el contador crece al empezar tu turno.
 */
export function ContadorViewers({ viewers, contador, propio, activo }: { viewers: number; contador: number; propio: boolean; activo: boolean }) {
  const previo = useRef(contador);
  const [sube, setSube] = useState<{ n: number; clave: number } | null>(null);
  useEffect(() => {
    if (contador > previo.current) {
      setSube({ n: contador - previo.current, clave: Date.now() });
    }
    previo.current = contador;
  }, [contador]);
  const puntos = Math.min(contador, 10);
  const vivo = activo && viewers > 0;
  return (
    <span
      className="relative flex items-center gap-2 rounded-xl py-1 pl-1 pr-2.5 leading-none transition-[box-shadow,background-color] duration-500"
      style={{
        background: vivo ? `${COLOR_VIEWERS}2e` : "rgba(255,255,255,0.06)",
        boxShadow: vivo ? `inset 0 0 0 1.5px ${COLOR_VIEWERS}, 0 0 18px ${COLOR_VIEWERS}55` : `inset 0 0 0 1px ${COLOR_VIEWERS}40`,
      }}
      title={propio ? "Tus Viewers: la energía para pagar cartas. Sube 1 cada turno." : "Viewers del rival"}
      aria-label={`${viewers} de ${contador} viewers`}
    >
      <span
        className="flex h-8 w-8 items-center justify-center rounded-lg sm:h-9 sm:w-9"
        style={{ background: COLOR_VIEWERS, color: COLOR.tinta }}
        aria-hidden="true"
      >
        <IconoViewers className="h-5 w-5 sm:h-6 sm:w-6" />
      </span>
      <span className="flex flex-col gap-1">
        <span className="flex items-baseline gap-1">
          <span
            key={viewers}
            className="tcg-anim inline-block font-[family-name:var(--font-saira)] text-2xl font-extrabold tabular-nums text-white sm:text-[28px]"
            style={{ animation: "pildora .35s cubic-bezier(.2,1.6,.4,1)", textShadow: `0 0 14px ${COLOR_VIEWERS}` }}
          >
            {viewers}
          </span>
          <span className="font-[family-name:var(--font-saira)] text-sm font-semibold tabular-nums text-white/50">/{contador}</span>
          <span className={`${propio ? "flex" : "hidden sm:flex"} ml-1 items-center gap-1 text-[11px] font-bold`} style={{ color: COLOR_VIEWERS }}>
            <span className="tcg-anim h-1.5 w-1.5 rounded-full" style={{ background: COLOR.coral, animation: "vivo 1.6s ease-in-out infinite" }} />
            Viewers
          </span>
        </span>
        <span className="flex gap-[3px]" aria-hidden="true">
          {Array.from({ length: puntos }, (_, i) => (
            <span
              key={i}
              className="h-1.5 w-2.5 rounded-full transition-all duration-300"
              style={{ background: i < viewers ? COLOR_VIEWERS : "transparent", boxShadow: `inset 0 0 0 1px ${COLOR_VIEWERS}99` }}
            />
          ))}
          {contador > 10 ? <span className="text-[9px] leading-none text-white/50">+{contador - 10}</span> : null}
        </span>
      </span>
      {sube ? (
        <span
          key={sube.clave}
          className="tcg-anim pointer-events-none absolute -top-3 right-0 font-[family-name:var(--font-saira)] text-lg font-extrabold"
          style={{ animation: "golpe 1.3s ease-out forwards", color: COLOR_VIEWERS, textShadow: "0 2px 0 rgba(0,0,0,.6)" }}
        >
          +{sube.n}
        </span>
      ) : null}
    </span>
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
    <div key={banda.clave} className="pointer-events-none absolute inset-x-0 top-1/2 flex -translate-y-1/2 justify-center overflow-hidden py-3" aria-live="polite">
      <div
        className="tcg-anim tcg-banda flex w-fit max-w-[86vw] flex-col items-center rounded-2xl px-4 py-2"
        style={{
          animation: "banda 2.2s cubic-bezier(.7,0,.3,1) forwards",
          background: `linear-gradient(115deg,#141328fa,#36203bfa,#101329fa)`,
          boxShadow: `inset 0 0 0 2px #edbf89, inset 0 0 20px ${color}33, 0 4px 10px #08091cbb`,
        }}
      >
        <span
          className="tcg-anim font-serif text-2xl font-bold sm:text-3xl"
          style={{ color, animation: "letras 2.2s ease-out forwards", textShadow: `0 0 24px ${color}99` }}
        >
          {banda.texto}
        </span>
        <span className="tcg-anim mt-1 max-w-[86vw] px-4 text-center text-sm text-[#f3efff] sm:text-base" style={{ animation: "letras 2.2s ease-out forwards" }}>
          {banda.mio ? `${viewers} ${viewers === 1 ? "Viewer disponible" : "Viewers disponibles"}` : "Mira lo que juega: tus VTubers con marco de metal te protegen"}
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
      className="tcg-anim group relative flex border-[3px] border-[#ffe3ab] outline-2 outline-[#9e6045] drop-shadow-[0_6px_2px_#180f21] h-20 w-20 flex-col items-center justify-center rounded-full text-center leading-tight transition-transform focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white enabled:hover:scale-105 enabled:active:scale-95 sm:h-24 sm:w-24 max-sm:h-[72px] max-sm:w-[72px] [@media(max-height:500px)]:h-16 [@media(max-height:500px)]:w-16"
      style={
        miTurno
          ? {
              background: `radial-gradient(circle at 48% 38%, #dbfff4, ${COLOR.menta} 54%, #127d72 66%, #fff4bf 70%, #ab6645 74%, #422139)`,
              color: COLOR.tinta,
              animation: sinJugadas ? "orbe 1.6s ease-in-out infinite" : undefined,
              boxShadow: sinJugadas ? undefined : `0 0 30px ${COLOR.menta}66`,
            }
          : { background: "rgba(36,22,63,0.85)", color: "rgba(201,189,245,0.7)", boxShadow: "inset 0 0 0 1.5px rgba(201,189,245,0.25)" }
      }
    >
      <span className="font-serif text-xs font-bold sm:text-base">{miTurno ? "Terminar" : rivalJuega ? "Rival" : "Espera"}</span>
      <span className="font-serif text-xs font-bold sm:text-base">{miTurno ? "turno" : rivalJuega ? "jugando…" : "…"}</span>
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
  const atacado = paso.tipo === "responder";
  const eligo = paso.tipo === "elegir";
  const mio = eligo || (estado.activo === 0 && !estado.pendiente && !estado.elecciones?.length);
  const color = atacado ? COLOR.coral : mio ? COLOR.menta : COLOR.coral;
  const titulo = atacado ? "¡Te atacan!" : eligo ? "Te toca elegir" : mio ? "Tu turno" : "Turno del rival";
  return (
    <div className="flex max-w-full flex-col items-start gap-1" aria-live="polite">
      <div
        key={titulo}
        className="tcg-anim flex items-center gap-2 rounded-full py-1 pl-2.5 pr-3 backdrop-blur-md transition-shadow duration-500 sm:gap-2.5 sm:py-1.5 sm:pl-3 sm:pr-4"
        style={
          {
            background: `linear-gradient(90deg, ${COLOR.tinta}f0, ${COLOR.ciruela}f0)`,
            boxShadow: `inset 0 0 0 2px ${color}`,
            "--c": `${color}88`,
            animation: `pildora .5s cubic-bezier(.2,1.4,.4,1)${mio || atacado ? ", latido 1.8s ease-in-out .5s infinite" : ""}`,
          } as React.CSSProperties
        }
      >
        <span className="tcg-anim h-2.5 w-2.5 rounded-full" style={{ background: color, animation: "vivo 1.2s ease-in-out infinite" }} aria-hidden="true" />
        <span className="font-[family-name:var(--font-knewave)] text-sm leading-none sm:text-xl" style={{ color }}>
          {titulo}
        </span>
        <span className="font-[family-name:var(--font-saira)] text-xs font-semibold text-white/60 sm:text-sm">T{estado.turno}</span>
      </div>
      {!mio && !atacado ? (
        <span key={jugadaRival ?? "-"} className="tcg-anim line-clamp-2 max-w-full rounded-xl bg-[#120b24]/80 px-2.5 py-1 text-[11px] leading-snug text-[#f3efff] backdrop-blur [animation:entrar_.3s_ease-out] sm:text-xs">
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
  responder: "!",
  elegir: "☰",
  esperar: "…",
  fin: "★",
};

/**
 * Qué hacer ahora, siempre a la vista en tu turno. Va en la pila de arriba, bajo el indicador de
 * turno: así nunca tapa tu mesa ni tu mano (mad: «la alerta tapa todo»).
 */
export function GuiaJugada({ paso }: { paso: Paso }) {
  if (!["jugar", "atacar", "habilidad", "terminar"].includes(paso.tipo)) {
    return null;
  }
  const terminar = paso.tipo === "terminar";
  return (
    <div
      key={paso.texto}
      role="status"
      className="tcg-anim pointer-events-none flex max-w-full items-start gap-2 rounded-xl py-1.5 pl-1.5 pr-2.5 backdrop-blur-md sm:gap-2.5 sm:py-2 sm:pl-2 sm:pr-3"
      style={{
        background: `${COLOR.tinta}cc`,
        boxShadow: `inset 3px 0 0 ${terminar ? COLOR.foco : COLOR.menta}, 0 8px 24px rgba(0,0,0,.35)`,
        animation: "entrar .35s ease-out",
      }}
    >
      <span
        className="tcg-anim grid h-5 w-5 shrink-0 place-items-center rounded-full text-[11px] font-bold sm:h-6 sm:w-6 sm:text-xs"
        style={{ background: terminar ? COLOR.foco : COLOR.menta, color: COLOR.tinta, animation: "icono 1.6s ease-in-out .4s infinite" }}
        aria-hidden="true"
      >
        {ICONO_PASO[paso.tipo]}
      </span>
      <span className="text-[11px] font-medium leading-snug text-[#f3efff]/90 sm:text-[13px]">{paso.texto}</span>
      {"n" in paso && paso.n > 1 ? (
        <span className="shrink-0 rounded-full bg-white/10 px-1.5 py-0.5 font-[family-name:var(--font-saira)] text-[10px] font-bold text-[#4ff0c8] sm:text-xs">
          ×{paso.n}
        </span>
      ) : null}
    </div>
  );
}

/**
 * Te atacan. Viñeta coral pulsando en los bordes (no tapa nada) y una tarjeta COMPACTA en la pila
 * de arriba con quién, a qué y cuánto daño. Solo sale si tienes una Clipped con la que responder.
 */
export function AlertaAtaque({
  paso,
  atacante,
  conClipped,
  alPasar,
}: {
  paso: Extract<Paso, { tipo: "responder" }>;
  atacante: string;
  conClipped: boolean;
  alPasar: () => void;
}) {
  return (
    <div
      role="alertdialog"
      aria-label="Te atacan"
      className="tcg-anim pointer-events-auto flex w-[520px] max-w-full items-center gap-3 [@media(max-height:500px)]:w-[56vw] [@media(max-height:500px)]:gap-2 [@media(max-height:500px)]:py-1.5 rounded-2xl py-2 pl-2 pr-2.5 backdrop-blur-md sm:gap-4 sm:py-2.5 sm:pl-2.5"
      style={{
        background: `linear-gradient(90deg, ${COLOR.coral}2a, ${COLOR.tinta}f2 40%)`,
        boxShadow: `inset 0 0 0 2px ${COLOR.coral}, 0 14px 40px rgba(0,0,0,.55)`,
        animation: "caer .4s cubic-bezier(.2,1.3,.4,1), sacudir .45s ease-out .4s",
      }}
    >
      <span
        className="tcg-anim grid h-12 w-12 shrink-0 place-items-center rounded-xl font-[family-name:var(--font-saira)] text-2xl [@media(max-height:500px)]:h-10 [@media(max-height:500px)]:w-10 [@media(max-height:500px)]:text-xl font-extrabold leading-none text-[#120b24] sm:h-14 sm:w-14 sm:text-3xl"
        style={{ background: COLOR.coral, animation: "icono 1s ease-in-out infinite" }}
        aria-label={`${paso.dano} de daño`}
      >
        −{paso.dano}
      </span>
      <div className="min-w-0 flex-1 text-left leading-snug">
        <p className="line-clamp-2 text-sm text-[#f3efff] sm:text-base [@media(max-height:500px)]:text-xs">
          <strong>{atacante}</strong> ataca {paso.blanco ? <>a tu <strong>{paso.blanco}</strong></> : "a tus PV"}
        </p>
        <p className="text-xs text-[#c9bdf5] sm:text-sm [@media(max-height:500px)]:text-[11px]">
          {conClipped ? (
            <>
              Puedes responder antes del golpe: arrastra una carta <span className="font-semibold text-[#4ff0c8]">Clipped</span>.
            </>
          ) : (
            "Ya no puedes responder."
          )}
        </p>
      </div>
      <button
        type="button"
        onClick={alPasar}
        className="min-h-11 shrink-0 rounded-xl px-3 text-xs font-semibold leading-tight text-[#f3efff] shadow-[inset_0_0_0_1.5px_rgba(255,92,138,0.7)] transition hover:bg-[#ff5c8a]/15 active:scale-95 focus-visible:outline-2 focus-visible:outline-white sm:text-sm"
      >
        Dejar pasar
        <span className="block text-[10px] font-normal text-white/60 sm:text-xs">
          {paso.blanco ? `recibe ${paso.dano}` : `pierdes ${paso.dano} PV`}
        </span>
      </button>
    </div>
  );
}

/** Bordes de la pantalla latiendo en coral mientras te atacan (no captura toques). */
export function VinetaAlarma() {
  return (
    <div
      className="tcg-anim pointer-events-none absolute inset-0"
      style={{
        background: `radial-gradient(ellipse at center, transparent 55%, ${COLOR.coral}55 100%)`,
        animation: "alarma 1.1s ease-in-out infinite",
      }}
      aria-hidden="true"
    />
  );
}

/** Aviso de error o confirmación: grande, arriba al centro, con su motivo. */
export function Aviso({ texto, clave, tono = "error" }: { texto: string; clave: number; tono?: "error" | "ok" }) {
  const color = tono === "error" ? COLOR.coral : COLOR.menta;
  return (
    <div
      key={clave}
      role="alert"
      className="tcg-anim pointer-events-none z-10 flex max-w-full items-center gap-2.5 [@media(max-height:500px)]:max-w-[34vw] rounded-2xl py-2 pl-2 pr-4 sm:gap-3"
      style={{
        background: `${COLOR.tinta}f2`,
        boxShadow: `inset 0 0 0 2px ${color}, 0 14px 40px rgba(0,0,0,.55)`,
        animation: tono === "error" ? "caer .35s cubic-bezier(.2,1.3,.4,1), sacudir .45s ease-out .3s" : "caer .35s cubic-bezier(.2,1.3,.4,1)",
      }}
    >
      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-lg font-black" style={{ background: color, color: COLOR.tinta }} aria-hidden="true">
        {tono === "error" ? "!" : "✓"}
      </span>
      <span className="text-sm font-semibold text-[#f3efff] sm:text-base">{texto}</span>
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
      style={{ background: "linear-gradient(#34223fee,#13152df5)", boxShadow: "inset 0 0 0 1px #e6b97eab, 0 3px 6px #09062699" }}
    >
      {children}
    </button>
  );
}

export const ICONOS = {
  tips: (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M9 18h6M10 21h4" />
      <path d="M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z" />
    </svg>
  ),
  sinTips: (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M9 18h6M10 21h4" />
      <path d="M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z" />
      <path d="M4 4l16 16" />
    </svg>
  ),
  opciones: (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor" aria-hidden="true">
      <circle cx="5" cy="12" r="2" />
      <circle cx="12" cy="12" r="2" />
      <circle cx="19" cy="12" r="2" />
    </svg>
  ),
  cerrar: (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
      <path d="M6 6l12 12M18 6L6 18" />
    </svg>
  ),
  menu: (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
      <path d="M4 7h16M4 12h16M4 17h10" />
    </svg>
  ),
  musica: (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M9 18V5.5l11-2V16" />
      <circle cx="6.5" cy="18" r="2.5" />
      <circle cx="17.5" cy="16" r="2.5" />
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

/**
 * Tarjeta del tutorial de la primera partida: va en la pila de arriba (como la guía, que sustituye),
 * con su progreso en puntos. «Siguiente» solo en los pasos que explican; los demás se completan
 * haciendo lo que piden. Entra cayendo con rebote y el título se escribe con el mismo trazo del banner.
 */
export function TarjetaTutorial({ paso, alSiguiente, alSaltar }: { paso: PasoTutorial; alSiguiente: () => void; alSaltar: () => void }) {
  const indice = PASOS_TUTORIAL.findIndex((p) => p.id === paso.id);
  const ultimo = paso.id === "fin";
  return (
    <div
      key={paso.id}
      role="dialog"
      aria-label={`Tutorial: ${paso.titulo}`}
      className="tcg-anim pointer-events-auto flex w-[440px] max-w-full flex-col gap-2 rounded-2xl p-3 text-left backdrop-blur-md [@media(max-height:500px)]:w-[54vw] [@media(max-height:500px)]:gap-1 [@media(max-height:500px)]:p-2"
      style={{
        background: `linear-gradient(160deg, ${COLOR.ciruela}f2, ${COLOR.tinta}f2)`,
        boxShadow: `inset 0 0 0 1.5px ${COLOR.foco}, 0 14px 40px rgba(0,0,0,.55)`,
        animation: "caer .5s cubic-bezier(.2,1.3,.4,1)",
      }}
    >
      <div className="flex items-center gap-2">
        <span className="rounded-md bg-[#ffd27a] px-1.5 py-px text-[10px] font-bold text-[#120b24]">Tutorial</span>
        <span className="flex gap-1" aria-label={`Paso ${indice + 1} de ${PASOS_TUTORIAL.length}`}>
          {PASOS_TUTORIAL.map((p, i) => (
            <span
              key={p.id}
              className="h-1.5 rounded-full transition-all duration-500"
              style={{ width: i === indice ? 16 : 6, background: i <= indice ? COLOR.foco : "rgba(201,189,245,.3)" }}
            />
          ))}
        </span>
        <button type="button" onClick={alSaltar} className="ml-auto min-h-8 rounded-full px-2 text-xs text-white/60 hover:text-white">
          Saltar
        </button>
      </div>
      <p className="tcg-anim font-[family-name:var(--font-knewave)] text-xl leading-none text-[#ffd27a] [animation:trazo_.6s_ease-out_both] sm:text-2xl [@media(max-height:500px)]:text-base">{paso.titulo}</p>
      <p className="text-[13px] leading-snug text-[#f3efff] sm:text-sm [@media(max-height:500px)]:text-xs">{paso.texto}</p>
      {!paso.hecho ? (
        <button
          type="button"
          onClick={ultimo ? alSaltar : alSiguiente}
          className="min-h-10 self-end rounded-full bg-[#ffd27a] px-4 text-sm font-bold [@media(max-height:500px)]:min-h-8 [@media(max-height:500px)]:text-xs text-[#120b24] transition hover:brightness-110 active:scale-95"
        >
          {ultimo ? "¡A jugar!" : "Siguiente"}
        </button>
      ) : null}
    </div>
  );
}

/** Lluvia de confeti al ganar (CSS puro, posiciones fijas por índice: sin azar en el render). */
export function Confeti() {
  const colores = [COLOR.menta, COLOR.coral, COLOR.foco, COLOR.bruma, "#7dd3fc"];
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
      {Array.from({ length: 42 }, (_, i) => {
        const x = (i * 37) % 100;
        const retraso = (i % 7) * 0.18 + Math.floor(i / 14) * 0.5;
        return (
          <span
            key={i}
            className="tcg-anim absolute top-0 block rounded-[2px]"
            style={
              {
                left: `${x}%`,
                width: i % 3 ? 8 : 12,
                height: i % 3 ? 14 : 8,
                background: colores[i % colores.length],
                "--dx": `${((i * 53) % 40) - 20}vw`,
                "--giro": `${(i % 2 ? 1 : -1) * (360 + (i % 5) * 120)}deg`,
                animation: `confeti ${2.4 + (i % 4) * 0.35}s cubic-bezier(.3,.1,.6,1) ${retraso}s both`,
              } as React.CSSProperties
            }
          />
        );
      })}
    </div>
  );
}

/** Tres barras de ecualizador que bailan mientras suena la música (quietas si no). */
function Ecualizador({ activo }: { activo: boolean }) {
  return (
    <span className="flex h-4 items-end gap-[3px]" aria-hidden="true">
      {[0.9, 0.6, 1.1].map((dur, i) => (
        <span
          key={i}
          className="tcg-anim h-full w-[3px] origin-bottom rounded-full"
          style={{
            background: COLOR_VIEWERS,
            transform: activo ? undefined : "scaleY(.25)",
            animation: activo ? `eq ${dur}s ease-in-out ${i * 0.15}s infinite` : "none",
          }}
        />
      ))}
    </span>
  );
}

/**
 * Control de la música de fondo: qué suena, pausa, siguiente pista y volumen. El silencio general
 * del juego (altavoz) manda sobre todo; aquí solo se ve y se avisa.
 */
export function PanelMusica({ musica, mudo, alCerrar }: { musica: ControlMusica; mudo: boolean; alCerrar: () => void }) {
  const n = PISTAS.indexOf(musica.pista) + 1;
  const estado = mudo ? "Sonido silenciado" : musica.pausada ? "En pausa" : musica.sonando ? "Sonando" : "Toca la mesa para empezar";
  return (
    <div
      role="dialog"
      aria-label="Música de fondo"
      className="tcg-anim pointer-events-auto flex w-[264px] flex-col gap-2.5 rounded-2xl p-3 backdrop-blur-md"
      style={{
        background: `linear-gradient(160deg, ${COLOR.ciruela}f2, ${COLOR.tinta}f2)`,
        boxShadow: `inset 0 0 0 1px ${COLOR_VIEWERS}66, 0 14px 40px rgba(0,0,0,.55)`,
        animation: "caer .3s cubic-bezier(.2,1.3,.4,1)",
      }}
    >
      <div className="flex items-center gap-2">
        <Ecualizador activo={musica.sonando} />
        <span className="text-xs font-semibold text-white/70">{estado}</span>
        <button type="button" onClick={alCerrar} aria-label="Cerrar música" className="ml-auto flex h-7 w-7 items-center justify-center rounded-full text-white/60 hover:bg-white/10 hover:text-white">
          {ICONOS.cerrar}
        </button>
      </div>
      <div className="flex flex-col gap-0.5">
        <span key={musica.pista.archivo} className="tcg-anim truncate font-[family-name:var(--font-saira)] text-lg font-extrabold leading-tight text-white" style={{ animation: "caer .4s ease-out" }}>
          {musica.pista.titulo}
        </span>
        <span className="text-xs text-white/55">
          {musica.pista.autor} · pista {n} de {PISTAS.length}
        </span>
      </div>
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={musica.alternar}
          aria-label={musica.pausada ? "Reanudar música" : "Pausar música"}
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full transition hover:brightness-110 active:scale-95"
          style={{ background: COLOR_VIEWERS, color: COLOR.tinta }}
        >
          {musica.pausada ? (
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor" aria-hidden="true"><path d="M8 5.5v13l11-6.5z" /></svg>
          ) : (
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor" aria-hidden="true"><rect x="6.5" y="5" width="4" height="14" rx="1" /><rect x="13.5" y="5" width="4" height="14" rx="1" /></svg>
          )}
        </button>
        <button
          type="button"
          onClick={musica.saltar}
          aria-label="Siguiente pista"
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-white/80 shadow-[inset_0_0_0_1px_rgba(201,189,245,.3)] transition hover:bg-white/10 active:scale-95"
        >
          <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor" aria-hidden="true"><path d="M5 5.5v13l9-6.5z" /><rect x="15.5" y="5.5" width="3" height="13" rx="1" /></svg>
        </button>
        <label className="flex min-w-0 flex-1 items-center gap-2">
          <span className="sr-only">Volumen de la música</span>
          <input
            type="range"
            min={0}
            max={100}
            step={1}
            value={Math.round(musica.volumen * 100)}
            onChange={(ev) => musica.fijarVolumen(Number(ev.target.value) / 100)}
            className="h-1.5 w-full cursor-pointer"
            style={{ accentColor: COLOR_VIEWERS }}
          />
          <span className="w-8 text-right font-[family-name:var(--font-saira)] text-xs tabular-nums text-white/60">{Math.round(musica.volumen * 100)}</span>
        </label>
      </div>
      {mudo ? <p className="text-[11px] leading-snug text-[#ffd27a]">El altavoz de arriba silencia todo el juego: actívalo para oír la música.</p> : null}
    </div>
  );
}
