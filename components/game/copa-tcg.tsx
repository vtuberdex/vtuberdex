// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
"use client";
/** `/game/copa`: la cuenta atrás y los apuntados, el cuadro en vivo, la entrada a tu duelo y el campeón. */
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState, type CSSProperties } from "react";

import type { CopaDeLaSemana, CopaEnMenu, CruceVisible } from "@/app/game/_servidor/copa";
import { nombreDeRonda, SOBRES_DE_LA_COPA } from "@/lib/tcg/copa";

import { CLAVE_SALA, pedirCuenta, useCuentaTcg, type ErrorDeCuenta } from "./cuenta-tcg";
import { MiniCarta } from "./mini-carta";
import { conectarSonido, sonar } from "./sonidos";
import "./copa-tcg.css";

const DIRECTO_MS = 3000;
const TRANQUILO_MS = 30_000;
/** Lo que se ve el cartel de tu duelo antes de abrir la mesa. */
const ENTRADA_S = 5;

const dos = (n: number) => String(n).padStart(2, "0");
const cuando = (ms: number) => new Intl.DateTimeFormat("es", { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(ms);

/** La hora, cada segundo. */
function useAhora() {
  const [ahora, setAhora] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setAhora(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  return ahora;
}

export function Trofeo() {
  return (
    <svg viewBox="0 0 120 130" className="cop-trofeo" aria-hidden="true">
      <defs>
        <linearGradient id="cop-oro" x2=".4" y2="1">
          <stop stopColor="#fffbe2" />
          <stop offset=".3" stopColor="#ffcc65" />
          <stop offset=".52" stopColor="#ffeaa7" />
          <stop offset=".82" stopColor="#b35b29" />
          <stop offset="1" stopColor="#ffdc8b" />
        </linearGradient>
      </defs>
      <path d="M30 22H10q-2 32 26 38M90 22h20q2 32-26 38" fill="none" stroke="url(#cop-oro)" strokeWidth="8" />
      <path d="M26 10h68v26q0 36-34 42Q26 72 26 36Z" fill="url(#cop-oro)" stroke="#fff3ac" strokeWidth="2" />
      <path d="M36 16h12v24q0 18 8 28-20-8-20-32Z" fill="#fff" opacity=".45" />
      <path d="M60 24l5 11 12 1-9 8 3 12-11-6-11 6 3-12-9-8 12-1Z" fill="#7a2f4d" />
      <path d="M54 78h12v18H54Z" fill="#b35b29" />
      <path d="M38 96h44l6 22H32Z" fill="#271944" stroke="url(#cop-oro)" strokeWidth="4" />
    </svg>
  );
}

function CuentaAtras({ hasta, ahora }: { hasta: number; ahora: number }) {
  const s = Math.max(0, Math.ceil((hasta - ahora) / 1000));
  const partes = [
    [Math.floor(s / 86_400), "días"],
    [Math.floor(s / 3600) % 24, "horas"],
    [Math.floor(s / 60) % 60, "min"],
    [s % 60, "seg"],
  ] as const;
  return (
    <p className="cop-atras" role="timer" aria-label={`Faltan ${partes[0][0]} días, ${partes[1][0]} horas y ${partes[2][0]} minutos`}>
      {partes.map(([n, que]) => (
        <span key={que} aria-hidden="true">
          {/* La clave cambia con el número: así cada cambio vuelve a caer. */}
          <b key={n}>{dos(n)}</b>
          {que}
        </span>
      ))}
    </p>
  );
}

function Inscripcion({ copa, alCambiar }: { copa: CopaDeLaSemana; alCambiar: (c: CopaDeLaSemana) => void }) {
  const { cuenta, mazos, abierto, activo } = useCuentaTcg();
  const [elegido, setElegido] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const id = elegido ?? activo ?? mazos[0]?.id;
  const pedir = async (cuerpo: unknown) => {
    setOcupado(true);
    setError(null);
    try {
      alCambiar(await pedirCuenta<CopaDeLaSemana>("POST", "/api/game/copa", cuerpo));
      sonar("revelar_rara");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setOcupado(false);
    }
  };
  if (!abierto) {
    return <p role="status">Buscando tu cuenta…</p>;
  }
  if (!cuenta) {
    return (
      <p>
        Para jugarla hace falta una ficha. <Link href="/game/entrar">Entrar con la mía</Link>
      </p>
    );
  }
  return (
    <div className="cop-apuntarse">
      {mazos.length > 1 ? (
        <label>
          Mazo
          <select value={id ?? ""} onChange={(e) => setElegido(e.target.value)}>
            {mazos.map((m) => (
              <option key={m.id} value={m.id ?? ""}>
                {m.mazo.nombre}
              </option>
            ))}
          </select>
        </label>
      ) : null}
      {copa.apuntado ? <p className="cop-dentro">Estás dentro. Vuelve a esa hora: quien no aparece queda fuera.</p> : null}
      <div>
        <button type="button" className="cop-boton" data-suave={copa.apuntado || undefined} disabled={ocupado || (copa.lleno && !copa.apuntado)} onClick={() => void pedir({ mazo: mazos.find((m) => m.id === id)?.mazo })}>
          {copa.apuntado ? "Usar este mazo" : copa.lleno ? "Sin puestos libres" : "Apuntarme"}
        </button>
        {copa.apuntado ? (
          <button type="button" className="cop-boton" data-suave disabled={ocupado} onClick={() => void pedir({ borrarme: true })}>
            Borrarme
          </button>
        ) : null}
      </div>
      {error ? <p role="alert">{error}</p> : null}
    </div>
  );
}

/** El cuadro entero: una columna por ronda, también las que faltan por jugar. */
function Cuadro({ cuadro: { jugadores, rondas, yo } }: { cuadro: NonNullable<CopaDeLaSemana["cuadro"]> }) {
  const total = Math.log2(jugadores.length);
  const lado = (c: CruceVisible | undefined, i: 0 | 1) => {
    const n = c?.j[i];
    const pv = c?.pv?.[i];
    return (
      <span className="cop-lado" data-gano={c && c.ganador !== null ? c.ganador === n : undefined} data-yo={(n !== undefined && n === yo) || undefined} data-ia={(n !== undefined && !jugadores[n].slug) || undefined}>
        <span>{n === undefined ? "" : jugadores[n].nombre}</span>
        {pv === undefined ? null : <b aria-label={`${pv} PV`}>{pv}</b>}
      </span>
    );
  };
  return (
    <div className="cop-marco" tabIndex={0} role="group" aria-label="Cuadro de la Copa">
      <ol className="cop-cuadro" style={{ "--rondas": total } as CSSProperties}>
        {Array.from({ length: total }, (_, r) => {
          const cruces = jugadores.length / 2 ** (r + 1);
          return (
            <li key={r} data-actual={r === rondas.length - 1 || undefined}>
              <h2>{nombreDeRonda(cruces)}</h2>
              <ol>
                {Array.from({ length: cruces }, (_, i) => {
                  const c = rondas[r]?.cruces[i];
                  return (
                    <li key={i} className="cop-cruce" data-vivo={(c?.pv && c.ganador === null) || undefined} data-listo={(c && c.ganador !== null) || undefined} style={{ "--i": i, "--r": r } as CSSProperties}>
                      {lado(c, 0)}
                      {lado(c, 1)}
                    </li>
                  );
                })}
              </ol>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

/** Tu nombre contra el suyo, y a la mesa. */
function Versus({ yo, rival, entrar, error }: { yo: string; rival: string; entrar: () => void; error: string | null }) {
  const [quedan, setQuedan] = useState(ENTRADA_S);
  useEffect(() => {
    sonar("carga_legendaria");
    const golpe = setTimeout(() => sonar("revelar_epica"), 700);
    return () => clearTimeout(golpe);
  }, []);
  useEffect(() => {
    if (quedan === 0) {
      entrar();
      return;
    }
    const t = setTimeout(() => setQuedan((q) => q - 1), 1000);
    return () => clearTimeout(t);
    // `entrar` cambia en cada pintado: la cuenta es solo del número.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [quedan]);
  return (
    <div className="cop-versus" role="alertdialog" aria-label={`Tu duelo contra ${rival}`}>
      <span className="cop-uno">
        <strong>{yo}</strong>
      </span>
      <span className="cop-otro">
        <strong>{rival}</strong>
      </span>
      <i aria-hidden="true">VS</i>
      <div>
        {error ? <p role="alert">{error}</p> : null}
        <button type="button" className="cop-boton" autoFocus onClick={entrar}>
          {quedan ? `Entrar (${quedan})` : error ? "Reintentar" : "Abriendo la mesa…"}
        </button>
      </div>
    </div>
  );
}

function Campeon({ copa: { campeon, premio } }: { copa: CopaDeLaSemana }) {
  return campeon ? (
    <section className="cop-campeon">
      <div aria-hidden="true" className="cop-confeti">
        {Array.from({ length: 46 }, (_, i) => (
          <i key={i} style={{ "--x": `${(i * 37) % 100}%`, "--t": `${2.6 + ((i * 13) % 20) / 10}s`, "--d": `${-((i * 29) % 40) / 10}s`, "--c": ["#ffd27a", "#4ff0c8", "#ff5c8a", "#fff6cb"][i % 4] } as CSSProperties} />
        ))}
      </div>
      <div className="cop-pedestal">{campeon.carta ? <MiniCarta def={campeon.carta} /> : <Trofeo />}</div>
      <h2>{campeon.nombre}</h2>
      <p>{campeon.slug ? "Gana la Copa de esta semana." : "La IA se lleva la Copa de esta semana. Habrá que quitársela."}</p>
      {premio ? (
        <Link className="cop-boton" href="/game/sobres">
          {premio === 1 ? "Abrir tu sobre" : `Abrir tus ${premio} sobres`}
        </Link>
      ) : null}
    </section>
  ) : null;
}

export function CopaTcg() {
  const router = useRouter();
  const ahora = useAhora();
  const [copa, setCopa] = useState<CopaDeLaSemana | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [errorDeEntrada, setErrorDeEntrada] = useState<string | null>(null);

  useEffect(() => conectarSonido(), []);
  const inicio = copa?.inicio ?? 0;
  const fase = copa?.fase;
  useEffect(() => {
    let vivo = true;
    let t: ReturnType<typeof setTimeout>;
    const mirar = async () => {
      try {
        const c = await pedirCuenta<CopaDeLaSemana>("GET", "/api/game/copa");
        if (vivo) {
          setCopa(c);
          setError(null);
        }
      } catch (e) {
        if (vivo) {
          setError((e as Error).message);
        }
      }
      const cerca = fase === "jugando" || (fase === "inscripcion" && inicio - Date.now() < 60_000);
      if (vivo) {
        t = setTimeout(mirar, cerca || !fase ? DIRECTO_MS : TRANQUILO_MS);
      }
    };
    // Al cambiar de fase ya se acaba de mirar.
    t = setTimeout(mirar, fase ? DIRECTO_MS : 0);
    return () => {
      vivo = false;
      clearTimeout(t);
    };
  }, [fase, inicio]);

  const entrar = useCallback(() => {
    setErrorDeEntrada(null);
    pedirCuenta<{ codigo: string; token: string }>("POST", "/api/game/copa", { entrar: true })
      .then((sala) => {
        // El menú abre la partida guardada, como tras recargar la página.
        sessionStorage.setItem(CLAVE_SALA, JSON.stringify({ ...sala, azar: true, copa: true }));
        router.push("/game");
      })
      .catch((e: ErrorDeCuenta) => setErrorDeEntrada(e.message));
  }, [router]);

  const cuadro = copa?.cuadro;
  const ronda = cuadro?.rondas.at(-1);
  const [campeon, finalista, semifinal] = SOBRES_DE_LA_COPA;
  return (
    <main className="cop" data-fase={fase}>
      <header className="cop-cabecera">
        <Link href="/game">Volver al juego</Link>
      </header>
      {error ? <p role="alert">{error}</p> : !copa ? <p role="status">Buscando la Copa…</p> : null}
      {copa ? (
        <>
          <div className="cop-titulo">
            {copa.campeon ? null : <Trofeo />}
            <div>
              <h1>La Copa</h1>
              <p>{fase === "jugando" ? "En directo" : fase === "terminada" ? "Así terminó" : <time dateTime={new Date(copa.inicio).toISOString()}>{`${cuando(copa.inicio)}, tu hora`}</time>}</p>
            </div>
          </div>

          {fase === "inscripcion" ? (
            <section className="cop-inscripcion">
              <CuentaAtras hasta={copa.inicio} ahora={ahora} />
              <Inscripcion copa={copa} alCambiar={setCopa} />
              {copa.apuntados.length ? (
                <>
                  <h2>{copa.apuntados.length === 1 ? "1 apuntado" : `${copa.apuntados.length} apuntados`}</h2>
                  <ul className="cop-lista">
                    {copa.apuntados.map((a, i) => (
                      <li key={a.slug} style={{ "--i": i } as CSSProperties}>
                        <Link href={`/game/perfil/${encodeURIComponent(a.slug)}`}>{a.nombre}</Link>
                      </li>
                    ))}
                  </ul>
                </>
              ) : (
                <p>Todavía no se apunta nadie.</p>
              )}
            </section>
          ) : null}
          {fase === "desierta" ? <p className="cop-aviso">Esta semana no se apuntó nadie. El lunes se abre la siguiente.</p> : null}
          {fase === "terminada" ? <Campeon copa={copa} /> : null}

          {cuadro ? (
            <>
              {fase === "jugando" && ronda && ahora < ronda.abre ? (
                <p className="cop-aviso" role="timer">
                  {nombreDeRonda(ronda.cruces.length)} en <b>{Math.ceil((ronda.abre - ahora) / 1000)}</b>
                </p>
              ) : fase === "jugando" && cuadro.yo !== null && !copa.duelo ? (
                <p className="cop-aviso">{ronda?.cruces.some((c) => c.ganador === cuadro.yo) ? "Pasaste. Falta que terminen los demás." : "Quedaste fuera. Mira quién se la lleva."}</p>
              ) : null}
              <Cuadro cuadro={cuadro} />
            </>
          ) : null}

          {fase === "terminada" || fase === "jugando" ? null : (
            <section className="cop-reglas">
              <h2>Cómo va</h2>
              <ul>
                <li>Eliminación directa con partidas rápidas. Si pierdes una, quedas fuera.</li>
                <li>La IA ocupa los puestos que falten para completar el cuadro.</li>
                <li>
                  Quien gana se lleva {campeon} sobres y un título; el finalista, {finalista}; los semifinalistas, {semifinal}.
                </li>
                <li>Un duelo que se alarga más de 25 minutos lo gana quien tenga más PV.</li>
              </ul>
            </section>
          )}
          {copa.duelo && cuadro && cuadro.yo !== null ? <Versus key={cuadro.rondas.length} yo={cuadro.jugadores[cuadro.yo].nombre} rival={copa.duelo.rival} entrar={entrar} error={errorDeEntrada} /> : null}
        </>
      ) : null}
    </main>
  );
}

/** El acceso del menú. */
export function AccesoCopa({ copa: { inicio, fase, apuntado, cuantos, tuTurno, campeon } }: { copa: CopaEnMenu }) {
  const dia = new Intl.DateTimeFormat("es", { weekday: "long", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(inicio);
  const texto = {
    inscripcion: `${dia[0].toUpperCase()}${dia.slice(1)}. ${apuntado ? "Estás dentro" : cuantos ? `${cuantos} ${cuantos === 1 ? "apuntado" : "apuntados"}` : "Apúntate"}`,
    jugando: tuTurno ? "Te toca jugar" : "En directo ahora",
    terminada: `Ganó ${campeon}`,
    desierta: "El lunes se abre la siguiente",
  }[fase];
  return (
    <Link href="/game/copa" className="cop-acceso" data-fase={fase} data-turno={tuTurno || undefined}>
      <Trofeo />
      <strong>La Copa</strong>
      <small>{texto}</small>
    </Link>
  );
}
