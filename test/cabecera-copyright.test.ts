// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/**
 * Todo archivo fuente empieza con la línea de copyright (tras el shebang, si lo hay). Sin esta prueba
 * un archivo nuevo la olvidaría sin que ningún gate lo viera. Los tests quedan fuera.
 */
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

const CARPETAS = ['app', 'components', 'lib', 'server/src', 'scraper/src', 'scripts'];
const CABECERA = /^(#!.*\n)?\/\/ Copyright \(c\) \d{4} .+/;

function fuentes(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const ruta = path.join(dir, e.name);
    if (e.isDirectory()) {
      return e.name === 'node_modules' ? [] : fuentes(ruta);
    }
    return /\.(m?js|jsx|tsx?)$/.test(e.name) && !e.name.includes('.test.') ? [ruta] : [];
  });
}

describe('cabecera de copyright', () => {
  it('la llevan todos los archivos fuente', () => {
    const sinCabecera = CARPETAS.flatMap(fuentes).filter((f) => !CABECERA.test(readFileSync(f, 'utf8')));
    expect(sinCabecera).toEqual([]);
  });
});
