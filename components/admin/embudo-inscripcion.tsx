// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
"use client";
/**
 * El embudo de la inscripción en el mantenedor: hasta qué paso llega la gente, con qué dispositivos no termina, qué
 * campo la frena y qué falla en su navegador. Son contadores (`server/src/embudo-inscripcion.mjs`): no hay personas.
 */
import { useState } from "react";

import type { EmbudoDeInscripcion, ResumenRechazos } from "@/lib/api";

const NOMBRE_DEL_PASO = [
  "1. Correo",
  "2. Código",
  "3. Ficha",
  "4. Imágenes y personaje",
  "5. Gustos y envío",
];

type FilaDeFalta = EmbudoDeInscripcion["faltas"][number];
type FilaDeFallo = EmbudoDeInscripcion["fallos"][number];

const textoDeFalta = (f: FilaDeFalta) =>
  `paso ${f.paso} · ${f.campo} (${f.motivo}) · ${f.n}`;
const textoDeFallo = (f: FilaDeFallo) =>
  `paso ${f.paso} · ${f.codigo} · ${f.navegador}/${f.so} · ${f.n}`;

/** Todo el panel como texto plano, para pegarlo en un chat en vez de mandar una captura. */
export function resumenEnTexto(datos: ResumenRechazos): string {
  const { embudo } = datos;
  const bloque = (titulo: string, lineas: string[]) => [
    "",
    titulo,
    ...(lineas.length ? lineas.map((l) => `- ${l}`) : ["- nada"]),
  ];
  return [
    `Inscripción en VTuberDex. Últimos ${datos.dias} días`,
    ...bloque("Llegan a cada paso", [
      ...embudo.pasos.map((p) => `${NOMBRE_DEL_PASO[p.paso - 1]}: ${p.n}`),
      `Enviada: ${embudo.enviadas}`,
      `Ya tenía una en revisión: ${embudo.pendientes}`,
      `Abrieron el enlace del correo: ${embudo.porEnlace}`,
    ]),
    ...bloque(
      "Por dispositivo",
      embudo.porDispositivo.map(
        (d) =>
          `${d.navegador} · ${d.so}: ${d.empezaron} empezaron, ${d.enviaron} enviaron`,
      ),
    ),
    ...bloque("Lo que falta al pulsar «Siguiente»", embudo.faltas.map(textoDeFalta)),
    ...bloque("Fallos en el navegador", embudo.fallos.map(textoDeFallo)),
    ...bloque(
      "Rechazos del servidor",
      datos.porCodigo.map(
        (f) => `${f.formulario} · ${f.codigo} (${f.status}) · ${f.n}`,
      ),
    ),
    ...bloque(
      "Campos rechazados",
      datos.porCampo.map((c) => `${c.formulario} · ${c.campo} · ${c.n}`),
    ),
  ].join("\n");
}

export function BotonCopiarResumen({
  datos,
}: Readonly<{ datos: ResumenRechazos }>) {
  const [estado, setEstado] = useState<"" | "Copiado" | "No se pudo copiar">(
    "",
  );
  const copiar = () => {
    // `clipboard` no existe fuera de HTTPS/localhost: el `await` sobre `undefined` cae al aviso.
    void (async () => {
      try {
        await navigator.clipboard.writeText(resumenEnTexto(datos));
        setEstado("Copiado");
      } catch {
        setEstado("No se pudo copiar");
      }
    })();
  };
  return (
    <div className="flex items-center gap-3">
      <button
        type="button"
        onClick={copiar}
        className="rounded-lg border border-dex-line px-2.5 py-1 text-xs text-dex-ink hover:border-dex-accent/60"
      >
        Copiar resumen
      </button>
      <span className="text-xs text-dex-muted" role="status">
        {estado}
      </span>
    </div>
  );
}

function Etiquetas({
  titulo,
  textos,
}: Readonly<{ titulo: string; textos: string[] }>) {
  if (textos.length === 0) {
    return null;
  }
  return (
    <div>
      <p className="mb-1 text-xs text-dex-muted">{titulo}</p>
      <ul className="flex flex-wrap gap-1.5">
        {textos.slice(0, 15).map((texto) => (
          <li
            key={texto}
            className="rounded-full border border-dex-line px-2 py-0.5 font-mono text-[11px]"
          >
            {texto}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Una fila del embudo: la barra es proporcional al paso con más gente. */
function FilaDelEmbudo({
  nombre,
  n,
  maximo,
}: Readonly<{ nombre: string; n: number; maximo: number }>) {
  return (
    <li className="grid grid-cols-[minmax(0,11rem)_1fr_2.5rem] items-center gap-2 text-xs">
      <span>{nombre}</span>
      <span className="h-2 rounded-full bg-dex-line/50" aria-hidden>
        <span
          className="block h-2 rounded-full bg-dex-accent"
          style={{ width: `${Math.round((n / maximo) * 100)}%` }}
        />
      </span>
      <span className="text-right font-mono">{n}</span>
    </li>
  );
}

export function EmbudoInscripcion({
  embudo,
}: Readonly<{ embudo: EmbudoDeInscripcion }>) {
  const maximo = Math.max(embudo.enviadas, ...embudo.pasos.map((p) => p.n));
  const vacio =
    maximo === 0 && embudo.faltas.length === 0 && embudo.fallos.length === 0;
  if (vacio) {
    return (
      <p className="text-dex-muted">
        Todavía no hay visitas contadas en el formulario de inscripción.
      </p>
    );
  }
  return (
    <div className="space-y-3" data-testid="embudo-inscripcion">
      <div>
        <p className="mb-1 text-xs text-dex-muted">
          Hasta dónde llega la gente en la inscripción (una vez por pestaña, sin
          datos personales)
        </p>
        <ul className="space-y-1">
          {embudo.pasos.map((p) => (
            <FilaDelEmbudo
              key={p.paso}
              nombre={NOMBRE_DEL_PASO[p.paso - 1]}
              n={p.n}
              maximo={maximo || 1}
            />
          ))}
          <FilaDelEmbudo
            nombre="Enviada"
            n={embudo.enviadas}
            maximo={maximo || 1}
          />
        </ul>
      </div>
      {embudo.porDispositivo.length > 0 && (
        <table className="w-full text-left text-xs">
          <thead className="text-dex-muted">
            <tr>
              <th className="py-1 pr-3 font-normal">Dispositivo</th>
              <th className="pr-3 text-right font-normal">Empezaron</th>
              <th className="text-right font-normal">Enviaron</th>
            </tr>
          </thead>
          <tbody>
            {embudo.porDispositivo.map((d) => (
              <tr
                key={`${d.navegador}/${d.so}`}
                className="border-t border-dex-line/60 font-mono"
              >
                <td className="py-1 pr-3">
                  {d.navegador} · {d.so}
                </td>
                <td className="pr-3 text-right">{d.empezaron}</td>
                <td className="text-right">{d.enviaron}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <Etiquetas
        titulo="Lo que falta al pulsar «Siguiente»"
        textos={embudo.faltas.map(textoDeFalta)}
      />
      <Etiquetas
        titulo="Fallos en el navegador"
        textos={embudo.fallos.map(textoDeFallo)}
      />
    </div>
  );
}
