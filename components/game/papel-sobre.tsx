// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
import { CARTAS_POR_SOBRE } from "@/lib/tcg/coleccion";
import type { DefCarta } from "@/lib/tcg/tipos";

import { MiniCarta } from "./mini-carta";

import "./sobres-tcg.css";

/** El dibujo del sobre, a la medida de quien lo contiene. Al abrirlo se pinta dos veces, recortado por la misma línea de rasgado: la tira y el cuerpo. Con `destacada`, la carta de la semana va en la portada. */
export function Papel({ destacada }: Readonly<{ destacada?: DefCarta | null }>) {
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
          <radialGradient id="sbr-foco" cx=".5" cy=".42" r=".6">
            <stop stopColor="#8d5be0" />
            <stop offset=".55" stopColor="#452a7c" />
            <stop offset="1" stopColor="#1f1140" />
          </radialGradient>
          <pattern id="sbr-prensa" width="6" height="8" patternUnits="userSpaceOnUse">
            <path d="M1.5 0V8" stroke="#fff" strokeOpacity=".28" />
            <path d="M4 0V8" stroke="#0a0412" strokeOpacity=".5" />
          </pattern>
        </defs>
        <rect width="300" height="440" fill="url(#sbr-foco)" />
        {/* Pliegues del papel metalizado. */}
        <path d="M0 96L300 40V74L0 168Z" fill="#fff" opacity=".07" />
        <path d="M0 330L300 210V262L0 420Z" fill="#fff" opacity=".06" />
        <path d="M0 236L300 150V160L0 262Z" fill="#ff5c8a" opacity=".16" />
        <path d="M0 262L300 160V172L0 290Z" fill="#4ff0c8" opacity=".16" />
        {/* Tres cartas que asoman, los colores del abanico del menú. */}
        <g stroke="#120b24" strokeWidth="3">
          <rect x="98" y="150" width="104" height="146" rx="10" fill="#4ff0c8" transform="rotate(-17 150 300)" />
          <rect x="98" y="150" width="104" height="146" rx="10" fill="#ff5c8a" transform="rotate(17 150 300)" />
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
      <p className="sbr-cuantas">{CARTAS_POR_SOBRE} cartas</p>
      <div className="sbr-brillo" />
    </div>
  );
}
