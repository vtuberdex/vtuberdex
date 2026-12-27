// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
// @vitest-environment node
/** La tienda por sus rutas, con un PayPal de mentira: cuándo se cobra, qué se entrega y qué pasa cuando algo se corta. */
import { DatabaseSync } from "node:sqlite";

import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

const h = vi.hoisted(() => ({ e: null as unknown }));
vi.mock("@/lib/diario.mjs", () => ({ dbConDiario: async () => ({}) }));
vi.mock("@/lib/solicitudes.mjs", () => ({ ejecutorDeSolicitudes: async () => h.e }));
vi.mock("@/lib/mi-ficha.mjs", () => ({ fichaActivaPorId: (_db: unknown, id: number) => ({ id, slug: `v-${id}`, name: `V${id}` }), fichasDelCorreo: async () => [] }));

import { GET as ver, POST as usar } from "@/app/api/game/tienda/route";
import { POST as avisar } from "@/app/api/game/tienda/paypal/route";
import type { EstadoDeTienda } from "@/app/game/_servidor/tienda";
import { ejecutorSqlite } from "@/server/src/solicitudes.mjs";
import { abrirSesionDeJuego } from "@/server/src/tcg-cuentas.mjs";
import { ganarLunares, leerCompra } from "@/server/src/tcg-fragmentos.mjs";
import { TERMINOS_VERSION } from "@/shared/terminos-version.mjs";

type Orden = { valor: string; aprobada: boolean; captura?: { id: string; status: string; valor: string; moneda: string } };
let ordenes: Map<string, Orden>;
let pedidos: { metodo: string; ruta: string; cuerpo: string; repetible: string | null }[];
/** Lo que falla en PayPal: el código de un 422 al cobrar, o el corte de la respuesta (cobrado o no). */
let falla: { cobrar?: string; estado?: string; corte?: "antes" | "despues" | "todo" };
let turno = 0;
let creadas = 0;

const representar = (id: string, o: Orden) => ({
  id,
  status: o.captura ? "COMPLETED" : o.aprobada ? "APPROVED" : "PAYER_ACTION_REQUIRED",
  links: [{ rel: "self", href: "x" }, { rel: "payer-action", href: `https://www.sandbox.paypal.com/checkoutnow?token=${id}` }],
  purchase_units: [{ payments: o.captura ? { captures: [captura(o)] } : undefined }],
});
const captura = (o: Orden) => ({ id: o.captura!.id, status: o.captura!.status, amount: { currency_code: o.captura!.moneda, value: o.captura!.valor } });
const no = (status: number, issue: string) => Response.json({ name: "X", details: [{ issue }], debug_id: "d" }, { status });

beforeEach(() => {
  h.e = ejecutorSqlite(new DatabaseSync(":memory:"));
  ordenes = new Map();
  creadas = 0;
  pedidos = [];
  falla = {};
  for (const clave of ["__vtdPaypal", "__vtdTcgComprar", "__vtdTcgConsultar", "__vtdTcgAvisos"]) {
    const g = globalThis as Record<string, unknown>;
    if (g[clave] instanceof Map) {
      g[clave].clear();
    } else {
      g[clave] = undefined;
    }
  }
  vi.stubEnv("SITE_URL", "https://dex.example");
  vi.stubEnv("VTUBERDEX_PAYPAL_CLIENTE", "cliente");
  vi.stubEnv("VTUBERDEX_PAYPAL_SECRETO", "secreto");
  vi.stubEnv("VTUBERDEX_PAYPAL_PRUEBAS", "1");
  vi.stubGlobal("fetch", async (url: string, opciones: RequestInit = {}) => {
    const { origin, pathname: ruta } = new URL(url);
    expect(origin).toBe("https://api-m.sandbox.paypal.com");
    const cabeceras = new Headers(opciones.headers);
    if (falla.corte === "todo") {
      throw new Error("sin red");
    }
    if (ruta === "/v1/oauth2/token") {
      expect(cabeceras.get("authorization")).toBe(`Basic ${btoa("cliente:secreto")}`);
      return Response.json({ access_token: "pase", expires_in: 32000 });
    }
    expect(cabeceras.get("authorization")).toBe("Bearer pase");
    pedidos.push({ metodo: opciones.method ?? "GET", ruta, cuerpo: String(opciones.body ?? ""), repetible: cabeceras.get("paypal-request-id") });
    if (ruta === "/v2/checkout/orders") {
      const id = `ORDEN${String(++creadas).padStart(12, "0")}`;
      ordenes.set(id, { valor: JSON.parse(String(opciones.body)).purchase_units[0].amount.value, aprobada: false });
      return Response.json(representar(id, ordenes.get(id)!));
    }
    const cobro = /^\/v2\/payments\/captures\/(\w+)$/.exec(ruta)?.[1];
    if (cobro) {
      return Response.json(captura([...ordenes.values()].find((o) => o.captura?.id === cobro)!));
    }
    const [, id, accion] = /^\/v2\/checkout\/orders\/([\w-]+)(\/capture)?$/.exec(ruta)!;
    const orden = ordenes.get(id);
    if (!orden) {
      return no(404, "INVALID_RESOURCE_ID");
    }
    if (accion) {
      if (falla.cobrar) {
        return no(422, falla.cobrar);
      }
      if (falla.corte === "antes") {
        throw new Error("corte");
      }
      if (orden.captura) {
        return no(422, "ORDER_ALREADY_CAPTURED");
      }
      if (!orden.aprobada) {
        return no(422, "ORDER_NOT_APPROVED");
      }
      orden.captura = { id: id.replace("ORDEN", "COBRO"), status: falla.estado ?? "COMPLETED", valor: orden.valor, moneda: "USD" };
      if (falla.corte === "despues") {
        throw new Error("corte");
      }
    }
    return Response.json(representar(id, orden));
  });
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const pedir = (cookie: string, cuerpo?: unknown) =>
  new Request("http://localhost/api/game/tienda", {
    method: cuerpo ? "POST" : "GET",
    headers: { "content-type": "application/json", host: "localhost", "x-real-ip": `10.0.0.${++turno % 250}`, cookie },
    ...(cuerpo ? { body: JSON.stringify(cuerpo) } : {}),
  });
async function jugador(id = 1) {
  const { token, cuenta } = await abrirSesionDeJuego(h.e, { fichas: [id], email: `v${id}@example.com` });
  const cookie = `vtd_tcg=${token}`;
  return {
    cuenta,
    ver: async () => (await (await ver(pedir(cookie))).json()) as EstadoDeTienda,
    usar: async (cuerpo: unknown) => {
      const r = await usar(pedir(cookie, cuerpo));
      return { status: r.status, datos: await r.json() };
    },
  };
}
const comprar = (centavos: number) => ({ comprar: centavos, terminos: TERMINOS_VERSION });
/** Empieza una compra y la paga en PayPal; falta volver. */
async function pagada(ana: Awaited<ReturnType<typeof jugador>>, centavos: number) {
  const { datos } = await ana.usar(comprar(centavos));
  ordenes.get(datos.orden)!.aprobada = true;
  return datos.orden as string;
}
const cobros = () => pedidos.filter((p) => p.ruta.endsWith("/capture")).length;
const clases = (t: EstadoDeTienda) => t.sobres.map((s) => s.clase);

describe("canjear", () => {
  test("cien lunares dan un sobre; repetir el toque, no", async () => {
    const ana = await jugador();
    for (let i = 0; i < 6; i++) {
      await ganarLunares(h.e, { cuenta: ana.cuenta, duelo: `d${i}`, cantidad: 20 });
    }
    expect(await ana.ver()).toMatchObject({ saldo: { lunar: 120, solar: 0 }, lunaresDeHoy: 120, sobres: [], venta: "pruebas" });
    const r = await ana.usar({ canjear: "lunar", tenia: 120 });
    expect(r.datos).toMatchObject({ saldo: { lunar: 20 }, sobres: [{ clase: "estandar" }] });
    expect((await ana.usar({ canjear: "lunar", tenia: 120 })).status).toBe(409);
    expect((await ana.usar({ canjear: "solar", tenia: 500 })).status).toBe(409);
    expect((await ana.ver()).sobres).toHaveLength(1);
  });

  test("sin sesión no hay tienda", async () => {
    expect((await ver(pedir(""))).status).toBe(401);
    expect((await usar(pedir("", comprar(500)))).status).toBe(401);
  });
});

describe("comprar", () => {
  test("de punta a punta: se crea por el importe elegido, se cobra al volver y se entrega una sola vez", async () => {
    const ana = await jugador();
    const empezada = await ana.usar(comprar(1000));
    expect(empezada.datos).toEqual({ orden: "ORDEN000000000001", ir: "https://www.sandbox.paypal.com/checkoutnow?token=ORDEN000000000001" });
    const orden = JSON.parse(pedidos[0].cuerpo);
    expect(orden).toMatchObject({ intent: "CAPTURE", purchase_units: [{ amount: { currency_code: "USD", value: "10.00" }, items: [{ name: "1000 fragmentos solares", category: "DIGITAL_GOODS" }] }] });
    expect(orden.payment_source.paypal.experience_context).toMatchObject({ return_url: "https://dex.example/game/tienda?pago=vuelta", cancel_url: "https://dex.example/game/tienda?pago=cancelado" });
    // Nada que diga quién compra sale hacia PayPal.
    expect(pedidos[0].cuerpo).not.toContain(ana.cuenta);

    const id = empezada.datos.orden;
    ordenes.get(id)!.aprobada = true;
    const r = await ana.usar({ cobrar: id });
    expect(r.datos.compra).toEqual({ orden: id, centavos: 1000, fragmentos: 1000, carta: "epica", sobres: 2, estado: "pagada" });
    expect(r.datos.tienda.saldo.solar).toBe(1000);
    expect(clases(r.datos.tienda)).toEqual(["epica", "estandar", "estandar"]);
    expect(pedidos.at(-1)).toMatchObject({ ruta: `/v2/checkout/orders/${id}/capture`, repetible: id });

    // Recargar la página de vuelta.
    expect((await ana.usar({ cobrar: id })).datos).toMatchObject({ compra: { estado: "pagada" }, tienda: { saldo: { solar: 1000 } } });
    expect(cobros()).toBe(1);

    const canje = await ana.usar({ canjear: "solar", tenia: 1000 });
    expect(canje.datos.saldo.solar).toBe(500);
    expect(clases(canje.datos)).toEqual(["epica", "solar", "estandar", "estandar"]);
  });

  test("solo los importes de la tienda, con los términos de hoy y si hay con qué cobrar", async () => {
    const ana = await jugador();
    for (const raro of [0, 100, 750, 5500, "500", -500, null]) {
      expect((await ana.usar(comprar(raro as number))).status).toBe(400);
    }
    expect((await ana.usar({ comprar: 500, terminos: "vieja" })).status).toBe(409);
    expect((await ana.usar({ comprar: 500 })).status).toBe(409);
    vi.stubEnv("VTUBERDEX_PAYPAL_SECRETO", "");
    expect((await ana.usar(comprar(500))).status).toBe(409);
    expect((await ana.ver()).venta).toBe("apagada");
    expect(pedidos).toEqual([]);
  });

  test("nadie termina la compra de otro, ni una que no existe", async () => {
    const [ana, beto] = [await jugador(1), await jugador(2)];
    const id = await pagada(ana, 500);
    expect((await beto.usar({ cobrar: id })).status).toBe(404);
    expect((await ana.usar({ cobrar: "ORDEN999999999999" })).status).toBe(404);
    expect(cobros()).toBe(0);
    expect((await ana.usar({ cobrar: id })).datos.compra.estado).toBe("pagada");
  });

  test("volver sin pagar o con el pago rechazado no entrega nada, y se puede terminar después", async () => {
    const ana = await jugador();
    const { datos } = await ana.usar(comprar(500));
    expect(await ana.usar({ cobrar: datos.orden })).toMatchObject({ status: 409, datos: { error: "sin_aprobar" } });
    ordenes.get(datos.orden)!.aprobada = true;
    falla.cobrar = "INSTRUMENT_DECLINED";
    expect(await ana.usar({ cobrar: datos.orden })).toMatchObject({ status: 409, datos: { error: "rechazada" } });
    expect(console.error).not.toHaveBeenCalled();
    // Algo de la cuenta que cobra: al comprador se le dice lo mismo, pero avisa.
    falla.cobrar = "TRANSACTION_RECEIVING_LIMIT_EXCEEDED";
    expect((await ana.usar({ cobrar: datos.orden })).datos.error).toBe("rechazada");
    expect(console.error).toHaveBeenCalledOnce();
    expect(await ana.ver()).toMatchObject({ saldo: { solar: 0 }, enElAire: [] });
    falla = {};
    expect((await ana.usar({ cobrar: datos.orden })).datos.compra.estado).toBe("pagada");
  });

  test("si se corta justo después de cobrar, se entrega sola en la siguiente visita", async () => {
    const ana = await jugador();
    const id = await pagada(ana, 2500);
    falla.corte = "despues";
    expect((await ana.usar({ cobrar: id })).status).toBe(503);
    falla.corte = "todo";
    expect((await ana.ver()).enElAire).toMatchObject([{ orden: id, estado: "cobrando" }]);
    falla = {};
    const t = await ana.ver();
    expect(t).toMatchObject({ saldo: { solar: 2500 }, enElAire: [{ orden: id, estado: "pagada" }] });
    expect(clases(t)).toEqual(["legendaria", "estandar", "estandar"]);
    expect((await ana.ver()).enElAire).toEqual([]);
    expect(cobros()).toBe(1);
  });

  test("si se corta antes de cobrar, mirar la tienda no pide el dinero: solo lo hace quien vuelve a intentarlo", async () => {
    const ana = await jugador();
    const id = await pagada(ana, 500);
    falla.corte = "antes";
    expect((await ana.usar({ cobrar: id })).status).toBe(503);
    falla = {};
    expect(await ana.ver()).toMatchObject({ saldo: { solar: 0 }, enElAire: [{ orden: id, estado: "sin_cobrar" }] });
    expect(ordenes.get(id)!.captura).toBeUndefined();
    expect((await ana.usar({ cobrar: id })).datos.compra.estado).toBe("pagada");
  });

  test("quien aprobó el pago y no pudo volver lo encuentra en la tienda; si caduca, se le dice que no llegó", async () => {
    const ana = await jugador();
    const id = await pagada(ana, 500);
    expect((await ana.ver()).enElAire).toMatchObject([{ orden: id, estado: "sin_cobrar" }]);
    expect(cobros()).toBe(0);
    ordenes.delete(id);
    expect((await ana.ver()).enElAire).toMatchObject([{ orden: id, estado: "revertida" }]);
    // Ya cerrada, no se vuelve a preguntar por ella.
    const antes = pedidos.length;
    expect((await ana.ver()).enElAire).toMatchObject([{ estado: "revertida" }]);
    expect(pedidos.length).toBe(antes);
    // Una que se dejó a medias sin pagar no es noticia.
    const { datos } = await ana.usar(comprar(500));
    ordenes.delete(datos.orden);
    expect((await ana.ver()).enElAire).toHaveLength(1);
    expect(((await leerCompra(h.e, datos.orden)) as { estado: string }).estado).toBe("descartada");
  });

  test("con la venta cerrada no se empieza otra, pero lo empezado se resuelve", async () => {
    const ana = await jugador();
    const id = await pagada(ana, 500);
    vi.stubEnv("VTUBERDEX_TIENDA_CERRADA", "1");
    expect((await ana.usar(comprar(500))).datos.error).toBe("sin_venta");
    expect(await ana.ver()).toMatchObject({ venta: "apagada", enElAire: [{ orden: id, estado: "sin_cobrar" }] });
    expect((await ana.usar({ cobrar: id })).datos).toMatchObject({ compra: { estado: "pagada" }, tienda: { saldo: { solar: 500 } } });
  });

  test("sin credenciales no se cobra nada y se dice", async () => {
    const ana = await jugador();
    const id = await pagada(ana, 500);
    vi.stubEnv("VTUBERDEX_PAYPAL_SECRETO", "");
    expect(await ana.usar({ cobrar: id })).toMatchObject({ status: 409, datos: { error: "cerrada" } });
    vi.stubEnv("VTUBERDEX_PAYPAL_SECRETO", "secreto");
    expect((await ana.usar({ cobrar: id })).datos.compra.estado).toBe("pagada");
  });

  test("preguntar sin parar deja de molestar a PayPal, sin esconder la tienda", async () => {
    const ana = await jugador();
    const id = await pagada(ana, 500);
    for (let i = 0; i < 40; i++) {
      await ana.ver();
    }
    const antes = pedidos.length;
    expect((await ana.ver()).enElAire).toMatchObject([{ orden: id, estado: "sin_cobrar" }]);
    expect((await ana.usar({ cobrar: id })).status).toBe(429);
    expect(pedidos.length).toBe(antes);
  });

  test("un cobro por otro importe o en otra moneda no se entrega y avisa", async () => {
    const ana = await jugador();
    const id = await pagada(ana, 5000);
    ordenes.get(id)!.valor = "5.00";
    expect((await ana.usar({ cobrar: id })).datos.compra.estado).toBe("cobrando");
    expect(console.error).toHaveBeenCalledOnce();
    expect((await ana.ver()).saldo.solar).toBe(0);
  });
});

describe("avisos de PayPal", () => {
  const aviso = (cuerpo: unknown) => avisar(new Request("http://localhost/api/game/tienda/paypal", { method: "POST", headers: { "x-real-ip": "10.1.0.1" }, body: JSON.stringify(cuerpo) }));

  test("un pago retenido llega cuando PayPal lo libera", async () => {
    const ana = await jugador();
    const id = await pagada(ana, 500);
    falla.estado = "PENDING";
    expect((await ana.usar({ cobrar: id })).datos).toMatchObject({ compra: { estado: "pendiente" }, tienda: { saldo: { solar: 0 } } });
    const evento = { event_type: "PAYMENT.CAPTURE.COMPLETED", resource: { id: ordenes.get(id)!.captura!.id, supplementary_data: { related_ids: { order_id: id } } } };
    // Que lo diga el aviso no basta: PayPal sigue diciendo que está retenido.
    expect((await aviso(evento)).status).toBe(200);
    expect((await ana.ver()).saldo.solar).toBe(0);
    ordenes.get(id)!.captura!.status = "COMPLETED";
    await aviso(evento);
    await aviso(evento);
    expect((await ana.ver()).saldo.solar).toBe(500);
  });

  test("una devolución descuenta los fragmentos y retira el regalo", async () => {
    const ana = await jugador();
    const id = await pagada(ana, 1000);
    await ana.usar({ cobrar: id });
    await ana.usar({ canjear: "solar", tenia: 1000 });
    const cobro = ordenes.get(id)!.captura!;
    cobro.status = "REFUNDED";
    await aviso({ event_type: "PAYMENT.CAPTURE.REFUNDED", resource: { id: "REEMBOLSO00000001", links: [{ rel: "up", href: `https://api.paypal.com/v2/payments/captures/${cobro.id}` }] } });
    const t = await ana.ver();
    expect(t.saldo.solar).toBe(-500);
    expect(clases(t)).toEqual(["solar"]);
    expect(((await leerCompra(h.e, id)) as { estado: string }).estado).toBe("revertida");
  });

  test("con la venta cerrada una devolución se descuenta igual; sin credenciales, PayPal repite el aviso", async () => {
    const ana = await jugador();
    const id = await pagada(ana, 500);
    await ana.usar({ cobrar: id });
    const cobro = ordenes.get(id)!.captura!;
    cobro.status = "REFUNDED";
    vi.stubEnv("VTUBERDEX_PAYPAL_CLIENTE", "");
    expect((await aviso({ id: cobro.id })).status).toBe(503);
    expect((await aviso({ hola: "NADAQUEVER00000001" })).status).toBe(200);
    vi.stubEnv("VTUBERDEX_PAYPAL_CLIENTE", "cliente");
    vi.stubEnv("VTUBERDEX_TIENDA_CERRADA", "1");
    expect((await aviso({ id: cobro.id })).status).toBe(200);
    expect((await ana.ver()).saldo.solar).toBe(0);
  });

  test("un aviso inventado no hace nada, y si PayPal no contesta se pide que lo repita", async () => {
    const ana = await jugador();
    const id = await pagada(ana, 500);
    const antes = pedidos.length;
    expect((await aviso({ hola: "NADAQUEVER00000001" })).status).toBe(200);
    expect(pedidos.length).toBe(antes);
    // Nombrar una orden sin cobrar solo hace que se pregunte por ella.
    expect((await aviso({ id })).status).toBe(200);
    expect(cobros()).toBe(0);
    falla.corte = "todo";
    expect((await aviso({ id })).status).toBe(503);
    expect((await avisar(new Request("http://localhost/x", { method: "POST", headers: { "x-real-ip": "10.1.0.2" }, body: "x".repeat(200_001) }))).status).toBe(413);
  });
});
