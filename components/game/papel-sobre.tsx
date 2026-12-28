// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
import { SOBRES } from "@/lib/tcg/coleccion";
import type { DefCarta } from "@/lib/tcg/tipos";
import type { ClaseDeSobre } from "@/shared/tcg-fragmentos.mjs";

import { MiniCarta } from "./mini-carta";

import "./sobres-tcg.css";

/** Los colores de cada clase: el papel del centro al borde, las cintas y las cartas que asoman a los lados. */
const TINTAS: Record<ClaseDeSobre, { papel: [string, string, string]; cintas: [string, string]; lados?: [string, string]; rayos?: string }> = {
  estandar: { papel: ["#8d5be0", "#452a7c", "#1f1140"], cintas: ["#ff5c8a", "#4ff0c8"], lados: ["#4ff0c8", "#ff5c8a"] },
  solar: { papel: ["#ff9a3d", "#b8331f", "#3d0b22"], cintas: ["#ffe08a", "#ff5c8a"], lados: ["#ffd27a", "#ff6a3d"], rayos: "#ffe08a" },
  epica: { papel: ["#ff6f9b", "#8f1f62", "#2c0a33"], cintas: ["#ffd7e4", "#b03ef0"], rayos: "#ff9dbb" },
  legendaria: { papel: ["#ffeaa7", "#b9762a", "#3b1c0c"], cintas: ["#ffffff", "#ff9d4d"], rayos: "#fff6cb" },
};
/** Rayos desde el centro de las cartas, por detrás. */
const RAYOS = Array.from({ length: 14 }, (_, i) => {
  const punta = (grados: number) => `${150 + 420 * Math.cos((grados * Math.PI) / 180)} ${222 + 420 * Math.sin((grados * Math.PI) / 180)}`;
  const a = (i * 360) / 14;
  return `M150 222L${punta(a - 5)}L${punta(a + 5)}Z`;
}).join("");

/** El dibujo del sobre, a la medida de quien lo contiene. Al abrirlo se pinta dos veces, recortado por la misma línea de rasgado: la tira y el cuerpo. Con `destacada`, la carta de la semana va en la portada. */
export function Papel({ destacada, clase = "estandar" }: Readonly<{ destacada?: DefCarta | null; clase?: ClaseDeSobre }>) {
  const { papel, cintas, lados, rayos } = TINTAS[clase];
  const { cartas } = SOBRES[clase];
  // Un degradado por clase: dos sobres distintos en la misma página no pueden compartir el id.
  const foco = `sbr-foco-${clase}`;
  return (
    <div className="sbr-papel">
      <svg viewBox="0 0 300 440" aria-hidden="true">
        <defs>
          <linearGradient id="sbr-oro" x2=".25" y2="1">
            <stop stopColor="#fffbe2" />
            <stop offset=".4" stopColor="#ffcc65" />
            <stop offset=".6" stopColor="#ffeaa7" />
            <stop offset="1" stopColor="#b35b29" />
          </linearGradient>
          <radialGradient id={foco} cx=".5" cy=".42" r=".6">
            <stop stopColor={papel[0]} />
            <stop offset=".55" stopColor={papel[1]} />
            <stop offset="1" stopColor={papel[2]} />
          </radialGradient>
          <pattern id="sbr-prensa" width="6" height="8" patternUnits="userSpaceOnUse">
            <path d="M1.5 0V8" stroke="#fff" strokeOpacity=".28" />
            <path d="M4 0V8" stroke="#0a0412" strokeOpacity=".5" />
          </pattern>
        </defs>
        <rect width="300" height="440" fill={`url(#${foco})`} />
        {rayos ? <path d={RAYOS} fill={rayos} opacity=".22" /> : null}
        {/* Pliegues del papel metalizado. */}
        <path d="M0 96L300 40V74L0 168Z" fill="#fff" opacity=".07" />
        <path d="M0 330L300 210V262L0 420Z" fill="#fff" opacity=".06" />
        <path d="M0 236L300 150V160L0 262Z" fill={cintas[0]} opacity=".16" />
        <path d="M0 262L300 160V172L0 290Z" fill={cintas[1]} opacity=".16" />
        {/* Las cartas que asoman: tres, o una sola en los de regalo. */}
        <g stroke="#120b24" strokeWidth="3">
          {lados ? (
            <>
              <rect x="98" y="150" width="104" height="146" rx="10" fill={lados[0]} transform="rotate(-17 150 300)" />
              <rect x="98" y="150" width="104" height="146" rx="10" fill={lados[1]} transform="rotate(17 150 300)" />
            </>
          ) : null}
          <rect x="98" y="142" width="104" height="146" rx="10" fill="url(#sbr-oro)" />
        </g>
        <rect x="106" y="150" width="88" height="130" rx="6" fill="#1b1030" />
        <g fill="none" stroke="url(#sbr-oro)" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round">
          <path d="M122 214A28 28 0 0 1 178 214" />
          <path d="M127 192L124 172L142 184M173 192L176 172L158 184" />
        </g>
        <rect x="115" y="208" width="13" height="26" rx="6" fill="url(#sbr-oro)" />
        <rect x="172" y="208" width="13" height="26" rx="6" fill="url(#sbr-oro)" />
        <path d="M142 205L164 219L142 233Z" fill="#4ff0c8" />
        <rect width="300" height="30" fill="url(#sbr-prensa)" />
        <rect y="410" width="300" height="30" fill="url(#sbr-prensa)" />
      </svg>
      {destacada ? (
        <div className="sbr-portada" aria-hidden="true">
          <MiniCarta def={destacada} />
        </div>
      ) : null}
      <p className="sbr-marca">VTuberDex</p>
      <p className="sbr-cuantas" data-larga={cartas === 1}>
        {cartas === 1 ? SOBRES[clase].nombre : `${cartas} cartas`}
      </p>
      <div className="sbr-brillo" />
    </div>
  );
}
