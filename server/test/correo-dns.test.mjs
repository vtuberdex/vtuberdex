// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/** Comprobador del DNS del correo, con un DNS de mentira: un registro mal puesto deja los códigos en spam. */
import assert from "node:assert/strict";
import { generateKeyPairSync } from "node:crypto";
import { test } from "node:test";

import { revisarDnsDelCorreo } from "../../scripts/lib/correo-dns.mjs";

const clave = (bits) => generateKeyPairSync("rsa", { modulusLength: bits }).publicKey.export({ type: "spki", format: "der" }).toString("base64");
const P2048 = clave(2048);

const BIEN = {
  txt: {
    "ejemplo.com": ["google-site-verification=x", "v=spf1 ip4:192.0.2.10 include:_spf.mx.cloudflare.net -all"],
    "mail._domainkey.ejemplo.com": [`v=DKIM1; k=rsa; p=${P2048}`],
    "_dmarc.ejemplo.com": ["v=DMARC1; p=quarantine; rua=mailto:dmarc@ejemplo.com"],
  },
  mx: { "ejemplo.com": [{ exchange: "route1.mx.cloudflare.net", priority: 1 }] },
  ptr: { "192.0.2.10": ["mail.ejemplo.com"] },
  a: { "mail.ejemplo.com": ["192.0.2.10"] },
};
const revisar = (cambios = {}) => {
  const d = { ...BIEN, ...cambios, txt: { ...BIEN.txt, ...cambios.txt } };
  const de = (tabla) => async (k) => {
    if (!tabla[k]) {
      throw Object.assign(new Error("no hay"), { code: "ENOTFOUND" });
    }
    return tabla[k];
  };
  const dns = { resolveTxt: async (k) => (await de(d.txt)(k)).map((t) => [t]), resolveMx: de(d.mx), reverse: de(d.ptr), resolve4: de(d.a) };
  return revisarDnsDelCorreo({ dominio: "ejemplo.com", dns });
};
const nivel = async (clave, cambios) => (await revisar(cambios)).find((r) => r.clave === clave).nivel;

test("con todo bien puesto no hay nada que corregir", async () => {
  assert.deepEqual((await revisar()).filter((r) => r.nivel !== "bien"), []);
});

test("SPF: dos registros, ninguno o abierto a cualquiera es un fallo", async () => {
  const spf = (...r) => ({ txt: { "ejemplo.com": r } });
  assert.equal(await nivel("SPF", spf("v=spf1 ip4:192.0.2.10 -all", "v=spf1 include:_spf.mx.cloudflare.net ~all")), "mal");
  assert.equal(await nivel("SPF", spf("otra cosa")), "mal");
  assert.equal(await nivel("SPF", spf("v=spf1 ip4:192.0.2.10 +all")), "mal");
});

test("DKIM: falta, está revocada o es corta", async () => {
  const dkim = (t) => ({ txt: { "mail._domainkey.ejemplo.com": t } });
  assert.equal(await nivel("DKIM", dkim(undefined)), "mal");
  assert.equal(await nivel("DKIM", dkim(["v=DKIM1; p="])), "mal");
  assert.equal(await nivel("DKIM", dkim([`v=DKIM1; p=${clave(1024)}`])), "aviso");
  assert.equal(await nivel("DKIM", dkim(["v=DKIM1; p=esto-no-es-una-clave"])), "mal");
});

test("DMARC: falta es un fallo; sin informes o sin política, un aviso", async () => {
  const dmarc = (t) => ({ txt: { "_dmarc.ejemplo.com": t } });
  assert.equal(await nivel("DMARC", dmarc(undefined)), "mal");
  assert.equal(await nivel("DMARC", dmarc(["v=DMARC1; p=none; rua=mailto:a@b.c"])), "aviso");
  assert.equal(await nivel("DMARC", dmarc(["v=DMARC1; p=quarantine"])), "aviso");
});

test("sin MX nadie puede responder ni llegan los rebotes", async () => {
  assert.equal(await nivel("MX", { mx: {} }), "aviso");
});

test("el nombre inverso: sin él es un fallo, si no vuelve a la misma IP también, y uno genérico es un aviso", async () => {
  const c = "Nombre inverso 192.0.2.10";
  assert.equal(await nivel(c, { ptr: {} }), "mal");
  assert.equal(await nivel(c, { a: { "mail.ejemplo.com": ["198.51.100.1"] } }), "mal");
  assert.equal(await nivel(c, { ptr: { "192.0.2.10": ["vmi1.proveedor.net"] }, a: { "vmi1.proveedor.net": ["192.0.2.10"] } }), "aviso");
});

test("un DNS que no contesta no se confunde con un registro que falta", async () => {
  const dns = { resolveTxt: async () => { throw Object.assign(new Error("tarde"), { code: "ETIMEOUT" }); } };
  await assert.rejects(revisarDnsDelCorreo({ dominio: "ejemplo.com", dns }), /tarde/);
});
