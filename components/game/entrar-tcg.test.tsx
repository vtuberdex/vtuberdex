// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";

import { EntrarTcg } from "./entrar-tcg";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
afterEach(cleanup);

test("el acceso con Twitch sale solo si el servidor puede, y dice por qué no se pudo entrar", () => {
  render(<EntrarTcg />);
  expect(screen.queryByRole("link", { name: "Entrar con Twitch" })).toBeNull();
  cleanup();
  render(<EntrarTcg conTwitch aviso="Ninguna ficha tiene ese canal." />);
  expect(screen.getByRole("link", { name: "Entrar con Twitch" }).getAttribute("href")).toBe("/api/game/cuenta/twitch");
  expect(screen.getByRole("alert").textContent).toBe("Ninguna ficha tiene ese canal.");
});
