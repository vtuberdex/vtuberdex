// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/**
 * ¿Tiene `texto` forma de correo? Es la MISMA regla que el regex que se repetía en cinco
 * módulos (`/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/`), escrita sin regex a propósito: en ese patrón
 * `[^\s@]+` también acepta puntos, así que el motor probaba cada punto del dominio como el
 * separador y retrocedía en tiempo cuadrático (Sonar S8786). Por eso los llamadores ponían el
 * tope de largo DELANTE; aquí el coste es lineal y el tope se queda solo como regla de negocio.
 *
 * Qué se exige, igual que antes: sin espacios, UNA sola `@`, algo delante y, en el dominio, un
 * punto que tenga al menos un carácter antes y `tldMinimo` después (los puntos de más se
 * permiten: `a@b.co.uk`). `tldMinimo` = 1 reproduce la variante del panel de Minecraft.
 */
export function esCorreoBienFormado(texto, { tldMinimo = 2 } = {}) {
  if (typeof texto !== "string" || /\s/.test(texto)) {
    return false;
  }
  const partes = texto.split("@");
  if (partes.length !== 2) {
    return false;
  }
  const [local, dominio] = partes;
  // El primer punto con algo delante es el que deja más sitio detrás: si ese no basta, ninguno.
  const punto = dominio.indexOf(".", 1);
  return (
    local.length > 0 && punto !== -1 && dominio.length - punto - 1 >= tldMinimo
  );
}

/**
 * QUÉ tiene mal un correo, para decírselo a la persona en vez de un «no es válido» a secas. `null` si está bien.
 * Es más estricta que `esCorreoBienFormado` y la usan los DOS lados del paso del correo (el formulario antes de
 * pedir el código y `pedirCodigo` en el servidor), así que lo que pasa en el navegador no rebota en el servidor.
 *
 * POR QUÉ (2026-12-14): se aceptaban correos que no pueden recibir nada (`josé@gmail.com`, `ana@gmail..com`,
 * `ana@gmail.com.`): el código «se enviaba», nunca llegaba y la persona no sabía qué hacer. Y `a@b.c` pasaba en el
 * navegador pero el servidor lo rechazaba con un «correo no válido» que no decía por qué.
 *
 * Mayúsculas: dan igual (el servidor guarda el correo en minúsculas); no son un error.
 * @returns {null | 'vacio' | 'espacios' | 'arroba' | 'caracteres' | 'puntos' | 'dominio'}
 */
export function problemaDelCorreo(texto) {
  const correo = typeof texto === "string" ? texto.trim() : "";
  if (!correo) {
    return "vacio";
  }
  if (/\s/.test(correo)) {
    return "espacios";
  }
  const partes = correo.split("@");
  if (partes.length !== 2 || !partes[0] || !partes[1]) {
    return "arroba";
  }
  // Tildes, ñ, comillas o símbolos fuera de lo que admite un buzón común: el correo no saldría o no llegaría.
  if (!/^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+$/.test(partes[0]) || /[^\x21-\x7e]/.test(partes[1])) {
    return "caracteres";
  }
  const [local, dominio] = partes;
  if (
    local.startsWith(".") ||
    local.endsWith(".") ||
    correo.includes("..") ||
    dominio.startsWith(".") ||
    dominio.endsWith(".")
  ) {
    return "puntos";
  }
  const etiquetas = dominio.split(".");
  const tld = etiquetas.at(-1) ?? "";
  // Cada parte del dominio: letras, números y guiones, sin guion al principio ni al final (sin regex con
  // cuantificadores anidados: Sonar S5852).
  const etiquetasBien = etiquetas.every(
    (e) => e.length > 0 && /^[A-Za-z0-9-]+$/.test(e) && !e.startsWith("-") && !e.endsWith("-"),
  );
  if (etiquetas.length < 2 || !etiquetasBien || !/^[A-Za-z]{2,}$/.test(tld)) {
    return "dominio";
  }
  return null;
}
