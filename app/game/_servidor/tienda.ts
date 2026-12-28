// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/**
 * La tienda del juego: canjear lunares por sobres, comprar solares con PayPal y gastarlos en cosméticos. Los números están en
 * `shared/tcg-fragmentos.mjs` y `shared/tcg-cosmeticos.mjs`; el libro de movimientos, en `server/src/tcg-fragmentos.mjs`.
 *
 * Una compra: se crea la orden y se guarda a nombre de la cuenta; el comprador paga en PayPal y vuelve; entonces se pide
 * el dinero y se entrega. Siempre se entrega a la cuenta que la creó. SOLO se pide el dinero cuando el comprador vuelve:
 * si se pidiera más tarde, alguien que creyó que falló y compró otra vez pagaría dos veces.
 *
 * Lo que quede en el aire (un corte justo al cobrar, un pago retenido) se resuelve preguntándole a PayPal, al volver a la
 * tienda, con un aviso suyo o desde el mantenedor. Preguntar nunca cobra: si resulta que la aprobó y no se cobró, se le
 * ofrece terminarla con un botón que dice cuánto va a pagar.
 */
import { urlDelSitio } from "@/lib/correo.mjs";
import { ejecutorDeSolicitudes } from "@/lib/solicitudes.mjs";
import {
  canjearLunares,
  completarCanjes,
  comprasCon,
  comprasEnElAire,
  crearCompra,
  entregarCompra,
  leerCompra,
  lunaresDeHoy,
  marcarCompra,
  revertirCompra,
  saldoDe,
} from "@/server/src/tcg-fragmentos.mjs";
import { sobresDeCuenta } from "@/server/src/tcg-sobres.mjs";
import { solaresPor, type ClaseDeSobre } from "@/shared/tcg-fragmentos.mjs";

import { adornoDeCuenta, cosmeticosDeCuenta, type Adorno } from "./cosmeticos";
import { cobrarOrden, crearOrden, ErrorDePaypal, pasarela, venta, verCobro, verOrden, type Cobro, type Pasarela } from "./paypal";

export type Saldo = { lunar: number; solar: number };
export type SobreCerrado = { id: string; clase: ClaseDeSobre };
export type Compra = {
  orden: string;
  cuenta: string;
  centavos: number;
  fragmentos: number;
  estado: "creada" | "cobrando" | "sin_cobrar" | "descartada" | "pendiente" | "pagada" | "revertida";
  captura: string | null;
  creada: number;
  pagada: number | null;
  autor: string | null;
};
/** Lo que el comprador ve de una compra. */
export type CompraVisible = Pick<Compra, "orden" | "centavos" | "fragmentos" | "estado">;

export type EstadoDeTienda = {
  saldo: Saldo;
  /** Lunares ganados en las últimas 24 horas. */
  lunaresDeHoy: number;
  sobres: SobreCerrado[];
  /** Los ids de los cosméticos que compró, que no puede usar mientras deba solares, y lo que lleva puesto (también lo que ganó jugando). */
  cosmeticos: string[];
  puesto: Adorno;
  venta: Pasarela;
  /** Las que el comprador tiene que saber cómo van: sin confirmar, sin cobrar, en revisión, recién llegadas o que no se completaron. */
  enElAire: CompraVisible[];
};

const DIA_MS = 24 * 60 * 60 * 1000;
/** PayPal puede retener un pago varios días; pasado un mes lo mira una persona. */
const REVISAR_DIAS = 30;
/** Quien pagó en PayPal y no pudo volver (otro navegador, sin red) lo encuentra en la tienda durante este tiempo. */
const RECIENTES_DIAS = 1;

const visible = ({ orden, centavos, fragmentos, estado }: Compra): CompraVisible => ({ orden, centavos, fragmentos, estado });

/** `revisar`: preguntar antes a PayPal por las compras que quedaron en el aire. */
export async function estadoDeTienda(cuenta: string, { revisar = false } = {}): Promise<EstadoDeTienda> {
  const e = await ejecutorDeSolicitudes();
  await completarCanjes(e, cuenta);
  const abiertas = (await comprasEnElAire(e, cuenta, { desde: Date.now() - REVISAR_DIAS * DIA_MS, recientes: Date.now() - RECIENTES_DIAS * DIA_MS })) as Compra[];
  const enElAire = await Promise.all(
    abiertas.map((compra) =>
      revisar && compra.estado !== "revertida"
        ? // PayPal caído no deja a nadie sin ver su tienda: se enseña como está y se vuelve a mirar en la próxima visita.
          revisarCompra(compra).catch((error: Error) => {
            console.warn(`[game] tienda: no se pudo revisar ${compra.orden}: ${error.message}`);
            return compra;
          })
        : compra,
    ),
  );
  return {
    saldo: await saldoDe(e, cuenta),
    lunaresDeHoy: await lunaresDeHoy(e, cuenta),
    sobres: (await sobresDeCuenta(e, cuenta)) as SobreCerrado[],
    cosmeticos: await cosmeticosDeCuenta(cuenta, { aunqueDeba: true }),
    puesto: await adornoDeCuenta(cuenta),
    venta: venta(),
    enElAire: enElAire.filter((c) => c.estado !== "creada" && c.estado !== "descartada").map(visible),
  };
}

export const canjear = async (cuenta: string, tenia: number): Promise<boolean> => canjearLunares(await ejecutorDeSolicitudes(), { cuenta, tenia });

/** Crea la orden en PayPal y la guarda. Devuelve la página a la que hay que ir a pagar. */
export async function empezarCompra(cuenta: string, centavos: number, terminos: string): Promise<{ orden: string; ir: string }> {
  const tienda = `${urlDelSitio()}/game/tienda`;
  const r = await crearOrden({ centavos, concepto: `${solaresPor(centavos)} fragmentos solares`, vuelta: `${tienda}?pago=vuelta`, cancelado: `${tienda}?pago=cancelado` });
  // Se guarda ANTES de mandar al comprador a pagar: una orden sin fila no se cobra nunca.
  await crearCompra(await ejecutorDeSolicitudes(), { orden: r.orden, cuenta, centavos, terminos });
  return r;
}

/** Lleva la compra a donde dice PayPal que está su cobro. */
async function aplicar(compra: Compra, cobro: Cobro): Promise<Compra> {
  const e = await ejecutorDeSolicitudes();
  switch (cobro.estado) {
    case "COMPLETED":
    // Una devolución de parte del dinero la ajusta a mano quien la hizo.
    case "PARTIALLY_REFUNDED":
      if (cobro.moneda !== "USD" || cobro.centavos !== compra.centavos) {
        console.error(`[game] tienda: ${compra.orden} se cobró por ${cobro.centavos} ${cobro.moneda} y era por ${compra.centavos} USD; no se entregó`);
        return compra;
      }
      return (await entregarCompra(e, compra.orden, { captura: cobro.captura })) as Compra;
    case "PENDING":
      await marcarCompra(e, compra.orden, { estado: "pendiente", captura: cobro.captura });
      return (await leerCompra(e, compra.orden)) as Compra;
    case "REFUNDED":
    case "REVERSED":
    case "DECLINED":
    case "FAILED":
      return (await revertirCompra(e, compra.orden)) as Compra;
    default:
      console.error(`[game] tienda: PayPal dio un estado que no conozco (${cobro.estado}) para ${compra.orden}`);
      return compra;
  }
}

/** Pregunta a PayPal cómo va esa compra y la pone al día. No pide dinero. */
export async function revisarCompra(compra: Compra): Promise<Compra> {
  if (compra.autor || pasarela() === "apagada") {
    return compra;
  }
  if (compra.captura) {
    return aplicar(compra, await verCobro(compra.captura));
  }
  const e = await ejecutorDeSolicitudes();
  let orden: Awaited<ReturnType<typeof verOrden>>;
  try {
    orden = await verOrden(compra.orden);
  } catch (error) {
    if (!(error instanceof ErrorDePaypal) || error.status !== 404) {
      throw error;
    }
    // Caducó sin cobrarse. Si el comprador llegó a volver, se le cuenta; si solo la dejó a medias, no hay nada que contar.
    if (compra.estado !== "creada") {
      return (await revertirCompra(e, compra.orden)) as Compra;
    }
    await marcarCompra(e, compra.orden, { estado: "descartada" });
    return (await leerCompra(e, compra.orden)) as Compra;
  }
  if (orden.cobro) {
    return aplicar(compra, orden.cobro);
  }
  if (compra.estado === "creada" || compra.estado === "cobrando" || compra.estado === "sin_cobrar") {
    await marcarCompra(e, compra.orden, { estado: orden.aprobada ? "sin_cobrar" : "creada" });
    return (await leerCompra(e, compra.orden)) as Compra;
  }
  return compra;
}

/** Por qué no se cobró: `sin_aprobar`, volvió sin pagar; `rechazada`, su banco o PayPal dijo que no; `caducada`, la orden ya no existe; `cerrada`, ya no hay con qué cobrar. */
export type NoCobrada = "sin_aprobar" | "rechazada" | "caducada" | "cerrada";
const SIN_APROBAR = ["ORDER_NOT_APPROVED", "PAYER_ACTION_REQUIRED"];
const DEL_COMPRADOR = [
  "INSTRUMENT_DECLINED",
  "PAYMENT_DENIED",
  "TRANSACTION_REFUSED",
  "PAYER_CANNOT_PAY",
  "PAYER_ACCOUNT_RESTRICTED",
  "PAYER_ACCOUNT_LOCKED_OR_CLOSED",
  "REDIRECT_PAYER_FOR_ALTERNATE_FUNDING",
  "MAX_NUMBER_OF_PAYMENT_ATTEMPTS_EXCEEDED",
];

/** Un 404 o un 422 dicen que NO se cobró. Con cualquier otro fallo no se sabe: hay que preguntar después. */
function porQueNoSeCobro(error: unknown): NoCobrada | null {
  if (!(error instanceof ErrorDePaypal) || error.motivo === "ORDER_COMPLETION_IN_PROGRESS") {
    return null;
  }
  if (error.status === 404) {
    return "caducada";
  }
  if (error.status !== 422) {
    return null;
  }
  if (SIN_APROBAR.includes(error.motivo)) {
    return "sin_aprobar";
  }
  if (!DEL_COMPRADOR.includes(error.motivo)) {
    // Puede ser algo de la cuenta que cobra (un límite, un bloqueo): hay que mirarlo.
    console.error(`[game] tienda: no se pudo cobrar: ${error.message}`);
  }
  return "rechazada";
}

/** El comprador volvió de PayPal: pide el dinero y entrega. `null` si esa orden no es de la cuenta. */
export async function terminarCompra(cuenta: string, orden: string): Promise<CompraVisible | NoCobrada | null> {
  const e = await ejecutorDeSolicitudes();
  const compra = (await leerCompra(e, orden)) as Compra | null;
  if (!compra || compra.cuenta !== cuenta) {
    return null;
  }
  if (compra.estado === "pagada" || compra.estado === "revertida") {
    return visible(compra);
  }
  if (compra.captura) {
    return visible(await revisarCompra(compra));
  }
  if (pasarela() === "apagada" && compra.estado !== "cobrando") {
    return "cerrada";
  }
  // Antes de pedir el dinero: si se corta aquí, queda anotado que hay que preguntar cómo acabó.
  await marcarCompra(e, orden, { estado: "cobrando" });
  let cobro: Cobro | null;
  try {
    cobro = await cobrarOrden(orden);
  } catch (error) {
    const motivo = porQueNoSeCobro(error);
    if (!motivo) {
      throw error;
    }
    // Rechazada o caducada ya no se vuelve a ofrecer, pero si regresa de PayPal con otra forma de pago se intenta de nuevo.
    await marcarCompra(e, orden, { estado: motivo === "sin_aprobar" ? "creada" : "descartada" });
    return motivo;
  }
  if (!cobro) {
    throw new Error(`PayPal cobró ${orden} sin decir el cobro`);
  }
  return visible(await aplicar({ ...compra, estado: "cobrando" }, cobro));
}

/**
 * Un aviso de PayPal (webhook). Lo puede escribir cualquiera, así que no se le cree nada: solo se miran qué órdenes
 * nuestras nombra y se le pregunta a PayPal por cada una.
 */
export async function atenderAviso(texto: string): Promise<number> {
  const ids = [...new Set(texto.match(/[0-9A-Z]{10,36}/g) ?? [])].slice(0, 40);
  const compras = (await comprasCon(await ejecutorDeSolicitudes(), ids)) as Compra[];
  if (pasarela() === "apagada" && compras.some((c) => !c.autor)) {
    // Con un error, PayPal repite el aviso durante unos días: da tiempo a volver a poner las credenciales.
    throw new Error("llegó un aviso de una compra nuestra y no hay credenciales para preguntar por ella");
  }
  for (const compra of compras) {
    await revisarCompra(compra);
  }
  return compras.length;
}
