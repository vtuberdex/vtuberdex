// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
"use client";
/** Sobres de duelo que quedan por ganar y la cuenta regresiva de los que vuelven: en el menú, sin sobres por abrir y al llegar al tope. */
import { useEffect, useState } from "react";

import { SOBRES_POR_DIA } from "@/lib/tcg/coleccion";
import { cupoTras, reloj, type CuposRecibidos } from "@/lib/tcg/cupo-sobres";

import "./cupo-sobres.css";

export function CupoSobres({ cupos, recibido }: Readonly<CuposRecibidos>) {
  const [ahora, setAhora] = useState(recibido);
  const { libres, proximo, todos } = cupoTras(cupos, Math.max(0, ahora - recibido));
  const contando = proximo !== null;
  useEffect(() => {
    setAhora(Date.now());
    if (!contando) {
      return;
    }
    const tic = setInterval(() => setAhora(Date.now()), 1000);
    return () => clearInterval(tic);
  }, [contando, recibido]);

  return (
    <div className="cupo" data-agotado={libres === 0}>
      <p className="cupo-libres">
        {libres ? (
          <>
            Puedes ganar <strong>{libres}</strong> de {SOBRES_POR_DIA} sobres en duelos
          </>
        ) : (
          `Ya ganaste los ${SOBRES_POR_DIA} sobres de duelos`
        )}
      </p>
      <span className="cupo-puntos" aria-hidden="true">
        {Array.from({ length: SOBRES_POR_DIA }, (_, i) => (
          <i key={i} data-libre={i < libres} />
        ))}
      </span>
      {proximo !== null && todos !== null ? (
        <p className="cupo-espera" title="Cada sobre vuelve 24 horas después de haberlo ganado">
          {libres ? "Uno más en " : "El próximo en "}
          <time role="timer">{reloj(proximo)}</time>
          {todos > proximo ? (
            <>
              {" · los "}
              {SOBRES_POR_DIA} en <time role="timer">{reloj(todos)}</time>
            </>
          ) : null}
        </p>
      ) : null}
    </div>
  );
}
