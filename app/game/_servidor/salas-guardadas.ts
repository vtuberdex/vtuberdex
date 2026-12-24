// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/**
 * Puente entre las salas en memoria (`lib/tcg/salas.ts`) y su copia en la base (`server/src/tcg-salas.mjs`).
 * Cada ruta de `/api/game/salas` llama a `recuperarSala` antes y a `guardarSala` después.
 */
import { ejecutorDeSolicitudes } from "@/lib/solicitudes.mjs";
import { ErrorDeSala, exportarSala, haySala, importarSala, marcarGuardada, normalizarCodigo } from "@/lib/tcg/salas";
import { borrarSalaTcg, guardarSalaTcg, leerSalaTcg, podarSalasTcg } from "@/server/src/tcg-salas.mjs";

/**
 * Si la sala no está en memoria (el servidor se reinició), la rehace desde la base. Con la base caída responde
 * 503 y no «no existe»: el cliente deja de preguntar con un 404, y daría por perdida una partida que sigue ahí.
 */
export async function recuperarSala(codigo: string): Promise<void> {
  if (haySala(codigo)) {
    return;
  }
  let datos: string | null;
  try {
    datos = await leerSalaTcg(await ejecutorDeSolicitudes(), normalizarCodigo(codigo));
  } catch (error) {
    console.error(`[game] no se pudo leer la sala guardada: ${(error as Error).message}`);
    throw new ErrorDeSala("sala_no_disponible", 503, "No se pudo recuperar la sala. Reintentando…");
  }
  if (datos && !importarSala(datos)) {
    console.error("[game] sala guardada con un formato que ya no se entiende: se descarta");
  }
}

/** Copia la sala si cambió. Si la base falla se anota y la partida sigue en memoria: es un respaldo. */
export async function guardarSala(codigo: string): Promise<void> {
  const sala = exportarSala(codigo);
  if (!sala) {
    return;
  }
  try {
    await guardarSalaTcg(await ejecutorDeSolicitudes(), sala);
    marcarGuardada(codigo, sala.version);
  } catch (error) {
    console.error(`[game] no se pudo guardar la sala: ${(error as Error).message}`);
  }
}

export async function olvidarSala(codigo: string): Promise<void> {
  try {
    await borrarSalaTcg(await ejecutorDeSolicitudes(), normalizarCodigo(codigo));
  } catch (error) {
    console.error(`[game] no se pudo borrar la sala guardada: ${(error as Error).message}`);
  }
}

export async function podarSalas(): Promise<void> {
  try {
    await podarSalasTcg(await ejecutorDeSolicitudes());
  } catch (error) {
    console.error(`[game] no se pudieron podar las salas guardadas: ${(error as Error).message}`);
  }
}
