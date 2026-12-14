// @vitest-environment node
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import {
  escribirDentroDe,
  estaDentroDe,
  leerTextoDentroDe,
} from "./archivo-sin-enlaces.mjs";
import { guardarConfiguracion, leerConfiguracion } from "./minecraft-admin.mjs";
import { leerRegistro } from "./minecraft-plugins.mjs";

let tmp: string;
let raiz: string;
let fuera: string;

beforeEach(async () => {
  tmp = await fs.mkdtemp(path.join(os.tmpdir(), "sin-enlaces-"));
  raiz = path.join(tmp, "servidor");
  fuera = path.join(tmp, "secreto");
  await fs.mkdir(path.join(raiz, "plugins", "Foo"), { recursive: true });
  await fs.mkdir(path.join(raiz, "logs"), { recursive: true });
  await fs.mkdir(fuera, { recursive: true });
  await fs.writeFile(path.join(fuera, "vtuberdex.env"), "CLAVE=no-se-ve\n");
});

afterEach(async () => {
  await fs.rm(tmp, { recursive: true, force: true });
});

describe("estaDentroDe", () => {
  it("acepta la raíz y lo de debajo; rechaza lo de fuera", () => {
    expect(estaDentroDe("/srv/mc", "/srv/mc")).toBe(true);
    expect(estaDentroDe("/srv/mc", "/srv/mc/plugins/a.yml")).toBe(true);
    expect(estaDentroDe("/srv/mc", "/srv/mc-otro/a.yml")).toBe(false);
    expect(estaDentroDe("/srv/mc", "/etc/passwd")).toBe(false);
  });
});

describe("leer y escribir sin seguir enlaces", () => {
  it("lee y escribe un archivo normal", async () => {
    const ruta = path.join(raiz, "plugins", "Foo", "config.yml");
    await escribirDentroDe(raiz, ruta, "a: 1\n");
    await escribirDentroDe(raiz, ruta, "b\n");
    expect(await leerTextoDentroDe(raiz, ruta)).toBe("b\n");
  });

  it("no lee a través de un archivo enlazado", async () => {
    const ruta = path.join(raiz, "plugins", "Foo", "config.yml");
    await fs.symlink(path.join(fuera, "vtuberdex.env"), ruta);
    await expect(leerTextoDentroDe(raiz, ruta)).rejects.toMatchObject({ code: "ELOOP" });
  });

  it("no escribe a través de un archivo enlazado ni vacía el de fuera", async () => {
    const ruta = path.join(raiz, "server.properties");
    await fs.symlink(path.join(fuera, "vtuberdex.env"), ruta);
    await expect(escribirDentroDe(raiz, ruta, "pisado")).rejects.toMatchObject({ code: "ELOOP" });
    expect(await fs.readFile(path.join(fuera, "vtuberdex.env"), "utf8")).toBe("CLAVE=no-se-ve\n");
  });

  it("no sigue una carpeta enlazada hacia fuera", async () => {
    await fs.symlink(fuera, path.join(raiz, "plugins", "Malo"));
    const ruta = path.join(raiz, "plugins", "Malo", "vtuberdex.env");
    await expect(leerTextoDentroDe(raiz, ruta)).rejects.toMatchObject({
      code: "FUERA_DE_LA_CARPETA",
    });
    await expect(escribirDentroDe(raiz, ruta, "pisado")).rejects.toMatchObject({
      code: "FUERA_DE_LA_CARPETA",
    });
    expect(await fs.readFile(path.join(fuera, "vtuberdex.env"), "utf8")).toBe("CLAVE=no-se-ve\n");
  });

  it("no crea carpetas a través de un enlace", async () => {
    await fs.symlink(fuera, path.join(raiz, "plugins", "Malo"));
    const ruta = path.join(raiz, "plugins", "Malo", "nueva", "x.yml");
    await expect(escribirDentroDe(raiz, ruta, "x")).rejects.toMatchObject({
      code: "FUERA_DE_LA_CARPETA",
    });
    await expect(fs.stat(path.join(fuera, "nueva"))).rejects.toMatchObject({ code: "ENOENT" });
  });
});

describe("el panel no lee ni escribe a través de enlaces", () => {
  it("leerConfiguracion responde 400 con un yml enlazado", async () => {
    await fs.symlink(
      path.join(fuera, "vtuberdex.env"),
      path.join(raiz, "plugins", "Foo", "config.yml"),
    );
    const r = await leerConfiguracion({ tipo: "plugin", archivo: "Foo/config.yml", dir: raiz });
    expect(r).toMatchObject({ ok: false, status: 400 });
    expect(JSON.stringify(r)).not.toContain("no-se-ve");
  });

  it("guardarConfiguracion responde 400 con un server.properties enlazado", async () => {
    await fs.symlink(path.join(fuera, "vtuberdex.env"), path.join(raiz, "server.properties"));
    const r = await guardarConfiguracion({
      tipo: "servidor",
      contenido: "motd=hola\n",
      dir: raiz,
      rol: "admin",
    });
    expect(r).toMatchObject({ ok: false, status: 400 });
    expect(await fs.readFile(path.join(fuera, "vtuberdex.env"), "utf8")).toBe("CLAVE=no-se-ve\n");
  });

  it("leerRegistro no lee un latest.log enlazado", async () => {
    await fs.symlink(path.join(fuera, "vtuberdex.env"), path.join(raiz, "logs", "latest.log"));
    const r = await leerRegistro({ dir: raiz });
    expect(r.ok).toBe(false);
    expect(JSON.stringify(r)).not.toContain("no-se-ve");
  });
});
