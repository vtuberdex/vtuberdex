// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/**
 * Lo que Gmail y Outlook miran en el DNS antes de decidir si un correo va a la bandeja, a spam o a ninguna parte.
 * Requisitos: https://support.google.com/mail/answer/81126 . `dns` se inyecta para probarlo sin red.
 */
import { createPublicKey } from "node:crypto";

const NO_EXISTE = new Set(["ENOTFOUND", "ENODATA"]);

/** `[]` si el registro no existe; cualquier otro fallo se lanza, para no confundir «no contestó» con «falta». */
async function pedir(consulta) {
  try {
    return await consulta();
  } catch (error) {
    if (NO_EXISTE.has(error.code)) {
      return [];
    }
    throw error;
  }
}

const etiqueta = (registro, nombre) => new RegExp(`(?:^|;)\\s*${nombre}\\s*=\\s*([^;]*)`, "i").exec(registro)?.[1].trim();

function revisarSpf(registros) {
  const spf = registros.filter((t) => /^v=spf1(\s|$)/i.test(t));
  if (spf.length !== 1) {
    return ["mal", spf.length ? `hay ${spf.length} registros y solo puede haber uno: así no vale ninguno` : "no hay registro"];
  }
  if (/\s[+?]?all\b/i.test(spf[0]) || !/\s[-~]all\b/i.test(spf[0])) {
    return ["mal", `deja enviar a cualquiera (debe terminar en -all o ~all): ${spf[0]}`];
  }
  return ["bien", spf[0]];
}

function revisarDkim(registros) {
  const dkim = registros.find((t) => /(?:^|;)\s*p\s*=/i.test(t));
  if (!dkim) {
    return ["mal", "no hay clave pública"];
  }
  const p = etiqueta(dkim, "p").replace(/\s+/g, "");
  if (!p) {
    return ["mal", "la clave está revocada (p= vacío)"];
  }
  try {
    const bits = createPublicKey({ key: Buffer.from(p, "base64"), format: "der", type: "spki" }).asymmetricKeyDetails.modulusLength;
    return bits >= 2048 ? ["bien", `clave de ${bits} bits`] : ["aviso", `clave de ${bits} bits: se recomiendan 2048`];
  } catch {
    return ["mal", "la clave no se puede leer: puede estar cortada"];
  }
}

function revisarDmarc(registros) {
  const dmarc = registros.filter((t) => /^v=DMARC1/i.test(t));
  if (dmarc.length !== 1) {
    return ["mal", dmarc.length ? "hay más de un registro" : "no hay registro"];
  }
  const politica = etiqueta(dmarc[0], "p");
  const avisos = [
    (!politica || /^none$/i.test(politica)) && "no protege (p=none)",
    !etiqueta(dmarc[0], "rua") && "sin rua=: no llega ningún informe de quién rechaza los correos",
  ].filter(Boolean);
  return avisos.length ? ["aviso", `${avisos.join("; ")}: ${dmarc[0]}`] : ["bien", dmarc[0]];
}

async function revisarInverso(ip, dominio, dns) {
  const [nombre] = await pedir(() => dns.reverse(ip));
  if (!nombre) {
    return ["mal", "no tiene: Gmail lo exige"];
  }
  if (!(await pedir(() => dns.resolve4(nombre))).includes(ip)) {
    return ["mal", `${nombre} no vuelve a ${ip}: Gmail exige que coincidan`];
  }
  return nombre === dominio || nombre.endsWith(`.${dominio}`) ? ["bien", nombre] : ["aviso", `${nombre} es el genérico del proveedor`];
}

/** Lista de `{ clave, nivel: "bien" | "aviso" | "mal", detalle }`. Las IP que envían salen del propio SPF. */
export async function revisarDnsDelCorreo({ dominio, selector = "mail", dns }) {
  const txt = async (nombre) => (await pedir(() => dns.resolveTxt(nombre))).map((trozos) => trozos.join(""));
  const raiz = await txt(dominio);
  const mx = await pedir(() => dns.resolveMx(dominio));
  const filas = [
    ["SPF", revisarSpf(raiz)],
    ["DKIM", revisarDkim(await txt(`${selector}._domainkey.${dominio}`))],
    ["DMARC", revisarDmarc(await txt(`_dmarc.${dominio}`))],
    ["MX", mx.length ? ["bien", mx.map((m) => m.exchange).join(", ")] : ["aviso", "no hay: nadie puede responder y los rebotes se pierden"]],
  ];
  const ips = raiz.filter((t) => /^v=spf1/i.test(t)).flatMap((t) => [...t.matchAll(/\sip4:([\d.]+)(?=\s|$)/gi)].map((m) => m[1]));
  for (const ip of new Set(ips)) {
    filas.push([`Nombre inverso ${ip}`, await revisarInverso(ip, dominio, dns)]);
  }
  return filas.map(([clave, [nivel, detalle]]) => ({ clave, nivel, detalle }));
}
