import { describe, expect, it } from "vitest";

import { versionDelBuild } from "./version-build.mjs";

/** Un git falso que responde según el primer argumento. */
const gitFalso =
  (respuestas: Record<string, string | null>) => (args: string[]) =>
    respuestas[args[0]] ?? null;

describe("versionDelBuild", () => {
  it("usa la etiqueta v* exacta del commit", () => {
    const git = gitFalso({ describe: "v1.2.87", "rev-parse": "a0db5dc" });
    expect(versionDelBuild({ env: {}, git })).toBe("v1.2.87");
  });

  it("sin etiqueta usa el commit corto", () => {
    const git = gitFalso({ describe: null, "rev-parse": "a0db5dc" });
    expect(versionDelBuild({ env: {}, git })).toBe("a0db5dc");
  });

  it("VTUBERDEX_VERSION manda sobre git", () => {
    const git = gitFalso({ describe: "v1.2.87" });
    expect(
      versionDelBuild({ env: { VTUBERDEX_VERSION: " v9.9.9 " }, git }),
    ).toBe("v9.9.9");
  });

  it("sin git ni variable no hay versión", () => {
    expect(versionDelBuild({ env: {}, git: () => null })).toBeNull();
  });

  it("pide solo etiquetas v* del commit actual", () => {
    const llamadas: string[][] = [];
    versionDelBuild({
      env: {},
      git: (args) => {
        llamadas.push(args);
        return "v1.0.0";
      },
    });
    expect(llamadas[0]).toEqual([
      "describe",
      "--tags",
      "--exact-match",
      "--match",
      "v*",
      "HEAD",
    ]);
  });
});
