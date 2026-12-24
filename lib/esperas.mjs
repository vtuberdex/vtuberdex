// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/**
 * Lo que esperan las visitas REALES: hasta ver las cartas del catálogo (`cartas`) y hasta tener la mesa del juego
 * (`mesa`). Se guarda como contadores mensuales por dispositivo y medio segundo (`espera:cartas-movil:12` = entre 6,0 y
 * 6,5 s): alcanza para sacar la mediana sin guardar ninguna visita. Lo mide `lib/anotar-espera.ts`.
 */
export const ESPERAS = ["cartas", "mesa"];
const DISPOSITIVOS = ["movil", "escritorio"];
const CUBO_MS = 500;
/** 30 s o más van juntos. */
const ULTIMO_CUBO = 60;
const CLAVE = /^espera:((?:cartas|mesa)-(?:movil|escritorio)):(\d{1,2})$/;

/** El contador al que va una espera, o `null` si algún dato no es de los conocidos. */
export function claveDeEspera(nombre, disp, ms) {
  if (!ESPERAS.includes(nombre) || !DISPOSITIVOS.includes(disp) || !Number.isFinite(ms) || ms < 0) {
    return null;
  }
  return `espera:${nombre}-${disp}:${Math.min(ULTIMO_CUBO, Math.floor(ms / CUBO_MS))}`;
}

/** De las filas `{ clave, n }` de un mes, `{ "cartas-movil": { visitas, mediana_s, p75_s } }`. */
export function resumirEsperas(filas) {
  const grupos = new Map();
  for (const { clave, n } of filas) {
    const [, grupo, cubo] = CLAVE.exec(clave) ?? [];
    if (grupo) {
      const cubos = grupos.get(grupo) ?? new Map();
      cubos.set(Number(cubo), (cubos.get(Number(cubo)) ?? 0) + n);
      grupos.set(grupo, cubos);
    }
  }
  return Object.fromEntries(
    [...grupos].map(([grupo, cubos]) => {
      const orden = [...cubos].sort((a, b) => a[0] - b[0]);
      const visitas = orden.reduce((a, [, n]) => a + n, 0);
      // Se da el borde de arriba del cubo: «la mitad espera como mucho esto».
      const hasta = (parte) => {
        let van = 0;
        const [cubo] = orden.find(([, n]) => (van += n) >= visitas * parte);
        return ((cubo + 1) * CUBO_MS) / 1000;
      };
      return [grupo, { visitas, mediana_s: hasta(0.5), p75_s: hasta(0.75) }];
    }),
  );
}
