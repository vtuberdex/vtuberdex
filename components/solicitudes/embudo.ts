// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
"use client";
/**
 * Avisos ANÓNIMOS de por dónde va una inscripción y qué la frena, hacia `/api/inscripciones/evento`. El servidor solo
 * suma contadores (`server/src/embudo-inscripcion.mjs`).
 *
 * LO QUE VIAJA: el paso, qué campo falta (su nombre, no su valor) o el código de un fallo. Nunca lo escrito, ni el
 * mensaje de un error, ni un identificador. Respeta «No rastrear» y Global Privacy Control, como `/api/stats`.
 *
 * CADA AVISO SE MANDA UNA VEZ POR PESTAÑA (`sessionStorage`): así una cifra son personas y no pulsaciones, y recargar
 * no infla nada. Se olvida al enviar, por si otra persona se inscribe desde la misma pestaña.
 */
import { useEffect } from "react";

import type {
  Falta,
  PasoInscripcion,
} from "@/components/solicitudes/validar-inscripcion";
import { ApiError } from "@/lib/api";
import { ErrorDeImagen } from "@/lib/imagen-cliente";
import { seDebeMedir } from "@/lib/telemetria-cliente";

const RUTA = "/api/inscripciones/evento";
const CLAVE = "vtuberdex.inscripcion.avisos";

/**
 * Espera antes de contar la llegada a un paso. Al montar, el formulario pasa un instante por el paso 1 antes de saltar
 * al del enlace del correo o al de la recarga: sin ella, esas pestañas contarían como gente que empieza.
 */
const ESPERA_LLEGADA_MS = 300;

type FaltaAvisada = Pick<Falta, "campo" | "motivo">;

type Aviso =
  | { evento: "llega"; paso: PasoInscripcion; detalle?: "enlace" }
  | { evento: "enviada" | "pendiente"; paso: PasoInscripcion }
  | { evento: "fallo"; paso: PasoInscripcion; detalle: string }
  | { evento: "falta"; paso: PasoInscripcion; faltas: FaltaAvisada[] };

function yaAvisados(): Set<string> {
  try {
    return new Set(
      JSON.parse(window.sessionStorage.getItem(CLAVE) ?? "[]") as string[],
    );
  } catch {
    return new Set();
  }
}

/** Anota la clave como avisada; `false` si ya lo estaba. */
function primeraVez(clave: string): boolean {
  const avisados = yaAvisados();
  if (avisados.has(clave)) {
    return false;
  }
  avisados.add(clave);
  try {
    window.sessionStorage.setItem(CLAVE, JSON.stringify([...avisados]));
  } catch {
    /* sin almacenamiento: puede contar de más, nada más */
  }
  return true;
}

function mandar(aviso: Aviso): void {
  const texto = JSON.stringify(aviso);
  try {
    if (
      navigator.sendBeacon(RUTA, new Blob([texto], { type: "text/plain" }))
    ) {
      return;
    }
  } catch {
    /* sin `sendBeacon`: se manda con `fetch` */
  }
  void fetch(RUTA, {
    method: "POST",
    body: texto,
    keepalive: true,
    headers: { "content-type": "text/plain" },
  }).catch(() => undefined);
}

/** Manda un aviso si no se mandó ya en esta pestaña. Nunca lanza: medir no puede estorbar a quien se inscribe. */
export function avisar(aviso: Aviso): void {
  if (!seDebeMedir()) {
    return;
  }
  const { evento, paso } = aviso;
  if (evento === "falta") {
    const nuevas = aviso.faltas
      .filter((f) => primeraVez(`${evento}/${paso}/${f.campo}:${f.motivo}`))
      .map(({ campo, motivo }) => ({ campo, motivo }));
    if (nuevas.length) {
      mandar({ evento, paso, faltas: nuevas });
    }
    return;
  }
  const detalle = evento === "fallo" ? aviso.detalle : "";
  if (primeraVez(`${evento}/${paso}/${detalle}`)) {
    mandar(aviso);
  }
}

/** La inscripción terminó: lo siguiente que pase en esta pestaña es otra. */
export function olvidarAvisos(): void {
  try {
    window.sessionStorage.removeItem(CLAVE);
  } catch {
    /* sin almacenamiento */
  }
}

/** Los tipos de error que admite el servidor; otro nombre podría traer cualquier texto. */
const TIPOS_DE_ERROR = new Set([
  "TypeError",
  "ReferenceError",
  "RangeError",
  "SyntaxError",
  "SecurityError",
  "QuotaExceededError",
  "NotAllowedError",
  "ChunkLoadError",
]);

/** El código con que se cuenta un fallo. `deImagen`: ocurrió al preparar o subir una imagen. */
export function codigoDeFallo(causa: unknown, deImagen = false): string {
  const prefijo = deImagen ? "imagen_" : "";
  if (causa instanceof ErrorDeImagen) {
    return `imagen_${causa.codigo}`;
  }
  if (causa instanceof ApiError) {
    return `${prefijo}${causa.status ? `http_${causa.status}` : "red"}`;
  }
  if (deImagen) {
    return "imagen_otro";
  }
  const tipo = (causa as { name?: unknown } | null)?.name;
  return typeof tipo === "string" && TIPOS_DE_ERROR.has(tipo)
    ? `js_${tipo}`
    : "js_otro";
}

/** Cuenta la llegada a cada paso y los errores de JavaScript mientras el formulario está abierto. */
export function useEmbudo(paso: PasoInscripcion, porEnlace: boolean): void {
  useEffect(() => {
    const espera = setTimeout(
      () =>
        avisar({
          evento: "llega",
          paso,
          ...(paso === 2 && porEnlace ? { detalle: "enlace" as const } : {}),
        }),
      ESPERA_LLEGADA_MS,
    );
    return () => clearTimeout(espera);
  }, [paso, porEnlace]);

  useEffect(() => {
    const alFallar = (causa: unknown) =>
      avisar({ evento: "fallo", paso, detalle: codigoDeFallo(causa) });
    // Sin `error` es un guion de otro origen o un aviso del navegador (ResizeObserver): no dice nada de la página.
    const enError = (e: ErrorEvent) => {
      if (e.error) {
        alFallar(e.error);
      }
    };
    const enPromesa = (e: PromiseRejectionEvent) => alFallar(e.reason);
    window.addEventListener("error", enError);
    window.addEventListener("unhandledrejection", enPromesa);
    return () => {
      window.removeEventListener("error", enError);
      window.removeEventListener("unhandledrejection", enPromesa);
    };
  }, [paso]);
}
