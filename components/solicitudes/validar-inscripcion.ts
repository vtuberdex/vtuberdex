// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/**
 * Qué falta en cada paso de la inscripción, como función PURA (sin DOM ni i18n: devuelve claves).
 *
 * Por qué existe: la validación nativa (`required`) solo señala UN campo por vez con una burbuja que se
 * va sola, y no cubre lo que no es un `<input>` (idiomas, redes, términos). Esos faltantes solo aparecían
 * como un 400 del servidor al final de los cinco pasos, sin decir en cuál. Aquí se calcula la lista
 * completa del paso para mostrarla junta, marcar los campos y llevar el foco al primero.
 *
 * El espejo en el servidor es `inscripcionSchema` (`server/src/solicitudes.mjs`): lo que se exige aquí
 * tiene que ser lo mismo que allá, o el paso pasaría y el envío final rebotaría.
 */
import { CAMPOS_PERFIL, type ClavePerfil } from '@/components/solicitudes/campos-ficha';
import { problemaDelCorreo } from '@/lib/correo-formato.mjs';

export interface Falta {
  /** Valor de `data-campo` del control (o del grupo) donde está el problema. */
  campo: string;
  /** Clave de texto de la etiqueta del campo. */
  etiqueta: string;
  /** `vacio`: no hay nada; `invalido`: hay algo pero no sirve (enlace, correo). */
  motivo: 'vacio' | 'invalido';
  /** Clave de texto que dice QUÉ está mal (correo, código): sin ella se muestra el «no es válido» genérico. */
  detalle?: string;
}

export interface EstadoInscripcion {
  name: string;
  email: string;
  codigo: string;
  languages: string[];
  socials: Array<{ platform: string; url: string }>;
  /** Ids de las imágenes ya subidas (avatar y logo). */
  imageId: string;
  logoId: string;
  cardText: string;
  perfil: Record<ClavePerfil, string>;
  acepta: boolean;
}

export const esEnlaceHttp = (valor: string): boolean => {
  try {
    const url = new URL(valor.trim());
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    return false;
  }
};

const lleno = (valor: string) => valor.trim().length > 0;

/** Los pasos 3 y 4 de las claves de perfil: el servidor los exige todos. */
const faltasDePerfil = (paso: 2 | 3, perfil: Record<ClavePerfil, string>): Falta[] =>
  CAMPOS_PERFIL.filter((c) => c.paso === paso && !lleno(perfil[c.clave])).map((c) => ({
    campo: c.clave,
    etiqueta: `ficha.campo.${c.clave}`,
    motivo: 'vacio' as const,
  }));

export type PasoInscripcion = 1 | 2 | 3 | 4 | 5;

type Motivo = Falta['motivo'];

/**
 * El correo: la MISMA regla que aplica el servidor al pedir el código (`problemaDelCorreo`), con el motivo
 * concreto para decirle a la persona qué corregir (antes solo «no es válido» y, si pasaba aquí, un «correo no
 * válido» del servidor sin explicación).
 */
const faltaDelCorreo = (email: string): Falta[] => {
  const problema = problemaDelCorreo(email);
  if (!problema) {
    return [];
  }
  return [
    problema === 'vacio'
      ? { campo: 'email', etiqueta: 'ficha.correo', motivo: 'vacio' }
      : { campo: 'email', etiqueta: 'ficha.correo', motivo: 'invalido', detalle: `ins.correo.${problema}` },
  ];
};

/**
 * El código del correo: 12 letras y números (`K7QM-3XRD-9PWT`; no importan mayúsculas, espacios ni guiones, ver
 * `server/src/verificacion.mjs`). Uno largo (20+) es el de un correo anterior al cambio, que sigue valiendo.
 */
export const LARGO_CODIGO = 12;
export const pareceCodigo = (codigo: string): boolean =>
  codigo.toUpperCase().replace(/[^A-Z0-9]/g, '').length === LARGO_CODIGO || codigo.trim().length >= 20;

const faltaDelCodigo = (codigo: string): Falta[] => {
  if (pareceCodigo(codigo)) {
    return [];
  }
  return [
    lleno(codigo)
      ? { campo: 'codigo', etiqueta: 'ficha.codigoEtiqueta', motivo: 'invalido', detalle: 'ins.falta.codigo' }
      : { campo: 'codigo', etiqueta: 'ficha.codigoEtiqueta', motivo: 'vacio' },
  ];
};

/**
 * Hace falta al menos UNA red completa; una fila a medias (plataforma sin enlace o al revés) también molesta.
 * Sin nada escrito es «vacío»; con algo escrito pero sin todas completas, «inválido».
 */
const motivoDeLasRedes = (socials: EstadoInscripcion['socials']): Motivo | null => {
  const escritas = socials.filter((r) => lleno(r.platform) || lleno(r.url));
  const completas = escritas.filter((r) => lleno(r.platform) && esEnlaceHttp(r.url));
  if (completas.length > 0 && completas.length === escritas.length) {
    return null;
  }
  return escritas.length ? 'invalido' : 'vacio';
};

/** Una falta «vacío» si el texto no tiene nada. */
const siVacio = (valor: string, campo: string, etiqueta: string): Falta[] =>
  lleno(valor) ? [] : [{ campo, etiqueta, motivo: 'vacio' }];

/** Una falta con su motivo, o ninguna si el motivo es `null`. */
const siMotivo = (motivo: Motivo | null, campo: string, etiqueta: string): Falta[] =>
  motivo ? [{ campo, etiqueta, motivo }] : [];

/** Qué mira cada paso, en el orden en que aparecen los campos. */
const FALTAS_POR_PASO: Record<PasoInscripcion, (e: EstadoInscripcion) => Falta[]> = {
  1: (e) => [
    ...siVacio(e.name, 'name', 'ins.nombreArtistico'),
    ...faltaDelCorreo(e.email),
  ],
  2: (e) => faltaDelCodigo(e.codigo),
  3: (e) => [
    ...(e.languages.length === 0
      ? [{ campo: 'languages', etiqueta: 'ficha.leyendaIdiomas', motivo: 'vacio' as const }]
      : []),
    ...siMotivo(motivoDeLasRedes(e.socials), 'socials', 'ins.redes'),
  ],
  4: (e) => [
    ...siVacio(e.imageId, 'imageId', 'ficha.avatar'),
    ...siVacio(e.logoId, 'logoId', 'ficha.logo'),
    ...faltasDePerfil(2, e.perfil),
    ...siVacio(e.cardText, 'cardText', 'ficha.lore'),
  ],
  5: (e) => [
    ...faltasDePerfil(3, e.perfil),
    ...(e.acepta ? [] : [{ campo: 'acepta', etiqueta: 'ins.falta.terminos', motivo: 'vacio' as const }]),
  ],
};

export function faltasDelPaso(paso: PasoInscripcion, e: EstadoInscripcion): Falta[] {
  return FALTAS_POR_PASO[paso](e);
}
