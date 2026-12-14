// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/**
 * Servidor de ESCRITURA del mantenedor para desarrollo (Express): API JSON + estáticos de imágenes.
 * En producción no corre; Next le habla por `VTUBERDEX_ADMIN_URL`. Ya no sirve la SPA de Vite
 * (`web/dist`) ni responde CORS: Next lo llama desde el servidor, no desde el navegador.
 */
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";

import express from "express";

import { openDatabase } from "./db/index.mjs";
import { createSessionStore } from "./auth.mjs";
import { createApiRouter } from "./routes.mjs";
import { ejecutorSqlite } from "./db/ejecutor.mjs";
import { responderErrorInterno } from "./http-errores.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..", "..");

export function createApp({
  dbPath,
  imageRoot = path.join(ROOT, "data", "images"),
} = {}) {
  const db = openDatabase(dbPath);
  const sessions = createSessionStore();
  const app = express();
  app.disable("x-powered-by"); // no anunciar el framework

  app.use(express.json({ limit: "1mb" }));

  app.use(
    "/images",
    express.static(imageRoot, { maxAge: "7d", immutable: false }),
  );
  // La cola de solicitudes vive junto a la base (`data/solicitudes.db`): es el MISMO archivo en
  // el que escriben los formularios públicos desde Next. Sin `dbPath` (tests) va en memoria.
  const solicitudes = ejecutorSqlite(
    new DatabaseSync(
      dbPath
        ? path.join(path.dirname(path.resolve(dbPath)), "solicitudes.db")
        : ":memory:",
    ),
  );
  app.use("/api", createApiRouter({ db, sessions, imageRoot, solicitudes }));

  /**
   * Manejador de errores de Express: la firma de CUATRO argumentos es
   * obligatoria para que Express lo reconozca como tal (`next` no se usa, pero
   * quitarlo lo convertiría en un middleware normal). Se marca con `_` en vez de
   * una directiva de eslint para no depender de la posición del comentario.
   */
  app.use((error, _req, res, _next) => {
    responderErrorInterno(res, error, "error_interno");
  });

  return { app, db, sessions };
}

const isMain =
  process.argv[1] &&
  fileURLToPath(import.meta.url) === path.resolve(process.argv[1]);
if (isMain) {
  const port = Number(process.env.PORT ?? 4000);
  /**
   * Solo en local por defecto (auditoría 2026-11-19): este proceso ESCRIBE el catálogo y tiene login por
   * contraseña, y el repo está clonado en la misma VPS que sirve el sitio. Next le habla por 127.0.0.1
   * (`VTUBERDEX_ADMIN_URL`), así que no necesita escuchar fuera; para la LAN, `HOST=0.0.0.0` explícito.
   */
  const host = process.env.HOST ?? "127.0.0.1";
  const { app } = createApp({ dbPath: process.env.VTUBERDEX_DB });
  const server = app.listen(port, host, () => {
    console.log(`[vtuberdex] API escuchando en http://${host}:${port}`);
  });
  const shutdown = () => server.close(() => process.exit(0));
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}
