// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
"use client";
/**
 * El botón «Compartir» y la ventana con el cartel (`cartel.ts`). Primero se enseña y después se comparte: así se ve qué
 * se va a mandar, y el toque que abre el menú del teléfono llega con la imagen ya hecha (Safari no lo abre si hay que
 * esperar a dibujarla).
 */
import { useEffect, useRef, useState } from "react";

import { ALTO_CARTEL, ANCHO_CARTEL, dibujarCartel, type Cartel } from "./cartel";
import { aBlob, descargar } from "./exportar-carta";
import "./ver-cartel.css";

const ARCHIVO = "vtuberdex-tcg.png";

function VerCartel({ cartel, cerrar }: { cartel: Cartel; cerrar: () => void }) {
  const dialogo = useRef<HTMLDialogElement>(null);
  const [imagen, setImagen] = useState<{ archivo: File; url: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    dialogo.current?.showModal();
    let vivo = true;
    let url = "";
    dibujarCartel(cartel)
      .then(aBlob)
      .then((blob) => {
        if (vivo) {
          url = URL.createObjectURL(blob);
          setImagen({ archivo: new File([blob], ARCHIVO, { type: "image/png" }), url });
        }
      })
      .catch((e: Error) => vivo && setError(e.message));
    return () => {
      vivo = false;
      URL.revokeObjectURL(url);
    };
  }, [cartel]);
  const datos = imagen && { files: [imagen.archivo], title: cartel.titulo };
  const comparte = datos && navigator.canShare?.(datos) ? datos : null;
  return (
    <dialog
      ref={dialogo}
      className="cartel"
      aria-label="Imagen para compartir"
      onClose={cerrar}
      onCancel={(e) => e.stopPropagation()}
      onClick={(e) => e.target === e.currentTarget && cerrar()}
    >
      <div className="cartel-marco" data-lista={imagen !== null}>
        {imagen ? (
          <img src={imagen.url} width={ANCHO_CARTEL} height={ALTO_CARTEL} alt={[cartel.titulo, cartel.jugador, cartel.detalle, ...cartel.cartas.map((c) => c.nombre)].filter(Boolean).join(", ")} />
        ) : (
          <p role={error ? "alert" : "status"}>{error ?? "Preparando la imagen…"}</p>
        )}
      </div>
      <div className="cartel-acciones">
        {comparte ? (
          // Cerrar el menú sin elegir a nadie también lanza un error: no hay nada que decir.
          <button type="button" onClick={() => void navigator.share(comparte).catch(() => undefined)}>
            Compartir
          </button>
        ) : null}
        <button type="button" disabled={!imagen} onClick={() => imagen && descargar(imagen.archivo, ARCHIVO)}>
          Descargar
        </button>
        <button type="button" onClick={cerrar}>
          Cerrar
        </button>
      </div>
    </dialog>
  );
}

export function BotonCartel({ cartel, className }: { cartel: Cartel; className?: string }) {
  // Se guarda el de ese momento: si la página se repinta con la ventana abierta, no se dibuja otra vez.
  const [abierto, setAbierto] = useState<Cartel | null>(null);
  return (
    <>
      <button type="button" className={className} onClick={() => setAbierto(cartel)}>
        Compartir
      </button>
      {abierto ? <VerCartel cartel={abierto} cerrar={() => setAbierto(null)} /> : null}
    </>
  );
}
