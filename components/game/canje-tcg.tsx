// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
"use client";
/**
 * Canjear el código que un VTuber da en directo (dentro de `/game/sobres`). El código se escribe en un boleto dorado; si
 * vale, el boleto se parte en dos, cae girando la carta de quien regala y los sobres salen disparados de detrás.
 *
 * Los sobres ya están en la cuenta cuando empieza la animación: cerrarla a medias no pierde nada.
 */
import { useEffect, useRef, useState, type CSSProperties, type FormEvent, type RefObject } from "react";

import type { Regalo } from "@/app/game/_servidor/codigos";
import type { SobreCerrado } from "@/app/game/_servidor/tienda";
import { codigoLegible, limpiarCodigo } from "@/shared/tcg-codigos.mjs";

import { animar, espera, sinMovimiento } from "./animar";
import { pedirCuenta } from "./cuenta-tcg";
import { centroDe, type Efectos } from "./efectos-sobres";
import { MiniCarta } from "./mini-carta";
import { Papel } from "./papel-sobre";
import { sonar } from "./sonidos";
import "./canje-tcg.css";

const ORO = ["#ffd27a", "#fff6cb", "#ffffff", "#ff9d4d"];
const CONFETI = ["#ffd27a", "#4ff0c8", "#ff5c8a", "#f3efff"];
const LARGO_MAXIMO = 24;

export function CanjeTcg({
  codigo,
  efectos,
  fogonazo,
  temblar,
  alCanjear,
  cerrar,
}: Readonly<{
  codigo: string;
  efectos: RefObject<Efectos | null>;
  fogonazo: (color: string, alfa: number, ms: number) => void;
  temblar: (px: number, ms: number) => void;
  alCanjear: (sobres: SobreCerrado[]) => void;
  cerrar: () => void;
}>) {
  const [texto, setTexto] = useState(codigo);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [regalo, setRegalo] = useState<Regalo | null>(null);
  const boleto = useRef<HTMLFormElement>(null);
  const vivo = useRef(true);
  useEffect(() => {
    vivo.current = true;
    return () => {
      vivo.current = false;
    };
  }, []);

  /** El boleto aspira luz hasta que revienta por la línea de puntos. */
  const cargar = async () => {
    if (sinMovimiento() || !boleto.current) {
      return;
    }
    const punto = centroDe(boleto.current);
    sonar("carga_epica");
    void animar(
      boleto.current,
      Array.from({ length: 17 }, (_, i) => ({ transform: `translate(${(i % 2 ? 1 : -1) * i * 0.6}px, 0) rotate(${(i % 2 ? 1 : -1) * i * 0.16}deg) scale(${1 + i * 0.008})` })),
      { duration: 640, fill: "forwards" },
    );
    for (let k = 0; k < 6; k++) {
      efectos.current?.absorber({ ...punto, colores: ORO, n: 16 + k * 5, radio: 380 });
      efectos.current?.descargar({ ...punto, color: "#ffd27a", n: 1 + (k >> 1), largo: 260 });
      await espera(105);
    }
  };

  const enviar = async (e: FormEvent) => {
    e.preventDefault();
    if (enviando || !limpiarCodigo(texto)) {
      return;
    }
    setError(null);
    setEnviando(true);
    try {
      const r = await pedirCuenta<{ regalo: Regalo; sobres: SobreCerrado[] }>("POST", "/api/game/codigo", { codigo: texto });
      alCanjear(r.sobres);
      await cargar();
      if (vivo.current) {
        setRegalo(r.regalo);
      }
    } catch (fallo) {
      if (vivo.current) {
        sonar("aterriza");
        void animar(boleto.current, [0, -14, 12, -9, 6, -3, 0].map((x) => ({ transform: `translateX(${x}px) rotate(${x * 0.12}deg)` })), { duration: 420 });
        setError((fallo as Error).message);
        setEnviando(false);
      }
    }
  };

  if (regalo) {
    return <Entrega regalo={regalo} codigo={codigoLegible(limpiarCodigo(texto))} efectos={efectos} fogonazo={fogonazo} temblar={temblar} cerrar={cerrar} />;
  }
  return (
    <div className="cje-pedir">
      <form ref={boleto} className="cje-boleto" onSubmit={(e) => void enviar(e)}>
        <label>
          <span>Escribe tu código</span>
          <input
            value={texto}
            onChange={(e) => {
              setTexto(e.target.value.slice(0, LARGO_MAXIMO));
              setError(null);
            }}
            autoFocus
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            placeholder="NOMBRE-XXXXX"
            aria-invalid={Boolean(error)}
            aria-describedby={error ? "cje-error" : undefined}
          />
        </label>
        <button type="submit" disabled={enviando || !limpiarCodigo(texto)}>
          {enviando ? "Canjeando" : "Canjear"}
        </button>
      </form>
      {error ? (
        <p id="cje-error" role="alert" className="sbr-error">
          {error}
        </p>
      ) : null}
      <button type="button" className="cje-cerrar" onClick={cerrar} disabled={enviando}>
        Volver a mis sobres
      </button>
    </div>
  );
}

function Entrega({
  regalo,
  codigo,
  efectos,
  fogonazo,
  temblar,
  cerrar,
}: Readonly<{ regalo: Regalo; codigo: string; efectos: RefObject<Efectos | null>; fogonazo: (color: string, alfa: number, ms: number) => void; temblar: (px: number, ms: number) => void; cerrar: () => void }>) {
  const { nombre, sobres, carta } = regalo;
  const escena = useRef<HTMLDivElement>(null);
  const principal = useRef<HTMLDivElement>(null);
  const abanico = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (sinMovimiento() || !escena.current) {
      sonar("revelar_legendaria");
      return;
    }
    let vivo = true;
    const medio = centroDe(escena.current);
    const ef = efectos.current;
    const coreografia = async () => {
      // El boleto revienta.
      sonar("sobreAbierto");
      fogonazo("#fff3c4", 0.9, 700);
      temblar(22, 700);
      ef?.estallar({ ...medio, colores: ORO, n: 150, fuerza: 1500 });
      ef?.estallar({ ...medio, colores: ORO, n: 70, fuerza: 1200, papel: true });
      ef?.onda({ ...medio, color: "#ffd27a", radio: 520, grosor: 20 });
      ef?.lineas({ ...medio, color: "#ffd27a", dura: 0.7 });
      void animar(
        principal.current,
        [
          { transform: "translateY(-120dvh) rotateY(0deg) rotate(-24deg) scale(1.5)", easing: "cubic-bezier(.4,0,.9,.6)" },
          { transform: "translateY(0) rotateY(1080deg) rotate(3deg) scale(1.06, .9)", offset: 0.66, easing: "ease-out" },
          { transform: "translateY(-7%) rotateY(1080deg) rotate(-2deg) scale(.97, 1.05)", offset: 0.8, easing: "ease-in" },
          { transform: "translateY(0) rotateY(1080deg) rotate(0deg) scale(1)" },
        ],
        { duration: 1150, delay: 260, fill: "backwards" },
      );
      [...(abanico.current?.children ?? [])].forEach((s, i) => {
        const lado = i % 2 ? 1 : -1;
        void animar(
          s,
          [
            { transform: "translate(0, 0) rotate(0deg) scale(.2)", opacity: 0, easing: "cubic-bezier(.1,.8,.3,1)" },
            { transform: `translate(${lado * 70}%, -58%) rotate(${lado * 400}deg) scale(1.25)`, opacity: 1, offset: 0.55, easing: "cubic-bezier(.6,0,.9,.5)" },
            { opacity: 1 },
          ],
          { duration: 900, delay: 1040 + i * 150, fill: "backwards" },
        ).then(() => {
          if (vivo) {
            sonar("aterriza");
            temblar(8, 220);
            ef?.onda({ ...centroDe(s), color: "#ff5c8a", radio: 220, grosor: 9 });
            ef?.estallar({ ...centroDe(s), colores: ORO, n: 26, fuerza: 640 });
          }
        });
      });
      await espera(260 + 1150 * 0.66);
      if (!vivo) {
        return;
      }
      sonar("revelar_legendaria");
      temblar(26, 820);
      ef?.onda({ ...medio, color: "#ffffff", radio: 620, grosor: 26 });
      ef?.onda({ ...medio, color: "#ff5c8a", radio: 420, grosor: 14, dura: 0.8 });
      ef?.descargar({ ...medio, color: "#ffd27a", n: 7, largo: 460 });
      ef?.estallar({ ...medio, colores: CONFETI, n: 130, fuerza: 1800, papel: true, hacia: "arriba" });
      ef?.llover(ORO, 120);
      for (let k = 0; k < 4; k++) {
        await espera(520);
        if (!vivo) {
          return;
        }
        const punto = { x: medio.x + (k % 2 ? 1 : -1) * window.innerWidth * (0.2 + Math.random() * 0.2), y: window.innerHeight * (0.16 + Math.random() * 0.4) };
        ef?.estallar({ ...punto, colores: k % 2 ? CONFETI : ORO, n: 44, fuerza: 740 });
        ef?.onda({ ...punto, color: "#ffd27a", radio: 170, grosor: 6 });
      }
    };
    void coreografia();
    return () => {
      vivo = false;
    };
  }, [efectos, fogonazo, temblar]);

  const texto = sobres === 1 ? "te regala un sobre" : `te regala ${sobres} sobres`;
  return (
    <div ref={escena} className="cje-entrega" data-carta={Boolean(carta)}>
      <div className="cje-rayos" aria-hidden="true" />
      <div className="cje-montaje" aria-hidden="true">
        <div ref={abanico} className="cje-abanico">
          {Array.from({ length: sobres }, (_, i) => (
            // Uno a cada lado de la carta; el tercero asoma por arriba.
            <div key={i} className="cje-sobre" style={{ "--lado": sobres === 1 ? (carta ? 1 : 0) : [-1, 1, 0][i], "--alto": i === 2 ? 1 : 0 } as CSSProperties}>
              <Papel />
            </div>
          ))}
        </div>
        {carta ? (
          <div ref={principal} className="cje-carta">
            <MiniCarta def={carta} />
          </div>
        ) : null}
        <div className="cje-mitad cje-izquierda">
          <p>{codigo}</p>
        </div>
        <div className="cje-mitad cje-derecha">
          <p>{codigo}</p>
        </div>
      </div>
      <h1 className="cje-nombre">
        {nombre} <small>{texto}</small>
      </h1>
      <button type="button" className="sbr-boton sbr-principal cje-abrir" onClick={cerrar}>
        {sobres === 1 ? "Abrir el sobre" : "Abrir los sobres"}
      </button>
    </div>
  );
}
