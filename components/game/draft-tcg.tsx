// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
"use client";
/** `/game/draft`: elegir una carta de cada tres hasta armar el mazo, y la serie contra la IA que se juega con él. */
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type CSSProperties } from "react";

import type { DraftDeHoy, DraftEnMenu } from "@/app/game/_servidor/draft";
import { DERROTAS_DEL_DRAFT, nivelDelDraft, SOBRES_DEL_DRAFT, VICTORIAS_DEL_DRAFT } from "@/lib/tcg/draft";
import type { DefCarta, Rareza } from "@/lib/tcg/tipos";

import { CLAVE_SALA, pedirCuenta, type ErrorDeCuenta } from "./cuenta-tcg";
import { Dorso, MiniCarta } from "./mini-carta";
import { SinCuenta } from "./sin-cuenta";
import { conectarSonido, sonar } from "./sonidos";
import "./draft-tcg.css";

const COLOR: Record<Rareza, string> = { normal: "#b9a5ff", rara: "#59b8ff", epica: "#ff5c8a", legendaria: "#ffd27a" };
const VUELO_MS = 620;

const espera = (ms: number) => new Promise((listo) => setTimeout(listo, ms));
const sobres = (n: number) => (n === 1 ? "1 sobre" : `${n} sobres`);

/** La carta vuela a su hueco de abajo; las otras dos se deshacen (eso lo hace el CSS con `data-sale`). */
async function volar(carta: Element | null, hueco: Element | null) {
  if (!carta || !hueco || matchMedia("(prefers-reduced-motion: reduce)").matches) {
    return;
  }
  const [a, b] = [carta.getBoundingClientRect(), hueco.getBoundingClientRect()];
  const x = b.left + b.width / 2 - (a.left + a.width / 2);
  const y = b.top + b.height / 2 - (a.top + a.height / 2);
  await carta
    .animate(
      [
        { transform: "none", offset: 0 },
        { transform: "translateY(-46px) scale(1.16) rotate(-3deg)", offset: 0.38, easing: "cubic-bezier(.6,0,.9,.5)" },
        { transform: `translate(${x}px, ${y}px) scale(${b.width / a.width}) rotate(360deg)`, offset: 1 },
      ],
      { duration: VUELO_MS, fill: "forwards" },
    )
    .finished.catch(() => undefined);
}

function Eleccion({ draft, elegir }: { draft: DraftDeHoy; elegir: (carta: DefCarta) => Promise<void> }) {
  const [vista, setVista] = useState<DefCarta | null>(null);
  const [sale, setSale] = useState(false);
  const cartas = useRef<HTMLDivElement>(null);
  const { opciones, paso } = draft;
  const rareza = opciones[0].rareza;
  // Cada paso monta esto de nuevo (`key`): el reparto suena una vez por mano.
  useEffect(() => {
    sonar("giro");
    if (rareza === "epica" || rareza === "legendaria") {
      const golpe = setTimeout(() => sonar(`revelar_${rareza}`), 520);
      return () => clearTimeout(golpe);
    }
  }, [rareza]);

  const confirmar = async (carta: DefCarta) => {
    setSale(true);
    sonar("aterriza");
    const nodo = cartas.current?.querySelector(`[data-codigo="${CSS.escape(carta.codigo)}"]`) ?? null;
    await Promise.all([volar(nodo, document.querySelector(".dra-tira [data-vacio]")), elegir(carta)]);
    // Si falló, la misma mano sigue aquí y se puede volver a elegir.
    nodo?.getAnimations().forEach((a) => a.cancel());
    setSale(false);
  };

  return (
    <section className="dra-mano" data-sale={sale || undefined} data-rareza={rareza} style={{ "--color": COLOR[rareza] } as CSSProperties} aria-label={`Carta ${paso + 1} de ${draft.total}`}>
      <div className="dra-cartas" ref={cartas}>
        {opciones.map((c, i) => (
          <button
            key={c.codigo}
            type="button"
            className="dra-carta"
            data-codigo={c.codigo}
            aria-pressed={vista === c}
            disabled={sale}
            style={{ "--i": i } as CSSProperties}
            onClick={() => setVista(c)}
          >
            <span className="dra-giro">
              <span className="dra-cara">
                <MiniCarta def={c} />
              </span>
              <span className="dra-dorso">
                <Dorso />
              </span>
            </span>
          </button>
        ))}
      </div>
      <div className="dra-detalle" aria-live="polite">
        {vista ? (
          <>
            <div key={vista.codigo}>
              <h2>{vista.nombre}</h2>
              <p>{vista.texto || "Sin habilidad: puro cuerpo."}</p>
            </div>
            <button type="button" className="dra-boton" disabled={sale} onClick={() => void confirmar(vista)}>
              Quedármela
            </button>
          </>
        ) : (
          <p>{rareza === "legendaria" ? "La última es Legendaria. Te llevas una copia, y su Arma." : "Toca una para leerla. De la que elijas te llevas dos copias."}</p>
        )}
      </div>
    </section>
  );
}

/** Las elegidas, en orden de llegada, con los huecos que faltan. */
function Tira({ draft: { elegidas, paso, total } }: { draft: DraftDeHoy }) {
  return (
    <ol className="dra-tira" aria-label={`Llevas ${paso} de ${total} cartas`}>
      {elegidas.map((c) => (
        <li key={c.codigo} title={c.nombre} style={{ "--color": COLOR[c.rareza] } as CSSProperties}>
          <MiniCarta def={c} />
        </li>
      ))}
      {Array.from({ length: total - paso }, (_, i) => (
        <li key={i} data-vacio aria-hidden="true" />
      ))}
    </ol>
  );
}

function Serie({ draft, jugar, ocupado }: { draft: DraftDeHoy; jugar: () => void; ocupado: boolean }) {
  const { elegidas, victorias, derrotas, terminado } = draft;
  const premio = SOBRES_DEL_DRAFT[victorias];
  const dificil = nivelDelDraft(victorias) === "dificil";
  return (
    <section className="dra-serie">
      <div className="dra-abanico" aria-hidden="true" style={{ "--n": elegidas.length } as CSSProperties}>
        {elegidas.map((c, i) => (
          <span key={c.codigo} style={{ "--i": i } as CSSProperties}>
            <MiniCarta def={c} />
          </span>
        ))}
      </div>
      <div className="dra-marcador" role="img" aria-label={`${victorias} de ${VICTORIAS_DEL_DRAFT} victorias, ${derrotas} de ${DERROTAS_DEL_DRAFT} derrotas`}>
        {Array.from({ length: VICTORIAS_DEL_DRAFT }, (_, i) => (
          <i key={`v${i}`} data-gano={i < victorias} style={{ "--i": i } as CSSProperties} />
        ))}
        {Array.from({ length: DERROTAS_DEL_DRAFT }, (_, i) => (
          <i key={`d${i}`} data-perdio={i < derrotas} style={{ "--i": i + VICTORIAS_DEL_DRAFT } as CSSProperties} />
        ))}
      </div>
      {terminado ? (
        <>
          <h2>{victorias >= VICTORIAS_DEL_DRAFT ? "Draft perfecto" : "Fin del draft"}</h2>
          <p>
            {victorias === 1 ? "1 victoria" : `${victorias} victorias`}
            {premio ? ` y ${sobres(premio)} de premio.` : ". El premio empieza en dos."} Mañana hay otro.
          </p>
          <div className="dra-acciones">
            {premio ? (
              <Link className="dra-boton" href="/game/sobres">
                Abrir sobres
              </Link>
            ) : null}
            <Link className="dra-boton" data-suave href="/game">
              Volver al menú
            </Link>
          </div>
        </>
      ) : (
        <>
          <h2>{victorias + derrotas ? `Duelo ${victorias + derrotas + 1}` : "Tu mazo está listo"}</h2>
          <p>
            {dificil ? "Último duelo, contra la IA difícil. " : ""}
            Con {VICTORIAS_DEL_DRAFT} victorias te llevas {sobres(SOBRES_DEL_DRAFT[VICTORIAS_DEL_DRAFT])}; con 2, {sobres(SOBRES_DEL_DRAFT[2])}. A la {DERROTAS_DEL_DRAFT}.ª derrota se acaba.
          </p>
          <button type="button" className="dra-boton" disabled={ocupado} onClick={jugar}>
            {ocupado ? "Preparando la mesa…" : "Jugar"}
          </button>
          <p className="dra-nota">Dejar un duelo a medias cuenta como derrota.</p>
        </>
      )}
    </section>
  );
}

export function DraftTcg() {
  const router = useRouter();
  /** `undefined` = cargando, `null` = invitado. */
  const [draft, setDraft] = useState<DraftDeHoy | null>();
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fallo = (e: ErrorDeCuenta) => (e.status === 401 ? setDraft(null) : setError(e.message));

  useEffect(() => conectarSonido(), []);
  useEffect(() => {
    let vivo = true;
    pedirCuenta<DraftDeHoy>("GET", "/api/game/draft")
      .then((d) => vivo && setDraft(d))
      .catch((e: ErrorDeCuenta) => vivo && fallo(e));
    return () => {
      vivo = false;
    };
  }, []);

  if (draft === null) {
    return <SinCuenta titulo="Draft" />;
  }
  const elegir = async (carta: DefCarta) => {
    setError(null);
    // La respuesta espera al vuelo: si llega antes, las cartas nuevas lo cortarían.
    const [r] = await Promise.all([
      pedirCuenta<DraftDeHoy>("POST", "/api/game/draft", { paso: draft?.paso, codigo: carta.codigo }).catch((e: ErrorDeCuenta) => fallo(e)),
      espera(VUELO_MS),
    ]);
    if (r) {
      setDraft(r);
    }
  };
  const jugar = async () => {
    setOcupado(true);
    setError(null);
    try {
      const sala = await pedirCuenta<{ codigo: string; token: string }>("POST", "/api/game/draft", { jugar: true });
      // El menú abre la partida guardada, como tras recargar la página.
      sessionStorage.setItem(CLAVE_SALA, JSON.stringify({ ...sala, azar: true, ia: { nivel: nivelDelDraft(draft?.victorias ?? 0), rapida: false, draft: true } }));
      router.push("/game");
    } catch (e) {
      fallo(e as ErrorDeCuenta);
      setOcupado(false);
    }
  };
  const eligiendo = draft && draft.opciones.length > 0;
  return (
    <main className="dra">
      <header className="dra-cabecera">
        <Link href="/game">Volver al juego</Link>
        <h1>Draft</h1>
        <span>{eligiendo ? `${draft.paso + 1} de ${draft.total}` : null}</span>
      </header>
      {error ? <p role="alert">{error}</p> : null}
      {!draft && !error ? <p role="status">Barajando…</p> : null}
      {eligiendo ? (
        <>
          <Eleccion key={draft.paso} draft={draft} elegir={elegir} />
          <Tira draft={draft} />
        </>
      ) : draft ? (
        <Serie draft={draft} jugar={() => void jugar()} ocupado={ocupado} />
      ) : null}
    </main>
  );
}

/** El acceso del menú: qué te espera hoy. */
export function AccesoDraft({ draft: { paso, total, victorias, derrotas, terminado } }: { draft: DraftEnMenu }) {
  return (
    <Link href="/game/draft" className="dra-acceso" data-terminado={terminado || undefined}>
      <span aria-hidden="true">
        <i />
        <i />
        <i />
      </span>
      <strong>Draft del día</strong>
      <small>
        {terminado
          ? `Hoy: ${victorias} de ${VICTORIAS_DEL_DRAFT} victorias`
          : paso === 0
            ? "Arma un mazo con cartas prestadas"
            : paso < total
              ? `Llevas ${paso} de ${total} cartas`
              : `Vas ${victorias} a ${derrotas}`}
      </small>
    </Link>
  );
}
