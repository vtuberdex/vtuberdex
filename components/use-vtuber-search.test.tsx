/**
 * Qué imágenes pide el catálogo al hidratar. El servidor manda 8 cartas (no sabe el viewport) y el celular muestra 4:
 * bajar las otras 4 retrasa justo las que se están mirando.
 */
import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { useSingleSheet } from "@/components/use-single-sheet";
import { useVtuberSearch } from "@/components/use-vtuber-search";
import { DEFAULT_SEARCH } from "@/lib/query";
import { makeCard } from "@/test/fixtures";

const pedidas = vi.hoisted(() => [] as string[]);
vi.mock("@/components/card-texture/imagen", () => ({
  loadImage: (src: string) => {
    pedidas.push(src);
    return Promise.resolve(null);
  },
}));
vi.mock("@/components/card-texture/fabrica", () => ({ pregenerar: vi.fn() }));
vi.mock("@/lib/api", () => ({ api: { list: () => new Promise(() => undefined) } }));
vi.mock("next/navigation", () => {
  const params = new URLSearchParams();
  const router = { push: vi.fn(), replace: vi.fn(), prefetch: vi.fn() };
  return { useSearchParams: () => params, useRouter: () => router };
});

const inicial = {
  params: { ...DEFAULT_SEARCH, page: 1, perPage: 8 },
  respuesta: {
    items: Array.from({ length: 8 }, (_, i) =>
      makeCard({ id: i + 1, slug: `v-${i}`, images: { ...makeCard().images, character: `images/character/v-${i}.webp` } }),
    ),
    total: 8,
    page: 1,
    perPage: 8,
    pageCount: 1,
  },
} as unknown as NonNullable<Parameters<typeof useVtuberSearch>[0]>["inicial"];

const original = window.matchMedia;
const conAncho = (px: number) => {
  window.matchMedia = ((q: string) => ({
    matches: px <= Number(/max-width: (\d+)px/.exec(q)?.[1] ?? 0),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  })) as unknown as typeof window.matchMedia;
};
const personajes = () => new Set(pedidas.filter((u) => u.includes("character")).map((u) => /v-\d/.exec(u)?.[0]));

const abrirCatalogo = async () => {
  renderHook(() => {
    const una = useSingleSheet();
    return useVtuberSearch({ perPage: una ? 4 : 8, inicial });
  });
  await act(() => new Promise((r) => setTimeout(r, 20)));
};

describe("imágenes que pide el catálogo al abrir", () => {
  beforeEach(() => {
    pedidas.length = 0;
  });
  afterEach(() => {
    window.matchMedia = original;
  });

  it("en celular, solo las de las 4 cartas de su hoja", async () => {
    conAncho(412);
    await abrirCatalogo();
    expect(personajes()).toEqual(new Set(["v-0", "v-1", "v-2", "v-3"]));
  });

  it("en escritorio, las de las 8 del libro", async () => {
    conAncho(1280);
    await abrirCatalogo();
    expect(personajes().size).toBe(8);
  });
});
