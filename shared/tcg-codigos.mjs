// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/**
 * Códigos que regalan sobres en directo: `NIO-7KQ4X`. La primera parte es el nombre de quien regala y la segunda es al
 * azar, sin letras que se confundan al dictarlas (0/O, 1/I/L, 5/S, 8/B, 2/Z). Se guardan y se comparan sin guion. JS puro.
 */
export const LETRAS_DE_CODIGO = "ACDEFGHJKMNPQRTUVWXY34679";
export const LARGO_AL_AZAR = 5;
const LARGO_DEL_NOMBRE = 10;

export const MAX_SOBRES_POR_CODIGO = 3;
export const MAX_PERSONAS_POR_CODIGO = 500;
export const HORAS_DE_CODIGO = [1, 3, 24, 72, 168];
/** Códigos distintos que puede canjear una cuenta en 24 h. */
export const CANJES_POR_DIA = 3;

/** Como se guarda: mayúsculas, sin tildes, guiones ni espacios. @param {unknown} texto */
export const limpiarCodigo = (texto) =>
  String(texto ?? "")
    .slice(0, 60)
    .normalize("NFD")
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "");

/** Como se enseña. @param {string} codigo */
export const codigoLegible = (codigo) => (codigo.length > LARGO_AL_AZAR ? `${codigo.slice(0, -LARGO_AL_AZAR)}-${codigo.slice(-LARGO_AL_AZAR)}` : codigo);

/** Las palabras del nombre que caben enteras; si ni la primera cabe, cortada. @param {string} nombre */
function apodoDe(nombre) {
  const palabras = nombre.split(/[\s_-]+/).map(limpiarCodigo).filter(Boolean);
  let apodo = (palabras[0] ?? "VTD").slice(0, LARGO_DEL_NOMBRE);
  for (const palabra of palabras.slice(1)) {
    if (apodo.length + palabra.length > LARGO_DEL_NOMBRE) {
      break;
    }
    apodo += palabra;
  }
  return apodo;
}

/** El código para ese nombre; `azar(n)` da un entero de 0 a n-1. @param {string} nombre @param {(n: number) => number} azar */
export const nuevoCodigo = (nombre, azar) =>
  `${apodoDe(nombre)}${Array.from({ length: LARGO_AL_AZAR }, () => LETRAS_DE_CODIGO[azar(LETRAS_DE_CODIGO.length)]).join("")}`;

/**
 * @param {any} cuerpo
 * @returns {{ sobres: number, personas: number, horas: number } | { problema: string }}
 */
export function validarCodigo(cuerpo) {
  const { sobres, personas, horas } = cuerpo ?? {};
  if (!Number.isInteger(sobres) || sobres < 1 || sobres > MAX_SOBRES_POR_CODIGO) {
    return { problema: `Cada persona recibe de 1 a ${MAX_SOBRES_POR_CODIGO} sobres.` };
  }
  if (!Number.isInteger(personas) || personas < 1 || personas > MAX_PERSONAS_POR_CODIGO) {
    return { problema: `Lo pueden canjear de 1 a ${MAX_PERSONAS_POR_CODIGO} personas.` };
  }
  return HORAS_DE_CODIGO.includes(horas) ? { sobres, personas, horas } : { problema: "Elige cuánto dura." };
}
