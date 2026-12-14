// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/**
 * La plantilla de `app/layout.tsx` (`%s · VTuberDex`) ya añade la marca a cada título. Una página
 * que la repita sale como «Mi ficha · VTuberDex · VTuberDex» en la pestaña y en los buscadores.
 * Solo `title.absolute` (que salta la plantilla) puede llevar la marca.
 */
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

function paginas(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const ruta = path.join(dir, e.name);
    if (e.isDirectory()) {
      return paginas(ruta);
    }
    return /^(page|layout)\.tsx?$/.test(e.name) && ruta !== path.join('app', 'layout.tsx') ? [ruta] : [];
  });
}

// `title: "…VTuberDex…"` o `title: \`…${NOMBRE_SITIO}…\`` como clave directa (no `absolute:`).
const TITULO_CON_MARCA = /(^|[\s{,])title:\s*(["'`])[^"'`]*(VTuberDex|\$\{NOMBRE_SITIO\})[^"'`]*\2/m;

/**
 * Quita los objetos `openGraph: {…}` y `twitter: {…}` (con llaves anidadas, como las de `${…}`):
 * su `title` no pasa por la plantilla y puede llevar la marca.
 */
function sinBloquesSociales(texto: string): string {
  let salida = texto;
  for (let m = /(openGraph|twitter):\s*\{/.exec(salida); m; m = /(openGraph|twitter):\s*\{/.exec(salida)) {
    let nivel = 0;
    let fin = m.index + m[0].length - 1;
    for (; fin < salida.length; fin += 1) {
      if (salida[fin] === '{') {
        nivel += 1;
      } else if (salida[fin] === '}') {
        nivel -= 1;
        if (nivel === 0) {
          break;
        }
      }
    }
    salida = salida.slice(0, m.index) + salida.slice(fin + 1);
  }
  return salida;
}

describe('títulos sin la marca repetida', () => {
  it('ninguna página repite la marca que ya pone la plantilla', () => {
    const conMarca = paginas('app').filter((ruta) => {
      return TITULO_CON_MARCA.test(sinBloquesSociales(readFileSync(ruta, 'utf8')));
    });
    expect(conMarca).toEqual([]);
  });
});
