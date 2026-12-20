// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
import type { Puesto } from "./disposicion";

export type Ruta = "mano" | "escenario" | "hiatus" | "mesa";

/** Duración en milisegundos y amplitudes en unidades de la mesa y radianes. */
const rutas = {
  mano: { duracion: 640, altura: 1.05, giro: -0.48, curva: 0.58 },
  escenario: { duracion: 780, altura: 1.65, giro: Math.PI * 2, curva: 0.8 },
  hiatus: { duracion: 740, altura: 1.35, giro: -Math.PI * 2, curva: 0.65 },
  mesa: { duracion: 390, altura: 0.56, giro: 0.24, curva: 0.16 },
};

/** Tiempo de vuelo sin contar la espera del reparto. */
export function duracionVuelo(ruta: Ruta) {
  return rutas[ruta].duracion;
}

/** Avance suave, arco hacia el centro y giro en el plano de la mesa. El dorso se controla por separado. */
export function curvaVuelo(ruta: Ruta, fase: number, dueno: Puesto["dueno"], vertical: boolean) {
  const f = Math.max(0, Math.min(1, fase));
  const avance = f * f * (3 - 2 * f);
  const arco = 4 * f * (1 - f);
  const perfil = rutas[ruta];
  const lado = dueno === 0 ? 1 : -1;
  const amplitud = vertical ? 0.68 : 1;
  const giro = ruta === "mano" || ruta === "mesa" ? arco : avance;
  return {
    avance,
    centrado: vertical ? arco * 0.19 : 0,
    altura: arco * perfil.altura * amplitud,
    desvio: -lado * arco * perfil.curva * amplitud,
    giro: lado * perfil.giro * giro,
    inclinacion: lado * arco * (ruta === "mano" ? 0.16 : 0.36),
    realce: arco * 0.095,
  };
}
