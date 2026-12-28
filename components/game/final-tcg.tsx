// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
"use client";

import { useEffect, useId, useRef, useState, type CSSProperties } from "react";
import Link from "next/link";
import { SOBRES_POR_DIA } from "@/lib/tcg/coleccion";
import { recibirCupos, type CuposRecibidos } from "@/lib/tcg/cupo-sobres";
import type { Logro } from "@/lib/tcg/misiones";
import type { Premio } from "@/lib/tcg/salas";
import type { Estado } from "@/lib/tcg/tipos";
import type { Cartel } from "./cartel";
import { pedirCuenta } from "./cuenta-tcg";
import { CupoSobres } from "./cupo-sobres";
import { BotonCartel } from "./ver-cartel";
import "./final-tcg.css";

type Resultado = "victoria" | "derrota" | "empate";
type Props = Pick<Estado, "ganador" | "turno"> & {
  motivo: string | null;
  revancha?: () => void;
  /** Ganada a la IA: la siguiente, un nivel más difícil. */
  subir?: { texto: string; hacer: () => void };
  salir: () => void;
  /** Duelo Aleatorio ganado: qué pasó con el sobre. */
  premio?: Premio;
  /** Lo que consiguió con este duelo: metas que dan sobre y niveles de maestría. */
  logros?: Logro[];
  /** Duelo ganado: la imagen para presumirlo. */
  cartel?: Cartel;
};

const TEXTO_PREMIO: Record<Premio, string> = {
  dado: "Ganaste un sobre",
  pendiente: "Guardando tu sobre…",
  invitado: "Con tu ficha, esta victoria te habría dado un sobre.",
  tope: `Ya ganaste ${SOBRES_POR_DIA} sobres en las últimas 24 horas. Cada uno vuelve a las 24 horas de haberlo ganado.`,
  facil: "En Fácil solo da sobre la primera victoria del día. En Normal y Difícil, todas.",
  corta: "Tu rival abandonó demasiado pronto: este duelo no da sobre.",
};

function SobreSvg({ ancho }: { ancho: number }) {
  const id = useId();
  return (
    <svg viewBox="0 0 60 84" width={ancho} aria-hidden="true">
      <path d="M3 5l4-3 4 3 4-3 4 3 4-3 4 3 4-3 4 3 4-3 4 3 4-3 4 3 4-3 2 3V80l-2 2-4-3-4 3-4-3-4 3-4-3-4 3-4-3-4 3-4-3-4 3-4-3-4 3-4-3-4 3-2-2Z" fill={`url(#${id})`} stroke="#ffeaa7" strokeWidth="1.5"/>
      <path d="M3 13H57M3 72H57" stroke="#ffeaa7" opacity=".6"/>
      <path d={estrella} fill="#fff6cb" transform="translate(30 42) scale(1.25)"/>
      <defs>
        <linearGradient id={id} x2="1" y2="1">
          <stop stopColor="#4ff0c8"/><stop offset=".45" stopColor="#6b3fa0"/><stop offset="1" stopColor="#ff5c8a"/>
        </linearGradient>
      </defs>
    </svg>
  );
}

/** El sobre cae sobre la cinta del resultado; con los demás casos solo se explica por qué no hay. */
function PremioDelDuelo({ premio }: { premio: Premio }) {
  const [cupos, setCupos] = useState<CuposRecibidos | null>(null);
  const tope = premio === "tope";
  useEffect(() => {
    if (!tope) {
      return;
    }
    let vivo = true;
    // Si falla se queda el texto, que ya explica el tope.
    pedirCuenta<{ cupos: number[] }>("GET", "/api/game/sobres")
      .then((r) => vivo && setCupos(recibirCupos(r.cupos)))
      .catch(() => undefined);
    return () => {
      vivo = false;
    };
  }, [tope]);
  return (
    <>
      <div className="vtd-premio" data-premio={premio} role="status">
        {premio === "dado" && <SobreSvg ancho={44}/>}
        <p>{TEXTO_PREMIO[premio]}</p>
      </div>
      {/* Fuera del `status`: un lector de pantalla leería la cuenta cada segundo. */}
      {tope && cupos && <CupoSobres {...cupos}/>}
    </>
  );
}

const estrella = "M0 -15 Q2 -2 11 0 Q2 2 0 15 Q-2 2 -11 0 Q-2 -2 0 -15Z";

/** Dos alas articuladas de plumas esmaltadas, reflejadas en el eje de la insignia. */
function Alas() {
  return [-1, 1].map((lado) => (
    <g key={lado} transform={`scale(${lado} 1)`}>
      <g className="vtd-ala" stroke="url(#vtd-oro)" strokeWidth="3" strokeLinejoin="round">
        <path fill="#773b54" d="M55 8Q102 6 148 -25L290 -76Q273 -22 217 -4L239 -6Q221 22 183 29L200 32Q167 59 113 56L128 66Q83 78 55 52Z"/>
        {[0, 1, 2].map((i) => (
          <g key={i} transform={`translate(65 ${11+i*14}) rotate(${i*10}) scale(${1-i*.19} ${1-i*.15})`}>
            <path fill="url(#vtd-pluma)" d="M0 0C68 6 121 -63 224 -87C197 -27 102 -4 61 15L0 28Z"/>
            <path fill="#fffced" stroke="none" d="M34 0Q119 -24 213 -80Q165 -49 137 -40L153 -38Q76 -3 34 0"/>
          </g>
        ))}
        <path fill="url(#vtd-mar)" d="M55 8Q98 20 163 -12Q135 31 95 40L116 43Q88 62 52 44Z"/>
        <path fill="#ffedb6" stroke="none" d="M71 32L143 3L95 32Z"/>
      </g>
    </g>
  ));
}

/** Insignia de directo con auriculares y corona de tres puntas. */
function Corona() {
  return (
    <>
      <Alas />
      <g className="vtd-corona" strokeLinejoin="round">
        <path d="M-82 10A82 82 0 0 1 82 10" fill="none" stroke="url(#vtd-oro)" strokeWidth="13"/>
        <path d="M-74 -32L-86 -94L-36 -69L0 -117L36 -69L86 -94L74 -32L0 -10Z" fill="url(#vtd-oro)" stroke="#fff3ac" strokeWidth="3"/>
        <path d="M-75 -80L-36 -57L-15 -47L-63 -47ZM75 -80L36 -57L15 -47L63 -47Z" fill="#ab4c28"/>
        <path d="M0 -102L16 -79L0 -60L-16 -79Z" fill="url(#vtd-mar)" stroke="#fff5ba" strokeWidth="3"/>
        {[-1,1].map((lado) => (
          <g key={lado} transform={`scale(${lado} 1)`}>
            <circle cx="86" cy="-94" r="6" fill="#fffacc"/>
            <rect x="63" y="-18" rx="14" width="35" height="59" fill="#271944" stroke="url(#vtd-oro)" strokeWidth="6"/>
            <path d="M90 -4V25" stroke="#59ffdf" strokeWidth="5" strokeLinecap="round"/>
          </g>
        ))}
        <path d="M-68 -44L-36 -29Q0 -42 36 -29L68 -44L64 8Q66 64 0 78Q-66 64 -64 8Z" fill="url(#vtd-mar)" stroke="url(#vtd-oro)" strokeWidth="7"/>
        <path d="M-54 -21L-31 -11Q0 -23 31 -11L54 -21L51 20Q43 55 0 61Q-43 55 -51 20Z" fill="#171435" stroke="#abfff2" strokeWidth="2"/>
        <g stroke="#73ffda" strokeLinecap="round" strokeWidth="6" fill="none">
          <path d="M-36 16Q-26 -2 -16 16M16 16Q26 -2 36 16M-10 30Q0 44 10 30"/>
          <path stroke="#ff97b7" strokeWidth="4" d="M-36 28h9M27 28h9"/>
        </g>
        <path className="vtd-destello" fill="#fffbe0" d={estrella} transform="translate(0 -120) scale(1.35)"/>
      </g>
    </>
  );
}

/** El corte comparte vértices en ambas mitades para que el corazón se fracture sin saltos. */
function Corazon({ roto }: { roto: boolean }) {
  const corte = "L10 -24L-13 -4L8 10L-6 32L0 78";
  return (
    <g className={roto ? "vtd-rotura" : "vtd-union"}>
      {[true, false].map((izquierda) => {
        const lado = izquierda ? -1 : 1;
        return (
          <g key={lado} className={izquierda ? "vtd-izq" : "vtd-der"}>
            <path d={`M0 -52 ${corte} Q${lado*102} 7 ${lado*81} -50 Q${lado*54} -103 0 -52Z`} fill="url(#vtd-cristal)" stroke="url(#vtd-bisel)" strokeWidth="4" strokeLinejoin="round"/>
            <path d={`M0 -52 ${corte}`} stroke="#ffeefa" strokeWidth="3" fill="none"/>
            <g transform={`scale(${lado} 1)`}>
              <path d="M0 78L47 -9L82 -44L62 8Z" fill="#310d52" opacity=".48"/>
              <path d="M0 78L31 18L48 -8L18 -23Z" fill="#ffe9ff" opacity=".19"/>
              <path d="M16 -48L42 -69L65 -57L78 -39L47 -9Z" fill="#ffefff" opacity=".36"/>
              <path d="M24 -48Q46 -72 65 -48Q51 -56 24 -48Z" fill="#fff"/>
              <path d="M25 38L47 -9L77 -38" fill="none" stroke="#ffccee" opacity=".6"/>
            </g>
          </g>
        );
      })}
    </g>
  );
}

/** Los medidores laterales se apagan al perder y permanecen iluminados en el empate. */
function Emblema({ resultado }: { resultado: Resultado }) {
  return (
    <svg className="vtd-emblema" viewBox="-320 -150 640 248" aria-hidden="true">
      <defs>
        <linearGradient id="vtd-oro" x2=".22" y2="1">
          <stop stopColor="#fffbe2"/><stop offset=".35" stopColor="#ffcc65"/><stop offset=".54" stopColor="#ffeaa7"/><stop offset=".8" stopColor="#b35b29"/><stop offset="1" stopColor="#ffdc8b"/>
        </linearGradient>
        <linearGradient id="vtd-pluma" x2=".25" y2="1">
          <stop stopColor="white"/><stop offset=".55" stopColor="#fff2c9"/><stop offset="1" stopColor="#ec8750"/>
        </linearGradient>
        <linearGradient id="vtd-mar" x2="0" y2="1">
          <stop stopColor="#bdffeb"/><stop offset=".35" stopColor="#31e4ca"/><stop offset="1" stopColor="#126085"/>
        </linearGradient>
        <linearGradient id="vtd-cristal" x2=".2" y2="1">
          <stop stopColor="#fff2ff"/><stop offset=".25" stopColor="var(--luz)"/><stop offset=".7" stopColor="var(--gema)"/><stop offset="1" stopColor="#432060"/>
        </linearGradient>
        <linearGradient id="vtd-bisel" x2=".15" y2="1">
          <stop stopColor="#fff8fc"/><stop offset=".6" stopColor="var(--luz)"/><stop offset="1" stopColor="#dfafff"/>
        </linearGradient>
      </defs>
      {resultado === "victoria" ? <Corona /> : (
        <>
          {[-1,1].map((lado) => (
            <g key={lado} transform={`scale(${lado} 1)`} fill="var(--luz)">
              <path d="M119 0H289" stroke="currentColor" opacity=".4"/>
              {Array.from({length: 23}, (_, i) => {
                const h = 4 + (1-i/23) * (11 + Math.sin(i*1.55)**2 * 53);
                return <rect key={i} className="vtd-nivel" x={124+i*7} y={-h/2} width="3" height={h} rx="1.5" style={{animationDelay: `${470+i*19}ms`}}/>;
              })}
              <path transform="translate(295 0) scale(.55)" d={estrella}/>
            </g>
          ))}
          <Corazon roto={resultado === "derrota"}/>
        </>
      )}
    </svg>
  );
}

/** Trayectorias reproducibles. Las serpentinas salen de los laterales y los fragmentos parten del cristal. */
function Particulas({ resultado }: { resultado: Resultado }) {
  const fiesta = resultado === "victoria";
  const colores = fiesta ? ["#ffda76", "#fff6cb", "#65ffdd", "#ff8bb4"] : ["#e4c2ff", "#939dfa", "#ff91c2"];
  return (
    <div className="vtd-particulas" aria-hidden="true">
      {Array.from({length: fiesta ? 92 : 36}, (_, i) => {
        const lado = i % 2 === 0 ? 1 : -1;
        const altura = (i*47)%71;
        const estilo = {
          "--x": `${lado * (fiesta ? 8+(i*31)%45 : 4+(i*17)%40)}vw`,
          "--y": `${fiesta ? -32-altura : -4-altura*.32}dvh`,
          "--rot": `${lado*(230+i%7*85)}deg`,
          "--origen": fiesta ? `${-lado*46}vw` : "0px",
          "--tam": `${4+i%6}px`,
          "--tiempo": `${(fiesta ? 2150 : 1600)+i%9*185}ms`,
          "--espera": `${(fiesta ? 480 : 560)+i%13*(fiesta ? 68 : 13)}ms`,
          background: colores[i%colores.length],
        } as CSSProperties;
        return <i key={i} style={estilo}/>;
      })}
    </div>
  );
}

/** Cierre de partida local y en sala. El diálogo mantiene el foco fuera de la mesa. */
export function FinalTcg({ ganador, turno, motivo, revancha, subir, salir, premio, logros = [], cartel }: Props) {
  const dialogo = useRef<HTMLDialogElement>(null);
  const masSobres = logros.some((l) => l.tipo === "sobre" || (l.tipo === "titulo" && l.texto.endsWith("un sobre")));
  const resultado = ganador === 0 ? "victoria" : ganador === 1 ? "derrota" : "empate";
  useEffect(() => {
    const nodo = dialogo.current;
    nodo?.showModal();
    return () => nodo?.close();
  }, []);
  return (
    <dialog ref={dialogo} className="vtd-final" data-resultado={resultado} aria-labelledby="vtd-titulo" onCancel={(e) => e.preventDefault()}>
      <div className="vtd-fondo" aria-hidden="true"><i/><i/></div>
      <Particulas resultado={resultado}/>
      <div className="vtd-cierre">
        <Emblema resultado={resultado}/>
        <h2 id="vtd-titulo" aria-label={resultado} className="vtd-titulo" data-texto={resultado}>{resultado}</h2>
        <div className="vtd-cinta">Fin del directo <span>✦</span> Turno {turno}</div>
        {motivo && <p className="vtd-motivo">{motivo}</p>}
        {premio && <PremioDelDuelo premio={premio}/>}
        {logros.length > 0 && (
          <ul className="vtd-logros" aria-label="Lo que conseguiste">
            {logros.map((l, i) => (
              <li key={l.texto} data-tipo={l.tipo} style={{"--i": i} as CSSProperties}>
                {l.tipo === "fans" || l.tipo === "titulo" ? null : l.tipo === "sobre" ? <SobreSvg ancho={20}/> : <svg viewBox="-12 -16 24 32" width="18" aria-hidden="true"><path d={estrella} fill="currentColor"/></svg>}
                {l.texto}
              </li>
            ))}
          </ul>
        )}
        <div className="vtd-acciones">
          {(premio === "dado" || masSobres) && <Link href="/game/sobres" onClick={salir}>{masSobres ? "Abrir sobres" : "Abrir sobre"}</Link>}
          {premio === "invitado" && <Link href="/game/entrar" onClick={salir}>Entrar con mi ficha</Link>}
          {subir && <button type="button" onClick={subir.hacer}>{subir.texto}</button>}
          {cartel && <BotonCartel cartel={cartel}/>}
          {revancha && <button type="button" onClick={revancha}>Revancha</button>}
          <button type="button" onClick={salir}>Volver al menú</button>
        </div>
      </div>
    </dialog>
  );
}
