/** Minecraft: vínculo por código de un uso y XP de juego por lotes con tope diario, sobre SQLite en memoria. */
import { test } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { DatabaseSync } from "node:sqlite";

import {
  DIRECTO_TRAMO_MIN,
  XP_DIRECTO_MAX_DIA,
  XP_DIRECTO_MINIMO,
  XP_DIRECTO_POR_TRAMO,
  xpDirectoDelTramo,
  XP_ENTREGA_MAX_DIA,
  XP_JUEGO_MAX_DIA,
  topeXpJuegoDia,
  XP_POR_LIKE,
  experienciaConLikes,
} from "../../shared/experiencia.mjs";
import {
  CODIGO_TTL_MS,
  ENVIOS,
  MinecraftError,
  XP_POR_LOTE_MAX,
  crearCodigoDeVinculo,
  desvincular,
  premiarDirecto,
  envioDeCodigoPermitido,
  requiereSesion,
  sesionVigente,
  SESION_DIAS,
  sumarXp,
  vincular,
  vinculoDeFicha,
  vinculoDeJugador,
  xpDeJuego,
  xpDeJuegoVarias,
} from "../src/minecraft.mjs";
import { ejecutorSqlite } from "../src/solicitudes.mjs";

const nuevo = () => ejecutorSqlite(new DatabaseSync(":memory:"));
const JUGADOR = "069a79f4-44e9-4726-a5be-fca90e38aaf5";
const OTRO = "61699b2e-d327-4a01-9f1e-0ea8c3f06bc6";
const DIA = "2026-10-07";
const error = async (promesa) =>
  promesa.then(
    () => null,
    (e) => e,
  );
const lote = (detalle, extra = {}) => ({
  uuid: JUGADOR,
  idLote: crypto.randomUUID(),
  detalle,
  dia: DIA,
  ...extra,
});

async function vinculado(e, vtuberId = 7, uuid = JUGADOR) {
  const { codigo } = await crearCodigoDeVinculo(e, { vtuberId });
  await vincular(e, { codigo, uuid, jugador: "Steve" });
}

test("la XP de juego se suma a la barra como la de los likes", () => {
  const soloLikes = experienciaConLikes({}, 5);
  const conJuego = experienciaConLikes({}, 5, 20);
  assert.equal(conJuego.total, soloLikes.total + 20);
  assert.equal(conJuego.current, 5 * XP_POR_LIKE + 20);
  // Valores absurdos no restan.
  assert.equal(experienciaConLikes({}, 0, -50).total, 0);
  assert.equal(experienciaConLikes({}, 0, "x").total, 0);
  // Llena un nivel solo jugando: los niveles ganados (y con ellos los puntos) salen igual.
  assert.equal(experienciaConLikes({}, 0, 100).nivelesGanados, 1);
});

test("el código vincula una vez, normaliza lo escrito y caduca", async () => {
  const e = nuevo();
  const { codigo } = await crearCodigoDeVinculo(e, {
    vtuberId: 7,
    ahora: 1000,
  });
  assert.match(codigo, /^[2-9A-HJ-NP-TV-Z]{8}$/);
  const escrito = `${codigo.slice(0, 4).toLowerCase()}-${codigo.slice(4)}`;
  assert.deepEqual(
    await vincular(e, {
      codigo: escrito,
      uuid: JUGADOR.toUpperCase(),
      jugador: "Steve",
      ahora: 2000,
    }),
    { vtuberId: 7 },
  );
  assert.equal((await vinculoDeJugador(e, JUGADOR)).vtuberId, 7);
  assert.equal((await vinculoDeFicha(e, 7)).jugador, "Steve");
  assert.equal(
    (await error(vincular(e, { codigo, uuid: JUGADOR, ahora: 3000 }))).code,
    "codigo_caducado",
  );

  const viejo = await crearCodigoDeVinculo(e, { vtuberId: 8, ahora: 0 });
  assert.equal(
    (
      await error(
        vincular(e, {
          codigo: viejo.codigo,
          uuid: OTRO,
          ahora: CODIGO_TTL_MS + 1,
        }),
      )
    ).code,
    "codigo_caducado",
  );
});

test("pedir otro código invalida el anterior", async () => {
  const e = nuevo();
  const primero = await crearCodigoDeVinculo(e, { vtuberId: 7 });
  await crearCodigoDeVinculo(e, { vtuberId: 7 });
  assert.equal(
    (await error(vincular(e, { codigo: primero.codigo, uuid: JUGADOR }))).code,
    "codigo_caducado",
  );
});

test("un pedido desde OTRA cuenta no anula el código de la primera (auditoría 2026-11-19)", async () => {
  const e = nuevo();
  // La VTuber pide su código desde el juego; otro jugador escribe `/vtd email <su correo>`.
  const suyo = await crearCodigoDeVinculo(e, { vtuberId: 7, uuid: JUGADOR });
  await crearCodigoDeVinculo(e, { vtuberId: 7, uuid: OTRO });
  assert.deepEqual(
    await vincular(e, { codigo: suyo.codigo, uuid: JUGADOR, jugador: "Luna" }),
    { vtuberId: 7 },
  );
});

test("una ficha, una cuenta: vincular otra reemplaza por los dos lados", async () => {
  const e = nuevo();
  await vinculado(e, 7, JUGADOR);
  await vinculado(e, 7, OTRO);
  assert.equal(await vinculoDeJugador(e, JUGADOR), null);
  assert.equal((await vinculoDeFicha(e, 7)).uuid, OTRO);
  await vinculado(e, 8, OTRO);
  assert.equal(await vinculoDeFicha(e, 7), null);
  assert.equal(await desvincular(e, { uuid: OTRO }), true);
  assert.equal(await vinculoDeFicha(e, 8), null);
});

test("entradas inválidas se rechazan con un código explicable", async () => {
  const e = nuevo();
  assert.equal(
    (await error(vincular(e, { codigo: "ABCDEFGH", uuid: "no-es-uuid" }))).code,
    "uuid_invalido",
  );
  assert.equal(
    (await error(vincular(e, { codigo: "ABC", uuid: JUGADOR }))).code,
    "codigo_invalido",
  );
  assert.equal((await error(sumarXp(e, lote({ mob: 5 })))).code, "sin_vinculo");
  await vinculado(e);
  assert.equal(
    (await error(sumarXp(e, lote({ trampa: 5 })))).code,
    "motivo_invalido",
  );
  assert.equal(
    (await error(sumarXp(e, lote({ mob: 1.5 })))).code,
    "payload_invalido",
  );
  assert.equal(
    (await error(sumarXp(e, lote({ mob: 0 })))).code,
    "payload_invalido",
  );
  assert.equal(
    (await error(sumarXp(e, lote({ mob: XP_POR_LOTE_MAX + 1 })))).code,
    "lote_excesivo",
  );
  assert.equal(
    (await error(sumarXp(e, lote({ mob: 5 }, { idLote: "x" })))).code,
    "payload_invalido",
  );
  assert.ok((await error(sumarXp(e, lote({ mob: 5 })))) === null);
  assert.ok(
    (await error(sumarXp(e, lote({ mob: 5 }, { uuid: OTRO })))) instanceof
      MinecraftError,
  );
});

test("un lote repetido no suma dos veces", async () => {
  const e = nuevo();
  await vinculado(e);
  const mismo = lote({ mob: 30, tiempo: 10 });
  const a = await sumarXp(e, mismo);
  const b = await sumarXp(e, mismo);
  assert.equal(a.sumado, 40);
  assert.equal(b.duplicado, true);
  assert.equal(await xpDeJuego(e, 7), 40);
});

test("el tope diario recorta el último lote y deja pasar al día siguiente", async () => {
  const e = nuevo();
  await vinculado(e);
  // Nivel 91: el tramo más alto (7.000), que es `XP_JUEGO_MAX_DIA`.
  const alto = { nivel: 91 };
  let sumado = 0;
  while (sumado < XP_JUEGO_MAX_DIA) {
    sumado += (await sumarXp(e, lote({ mob: 70 }, alto))).sumado;
  }
  assert.equal(sumado, XP_JUEGO_MAX_DIA);
  const topado = await sumarXp(e, lote({ mob: 70 }, alto));
  assert.equal(topado.sumado, 0);
  assert.equal(topado.hoy, XP_JUEGO_MAX_DIA);
  assert.equal(
    (await sumarXp(e, lote({ mob: 70 }, { ...alto, dia: "2026-10-08" })))
      .sumado,
    70,
  );
  assert.equal(await xpDeJuego(e, 7), XP_JUEGO_MAX_DIA + 70);
});

test("el cupo del día sale del tramo de nivel de la ficha", async () => {
  const e = nuevo();
  await vinculado(e);
  // Nivel 1-10: 300 al día, aunque el tramo más alto sea 7.000.
  let sumado = 0;
  while (sumado < 300) {
    sumado += (await sumarXp(e, lote({ mob: 70 }, { nivel: 5 }))).sumado;
  }
  assert.equal(sumado, 300);
  assert.equal((await sumarXp(e, lote({ mob: 70 }, { nivel: 5 }))).sumado, 0);
  // De 31 a 50 el cupo es 1.000: lo que ya gastó cuenta para ese tope, no se reinicia.
  let fin = await sumarXp(e, lote({ mob: 70 }, { nivel: 31 }));
  while (fin.hoy < 1_000) {
    fin = await sumarXp(e, lote({ mob: 70 }, { nivel: 31 }));
  }
  assert.equal(fin.hoy, 1_000);
  assert.equal(fin.topeDia, 1_000);
  assert.equal((await sumarXp(e, lote({ mob: 70 }, { nivel: 31 }))).sumado, 0);
});

test("la XP de entrega tiene su tope aparte y no resta del de siempre", async () => {
  const e = nuevo();
  await vinculado(e);
  let entrega = 0;
  while (entrega < XP_ENTREGA_MAX_DIA) {
    entrega += (await sumarXp(e, lote({ entrega: 100 }))).sumado;
  }
  assert.equal(entrega, XP_ENTREGA_MAX_DIA);
  assert.equal((await sumarXp(e, lote({ entrega: 100 }))).sumado, 0);
  // Topada la entrega, el resto de la XP del día sigue entera.
  const normal = await sumarXp(e, lote({ mob: 70 }));
  assert.equal(normal.sumado, 70);
  assert.equal(normal.hoy, 70);
  assert.equal(normal.entregaHoy, XP_ENTREGA_MAX_DIA);
  assert.equal(await xpDeJuego(e, 7), XP_ENTREGA_MAX_DIA + 70);
});

test("el tope de lo de siempre no se come la XP de entrega", async () => {
  const e = nuevo();
  await vinculado(e);
  // Nivel 91: el tramo más alto, así el bucle de abajo termina en `XP_JUEGO_MAX_DIA`.
  const alto = { nivel: 91 };
  let sumado = 0;
  while (sumado < XP_JUEGO_MAX_DIA) {
    sumado += (await sumarXp(e, lote({ mob: 70 }, alto))).sumado;
  }
  assert.equal((await sumarXp(e, lote({ entrega: 80 }))).sumado, 80);
});

test("un lote de entrega no se mezcla con otros motivos", async () => {
  const e = nuevo();
  await vinculado(e);
  assert.equal(
    (await error(sumarXp(e, lote({ entrega: 50, mob: 5 })))).code,
    "entrega_aparte",
  );
});

test("lotes concurrentes no pasan del tope", async () => {
  const e = nuevo();
  await vinculado(e);
  const resultados = await Promise.all(
    Array.from({ length: 10 }, () => sumarXp(e, lote({ jefe: 100 }))),
  );
  // Sin nivel de la ficha se usa el tramo más corto (300), nunca el más generoso.
  assert.equal(
    resultados.reduce((s, r) => s + r.sumado, 0),
    topeXpJuegoDia(1),
  );
});

test("desvincular corta la XP pero conserva la ganada", async () => {
  const e = nuevo();
  await vinculado(e);
  await sumarXp(e, lote({ logro: 50 }));
  assert.equal(await desvincular(e, { vtuberId: 7 }), true);
  assert.equal((await error(sumarXp(e, lote({ mob: 5 })))).code, "sin_vinculo");
  assert.equal(await xpDeJuego(e, 7), 50);
});

test("un código pedido desde el juego solo lo canjea la cuenta que lo pidió", async () => {
  const e = nuevo();
  const { codigo } = await crearCodigoDeVinculo(e, {
    vtuberId: 7,
    uuid: JUGADOR,
  });
  assert.equal(
    (await error(vincular(e, { codigo, uuid: OTRO }))).code,
    "codigo_caducado",
  );
  assert.deepEqual(await vincular(e, { codigo, uuid: JUGADOR }), {
    vtuberId: 7,
  });
});

test("/vtd email: espera de un minuto y topes por correo y por cuenta", async () => {
  const e = nuevo();
  const t0 = 1_000_000_000;
  assert.deepEqual(
    await envioDeCodigoPermitido(e, {
      email: "Luna@Example.com",
      uuid: JUGADOR,
      ahora: t0,
    }),
    { ok: true },
  );
  assert.equal(
    (
      await envioDeCodigoPermitido(e, {
        email: "luna@example.com",
        uuid: JUGADOR,
        ahora: t0 + 1000,
      })
    ).motivo,
    "espera",
  );
  for (let i = 1; i < ENVIOS.porCorreoDia; i += 1) {
    assert.equal(
      (
        await envioDeCodigoPermitido(e, {
          email: "luna@example.com",
          uuid: OTRO,
          ahora: t0 + i * ENVIOS.esperaMs + 1,
        })
      ).ok,
      true,
    );
  }
  assert.equal(
    (
      await envioDeCodigoPermitido(e, {
        email: "luna@example.com",
        uuid: OTRO,
        ahora: t0 + 99 * ENVIOS.esperaMs,
      })
    ).motivo,
    "tope_correo",
  );
  // Una cuenta que prueba correo tras correo también se topa.
  const f = nuevo();
  for (let i = 0; i < ENVIOS.porCuentaDia; i += 1) {
    await envioDeCodigoPermitido(f, {
      email: `x${i}@example.com`,
      uuid: JUGADOR,
      ahora: t0,
    });
  }
  assert.equal(
    (
      await envioDeCodigoPermitido(f, {
        email: "nuevo@example.com",
        uuid: JUGADOR,
        ahora: t0,
      })
    ).motivo,
    "tope_cuenta",
  );
  // Al día siguiente vuelve a poder.
  assert.equal(
    (
      await envioDeCodigoPermitido(f, {
        email: "nuevo@example.com",
        uuid: JUGADOR,
        ahora: t0 + 25 * 60 * 60 * 1000,
      })
    ).ok,
    true,
  );
});

test("un jugador de Bedrock (Floodgate: «.» delante y UUID de Xbox) vincula y guarda su nombre", async () => {
  const e = nuevo();
  const bedrock = "00000000-0000-0000-0009-01f2a3b4c5d6";
  const { codigo } = await crearCodigoDeVinculo(e, {
    vtuberId: 7,
    uuid: bedrock,
  });
  await vincular(e, { codigo, uuid: bedrock, jugador: ".Luna_Movil" });
  assert.equal((await vinculoDeFicha(e, 7)).jugador, ".Luna_Movil");
  assert.equal((await vinculoDeJugador(e, bedrock)).vtuberId, 7);
});

/* Cuentas sin verificar (servidor offline): UUID versión 3, derivado del nombre. */
const OFFLINE = "5c1f7a2e-9b3d-3e4f-8a1b-2c3d4e5f6a7b";
const RED_A = "a".repeat(32);
const RED_B = "b".repeat(32);

test("solo las cuentas offline (UUID v3) necesitan sesión", () => {
  assert.equal(requiereSesion(OFFLINE), true);
  assert.equal(requiereSesion(JUGADOR), false); // v4: premium verificada
  assert.equal(requiereSesion("00000000-0000-0000-0009-01f2a3b4c5d6"), false); // Floodgate (Bedrock)
});

test("offline: vincular abre sesión SOLO para esa red y vence a los SESION_DIAS", async () => {
  const e = nuevo();
  const t0 = 1_000_000_000_000;
  const { codigo } = await crearCodigoDeVinculo(e, {
    vtuberId: 7,
    uuid: OFFLINE,
    ahora: t0,
  });
  await vincular(e, { codigo, uuid: OFFLINE, red: RED_A, ahora: t0 });
  assert.equal(
    await sesionVigente(e, { uuid: OFFLINE, red: RED_A, ahora: t0 + 1000 }),
    true,
  );
  // Alguien con el mismo nombre (mismo UUID) desde otra red: no tiene sesión.
  assert.equal(
    await sesionVigente(e, { uuid: OFFLINE, red: RED_B, ahora: t0 + 1000 }),
    false,
  );
  assert.equal(
    await sesionVigente(e, {
      uuid: OFFLINE,
      red: RED_A,
      ahora: t0 + SESION_DIAS * 86_400_000 + 1,
    }),
    false,
  );
  // El vínculo sigue guardado: vuelve a pedir el código y entra sin perder la ficha.
  assert.equal((await vinculoDeJugador(e, OFFLINE)).vtuberId, 7);
});

test("offline sin red: no se gasta el código", async () => {
  const e = nuevo();
  const { codigo } = await crearCodigoDeVinculo(e, {
    vtuberId: 7,
    uuid: OFFLINE,
  });
  assert.equal(
    (await error(vincular(e, { codigo, uuid: OFFLINE }))).code,
    "falta_red",
  );
  assert.deepEqual(await vincular(e, { codigo, uuid: OFFLINE, red: RED_A }), {
    vtuberId: 7,
  });
});

test("desvincular borra también las sesiones", async () => {
  const e = nuevo();
  const { codigo } = await crearCodigoDeVinculo(e, {
    vtuberId: 7,
    uuid: OFFLINE,
  });
  await vincular(e, { codigo, uuid: OFFLINE, red: RED_A });
  await desvincular(e, { vtuberId: 7 });
  assert.equal(await sesionVigente(e, { uuid: OFFLINE, red: RED_A }), false);
});

test("/vtd email: tope por red aunque se cambie de nombre (cuenta) y de correo", async () => {
  const e = nuevo();
  const t0 = 2_000_000_000_000;
  for (let i = 0; i < ENVIOS.porRedDia; i += 1) {
    const uuid = `5c1f7a2e-9b3d-3e4f-8a1b-${String(i).padStart(12, "0")}`;
    assert.equal(
      (
        await envioDeCodigoPermitido(e, {
          email: `n${i}@example.com`,
          uuid,
          red: RED_A,
          ahora: t0,
        })
      ).ok,
      true,
    );
  }
  assert.equal(
    (
      await envioDeCodigoPermitido(e, {
        email: "otro@example.com",
        uuid: OFFLINE,
        red: RED_A,
        ahora: t0,
      })
    ).motivo,
    "tope_red",
  );
  assert.equal(
    (
      await envioDeCodigoPermitido(e, {
        email: "otro@example.com",
        uuid: OFFLINE,
        red: RED_B,
        ahora: t0,
      })
    ).ok,
    true,
  );
});

test("una sola red por cuenta: confirmar desde otra red cierra la sesión de la anterior", async () => {
  const e = nuevo();
  const t0 = 3_000_000_000_000;
  const a = await crearCodigoDeVinculo(e, {
    vtuberId: 7,
    uuid: OFFLINE,
    ahora: t0,
  });
  await vincular(e, { codigo: a.codigo, uuid: OFFLINE, red: RED_A, ahora: t0 });
  const b = await crearCodigoDeVinculo(e, {
    vtuberId: 7,
    uuid: OFFLINE,
    ahora: t0 + 1000,
  });
  await vincular(e, {
    codigo: b.codigo,
    uuid: OFFLINE,
    red: RED_B,
    ahora: t0 + 1000,
  });
  assert.equal(
    await sesionVigente(e, { uuid: OFFLINE, red: RED_B, ahora: t0 + 2000 }),
    true,
  );
  assert.equal(
    await sesionVigente(e, { uuid: OFFLINE, red: RED_A, ahora: t0 + 2000 }),
    false,
  );
});

test("XP por directo: sin tope diario (-1) y con retorno decreciente por tramo", () => {
  assert.equal(XP_DIRECTO_MAX_DIA, -1);
  assert.equal(xpDirectoDelTramo(0), XP_DIRECTO_POR_TRAMO);
  assert.equal(xpDirectoDelTramo(1), 4);
  let anterior = xpDirectoDelTramo(0);
  for (let n = 1; n < 200; n += 1) {
    const xp = xpDirectoDelTramo(n);
    assert.ok(
      xp <= anterior,
      `el tramo ${n} no puede valer más que el anterior`,
    );
    assert.ok(xp >= XP_DIRECTO_MINIMO, "nunca baja del mínimo");
    anterior = xp;
  }
  assert.ok(xpDirectoDelTramo(0) > xpDirectoDelTramo(10), "decrece de verdad");
  assert.equal(xpDirectoDelTramo(200), XP_DIRECTO_MINIMO);
});

test("premiar un directo: una vez por tramo, sin tope y sumado a la XP de la ficha", async () => {
  const e = nuevo();
  const t0 = Date.UTC(2026, 9, 7, 12, 0, 0);
  const tramo = DIRECTO_TRAMO_MIN * 60_000;
  const pagar = (ahora, vtuberId = 7) =>
    premiarDirecto(e, { vtuberId, plataforma: "twitch", dia: DIA, ahora });

  assert.equal(await pagar(t0), xpDirectoDelTramo(0));
  assert.equal(
    await pagar(t0 + 60_000),
    0,
    "mirar el mismo tramo otra vez no paga de nuevo",
  );
  assert.equal(await pagar(t0 + tramo), xpDirectoDelTramo(1));
  let total = xpDirectoDelTramo(0) + xpDirectoDelTramo(1);
  assert.equal(await xpDeJuego(e, 7), total);
  assert.deepEqual([...(await xpDeJuegoVarias(e, [7, 8]))], [[7, total]]);

  // Sin tope diario: cada tramo sigue pagando, cada vez menos, y nunca menos del mínimo.
  let anterior = xpDirectoDelTramo(1);
  for (let i = 2; i < 40; i += 1) {
    const pago = await pagar(t0 + tramo * i);
    assert.equal(pago, xpDirectoDelTramo(i));
    assert.ok(pago >= XP_DIRECTO_MINIMO, `el tramo ${i} paga menos del mínimo`);
    assert.ok(pago <= anterior, `el tramo ${i} paga más que el anterior`);
    anterior = pago;
    total += pago;
  }
  assert.equal(await xpDeJuego(e, 7), total);
  assert.ok(total > 50, "pasa del antiguo tope diario de 50");
  // Otra ficha tiene su propia cuenta de tramos.
  assert.equal(await pagar(t0, 8), XP_DIRECTO_POR_TRAMO);
});

test("la XP por directo NO gasta el tope diario de Minecraft", async () => {
  const e = nuevo();
  await vinculado(e);
  await premiarDirecto(e, {
    vtuberId: 7,
    plataforma: "kick",
    dia: DIA,
    ahora: Date.UTC(2026, 9, 7, 12),
  });
  const r = await sumarXp(e, lote({ mob: 100 }));
  assert.equal(r.sumado, 100);
  assert.equal(r.hoy, 100);
});

test("la XP de misiones y logros es ADICIONAL: no gasta el tope diario y no se recorta", async () => {
  const e = nuevo();
  await vinculado(e);
  const tope = topeXpJuegoDia(1);
  // Una misión de 1.500 XP supera el tope del nivel 1 y entra entera.
  const mision = await sumarXp(e, lote({ logro: 1500 }));
  assert.equal(mision.sumado, 1500);
  assert.equal(mision.hoy, 0);
  // El cupo del día sigue entero para jugar normal.
  const juego = await sumarXp(e, lote({ mob: tope + 50 }));
  assert.equal(juego.sumado, tope);
  assert.equal(juego.hoy, tope);
  // Un lote mixto separa las dos partes: la de juego se topa, la adicional pasa completa.
  const idLote = crypto.randomUUID();
  const mixto = await sumarXp(e, lote({ mob: 10, evento: 200 }, { idLote }));
  assert.equal(mixto.sumado, 200);
  assert.equal(mixto.hoy, tope);
  // Reintentar el mismo lote no suma dos veces.
  const repetido = await sumarXp(e, lote({ mob: 10, evento: 200 }, { idLote }));
  assert.equal(repetido.duplicado, true);
  assert.equal(repetido.sumado, 200);
  assert.equal(await xpDeJuego(e, 7), 1500 + tope + 200);
});
