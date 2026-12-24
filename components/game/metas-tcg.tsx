// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/** Panel del menú con lo que da sobres hoy: racha, primera victoria, misiones y evento de la semana. */
import type { CSSProperties } from "react";

import { DIAS_DE_RACHA, SOBRES_POR_EVENTO, type Avance, type Progreso } from "@/lib/tcg/misiones";

import "./metas-tcg.css";

/** Medidor de luces, como el ecualizador del plató: se encienden segmentos hasta la meta. */
function Medidor({ avance, segmentos = 12 }: { avance: Avance; segmentos?: number }) {
  const n = Math.min(segmentos, avance.meta);
  // El primer paso ya enciende una luz, y la última solo se enciende al llegar.
  const encendidos = avance.hecho >= avance.meta ? n : Math.min(n - 1, Math.ceil((avance.hecho / avance.meta) * n));
  return (
    <div className="vtd-medidor" role="progressbar" aria-label={avance.texto} aria-valuemin={0} aria-valuemax={avance.meta} aria-valuenow={avance.hecho}>
      {Array.from({ length: n }, (_, i) => (
        <i key={i} data-on={i < encendidos || undefined} style={{ "--i": i } as CSSProperties} />
      ))}
    </div>
  );
}

function Meta({ avance }: { avance: Avance }) {
  const lista = avance.hecho >= avance.meta;
  return (
    <li className="vtd-meta" data-lista={lista || undefined}>
      <span>{avance.texto}</span>
      <span className="vtd-meta-cuenta">{lista ? "Hecha" : `${avance.hecho} de ${avance.meta}`}</span>
      <Medidor avance={avance} />
    </li>
  );
}

const sobres = (n: number) => (n === 1 ? "1 sobre" : `${n} sobres`);

export function MetasTcg({ progreso }: { progreso: Progreso }) {
  const { racha, misiones, evento, primeraVictoria } = progreso;
  // En la semana en curso: al llegar a 7 se ve llena hasta que se juega el octavo día.
  const enEstaVuelta = racha.dias === 0 ? 0 : ((racha.dias - 1) % DIAS_DE_RACHA) + 1;
  const hechas = misiones.filter((m) => m.hecho >= m.meta).length;
  const premio = (dado: boolean, n: number) => (
    <span className="vtd-metas-premio" data-dado={dado || undefined}>
      {dado ? "Ganado" : sobres(n)}
    </span>
  );
  return (
    <section className="vtd-metas" aria-label="Misiones del Duelo Aleatorio">
      <div className="vtd-racha" data-hoy={racha.hoy || undefined}>
        <p>
          <strong>{racha.dias}</strong> {racha.dias === 1 ? "día seguido" : "días seguidos"}
          <small>{racha.hoy ? "Vuelve mañana para seguir" : racha.dias ? "Juega hoy para no perderla" : "Juega un duelo para empezar"}</small>
        </p>
        <ol aria-label={`Racha: ${enEstaVuelta} de ${DIAS_DE_RACHA} días para un sobre`}>
          {Array.from({ length: DIAS_DE_RACHA }, (_, i) => (
            <li key={i} data-on={i < enEstaVuelta || undefined} data-premio={i === DIAS_DE_RACHA - 1 || undefined} style={{ "--i": i } as CSSProperties} />
          ))}
        </ol>
      </div>

      <div className="vtd-metas-fila">
        <h2>Primera victoria de hoy</h2>
        {premio(primeraVictoria, 1)}
      </div>

      <div className="vtd-metas-grupo">
        <div className="vtd-metas-fila">
          <h2>Misiones de hoy</h2>
          {premio(hechas === misiones.length, 1)}
        </div>
        <ul>
          {misiones.map((m) => (
            <Meta key={m.id} avance={m} />
          ))}
        </ul>
      </div>

      <div className="vtd-metas-grupo vtd-metas-evento">
        <div className="vtd-metas-fila">
          <h2>
            {evento.nombre}
            <small>{evento.diasRestantes === 1 ? "Termina hoy" : `Quedan ${evento.diasRestantes} días`}</small>
          </h2>
          {premio(evento.hecho >= evento.meta, SOBRES_POR_EVENTO)}
        </div>
        <ul>
          <Meta avance={evento} />
        </ul>
      </div>
      <p className="vtd-metas-nota">Cuentan los Duelos Aleatorios y las partidas contra la IA, ganes o pierdas.</p>
    </section>
  );
}
