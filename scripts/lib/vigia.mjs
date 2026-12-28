// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/**
 * Lo que mira el vigía de la VPS (`scripts/vigilar.mjs`) y cuándo avisa. Cada revisión devuelve
 * `{ clave, ok, detalle, hacer?, seguidas? }`; `ok: null` es «no lo pude revisar», que no avisa ni da nada por resuelto.
 *
 * Solo módulos de Node: si `node_modules` está roto, es justo cuando hay que avisar.
 */
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, statSync, statfsSync } from "node:fs";
import { join } from "node:path";
import { connect } from "node:tls";

const MINUTO = 60 * 1000;
const HORA = 60 * MINUTO;
const DIA = 24 * HORA;
/** Un problema que sigue se recuerda cada tanto: con un solo aviso es fácil perderlo; con uno por vuelta, silenciarlo. */
const RECORDAR_CADA = 12 * HORA;

const AGENTE = "vtuberdex-vigia/1.0";
const gb = (bytes) => `${(bytes / 1024 ** 3).toFixed(1)} GB`;

/** Compara lo que se ve con lo que ya se avisó. Pura: devuelve los avisos y el estado para la vuelta siguiente. */
export function decidir(estado, revisiones, ahora) {
  const nuevo = {};
  const avisos = [];
  for (const r of revisiones) {
    const antes = estado[r.clave];
    if (r.ok === null) {
      if (antes) {
        nuevo[r.clave] = antes;
      }
      continue;
    }
    if (r.ok) {
      if (antes?.avisado) {
        avisos.push({ ...r, tipo: "vuelve", duracion: ahora - antes.desde });
      }
      continue;
    }
    const actual = { desde: antes?.desde ?? ahora, vueltas: (antes?.vueltas ?? 0) + 1, avisado: antes?.avisado ?? null };
    if (!actual.avisado && actual.vueltas >= (r.seguidas ?? 1)) {
      avisos.push({ ...r, tipo: "falla" });
      actual.avisado = ahora;
    } else if (actual.avisado && ahora - actual.avisado >= RECORDAR_CADA) {
      avisos.push({ ...r, tipo: "sigue", duracion: ahora - actual.desde });
      actual.avisado = ahora;
    }
    nuevo[r.clave] = actual;
  }
  return { estado: nuevo, avisos };
}

function duracion(ms) {
  if (ms < HORA) {
    return `${Math.max(1, Math.round(ms / MINUTO))} min`;
  }
  return ms < 2 * DIA ? `${Math.round(ms / HORA)} h` : `${Math.round(ms / DIA)} días`;
}

export function textoDelAviso(avisos) {
  return avisos
    .map((a) => {
      if (a.tipo === "vuelve") {
        return `✅ **${a.clave}**: resuelto tras ${duracion(a.duracion)}.`;
      }
      const cola = a.tipo === "sigue" ? ` (sigue así desde hace ${duracion(a.duracion)})` : "";
      return `🔴 **${a.clave}**: ${a.detalle}${cola}${a.hacer ? `\n   ${a.hacer}` : ""}`;
    })
    .join("\n");
}

/** La web y su catálogo. `seguidas: 2` porque publicar reinicia el servicio unos segundos. */
export async function revisarWeb({ clave, url }) {
  const base = { clave, seguidas: 2, hacer: "Mira: journalctl -u vtuberdex -n 50" };
  try {
    const r = await fetch(url, { headers: { "user-agent": AGENTE }, signal: AbortSignal.timeout(10_000) });
    if (!r.ok) {
      return { ...base, ok: false, detalle: `${url} responde ${r.status}` };
    }
    const { vtubers } = await r.json();
    return vtubers > 0
      ? { ...base, ok: true, detalle: `${vtubers} fichas` }
      : { ...base, ok: false, detalle: "la web responde pero el catálogo está vacío" };
  } catch (error) {
    return { ...base, ok: false, detalle: `${url} no responde (${error.cause?.code ?? error.message})` };
  }
}

export function revisarServicio(nombre) {
  const r = spawnSync("systemctl", ["is-active", nombre], { encoding: "utf8" });
  const base = { clave: `servicio ${nombre}`, seguidas: 2, hacer: `Mira: systemctl status ${nombre}` };
  if (r.error) {
    return { ...base, ok: null, detalle: r.error.message };
  }
  const estado = r.stdout.trim();
  return { ...base, ok: estado === "active", detalle: `está «${estado || "desconocido"}»` };
}

export function revisarDisco(ruta) {
  const base = { clave: `disco ${ruta}`, hacer: "Mira qué ocupa: sudo du -xh / --max-depth=3 | sort -h | tail -20" };
  try {
    const { bavail, blocks, bsize } = statfsSync(ruta);
    const libre = bavail * bsize;
    const parte = bavail / blocks;
    return { ...base, ok: parte > 0.1 && libre > 3 * 1024 ** 3, detalle: `quedan ${gb(libre)} (${Math.round(parte * 100)} %)` };
  } catch (error) {
    return { ...base, ok: null, detalle: error.message };
  }
}

/** certbot renueva a 30 días: con 14 o menos, la renovación lleva dos semanas fallando. */
export function revisarCertificado(host, ahora = Date.now()) {
  const base = { clave: `certificado ${host}`, seguidas: 2, hacer: "Prueba: sudo certbot renew --dry-run" };
  return new Promise((resolver) => {
    const fin = (r) => {
      socket.destroy();
      resolver({ ...base, ...r });
    };
    const socket = connect({ host, port: 443, servername: host, timeout: 10_000 }, () => {
      const dias = Math.floor((Date.parse(socket.getPeerCertificate().valid_to) - ahora) / DIA);
      fin({ ok: dias > 14, detalle: `vence en ${dias} días` });
    });
    socket.on("timeout", () => fin({ ok: false, detalle: "no responde por HTTPS" }));
    socket.on("error", (e) => fin({ ok: false, detalle: `HTTPS falla (${e.code ?? e.message})` }));
  });
}

/** Lee `ultimo.json` de `respaldo-db.mjs`. Con una copia cada 6 h, 26 h son cuatro intentos perdidos. */
export function revisarRespaldo({ carpeta, ahora = Date.now() }) {
  const base = { clave: "respaldo", hacer: "Mira: journalctl -u vtuberdex-respaldo -n 30" };
  let u;
  try {
    u = JSON.parse(readFileSync(join(carpeta, "ultimo.json"), "utf8"));
  } catch {
    return { ...base, ok: false, detalle: `no hay ningún respaldo anotado en ${carpeta}` };
  }
  const edad = u.ultimoBueno ? ahora - Date.parse(u.ultimoBueno) : Infinity;
  const ultimo = u.ultimoBueno ? `el último bueno tiene ${duracion(edad)}` : "no hay ninguno bueno";
  if (!u.ok) {
    return { ...base, ok: false, detalle: `falló: ${u.error}; ${ultimo}` };
  }
  if (edad > 26 * HORA) {
    return { ...base, ok: false, detalle: `dejó de correr: ${ultimo}` };
  }
  if (u.remoto && !u.remoto.ok) {
    return { ...base, ok: false, detalle: `la copia de fuera falló: ${u.remoto.error}` };
  }
  return { ...base, ok: true, detalle: `${ultimo}${u.remoto ? ", también fuera de la VPS" : ", solo en este disco"}` };
}

/** Lo que `lib/errores-app.mjs` anotó en los últimos 15 minutos. */
export function revisarErrores({ archivo, ahora = Date.now() }) {
  const base = { clave: "errores de la web", hacer: "Detalle: journalctl -u vtuberdex --since -30min" };
  let texto = "";
  try {
    texto = readFileSync(archivo, "utf8");
  } catch (error) {
    if (error.code !== "ENOENT") {
      return { ...base, ok: null, detalle: error.message };
    }
  }
  const cuenta = new Map();
  for (const linea of texto.split("\n")) {
    try {
      const { cuando, mensaje } = JSON.parse(linea);
      if (ahora - Date.parse(cuando) < 15 * MINUTO) {
        cuenta.set(mensaje, (cuenta.get(mensaje) ?? 0) + 1);
      }
    } catch {
      // línea vacía o a medio escribir
    }
  }
  const total = [...cuenta.values()].reduce((a, n) => a + n, 0);
  // Un correo que no sale es alguien esperando su código: con uno basta.
  const sinCorreo = [...cuenta.keys()].some((m) => /no se pudo enviar/i.test(m));
  const peores = [...cuenta].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([m, n]) => `«${m.slice(0, 160)}» ×${n}`);
  return { ...base, ok: total < 5 && !sinCorreo, detalle: total ? `${total} en 15 min: ${peores.join("; ")}` : "ninguno en 15 min" };
}

/** `web.fallido` se queda escrito para siempre: solo importa si es más nuevo que lo último publicado bien. */
export function revisarDespliegue({ carpeta }) {
  const base = { clave: "publicación", hacer: "Mira: journalctl -u vtuberdex-autodeploy -n 80. Sigue en línea la versión anterior." };
  const fallido = join(carpeta, "web.fallido");
  const bueno = join(carpeta, "web.desplegado");
  if (!existsSync(fallido) || (existsSync(bueno) && statSync(bueno).mtimeMs >= statSync(fallido).mtimeMs)) {
    return { ...base, ok: true, detalle: "la última salió bien" };
  }
  return { ...base, ok: false, detalle: `no se pudo publicar ${readFileSync(fallido, "utf8").slice(0, 7)}` };
}

/** Correos atascados en Exim. Ver la cola exige estar en el grupo `Debian-exim`; sin él, «no lo pude revisar». */
export function revisarColaDeCorreo() {
  const base = { clave: "cola de correo", seguidas: 3, hacer: "Mira: sudo exim4 -bp; sudo tail -50 /var/log/exim4/mainlog" };
  const r = spawnSync("/usr/sbin/exim4", ["-bpc"], { encoding: "utf8" });
  const n = Number.parseInt(r.stdout, 10);
  if (r.error || r.status !== 0 || Number.isNaN(n)) {
    return { ...base, ok: null, detalle: "sin permiso para ver la cola (sudo usermod -aG Debian-exim madkoding)" };
  }
  return { ...base, ok: n <= 10, detalle: `${n} correos en espera` };
}
