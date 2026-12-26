// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/**
 * PayPal (Orders v2) para la tienda del juego: crear una orden, cobrarla cuando el comprador vuelve y preguntar cómo está.
 *
 * El importe lo fija siempre el servidor y lo que cuenta es lo que PayPal responde, nunca lo que diga el navegador ni un
 * aviso (webhook). Sin `VTUBERDEX_PAYPAL_CLIENTE` y `VTUBERDEX_PAYPAL_SECRETO` la tienda no vende.
 *
 * Escrito con la especificación oficial de PayPal (Orders 2.32) y probado con respuestas simuladas.
 */
import { variable } from "@/lib/entorno.mjs";

const ESPERA_MS = 12_000;
/** Se pide otro pase un poco antes de que caduque el que se tiene. */
const MARGEN_MS = 60_000;

/** `pruebas` es el sandbox de PayPal: el dinero no es de verdad. */
export type Pasarela = "apagada" | "pruebas" | "real";

export function pasarela(): Pasarela {
  if (!variable("VTUBERDEX_PAYPAL_CLIENTE") || !variable("VTUBERDEX_PAYPAL_SECRETO")) {
    return "apagada";
  }
  return variable("VTUBERDEX_PAYPAL_PRUEBAS") === "1" ? "pruebas" : "real";
}

/** Si se puede empezar una compra. `VTUBERDEX_TIENDA_CERRADA=1` cierra la venta sin soltar lo que falte por resolver con PayPal. */
export const venta = (): Pasarela => (variable("VTUBERDEX_TIENDA_CERRADA") === "1" ? "apagada" : pasarela());

const base = () => (pasarela() === "pruebas" ? "https://api-m.sandbox.paypal.com" : "https://api-m.paypal.com");

/** `motivo` es el código de PayPal (`ORDER_NOT_APPROVED`…), o el estado HTTP si no dio ninguno. */
export class ErrorDePaypal extends Error {
  constructor(
    readonly status: number,
    readonly motivo: string,
    rastro = "",
  ) {
    super(`PayPal respondió ${status} ${motivo}${rastro ? ` (${rastro})` : ""}`);
  }
}

/** Un cobro. `estado`: COMPLETED, PENDING, DECLINED, FAILED, PARTIALLY_REFUNDED o REFUNDED. */
export type Cobro = { captura: string; estado: string; centavos: number; moneda: string };

type Dinero = { currency_code?: string; value?: string };
type Captura = { id: string; status: string; amount?: Dinero };
type Orden = { id: string; status: string; links?: { rel: string; href: string }[]; purchase_units?: { payments?: { captures?: Captura[] } }[] };

const memoria = globalThis as unknown as { __vtdPaypal?: { de: string; pase: string; hasta: number } };

async function pase(): Promise<string> {
  const de = `${base()} ${variable("VTUBERDEX_PAYPAL_CLIENTE")}`;
  const previo = memoria.__vtdPaypal;
  if (previo?.de === de && Date.now() < previo.hasta) {
    return previo.pase;
  }
  const claves = Buffer.from(`${variable("VTUBERDEX_PAYPAL_CLIENTE")}:${variable("VTUBERDEX_PAYPAL_SECRETO")}`).toString("base64");
  const r = await fetch(`${base()}/v1/oauth2/token`, {
    method: "POST",
    headers: { authorization: `Basic ${claves}` },
    body: new URLSearchParams({ grant_type: "client_credentials" }),
    signal: AbortSignal.timeout(ESPERA_MS),
  });
  if (!r.ok) {
    throw new ErrorDePaypal(r.status, "credenciales");
  }
  const datos = (await r.json()) as { access_token: string; expires_in: number };
  memoria.__vtdPaypal = { de, pase: datos.access_token, hasta: Date.now() + datos.expires_in * 1000 - MARGEN_MS };
  return datos.access_token;
}

async function pedir<T>(metodo: "GET" | "POST", ruta: string, { cuerpo, repetible }: { cuerpo?: unknown; repetible?: string } = {}): Promise<T> {
  const enviar = async () =>
    fetch(`${base()}${ruta}`, {
      method: metodo,
      headers: {
        authorization: `Bearer ${await pase()}`,
        ...(metodo === "POST" ? { "content-type": "application/json", prefer: "return=representation" } : {}),
        // Con el mismo identificador, PayPal responde lo de la primera vez en vez de repetir la operación.
        ...(repetible ? { "paypal-request-id": repetible } : {}),
      },
      ...(metodo === "POST" ? { body: JSON.stringify(cuerpo ?? {}) } : {}),
      signal: AbortSignal.timeout(ESPERA_MS),
    });
  let r = await enviar();
  if (r.status === 401) {
    // El pase se anuló antes de caducar: uno nuevo y otra vez.
    memoria.__vtdPaypal = undefined;
    r = await enviar();
  }
  const datos = (await r.json().catch(() => ({}))) as T & { name?: string; debug_id?: string; details?: { issue?: string }[] };
  if (!r.ok) {
    throw new ErrorDePaypal(r.status, datos.details?.[0]?.issue ?? datos.name ?? "sin motivo", datos.debug_id);
  }
  return datos;
}

const cobroDe = (c: Captura): Cobro => ({
  captura: c.id,
  estado: c.status,
  centavos: Math.round(Number(c.amount?.value) * 100),
  moneda: c.amount?.currency_code ?? "",
});

/** El cobro que vale de una orden: si hubo un intento rechazado antes, el otro. */
function cobroDeOrden(orden: Orden): Cobro | null {
  const cobros = (orden.purchase_units?.[0]?.payments?.captures ?? []).map(cobroDe);
  return cobros.find((c) => c.estado !== "DECLINED" && c.estado !== "FAILED") ?? cobros.at(-1) ?? null;
}

/** Crea la orden y devuelve a qué página de PayPal hay que llevar al comprador. */
export async function crearOrden({ centavos, concepto, vuelta, cancelado }: { centavos: number; concepto: string; vuelta: string; cancelado: string }): Promise<{ orden: string; ir: string }> {
  const importe = { currency_code: "USD", value: (centavos / 100).toFixed(2) };
  const orden = await pedir<Orden>("POST", "/v2/checkout/orders", {
    cuerpo: {
      intent: "CAPTURE",
      purchase_units: [
        {
          description: `VTuberDex TCG: ${concepto}`,
          amount: { ...importe, breakdown: { item_total: importe } },
          items: [{ name: concepto, quantity: "1", unit_amount: importe, category: "DIGITAL_GOODS" }],
        },
      ],
      payment_source: {
        paypal: { experience_context: { brand_name: "VTuberDex", shipping_preference: "NO_SHIPPING", user_action: "PAY_NOW", return_url: vuelta, cancel_url: cancelado } },
      },
    },
  });
  const ir = orden.links?.find((l) => l.rel === "payer-action" || l.rel === "approve")?.href;
  if (!orden.id || !ir) {
    throw new Error("PayPal creó una orden sin enlace para pagarla");
  }
  return { orden: orden.id, ir };
}

/** Pide el dinero de una orden que el comprador ya aprobó. Repetirlo no cobra dos veces. */
export async function cobrarOrden(orden: string): Promise<Cobro | null> {
  try {
    return cobroDeOrden(await pedir<Orden>("POST", `/v2/checkout/orders/${encodeURIComponent(orden)}/capture`, { repetible: orden }));
  } catch (error) {
    if (error instanceof ErrorDePaypal && error.motivo === "ORDER_ALREADY_CAPTURED") {
      return (await verOrden(orden)).cobro;
    }
    throw error;
  }
}

/** Cómo va una orden: si el comprador ya la aprobó y su cobro (`null` si no se ha cobrado). No pide dinero. */
export async function verOrden(orden: string): Promise<{ aprobada: boolean; cobro: Cobro | null }> {
  const r = await pedir<Orden>("GET", `/v2/checkout/orders/${encodeURIComponent(orden)}`);
  return { aprobada: r.status === "APPROVED", cobro: cobroDeOrden(r) };
}

/** Un cobro por su identificador: dice también si después se devolvió. */
export const verCobro = async (captura: string) => cobroDe(await pedir<Captura>("GET", `/v2/payments/captures/${encodeURIComponent(captura)}`));
