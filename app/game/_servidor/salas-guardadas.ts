// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/**
 * Puente entre las salas en memoria (`lib/tcg/salas.ts`) y su copia en la base (`server/src/tcg-salas.mjs`).
 * Cada ruta de `/api/game/salas` llama a `recuperarSala` antes y a `guardarSala` después; las que pueden acabar
 * la partida, además, entregan el premio del Duelo Aleatorio y anotan la partida.
 */
import { ejecutorDeSolicitudes } from "@/lib/solicitudes.mjs";
import { SOBRES_POR_DIA } from "@/lib/tcg/coleccion";
import type { Logro } from "@/lib/tcg/misiones";
import {
  ErrorDeSala,
  exportarSala,
  fijarLogros,
  fijarPremio,
  haySala,
  importarSala,
  logrosDeSala,
  marcarGuardada,
  normalizarCodigo,
  partidasPorAnotar,
  premioDeSala,
  premioPorDar,
  type VistaDeSala,
} from "@/lib/tcg/salas";
import { borrarSalaTcg, guardarSalaTcg, leerSalaTcg, podarSalasTcg } from "@/server/src/tcg-salas.mjs";
import { darSobre } from "@/server/src/tcg-sobres.mjs";

import { anotarYPremiar } from "./progreso";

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

/** Entregas en curso por sala: los dos jugadores preguntan a la vez al terminar, y los logros se dicen una vez. */
const entregas = new Map<string, Promise<void>>();

/**
 * Al terminar un Duelo Aleatorio: el sobre de quien ganó, y la partida anotada para las misiones de los dos. Se puede
 * llamar cuantas veces se quiera. Si la base falla, queda pendiente y se reintenta la próxima vez que alguien pregunte.
 */
export function darPremio(codigo: string): Promise<void> {
  const enCurso = entregas.get(codigo);
  if (enCurso) {
    return enCurso;
  }
  const entrega = entregar(codigo).finally(() => entregas.delete(codigo));
  entregas.set(codigo, entrega);
  return entrega;
}

async function entregar(codigo: string): Promise<void> {
  const premio = premioPorDar(codigo);
  const partidas = partidasPorAnotar(codigo);
  if (!premio && !partidas.length) {
    return;
  }
  try {
    if (premio) {
      fijarPremio(codigo, (await darSobre(await ejecutorDeSolicitudes(), { ...premio, tope: SOBRES_POR_DIA })) as "dado" | "tope");
    }
    if (partidas.length) {
      const logros: [Logro[], Logro[]] = [[], []];
      for (const p of partidas) {
        logros[p.jugador] = await anotarYPremiar(p);
      }
      fijarLogros(codigo, logros);
    }
  } catch (error) {
    console.error(`[game] no se pudo entregar el premio: ${(error as Error).message}`);
  }
  await guardarSala(codigo);
}

/** La vista con lo ganado ya entregado. */
export async function conPremio(codigo: string, vista: VistaDeSala, token: string): Promise<VistaDeSala> {
  await darPremio(codigo);
  return {
    ...vista,
    ...(vista.premio === "pendiente" ? { premio: premioDeSala(codigo) } : {}),
    ...(vista.logros === null ? { logros: logrosDeSala(codigo, token) } : {}),
  };
}
