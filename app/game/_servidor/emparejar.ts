// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/** Busca rival para el Duelo Aleatorio sin repetir siempre al mismo: las reglas están en `buscarDuelo`. */
import { hashear } from "@/lib/likes.mjs";
import { ejecutorDeSolicitudes } from "@/lib/solicitudes.mjs";
import { buscarDuelo, identidadesDe, identidadesDelCruce, type MazoDeSala } from "@/lib/tcg/salas";
import { anotarCruce, yaCruzados } from "@/server/src/tcg-cruces.mjs";

/** En una casa con IPv6 cada aparato tiene su dirección, pero todos comparten el /64. */
export function redDeCasa(ip: string): string {
  if (!ip.includes(":") || ip.includes(".")) {
    return ip.replace(/^::ffff:/i, "");
  }
  const [antes, despues = ""] = ip.toLowerCase().split("::");
  const grupos = antes.split(":").filter(Boolean);
  const cola = despues.split(":").filter(Boolean);
  const ceros = ip.includes("::") ? Array<string>(Math.max(0, 8 - grupos.length - cola.length)).fill("0") : [];
  return [...grupos, ...ceros, ...cola]
    .slice(0, 4)
    .map((g) => g.replace(/^0+(?=.)/, ""))
    .join(":");
}

export async function emparejar(mazo: MazoDeSala, cuenta: string | null, ip: string | null) {
  const red = ip ? hashear(redDeCasa(ip)) : null;
  // Si la base falla se juega igual: es un freno, no un requisito.
  const sinBase = (error: Error) => {
    console.error(`[game] cruces del Duelo Aleatorio: ${error.message}`);
    return [];
  };
  const vetados: string[] = await ejecutorDeSolicitudes()
    .then((e) => yaCruzados(e, identidadesDe(cuenta, red)))
    .catch(sinBase);
  const entrada = buscarDuelo(mazo, cuenta, undefined, { red, vetados });
  const cruce = identidadesDelCruce(entrada.codigo);
  if (cruce) {
    await ejecutorDeSolicitudes()
      .then((e) => anotarCruce(e, cruce))
      .catch(sinBase);
  }
  return entrada;
}
