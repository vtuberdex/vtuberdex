// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/** Lo que una carta en mesa enseña además de lo impreso. Lo comparten la mesa 3D y la 2D. */
import { blancosDeAtaque, bloqueantes, defDe, estadosVisibles, rival } from "@/lib/tcg/motor";
import type { Estado, JugadorId, VtuberEnMesa } from "@/lib/tcg/tipos";

import type { Vivo } from "./dibujar-carta";

/**
 * Marco de metal: en el lado que NO juega, los bloqueantes (VTubers sin agotar) que protegen a
 * su dueño. Con un ataque en curso o a punto de declararse (`atacando`), los que puedes golpear se doran.
 */
function bloqueoDe(e: Estado, dueno: JugadorId, uid: string, atacando: string | null): Vivo["bloqueo"] {
  if (e.fase !== "juego") {
    return null;
  }
  const atacante = e.pendiente?.tipo === "respuesta" ? e.pendiente.atacante : atacando;
  const activo = e.pendiente?.tipo === "respuesta" ? rival(e.pendiente.defensor) : e.activo;
  if (activo === dueno) {
    return null;
  }
  if (!bloqueantes(e, dueno).some((v) => v.uid === uid)) {
    return "sin";
  }
  const enMesaPropia = atacante ? e.jugadores[activo].mesa.some((v) => v.uid === atacante) : false;
  return enMesaPropia && atacante && blancosDeAtaque(e, atacante).includes(uid) ? "elegible" : "listo";
}

export function vivoEnMesa(e: Estado, dueno: JugadorId, v: VtuberEnMesa, atacando: string | null = null): Vivo {
  const def = defDe(e, v.def);
  return {
    salud: v.salud,
    ataque: v.ataque + v.ataqueTemporal,
    defensa: v.defensa,
    base: { salud: def.salud, ataque: def.ataque, defensa: def.defensa },
    reposo: e.activo !== dueno ? null : v.agotado ? "agotado" : v.enPreparacion ? "preparando" : null,
    bloqueo: bloqueoDe(e, dueno, v.uid, atacando),
    estados: estadosVisibles(e, v),
  };
}
