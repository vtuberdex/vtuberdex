// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
"use client";
/** Los menús del constructor para encontrar una carta: facción, tipo de efecto y orden. Qué hace cada uno, en `lib/tcg/filtro-cartas.ts`. */
import { ORDENES, SIN_FILTRO, type FiltroDeCartas, type Opcion, type OrdenDeCartas } from "@/lib/tcg/filtro-cartas";

const MENU = "min-h-9 min-w-0 max-w-full flex-1 basis-40 rounded-full border bg-slate-900 px-3 text-sm sm:flex-none";
const borde = (puesto: boolean) => (puesto ? "border-teal-300" : "border-white/15");

export function FiltrosCartas({
  filtro,
  cambiar,
  facciones,
  efectos,
  total,
}: Readonly<{
  filtro: FiltroDeCartas;
  cambiar: (f: FiltroDeCartas) => void;
  /** Sin ninguna no se ofrece ese menú (las cartas de apoyo no tienen facción). */
  facciones: Opcion[];
  efectos: { grupo: string; opciones: Opcion[] }[];
  /** Cuántas cartas quedan con lo elegido. */
  total: number;
}>) {
  const puesto = Boolean(filtro.faccion || filtro.efecto || filtro.orden);
  return (
    <div className="mb-3 flex flex-wrap items-center gap-2" role="group" aria-label="Filtrar y ordenar cartas">
      {facciones.length ? (
        <select aria-label="Facción" value={filtro.faccion} onChange={(e) => cambiar({ ...filtro, faccion: e.target.value })} className={`${MENU} sm:max-w-52 ${borde(Boolean(filtro.faccion))}`}>
          <option value="">Todas las facciones</option>
          {facciones.map((f) => (
            <option key={f.id} value={f.id}>
              {f.nombre}
            </option>
          ))}
        </select>
      ) : null}
      <select aria-label="Tipo de efecto" value={filtro.efecto} onChange={(e) => cambiar({ ...filtro, efecto: e.target.value })} className={`${MENU} sm:max-w-60 ${borde(Boolean(filtro.efecto))}`}>
        <option value="">Todos los efectos</option>
        {efectos.map((g) => (
          <optgroup key={g.grupo} label={g.grupo}>
            {g.opciones.map((o) => (
              <option key={o.id} value={o.id}>
                {o.nombre}
              </option>
            ))}
          </optgroup>
        ))}
      </select>
      <select
        aria-label="Ordenar por"
        value={filtro.orden}
        onChange={(e) => {
          const orden = e.target.value as OrdenDeCartas | "";
          // Lo que se suele buscar: las más baratas, pero las de más Ataque, Defensa o Salud.
          cambiar({ ...filtro, orden, mayorPrimero: orden !== "" && orden !== "coste" });
        }}
        className={`${MENU} sm:max-w-52 ${borde(Boolean(filtro.orden))}`}
      >
        <option value="">Sin ordenar</option>
        {ORDENES.map((o) => (
          <option key={o.id} value={o.id}>
            Por {o.nombre}
          </option>
        ))}
      </select>
      {filtro.orden ? (
        <button type="button" onClick={() => cambiar({ ...filtro, mayorPrimero: !filtro.mayorPrimero })} className="min-h-9 rounded-full border border-white/15 px-3 text-sm hover:bg-slate-800">
          {filtro.mayorPrimero ? "↓ Mayor primero" : "↑ Menor primero"}
        </button>
      ) : null}
      {puesto ? (
        <button type="button" onClick={() => cambiar(SIN_FILTRO)} className="min-h-9 px-2 text-sm font-semibold text-teal-300 underline underline-offset-4">
          Quitar filtros
        </button>
      ) : null}
      <span role="status" className="ml-auto text-sm text-slate-400">
        {total === 1 ? "1 carta" : `${total} cartas`}
      </span>
    </div>
  );
}
