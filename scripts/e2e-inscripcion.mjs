// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/**
 * PRUEBA DE PUNTA A PUNTA DE LA INSCRIPCIÓN, con un navegador de verdad contra el `next start` de verdad.
 *
 * Por qué existe: las tres veces que la gente no pudo inscribirse (Safari sin WebP, códigos imposibles de teclear, el
 * enlace del correo que abría una pestaña sin el nombre) los tests unitarios estaban en verde, porque cada pieza
 * funcionaba y lo roto era la unión. Esto hace lo que hace una persona: pide el código, lo lee del CORREO, rellena los
 * cinco pasos, sube dos imágenes y envía. Si alguien no podría inscribirse, el CI se pone rojo y no se despliega.
 *
 * Recorridos (a la vez, cada uno con su correo):
 *   · escritorio, tecleando el código del correo;
 *   · teléfono Android, con el botón del correo, que abre OTRA pestaña sin nada de lo escrito;
 *   · iPhone simulado: el lienzo no sabe codificar WebP (devuelve PNG), como Safari. Es Chromium con esa carencia, no
 *     Safari: no sustituye a probar en un iPhone;
 *   · conexión lenta: se escribe antes de que cargue el JavaScript de la página.
 *
 * Todo es local y desechable: base SQLite y servidor de correo propios en una carpeta temporal. No toca la red.
 *
 * Uso: npm run build && npm run e2e:inscripcion
 * Navegador: el Chrome instalado en la máquina (los runners de GitHub lo traen); otro, con `E2E_NAVEGADOR=/ruta`.
 */
import { spawn } from "node:child_process";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";

import { chromium, devices } from "playwright-core";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const NEXT_BIN = path.join(ROOT, "node_modules", "next", "dist", "bin", "next");
/** Lo que puede tardar cada acción. Un runner cargado es lento; más que esto es que se quedó atascado. */
const ESPERA_MS = 30_000;

const PERFIL = {
  modeler: "Quien hizo el modelo",
  hashtag: "#ArteDePrueba",
  height: "1,60 m",
  birthday: "12 de marzo",
  cardText: "Una historia de prueba.",
};
const GUSTOS = {
  favoriteFood: "Pizza",
  dislikedFood: "Brócoli",
  favoriteGame: "Ajedrez",
  favoriteSeries: "Una serie",
  favoriteMusic: "Rock",
  favoriteAnime: "Un anime",
  favoriteAnimal: "Gato",
  favoriteColor: "Verde",
};

const esperar = (ms) => new Promise((r) => setTimeout(r, ms));

/** Repite `leer` hasta que devuelva algo o se agote el tiempo. */
async function hasta(que, leer, tope = ESPERA_MS) {
  const limite = Date.now() + tope;
  while (Date.now() < limite) {
    const valor = await leer();
    if (valor) {
      return valor;
    }
    await esperar(200);
  }
  throw new Error(`se agotó la espera: ${que}`);
}

function puertoLibre() {
  return new Promise((resolve, reject) => {
    const servidor = net.createServer();
    servidor.on("error", reject);
    servidor.listen(0, "127.0.0.1", () => {
      const { port } = servidor.address();
      servidor.close(() => resolve(port));
    });
  });
}

/** El texto plano de un correo MIME, sin la codificación de transporte (quoted-printable o base64). */
function textoDelCorreo(crudo) {
  const parte =
    /content-type: text\/plain[\s\S]*?\r\n\r\n([\s\S]*?)(?:\r\n--|$)/i.exec(
      crudo,
    );
  if (!parte) {
    return "";
  }
  const cabecera = parte[0].slice(0, parte[0].indexOf("\r\n\r\n"));
  return /base64/i.test(cabecera)
    ? Buffer.from(parte[1], "base64").toString("utf8")
    : parte[1]
        .replace(/=\r\n/g, "")
        .replace(/=([0-9A-F]{2})/g, (_, hex) =>
          String.fromCharCode(Number.parseInt(hex, 16)),
        );
}

/** Un servidor SMTP mínimo: acepta todo y guarda los correos. */
async function servidorDeCorreo() {
  const correos = [];
  const servidor = net.createServer((socket) => {
    let pendiente = "";
    let cuerpo = null;
    let para = "";
    const decir = (linea) => socket.write(`${linea}\r\n`);
    socket.on("error", () => {});
    socket.on("data", (trozo) => {
      pendiente += trozo.toString("latin1");
      for (;;) {
        const fin = pendiente.indexOf("\r\n");
        if (fin < 0) {
          return;
        }
        const linea = pendiente.slice(0, fin);
        pendiente = pendiente.slice(fin + 2);
        if (cuerpo !== null) {
          if (linea === ".") {
            correos.push({ para, texto: textoDelCorreo(cuerpo) });
            cuerpo = null;
            decir("250 ok");
          } else {
            cuerpo += `${linea.replace(/^\.\./, ".")}\r\n`;
          }
        } else if (/^RCPT TO:/i.test(linea)) {
          para = /<([^>]*)>/.exec(linea)?.[1] ?? "";
          decir("250 ok");
        } else if (/^DATA/i.test(linea)) {
          cuerpo = "";
          decir("354 adelante");
        } else if (/^QUIT/i.test(linea)) {
          decir("221 adiós");
          socket.end();
        } else {
          decir("250 ok");
        }
      }
    });
    decir("220 prueba");
  });
  await new Promise((r) => servidor.listen(0, "127.0.0.1", r));
  return {
    puerto: servidor.address().port,
    cerrar: () => servidor.close(),
    recibido: (para, patron) =>
      hasta(`el correo a ${para}`, () => {
        const correo = correos.find(
          (c) => c.para === para && patron.test(c.texto),
        );
        return correo && patron.exec(correo.texto);
      }),
  };
}

/** El `next start` del build ya hecho, con la base y el correo de esta prueba. */
function arrancarWeb({ puerto, base, smtp }) {
  const proceso = spawn(
    process.execPath,
    [NEXT_BIN, "start", "--port", String(puerto)],
    {
      cwd: ROOT,
      env: {
        ...process.env,
        NODE_ENV: "production",
        SITE_URL: `http://localhost:${puerto}`,
        TURSO_DATABASE_URL: `file:${base}`,
        TURSO_AUTH_TOKEN: "",
        VTUBERDEX_MAIL: "smtp",
        VTUBERDEX_SMTP_HOST: "127.0.0.1",
        VTUBERDEX_SMTP_PORT: String(smtp),
      },
      stdio: ["ignore", "pipe", "pipe"],
      // Grupo propio: al terminar se mata el árbol entero (mismo motivo que en `verify-vercel-bundle.mjs`).
      detached: true,
    },
  );
  let salida = "";
  proceso.stdout.on("data", (d) => (salida += d));
  proceso.stderr.on("data", (d) => (salida += d));
  return {
    salida: () => salida,
    matar: () => {
      try {
        process.kill(-proceso.pid, "SIGKILL");
      } catch {
        /* ya no está */
      }
    },
  };
}

const boton = (pagina) =>
  pagina.locator("form[data-testid=inscripcion-form] button[type=submit]");
const campo = (pagina, nombre) => pagina.locator(`[data-campo=${nombre}]`);

/** Un PNG de verdad, dibujado por el propio navegador (no hace falta versionar imágenes). */
async function png(pagina, ancho, alto) {
  const base64 = await pagina.evaluate(
    ([w, h]) => {
      const lienzo = document.createElement("canvas");
      lienzo.width = w;
      lienzo.height = h;
      const ctx = lienzo.getContext("2d");
      ctx.fillStyle = "#7c3aed";
      ctx.fillRect(w * 0.2, h * 0.1, w * 0.6, h * 0.8);
      return lienzo.toDataURL("image/png").split(",")[1];
    },
    [ancho, alto],
  );
  return Buffer.from(base64, "base64");
}

async function subir(pagina, nombre, ancho, alto) {
  await pagina.getByTestId(`archivo-${nombre}`).setInputFiles({
    name: `${nombre}.png`,
    mimeType: "image/png",
    buffer: await png(pagina, ancho, alto),
  });
  await hasta(`subir ${nombre}`, async () => {
    const aviso = campo(pagina, nombre).locator("[role=alert]");
    if (await aviso.count()) {
      throw new Error(`${nombre}: ${await aviso.first().innerText()}`);
    }
    return /lista/i.test(
      await pagina.getByTestId(`estado-${nombre}`).innerText(),
    );
  });
}

async function rellenar(pagina, valores) {
  for (const [nombre, valor] of Object.entries(valores)) {
    await campo(pagina, nombre).fill(valor);
  }
}

/** Los pasos 3 a 5, iguales para todo el mundo. `nombre` solo si en esta pestaña no se escribió. */
async function completarFicha(pagina, nombre) {
  await campo(pagina, "languages").waitFor();
  if (nombre) {
    await campo(pagina, "name").fill(nombre);
  }
  await campo(pagina, "languages").locator("label").first().click();
  const redes = campo(pagina, "socials").locator("input");
  await redes.nth(0).fill("Twitch");
  // Sin `https://`, como lo escribe casi todo el mundo en el teléfono.
  await redes.nth(1).fill("twitch.tv/prueba");
  await boton(pagina).click();

  await campo(pagina, "modeler").waitFor();
  await subir(pagina, "imageId", 900, 1400);
  await subir(pagina, "logoId", 800, 400);
  await rellenar(pagina, PERFIL);
  await boton(pagina).click();

  await campo(pagina, "favoriteFood").waitFor();
  await rellenar(pagina, GUSTOS);
  await campo(pagina, "acepta").check();
  await boton(pagina).click();
  await pagina.getByTestId("inscripcion-enviada").waitFor();
}

async function pedirCodigo(pagina, web, { nombre, email }) {
  // Se escribe en cuanto se ve el campo, sin esperar a que la página cargue del todo: como una persona.
  await pagina.goto(`${web}/inscripcion`, { waitUntil: "commit" });
  await campo(pagina, "name").fill(nombre);
  await campo(pagina, "email").fill(email);
  await boton(pagina).click();
  await campo(pagina, "codigo").waitFor();
}

const RECORRIDOS = [
  {
    titulo: "escritorio, tecleando el código",
    contexto: {},
    async hacer({ pagina, web, correo, quien }) {
      await pedirCodigo(pagina, web, quien);
      const [, codigo] = await correo.recibido(quien.email, /#t=([\w-]+)/);
      await campo(pagina, "codigo").fill(codigo.toLowerCase());
      await boton(pagina).click();
      await completarFicha(pagina);
    },
  },
  {
    titulo: "Android, con el botón del correo (otra pestaña)",
    contexto: devices["Pixel 7"],
    async hacer({ pagina, web, correo, quien }) {
      await pedirCodigo(pagina, web, quien);
      const [enlace] = await correo.recibido(quien.email, /http\S+#t=[\w-]+/);
      const otra = await pagina.context().newPage();
      await otra.goto(enlace);
      await campo(otra, "codigo").waitFor();
      await boton(otra).click();
      await completarFicha(otra, quien.nombre);
    },
  },
  {
    titulo: "iPhone simulado (lienzo sin WebP)",
    contexto: devices["iPhone 15"],
    async preparar(contexto) {
      await contexto.addInitScript(() => {
        const original = HTMLCanvasElement.prototype.toBlob;
        HTMLCanvasElement.prototype.toBlob = function (listo, tipo, calidad) {
          original.call(
            this,
            listo,
            tipo === "image/webp" ? "image/png" : tipo,
            calidad,
          );
        };
      });
    },
    async hacer({ pagina, web, correo, quien }) {
      await pedirCodigo(pagina, web, quien);
      const [, codigo] = await correo.recibido(quien.email, /#t=([\w-]+)/);
      await campo(pagina, "codigo").fill(codigo);
      await boton(pagina).click();
      await completarFicha(pagina);
    },
  },
  {
    titulo: "conexión lenta, escribiendo antes de que cargue la página",
    contexto: devices["Pixel 7"],
    async preparar(contexto) {
      await contexto.route(/\.js(\?|$)/, async (ruta) => {
        await esperar(1500);
        await ruta.continue().catch(() => {});
      });
    },
    async hacer({ pagina, web, correo, quien }) {
      await pedirCodigo(pagina, web, quien);
      const [, codigo] = await correo.recibido(quien.email, /#t=([\w-]+)/);
      await campo(pagina, "codigo").fill(codigo);
      await boton(pagina).click();
      await completarFicha(pagina);
    },
  },
];

/** Lo que se veía al fallar: el paso y los avisos en pantalla. */
async function loQueSeVeia(contexto) {
  const partes = [];
  for (const pagina of contexto.pages()) {
    partes.push(
      await pagina
        .locator("[data-testid=inscripcion-paso], form [role=alert]")
        .allInnerTexts()
        .catch(() => []),
    );
  }
  return partes.flat().join(" | ").replace(/\s+/g, " ");
}

async function correr(navegador, recorrido, i, { web, correo }) {
  const contexto = await navegador.newContext({
    ...recorrido.contexto,
    locale: "es-CL",
  });
  contexto.setDefaultTimeout(ESPERA_MS);
  await recorrido.preparar?.(contexto);
  const errores = [];
  contexto.on("weberror", (e) => errores.push(e.error().message));
  const quien = { nombre: `Prueba ${i + 1}`, email: `prueba${i + 1}@example.com` };
  try {
    await recorrido.hacer({
      pagina: await contexto.newPage(),
      web,
      correo,
      quien,
    });
    // El acuse llega solo si la solicitud quedó guardada.
    await correo.recibido(quien.email, /recibimos/i);
    if (errores.length) {
      throw new Error(`errores de JavaScript: ${errores.join(" | ")}`);
    }
    return null;
  } catch (error) {
    return `${error.message.split("\n")[0]}\n    en pantalla: ${await loQueSeVeia(contexto)}`;
  } finally {
    await contexto.close();
  }
}

/** Lo que quedó en la base: una solicitud pendiente por recorrido, ningún rechazo y el embudo contado. */
function revisarBase(archivo) {
  const base = new DatabaseSync(archivo, { readOnly: true });
  const uno = (sql) => {
    try {
      return Number(base.prepare(sql).get().n);
    } catch {
      return 0; // la tabla se crea al primer apunte
    }
  };
  const n = RECORRIDOS.length;
  const cuentas = [
    [
      "solicitudes pendientes en la cola",
      uno(
        "SELECT COUNT(*) AS n FROM solicitud WHERE tipo = 'inscripcion' AND estado = 'pendiente'",
      ),
      n,
    ],
    [
      "envíos rechazados por el servidor",
      uno("SELECT COUNT(*) AS n FROM rechazo"),
      0,
    ],
    [
      "inscripciones enviadas en el embudo",
      uno(
        "SELECT SUM(n) AS n FROM embudo_inscripcion WHERE evento = 'enviada'",
      ),
      n,
    ],
    [
      "fallos o faltas en el embudo",
      uno(
        "SELECT SUM(n) AS n FROM embudo_inscripcion WHERE evento IN ('fallo', 'falta')",
      ),
      0,
    ],
  ];
  base.close();
  return cuentas;
}

async function main() {
  if (!fs.existsSync(path.join(ROOT, ".next", "BUILD_ID"))) {
    throw new Error("falta el build: corre antes `npm run build`");
  }
  const carpeta = fs.mkdtempSync(path.join(os.tmpdir(), "vtuberdex-e2e-"));
  const base = path.join(carpeta, "e2e.db");
  const correo = await servidorDeCorreo();
  const puerto = await puertoLibre();
  const web = `http://localhost:${puerto}`;
  const servidor = arrancarWeb({ puerto, base, smtp: correo.puerto });
  let navegador;
  let fallos = 0;
  const anotar = (ok, texto) => {
    fallos += ok ? 0 : 1;
    console.log(`${ok ? "✔" : "✖"} ${texto}`);
  };
  try {
    await hasta("que arranque la web", () =>
      fetch(`${web}/api/health`).then(
        (r) => r.ok,
        () => false,
      ),
    );
    navegador = await chromium.launch(
      process.env.E2E_NAVEGADOR
        ? { executablePath: process.env.E2E_NAVEGADOR }
        : { channel: "chrome" },
    );
    const resultados = await Promise.all(
      RECORRIDOS.map((r, i) => correr(navegador, r, i, { web, correo })),
    );
    resultados.forEach((motivo, i) =>
      anotar(
        !motivo,
        `inscribirse: ${RECORRIDOS[i].titulo}${motivo ? `\n    ${motivo}` : ""}`,
      ),
    );
    for (const [que, hay, debe] of revisarBase(base)) {
      anotar(hay === debe, `${que}: ${hay} (se esperaban ${debe})`);
    }
    if (fallos) {
      console.log(`\nsalida del servidor:\n${servidor.salida().slice(-3000)}`);
    }
  } finally {
    await navegador?.close();
    servidor.matar();
    correo.cerrar();
    fs.rmSync(carpeta, { recursive: true, force: true });
  }
  process.exitCode = fallos ? 1 : 0;
}

await main();
