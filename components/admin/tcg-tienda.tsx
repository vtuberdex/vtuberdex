// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
"use client";
/**
 * La tienda de fragmentos solares: quién compró, cuánto entró y qué quedó sin resolver. Aquí se entrega a mano un pago que
 * llegó por otro lado y se deshace una compra devuelta; las reglas están en `server/src/tcg-fragmentos.mjs`.
 */
import { useCallback, useEffect, useState } from "react";

import { api, ApiError, type CompraTcgAdmin, type TiendaTcgAdmin } from "@/lib/api";
import { CENTAVOS_MAXIMOS_A_MANO, enDolares, solaresPor } from "@/shared/tcg-fragmentos.mjs";

import { BuscadorDeFicha } from "./tcg-asignaciones";
import { Dialog, Field, ghostButton, inputClass, primaryButton } from "./ui";

type Notify = (tipo: "ok" | "error", texto: string) => void;

const cuando = new Intl.DateTimeFormat("es-CL", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
const VENTA: Record<TiendaTcgAdmin["venta"], string> = {
  apagada: "PayPal sin configurar: la tienda no vende. Los fragmentos lunares y los pagos a mano sí funcionan.",
  pruebas: "PayPal en modo de pruebas: los pagos no son de verdad, pero los fragmentos sí se entregan.",
  real: "PayPal cobra de verdad.",
};
const nombreDe = (c: CompraTcgAdmin) => c.nombre ?? "Una ficha que ya no está";
const solares = (centavos: number) => `${solaresPor(centavos).toLocaleString("es-CL")} fragmentos solares`;
/** Las compras de antes del 2026-12-27 podían traer una carta y sobres de regalo. */
const entregado = ({ centavos, carta, sobres }: CompraTcgAdmin) => solares(centavos) + (carta ? `, una carta ${carta === "epica" ? "Épica" : "Legendaria"} y ${sobres} sobres` : "");

function estadoDe(c: CompraTcgAdmin): string {
  switch (c.estado) {
    case "pagada":
      return `${c.autor ? `A mano, por ${c.autor}` : "Pagada"}, ${cuando.format(c.pagada ?? c.creada)}`;
    case "pendiente":
      return "PayPal la tiene en revisión";
    case "sin_cobrar":
      return "La aprobó, pero no se cobró";
    case "revertida":
      return c.pagada ? "Deshecha" : "No llegó a cobrarse";
    default:
      return c.autor ? "Quedó a medias" : "Sin confirmar";
  }
}

export function TiendaTcgAdministrada({ token, notify }: Readonly<{ token: string; notify: Notify }>) {
  const [datos, setDatos] = useState<TiendaTcgAdmin | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [de, setDe] = useState<{ slug: string; nombre: string } | null>(null);
  const [dolares, setDolares] = useState("5");
  /** El número de este pago: se repite si la petición se corta, para no entregarlo dos veces. */
  const [id, setId] = useState(() => crypto.randomUUID());
  const [deshacer, setDeshacer] = useState<CompraTcgAdmin | null>(null);

  useEffect(() => {
    api.tiendaTcg(token).then(setDatos, (e) => setError(e instanceof ApiError ? e.message : "No se pudieron leer las compras."));
  }, [token]);

  const hacer = async (trabajo: Promise<TiendaTcgAdmin>, listo: string) => {
    setOcupado(true);
    try {
      setDatos(await trabajo);
      setError(null);
      notify("ok", listo);
      return true;
    } catch (e) {
      notify("error", e instanceof ApiError ? e.message : "No se pudo guardar.");
      return false;
    } finally {
      setOcupado(false);
    }
  };
  const cerrar = useCallback(() => setDeshacer(null), []);

  const centavos = Math.round(Number(dolares.replace(",", ".")) * 100);
  const vale = centavos >= 100 && centavos <= CENTAVOS_MAXIMOS_A_MANO;
  return (
    <section aria-labelledby="tcg-tienda-titulo" className="rounded-2xl border border-dex-line bg-dex-panel/60 p-4">
      <h2 id="tcg-tienda-titulo" className="text-lg font-bold text-dex-ink">
        Tienda de fragmentos solares
      </h2>
      {datos ? (
        <p className="text-sm text-dex-muted">
          {datos.cerrada && datos.venta !== "apagada" ? "La venta está cerrada. PayPal sigue conectado para resolver lo ya comprado." : VENTA[datos.venta]}{" "}
          {datos.pagadas ? `Van ${enDolares(datos.centavos)} en ${datos.pagadas === 1 ? "1 compra" : `${datos.pagadas} compras`}, ${enDolares(datos.centavosDelMes)} en los últimos 30 días.` : null}
        </p>
      ) : null}

      <h3 className="mt-5 font-bold text-dex-ink">Registrar un pago</h3>
      <p className="text-sm text-dex-muted">Para un pago que llegó por otro lado, como una transferencia. Entrega lo mismo que la tienda.</p>
      <div className="mt-3">
        {de ? (
          <p className="flex items-center gap-3 text-sm text-dex-muted">
            <span>
              Pagó <strong className="text-dex-ink">{de.nombre}</strong>
            </span>
            <button type="button" className={ghostButton} disabled={ocupado} onClick={() => setDe(null)}>
              Cambiar
            </button>
          </p>
        ) : (
          <BuscadorDeFicha
            token={token}
            soloFichas
            etiqueta="Quién pagó"
            onElegir={({ slug, nombre }) => {
              setDe({ slug, nombre });
              setId(crypto.randomUUID());
            }}
          />
        )}
      </div>
      <form
        className="mt-3 flex flex-wrap items-end gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          if (de && vale) {
            void hacer(api.registrarPagoTcg(token, { slug: de.slug, centavos, id }), `Entregado a ${de.nombre}: ${solares(centavos)}.`).then((bien) => {
              if (bien) {
                setDe(null);
                setId(crypto.randomUUID());
              }
            });
          }
        }}
      >
        <Field label="Cuánto pagó, en USD">
          <input
            className={inputClass}
            inputMode="decimal"
            value={dolares}
            onChange={(e) => {
              setDolares(e.target.value);
              setId(crypto.randomUUID());
            }}
          />
        </Field>
        <button type="submit" className={primaryButton} disabled={ocupado || !de || !vale}>
          Entregar
        </button>
        <p role="status" className="basis-full text-sm text-dex-muted">
          {vale ? `Recibe ${solares(centavos)}.` : `El importe va de ${enDolares(100)} a ${enDolares(CENTAVOS_MAXIMOS_A_MANO)}.`}
        </p>
      </form>

      {error ? (
        <p role="alert" className="mt-3 text-sm text-red-300">
          {error}
        </p>
      ) : !datos ? (
        <p className="mt-3 text-sm text-dex-muted">Cargando…</p>
      ) : datos.compras.length ? (
        <ul className="mt-4 divide-y divide-dex-line border-t border-dex-line">
          {datos.compras.map((c) => (
            <li key={c.orden} className="flex flex-wrap items-center gap-x-5 gap-y-2 py-3 text-sm">
              <span className="min-w-0 flex-1 basis-56">
                <strong className={c.estado === "revertida" ? "text-dex-muted line-through" : "text-dex-ink"}>
                  {nombreDe(c)}, {enDolares(c.centavos)}
                </strong>
                <br />
                <span className="text-dex-muted">{entregado(c)}</span>
              </span>
              <span className="basis-56 text-dex-muted">
                <span className={c.estado === "pagada" || c.estado === "revertida" ? undefined : "text-amber-200"}>{estadoDe(c)}</span>
                <br />
                <span className="select-all break-all font-mono text-xs">{c.captura ?? c.orden}</span>
              </span>
              <span className="flex gap-2">
                {!c.autor && c.estado !== "revertida" && datos.venta !== "apagada" ? (
                  <button
                    type="button"
                    className={ghostButton}
                    aria-label={`Revisar en PayPal la compra de ${nombreDe(c)}`}
                    disabled={ocupado}
                    onClick={() => void hacer(api.revisarCompraTcg(token, c.orden), "Revisada en PayPal.")}
                  >
                    Revisar en PayPal
                  </button>
                ) : null}
                {c.estado === "pagada" || (c.autor && c.estado !== "revertida") ? (
                  <button type="button" className={ghostButton} aria-label={`Deshacer la compra de ${nombreDe(c)}`} disabled={ocupado} onClick={() => setDeshacer(c)}>
                    Deshacer
                  </button>
                ) : null}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-4 rounded-xl border border-dashed border-dex-line p-5 text-center text-sm text-dex-muted">Todavía no hay compras.</p>
      )}

      {deshacer ? (
        <Dialog title="Deshacer la compra" onClose={cerrar}>
          <h3 className="text-lg font-bold text-dex-ink">
            Deshacer la compra de {nombreDe(deshacer)}, {enDolares(deshacer.centavos)}
          </h3>
          <p className="mt-2 text-sm text-dex-muted">
            Se le descuentan los {deshacer.fragmentos.toLocaleString("es-CL")} fragmentos solares. Si ya los gastó, queda debiéndolos y no puede usar sus cosméticos hasta
            cubrirlos.{deshacer.carta ? " También se retiran los sobres de regalo que no haya abierto." : ""} No se puede volver atrás.
          </p>
          {deshacer.autor ? null : <p className="mt-2 text-sm text-amber-200">Esto no le devuelve el dinero. Si es lo que quieres, devuélvelo en PayPal y luego pulsa «Revisar en PayPal»: la compra se deshace sola.</p>}
          <div className="mt-4 flex justify-end gap-3">
            <button type="button" className={ghostButton} autoFocus onClick={cerrar}>
              Cancelar
            </button>
            <button
              type="button"
              className={primaryButton}
              disabled={ocupado}
              onClick={() => void hacer(api.deshacerCompraTcg(token, deshacer.orden), "Compra deshecha.").then(cerrar)}
            >
              Deshacer la compra
            </button>
          </div>
        </Dialog>
      ) : null}
    </section>
  );
}
