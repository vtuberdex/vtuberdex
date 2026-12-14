// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { advanceFlip } from "@/components/card-binder-layout";
import { BINDER } from "@/components/card3d-config";
import { prefiereMenosMovimiento } from "@/lib/menos-movimiento";

describe("prefers-reduced-motion", () => {
  it("lee la preferencia del sistema", () => {
    const original = window.matchMedia;
    window.matchMedia = vi.fn().mockReturnValue({
      matches: true,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    }) as unknown as typeof window.matchMedia;
    try {
      expect(prefiereMenosMovimiento()).toBe(true);
      expect(window.matchMedia).toHaveBeenCalledWith(
        "(prefers-reduced-motion: reduce)",
      );
    } finally {
      window.matchMedia = original;
    }
  });

  it("el giro de página llega de una vez a su tope", () => {
    expect(advanceFlip(0, 0.016, true, true)).toBe(1);
    expect(advanceFlip(0, 0.016, false, true)).toBe(BINDER.holdProgress);
    expect(advanceFlip(0, 0.016, true)).toBeLessThan(1);
  });

  it("el esqueleto de carga no se anima", () => {
    const css = readFileSync("app/globals.css", "utf8");
    expect(css).toMatch(
      /@media \(prefers-reduced-motion: reduce\)\s*\{\s*\.dex-skeleton\s*\{\s*animation: none;/,
    );
  });
});
