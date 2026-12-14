// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const peticion = vi.hoisted(() => ({
  cookie: undefined as string | undefined,
  acepta: null as string | null,
}));

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (nombre: string) =>
      nombre === "vtuberdex_idioma" && peticion.cookie !== undefined
        ? { value: peticion.cookie }
        : undefined,
  }),
  headers: async () => ({
    get: (nombre: string) =>
      nombre === "accept-language" ? peticion.acepta : null,
  }),
}));

import { diccionarioInicial, localeDePeticion } from "./servidor";

describe("localeDePeticion", () => {
  beforeEach(() => {
    peticion.cookie = undefined;
    peticion.acepta = null;
  });

  it("la cookie del selector manda sobre Accept-Language", async () => {
    peticion.cookie = "es";
    peticion.acepta = "ja";
    expect(await localeDePeticion()).toBe("es");
  });

  it("sin cookie, Accept-Language; una cookie basura se ignora", async () => {
    peticion.acepta = "fr, ja-JP;q=0.9";
    expect(await localeDePeticion()).toBe("ja");
    peticion.cookie = "<script>";
    expect(await localeDePeticion()).toBe("ja");
  });

  it("sin nada soportado, español", async () => {
    peticion.acepta = "de";
    expect(await localeDePeticion()).toBe("es");
  });
});

describe("diccionarioInicial", () => {
  it("manda el diccionario de en/ja y nada para el español", async () => {
    expect(await diccionarioInicial("es")).toBeUndefined();
    expect(await diccionarioInicial("en")).toBeDefined();
    expect(await diccionarioInicial("ja")).toBeDefined();
  });
});
