/** Habilidades del TCG del mantenedor: CRUD, validación estructurada y asignación a cartas. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';

import { ejecutorSqlite } from '../src/solicitudes.mjs';
import {
  TcgError,
  armasParaJuego,
  artesParaJuego,
  fondosParaJuego,
  asignacionesParaJuego,
  asignarACarta,
  crearArma,
  crearHabilidad,
  editarArma,
  editarHabilidad,
  eliminarArma,
  eliminarHabilidad,
  guardarArteDeFicha,
  guardarFondoDeFicha,
  guardarImagenDeArma,
  leerArteDeFicha,
  leerFondoDeFicha,
  leerImagenDeArma,
  listarTcg,
  quitarArteDeFicha,
  quitarFondoDeFicha,
  quitarImagenDeArma,
} from '../src/tcg-habilidades.mjs';
import { validarArma, validarCartaCreada, validarHabilidad, validarAsignacion } from '../../shared/tcg-habilidades.mjs';

const nuevo = () => ejecutorSqlite(new DatabaseSync(':memory:'));
const colab = {
  nombre: 'Colab improvisada',
  activador: 'al_entrar',
  requisito: { tipo: 'faccion' },
  efectos: [{ tipo: 'robar', n: 2 }, { tipo: 'danar', n: 1, alcance: 'rival_aleatorio' }],
};

test('crear guarda la habilidad limpia (sin campos de más) y listar la devuelve', async () => {
  const e = nuevo();
  const h = await crearHabilidad(e, { ...colab, efectos: [{ tipo: 'robar', n: 2, alcance: 'propio', x: 1 }] }, 'mad');
  assert.equal(h.nombre, 'Colab improvisada');
  assert.deepEqual(h.efectos, [{ tipo: 'robar', n: 2 }]);
  const { habilidades } = await listarTcg(e);
  assert.equal(habilidades.length, 1);
  assert.equal(habilidades[0].id, h.id);
});

test('una habilidad sin efectos, con número fuera de rango o texto libre se rechaza con 400', async () => {
  const e = nuevo();
  for (const malo of [
    { ...colab, efectos: [] },
    { ...colab, efectos: [{ tipo: 'robar', n: 12 }] },
    { ...colab, efectos: [{ tipo: 'hacer magia' }] },
    { ...colab, activador: 'cuando quiera' },
    { ...colab, nombre: '' },
    { ...colab, requisito: { tipo: 'cualquiera' } },
  ]) {
    await assert.rejects(crearHabilidad(e, malo), (err) => err instanceof TcgError && err.status === 400);
  }
});

test('el requisito de Facción ya no lleva facción fija ni 1+/2+/3+: los campos viejos se descartan', () => {
  const r = validarHabilidad({ ...colab, requisito: { tipo: 'faccion', faccion: 'netherbane', n: 2 } });
  assert.equal(r.ok, true);
  assert.deepEqual(r.habilidad.requisito, { tipo: 'faccion' });
});

test('las auras solo van en habilidades continuas y una continua solo lleva auras', () => {
  assert.equal(validarHabilidad({ ...colab, activador: 'continua' }).ok, false);
  assert.equal(
    validarHabilidad({ ...colab, activador: 'al_entrar', efectos: [{ tipo: 'aura_ataque', n: 1, alcance: 'todos_propios' }] }).ok,
    false,
  );
  assert.equal(
    validarHabilidad({ ...colab, activador: 'continua', efectos: [{ tipo: 'aura_ataque', n: 1, alcance: 'todos_propios' }] }).ok,
    true,
  );
});

test('«que elija el jugador» vale en efectos que se resuelven, no en auras ni inmunidades continuas', () => {
  const con = (efectos, activador = 'al_entrar') => validarHabilidad({ ...colab, activador, efectos }).ok;
  assert.equal(con([{ tipo: 'enviar_al_hiatus', alcance: 'rival_elegido' }]), true);
  assert.equal(con([{ tipo: 'ataque', n: 1, alcance: 'propio_elegido' }]), true);
  assert.equal(con([{ tipo: 'aura_ataque', n: 1, alcance: 'propio_elegido' }], 'continua'), false);
  assert.equal(con([{ tipo: 'inmunidad', contra: 'hechizo', alcance: 'rival_elegido' }], 'continua'), false);
});

test('editar cambia la habilidad y un id inexistente da 404', async () => {
  const e = nuevo();
  const h = await crearHabilidad(e, colab);
  const editada = await editarHabilidad(e, h.id, { ...colab, nombre: 'Colab épica' });
  assert.equal(editada.nombre, 'Colab épica');
  await assert.rejects(editarHabilidad(e, 999, colab), (err) => err.status === 404);
});

test('asignar a una carta y leerla para el juego resuelve las habilidades en orden', async () => {
  const e = nuevo();
  const a = await crearHabilidad(e, colab);
  const b = await crearHabilidad(e, { ...colab, nombre: 'Guardia', requisito: { tipo: 'indie' }, efectos: [{ tipo: 'defensa', n: 2, alcance: 'propio' }] });
  await asignarACarta(e, 'mad-koding', { habilidades: [b.id, a.id], claves: [{ id: 'raid', n: 2 }, { id: 'debut' }] });
  const juego = await asignacionesParaJuego(e, ['mad-koding', 'otra']);
  assert.deepEqual(juego.get('mad-koding').habilidades.map((h) => h.nombre), ['Guardia', 'Colab improvisada']);
  assert.deepEqual(juego.get('mad-koding').claves, [{ id: 'raid', n: 2 }, { id: 'debut' }]);
  assert.equal(juego.has('otra'), false);
});

test('asignar una habilidad que no existe o una clave numérica sin número da 400', async () => {
  const e = nuevo();
  await assert.rejects(asignarACarta(e, 'mad-koding', { habilidades: [42], claves: null }), (err) => err.status === 400);
  assert.equal(validarAsignacion({ habilidades: null, claves: [{ id: 'raid' }] }).ok, false);
});

test('todo en null borra la asignación (vuelve a la carta generada)', async () => {
  const e = nuevo();
  await asignarACarta(e, 'mad-koding', { habilidades: [], claves: null });
  assert.equal((await listarTcg(e)).asignaciones.length, 1);
  assert.equal(await asignarACarta(e, 'mad-koding', { habilidades: null, claves: null }), null);
  assert.equal((await listarTcg(e)).asignaciones.length, 0);
});

test('eliminar una habilidad la quita de las cartas que la llevaban', async () => {
  const e = nuevo();
  const a = await crearHabilidad(e, colab);
  const b = await crearHabilidad(e, { ...colab, nombre: 'Otra' });
  await asignarACarta(e, 'una', { habilidades: [a.id, b.id], claves: null });
  await asignarACarta(e, 'dos', { habilidades: [b.id], claves: null });
  const r = await eliminarHabilidad(e, a.id);
  assert.deepEqual(r.cartasAfectadas, ['una']);
  const { habilidades, asignaciones } = await listarTcg(e);
  assert.deepEqual(habilidades.map((h) => h.id), [b.id]);
  assert.deepEqual(asignaciones.find((x) => x.slug === 'una').habilidades, [b.id]);
  await assert.rejects(eliminarHabilidad(e, a.id), (err) => err.status === 404);
});

test('el texto propio (cómo se lee en la carta) se guarda, se edita y se borra; el efecto sigue de los menús', async () => {
  const e = nuevo();
  const h = await crearHabilidad(e, { ...colab, textoPropio: '  Llama   a su grupo y roba 2.  ' });
  assert.equal(h.textoPropio, 'Llama a su grupo y roba 2.');
  assert.equal(h.efectos.length, 2);
  const sin = await editarHabilidad(e, h.id, { ...colab, textoPropio: '' });
  assert.equal(sin.textoPropio, undefined);
  await assert.rejects(
    crearHabilidad(e, { ...colab, textoPropio: 'x'.repeat(161) }),
    (err) => err instanceof TcgError && err.status === 400,
  );
});

test('una tabla anterior sin la columna texto_propio la recibe al abrirse', async () => {
  const db = new DatabaseSync(':memory:');
  db.exec(`CREATE TABLE tcg_habilidad (id INTEGER PRIMARY KEY AUTOINCREMENT, nombre TEXT NOT NULL, activador TEXT NOT NULL,
    requisito TEXT NOT NULL, efectos TEXT NOT NULL, creado TEXT NOT NULL, actualizado TEXT NOT NULL, autor TEXT)`);
  const h = await crearHabilidad(ejecutorSqlite(db), { ...colab, textoPropio: 'Hola' });
  assert.equal(h.textoPropio, 'Hola');
});

// --- Coste y stats a mano --------------------------------------------------------------------

test('los stats fijados a mano se guardan, llegan al juego y se validan (un dígito)', async () => {
  const e = nuevo();
  const a = await asignarACarta(e, 'mad-koding', { habilidades: null, claves: null, stats: { coste: 4, ataque: 5, salud: '' } });
  assert.deepEqual(a.stats, { coste: 4, ataque: 5 });
  assert.deepEqual((await asignacionesParaJuego(e, ['mad-koding'])).get('mad-koding').stats, { coste: 4, ataque: 5 });
  for (const malo of [{ coste: 10 }, { ataque: -1 }, { defensa: 2.5 }, 'mucho']) {
    await assert.rejects(asignarACarta(e, 'mad-koding', { habilidades: null, claves: null, stats: malo }), (err) => err.status === 400);
  }
  // Sin nada fijado (stats {} = null) la fila sobra y se borra.
  assert.equal(await asignarACarta(e, 'mad-koding', { habilidades: null, claves: null, stats: {} }), null);
});

test('una tabla tcg_asignacion anterior recibe la columna stats al abrirse', async () => {
  const db = new DatabaseSync(':memory:');
  db.exec(`CREATE TABLE tcg_asignacion (slug TEXT PRIMARY KEY, habilidades TEXT, claves TEXT, actualizado TEXT NOT NULL, autor TEXT)`);
  const a = await asignarACarta(ejecutorSqlite(db), 'sup-a1', { habilidades: null, claves: null, stats: { ataque: 3 } });
  assert.deepEqual(a.stats, { ataque: 3 });
});

// --- Rareza a mano ---------------------------------------------------------------------------

test('la rareza fijada a mano se guarda, llega al juego, se valida y sola basta para la fila', async () => {
  const e = nuevo();
  const a = await asignarACarta(e, 'mad-koding', { habilidades: null, claves: null, stats: null, rareza: 'legendaria' });
  assert.equal(a.rareza, 'legendaria');
  assert.equal((await asignacionesParaJuego(e, ['mad-koding'])).get('mad-koding').rareza, 'legendaria');
  await assert.rejects(asignarACarta(e, 'mad-koding', { habilidades: null, claves: null, rareza: 'mitica' }), (err) => err.status === 400);
  // Sin rareza (ni nada más) la fila sobra y se borra: la carta vuelve a sacarla del Coste.
  assert.equal(await asignarACarta(e, 'mad-koding', { habilidades: null, claves: null, stats: null, rareza: null }), null);
});

test('una tabla tcg_asignacion anterior recibe la columna rareza al abrirse', async () => {
  const db = new DatabaseSync(':memory:');
  db.exec(`CREATE TABLE tcg_asignacion (slug TEXT PRIMARY KEY, habilidades TEXT, claves TEXT, actualizado TEXT NOT NULL, autor TEXT)`);
  const a = await asignarACarta(ejecutorSqlite(db), 'mad-koding', { habilidades: null, claves: null, rareza: 'epica' });
  assert.equal(a.rareza, 'epica');
});

// --- Armas creadas ---------------------------------------------------------------------------

const microfono = {
  nombre: '  Micrófono   dorado ',
  rareza: 'epica',
  coste: 3,
  salud: 1,
  ataque: 2,
  defensa: 0,
  efectos: [{ tipo: 'curar', n: 2, alcance: 'propio', sobra: 1 }],
  habilidades: [],
  claves: [{ id: 'debut' }],
  portador: null,
};

/** Un WebP sin pérdida mínimo y bien formado (lo que valida `validarWebp`). */
function webp(ancho, alto) {
  const datos = Buffer.alloc(12);
  datos[0] = 0x2f;
  datos.writeUInt32LE(((ancho - 1) & 0x3fff) | (((alto - 1) & 0x3fff) << 14), 1);
  const trozo = Buffer.concat([Buffer.from('VP8L'), Buffer.alloc(4), datos]);
  trozo.writeUInt32LE(datos.length, 4);
  const cabecera = Buffer.alloc(12);
  cabecera.write('RIFF', 0, 'ascii');
  cabecera.writeUInt32LE(trozo.length + 4, 4);
  cabecera.write('WEBP', 8, 'ascii');
  return Buffer.concat([cabecera, trozo]);
}

test('crear un Arma la guarda limpia con su código ARM-<id> y listar la devuelve', async () => {
  const e = nuevo();
  const a = await crearArma(e, microfono, 'mad');
  assert.equal(a.codigo, `ARM-${a.id}`);
  assert.equal(a.nombre, 'Micrófono dorado');
  assert.deepEqual(a.efectos, [{ tipo: 'curar', n: 2, alcance: 'propio' }]);
  assert.equal(a.imagen, null);
  assert.deepEqual((await listarTcg(e)).armas.map((x) => x.id), [a.id]);
});

test('un Arma que no hace nada, con stats fuera de rango, efectos continuos o portador inválido se rechaza', async () => {
  const e = nuevo();
  for (const malo of [
    { ...microfono, salud: 0, ataque: 0, defensa: 0, efectos: [] },
    { ...microfono, ataque: 12 },
    { ...microfono, rareza: 'mitica' },
    { ...microfono, efectos: [{ tipo: 'aura_ataque', n: 1, alcance: 'propio' }] },
    { ...microfono, portador: 'No Vale' },
    { ...microfono, habilidades: [99] },
  ]) {
    await assert.rejects(crearArma(e, malo), (err) => err instanceof TcgError && err.status === 400);
  }
  assert.equal(validarArma({ ...microfono, portador: 'luna', portadorNombre: 'Luna' }).arma.portadorNombre, 'Luna');
});

test('editar y eliminar un Arma; un id inexistente da 404', async () => {
  const e = nuevo();
  const a = await crearArma(e, microfono);
  const b = await editarArma(e, a.id, { ...microfono, ataque: 4, portador: 'luna', portadorNombre: 'Luna' });
  assert.equal(b.ataque, 4);
  assert.equal(b.portador, 'luna');
  await assert.rejects(editarArma(e, 999, microfono), (err) => err.status === 404);
  assert.deepEqual(await eliminarArma(e, a.id), { id: a.id });
  await assert.rejects(eliminarArma(e, a.id), (err) => err.status === 404);
});

test('el arte del Arma: solo WebP válido, se versiona en la URL y se puede quitar', async () => {
  const e = nuevo();
  const a = await crearArma(e, microfono);
  await assert.rejects(guardarImagenDeArma(e, a.id, Buffer.from('no soy una imagen')), (err) => err.status === 400);
  // Un cuerpo JSON (arreglo u objeto) no es una imagen aunque `Buffer.from` lo aceptara.
  await assert.rejects(guardarImagenDeArma(e, a.id, [82, 73, 70, 70]), (err) => err.status === 400);
  await assert.rejects(guardarImagenDeArma(e, a.id, null), (err) => err.status === 400);
  await assert.rejects(guardarImagenDeArma(e, a.id, Buffer.alloc(1024 * 1024 + 1)), (err) => err.status === 400);
  await assert.rejects(guardarImagenDeArma(e, a.id, webp(3000, 3000)), (err) => err.status === 400);
  const conArte = await guardarImagenDeArma(e, a.id, webp(720, 1008), new Date('2026-12-16T12:00:00Z'));
  assert.match(conArte.imagen, new RegExp(`^/api/game/armas/${a.id}/imagen\\?v=`));
  const leida = await leerImagenDeArma(e, a.id);
  assert.equal(leida.bytes.length, webp(720, 1008).length);
  assert.ok(conArte.imagen.endsWith(leida.version));
  const sin = await quitarImagenDeArma(e, a.id);
  assert.equal(sin.imagen, null);
  assert.equal(await leerImagenDeArma(e, a.id), null);
});

test('para el juego, las habilidades del Arma llegan resueltas y borrar una habilidad la quita del Arma', async () => {
  const e = nuevo();
  const h = await crearHabilidad(e, { ...colab, activador: 'al_atacar' });
  const a = await crearArma(e, { ...microfono, habilidades: [h.id] });
  const [juego] = await armasParaJuego(e);
  assert.equal(juego.codigo, a.codigo);
  assert.deepEqual(juego.habilidades.map((x) => x.nombre), ['Colab improvisada']);
  const r = await eliminarHabilidad(e, h.id);
  assert.deepEqual(r.cartasAfectadas, [a.codigo]);
  assert.deepEqual((await armasParaJuego(e))[0].habilidades, []);
});

// --- Cartas creadas por tipo (VTuber, Escenario, Canje) ----------------------------------------

const vtuberCreado = {
  tipo: 'vtuber',
  nombre: 'Neo Kat',
  coste: 4,
  salud: 4,
  ataque: 3,
  defensa: 2,
  habilidades: [],
  claves: [{ id: 'guardia' }],
  facciones: ['oni'],
};
const escenarioCreado = { tipo: 'escenario', nombre: 'Plaza del chat', rareza: 'rara', coste: 2, efectos: [{ tipo: 'robar', n: 1 }] };
const canjeCreado = {
  tipo: 'hechizo',
  nombre: 'Golpe de ban',
  rareza: 'epica',
  coste: 3,
  efectos: [{ tipo: 'danar', n: 3, alcance: 'rival_elegido' }],
  claves: [{ id: 'clipped' }],
};

test('cada tipo se guarda con su código (VTC, ESC, CNJ; ARM sin cambiar) y lo que no aplica queda vacío', async () => {
  const e = nuevo();
  const arma = await crearArma(e, microfono);
  const v = await crearArma(e, vtuberCreado, 'mad');
  const esc = await crearArma(e, escenarioCreado);
  const cnj = await crearArma(e, { ...canjeCreado, habilidades: [7], portador: 'luna' });
  assert.equal(arma.tipo, 'arma');
  assert.equal(arma.codigo, `ARM-${arma.id}`);
  assert.equal(v.codigo, `VTC-${v.id}`);
  assert.equal(esc.codigo, `ESC-${esc.id}`);
  assert.equal(cnj.codigo, `CNJ-${cnj.id}`);
  // La rareza del VTuber sale del Coste, como en las del catálogo.
  assert.equal(v.rareza, 'rara');
  assert.deepEqual(v.facciones, ['oni']);
  assert.deepEqual([v.salud, v.ataque, v.defensa], [4, 3, 2]);
  assert.deepEqual([esc.salud, esc.ataque, esc.defensa], [0, 0, 0]);
  // Un Canje no lleva habilidades ni portador aunque lleguen en el cuerpo.
  assert.deepEqual(cnj.habilidades, []);
  assert.equal(cnj.portador, null);
  assert.deepEqual(cnj.claves, [{ id: 'clipped' }]);
  const { armas } = await listarTcg(e);
  assert.deepEqual(armas.map((x) => x.codigo).sort(), [arma.codigo, v.codigo, esc.codigo, cnj.codigo].sort());
});

test('cada tipo rechaza lo que el motor no puede jugar', async () => {
  const e = nuevo();
  for (const malo of [
    { ...vtuberCreado, salud: 0 },
    { ...vtuberCreado, facciones: ['a', 'b', 'c'] },
    { ...vtuberCreado, facciones: ['No Vale'] },
    { ...escenarioCreado, efectos: [] },
    { ...escenarioCreado, efectos: [{ tipo: 'curar', n: 2, alcance: 'propio' }] },
    { ...canjeCreado, efectos: [] },
    { ...canjeCreado, efectos: [{ tipo: 'aura_ataque', n: 1, alcance: 'todos_propios' }] },
    { ...canjeCreado, efectos: [{ tipo: 'copiar', origen: 'mesa' }] },
    { ...canjeCreado, tipo: 'ficha' },
  ]) {
    await assert.rejects(crearArma(e, malo), (err) => err instanceof TcgError && err.status === 400, JSON.stringify(malo));
  }
  assert.equal(validarCartaCreada({ ...canjeCreado, rareza: 'mitica' }).ok, false);
});

test('un Escenario solo acepta habilidades que se disparan en un Escenario', async () => {
  const e = nuevo();
  const alAtacar = await crearHabilidad(e, { ...colab, requisito: { tipo: 'indie' }, activador: 'al_atacar' });
  const deFaccion = await crearHabilidad(e, { ...colab, activador: 'inicio_turno' });
  const sirve = await crearHabilidad(e, { ...colab, requisito: { tipo: 'indie' }, activador: 'inicio_turno' });
  for (const id of [alAtacar.id, deFaccion.id]) {
    await assert.rejects(crearArma(e, { ...escenarioCreado, efectos: [], habilidades: [id] }), (err) => err.status === 400);
  }
  const esc = await crearArma(e, { ...escenarioCreado, efectos: [], habilidades: [sirve.id] });
  assert.deepEqual(esc.habilidades, [sirve.id]);
  // En un VTuber creado sí vale cualquiera (las usa él, como las de la ficha).
  const v = await crearArma(e, { ...vtuberCreado, habilidades: [alAtacar.id, deFaccion.id] });
  assert.deepEqual(v.habilidades, [alAtacar.id, deFaccion.id]);
});

test('editar mantiene el tipo (y el código): cambiarlo se rechaza', async () => {
  const e = nuevo();
  const v = await crearArma(e, vtuberCreado);
  const editado = await editarArma(e, v.id, { ...vtuberCreado, tipo: undefined, ataque: 5, facciones: [] });
  assert.equal(editado.tipo, 'vtuber');
  assert.equal(editado.codigo, v.codigo);
  assert.equal(editado.ataque, 5);
  assert.deepEqual(editado.facciones, []);
  await assert.rejects(editarArma(e, v.id, { ...microfono, tipo: 'arma' }), (err) => err.status === 400);
  await assert.rejects(editarArma(e, 999, vtuberCreado), (err) => err.status === 404);
});

test('para el juego llegan con su tipo y borrar una habilidad nombra la carta por su código', async () => {
  const e = nuevo();
  const h = await crearHabilidad(e, { ...colab, requisito: { tipo: 'indie' } });
  const v = await crearArma(e, { ...vtuberCreado, habilidades: [h.id] });
  const cnj = await crearArma(e, canjeCreado);
  const juego = await armasParaJuego(e);
  const vj = juego.find((x) => x.codigo === v.codigo);
  assert.equal(vj.tipo, 'vtuber');
  assert.deepEqual(vj.facciones, ['oni']);
  assert.deepEqual(vj.habilidades.map((x) => x.nombre), ['Colab improvisada']);
  assert.equal(juego.find((x) => x.codigo === cnj.codigo).tipo, 'hechizo');
  const r = await eliminarHabilidad(e, h.id);
  assert.deepEqual(r.cartasAfectadas, [v.codigo]);
});

test('una tabla de Armas de antes (sin tipo ni facciones) gana las columnas y sus filas siguen siendo Armas', async () => {
  const db = new DatabaseSync(':memory:');
  db.exec(`CREATE TABLE tcg_arma (
    id INTEGER PRIMARY KEY AUTOINCREMENT, nombre TEXT NOT NULL, rareza TEXT NOT NULL, coste INTEGER NOT NULL,
    salud INTEGER NOT NULL, ataque INTEGER NOT NULL, defensa INTEGER NOT NULL, efectos TEXT NOT NULL,
    habilidades TEXT NOT NULL, claves TEXT NOT NULL, portador TEXT, portador_nombre TEXT, imagen BLOB,
    imagen_version TEXT, creado TEXT NOT NULL, actualizado TEXT NOT NULL, autor TEXT)`);
  db.prepare(
    `INSERT INTO tcg_arma (nombre, rareza, coste, salud, ataque, defensa, efectos, habilidades, claves, creado, actualizado)
     VALUES ('Vieja', 'rara', 2, 0, 2, 0, '[]', '[]', '[]', 'x', 'x')`,
  ).run();
  const e = ejecutorSqlite(db);
  const { armas } = await listarTcg(e);
  assert.equal(armas[0].tipo, 'arma');
  assert.equal(armas[0].codigo, `ARM-${armas[0].id}`);
  assert.equal((await armasParaJuego(e))[0].tipo, 'arma');
  const v = await crearArma(e, vtuberCreado);
  assert.equal(v.codigo, `VTC-${v.id}`);
});

test('el encuadre del dibujo de una carta creada se valida, se guarda y llega al juego', async () => {
  const e = nuevo();
  const fuera = validarCartaCreada({ ...microfono, encuadre: { x: 2, y: 0, zoom: 1 } });
  assert.equal(fuera.ok, false);
  assert.equal(fuera.errores.at(-1).ruta, 'encuadre');

  const creada = await crearArma(e, { ...microfono, encuadre: { x: -0.1, y: 0.2, zoom: 1.5 } });
  assert.deepEqual(creada.encuadre, { x: -0.1, y: 0.2, zoom: 1.5 });
  const [enJuego] = await armasParaJuego(e);
  assert.deepEqual(enJuego.encuadre, { x: -0.1, y: 0.2, zoom: 1.5 });

  // Editar sin encuadre (o con el neutro) lo quita: el dibujo vuelve al de siempre.
  const editada = await editarArma(e, creada.id, { ...microfono, encuadre: { x: 0, y: 0, zoom: 1 } });
  assert.equal(editada.encuadre, null);
});

test('una carta de evento guarda sus fechas, llega con ellas al juego y se le pueden quitar', async () => {
  const e = nuevo();
  const evento = { desde: '2026-12-28', hasta: '2027-01-10' };
  const creada = await crearArma(e, { ...microfono, evento });
  assert.deepEqual(creada.evento, evento);
  assert.deepEqual((await armasParaJuego(e))[0].evento, evento);
  const editar = async (cambio, dia) => (await editarArma(e, creada.id, { ...microfono, ...cambio }, null, new Date(`${dia}T15:00:00Z`))).evento;
  const despues = { ...evento, hasta: '2027-01-20' };
  assert.deepEqual(await editar({ evento: despues }, '2026-12-27'), despues, 'antes de empezar sigue sin estrenar');
  // Repetir el evento, o marcar una carta de siempre, no se la quita a quien ya la tiene.
  const otroAno = { desde: '2027-12-28', hasta: '2028-01-10' };
  assert.deepEqual(await editar({ evento: otroAno }, '2027-02-01'), { ...otroAno, yaSalio: true });
  assert.deepEqual((await armasParaJuego(e))[0].evento, { ...otroAno, yaSalio: true }, 'y el juego se entera');
  assert.deepEqual(await editar({ evento: { ...otroAno, yaSalio: false } }, '2027-02-02'), { ...otroAno, yaSalio: true });
  assert.equal(await editar({}, '2027-02-03'), null);
  assert.equal((await armasParaJuego(e))[0].evento, null);
  assert.deepEqual(await editar({ evento: otroAno }, '2027-02-04'), { ...otroAno, yaSalio: true });
  await assert.rejects(crearArma(e, { ...microfono, evento: { desde: '2027-01-10', hasta: '2026-12-28' } }), (err) => err.status === 400);
});

// --- Cartas de diseño editadas y arte propio de las fichas -------------------------------------

test('editar una carta de diseño la guarda con su código SUP: una por código y del tipo de su letra', async () => {
  const e = nuevo();
  const esc = await crearArma(e, { ...escenarioCreado, reemplaza: 'SUP-E2' });
  assert.equal(esc.reemplaza, 'SUP-E2');
  assert.equal(esc.codigo, 'SUP-E2');
  const [enJuego] = await armasParaJuego(e);
  assert.equal(enJuego.codigo, 'SUP-E2');
  await assert.rejects(crearArma(e, { ...escenarioCreado, reemplaza: 'SUP-E2' }), (err) => err.status === 409);
  // La letra manda el tipo: un Escenario no reemplaza un Canje, y lo que no es de diseño no vale.
  for (const reemplaza of ['SUP-H3', 'VTC-4', 'SUP-E0', 'sup-e2']) {
    await assert.rejects(crearArma(e, { ...escenarioCreado, reemplaza }), (err) => err.status === 400);
  }
  // Editar no cambia qué carta reemplaza; borrar devuelve la original.
  const editada = await editarArma(e, esc.id, { ...escenarioCreado, coste: 4, reemplaza: 'SUP-E3' });
  assert.equal(editada.reemplaza, 'SUP-E2');
  assert.equal(editada.coste, 4);
  await eliminarArma(e, esc.id);
  assert.deepEqual(await armasParaJuego(e), []);
  assert.equal((await crearArma(e, { ...escenarioCreado, reemplaza: 'SUP-E2' })).codigo, 'SUP-E2');
});

test('un Canje sin efectos solo vale con una palabra clave que actúa sola (Donación, Resub)', () => {
  assert.equal(validarCartaCreada({ ...canjeCreado, efectos: [], claves: [{ id: 'donacion', n: 5 }] }).ok, true);
  assert.equal(validarCartaCreada({ ...canjeCreado, efectos: [], claves: [{ id: 'resub', n: 1 }] }).ok, true);
  assert.equal(validarCartaCreada({ ...canjeCreado, efectos: [], claves: [{ id: 'clipped' }] }).ok, false);
  assert.equal(validarCartaCreada({ ...canjeCreado, efectos: [], claves: [] }).ok, false);
});

test('el arte propio de una ficha para el juego: solo WebP válido, versionado y se puede quitar', async () => {
  const e = nuevo();
  await assert.rejects(guardarArteDeFicha(e, 'luna', Buffer.from('no soy una imagen')), (err) => err.status === 400);
  await assert.rejects(guardarArteDeFicha(e, '../etc', webp(720, 1008)), (err) => err.status === 404);
  assert.equal(await leerArteDeFicha(e, 'luna'), null);
  assert.equal((await artesParaJuego(e, ['luna'])).size, 0);

  const guardado = await guardarArteDeFicha(e, 'luna', webp(720, 1008), 'mad', new Date('2026-12-18T12:00:00Z'));
  assert.match(guardado.imagen, /^\/api\/game\/arte\/luna\?v=/);
  const leido = await leerArteDeFicha(e, 'luna');
  assert.equal(leido.bytes.length, webp(720, 1008).length);
  assert.ok(guardado.imagen.endsWith(leido.version));
  const artes = await artesParaJuego(e, ['luna', 'sol']);
  assert.deepEqual([...artes.keys()], ['luna']);
  assert.equal(artes.get('luna'), guardado.imagen);

  // Subir otro lo reemplaza con otra versión.
  const otro = await guardarArteDeFicha(e, 'luna', webp(600, 840), 'mad', new Date('2026-12-18T13:00:00Z'));
  assert.notEqual(otro.imagen, guardado.imagen);

  assert.deepEqual(await quitarArteDeFicha(e, 'luna'), { slug: 'luna', imagen: null });
  assert.equal(await leerArteDeFicha(e, 'luna'), null);
});

test('el fondo propio de una ficha para el juego va aparte del arte y se puede quitar', async () => {
  const e = nuevo();
  await assert.rejects(guardarFondoDeFicha(e, 'luna', Buffer.from('no soy una imagen')), (err) => err.status === 400);
  await assert.rejects(guardarFondoDeFicha(e, '../etc', webp(720, 1008)), (err) => err.status === 404);
  assert.equal(await leerFondoDeFicha(e, 'luna'), null);

  const fondo = await guardarFondoDeFicha(e, 'luna', webp(720, 1008), 'mad', new Date('2026-12-19T12:00:00Z'));
  assert.match(fondo.imagen, /^\/api\/game\/fondo\/luna\?v=/);
  assert.equal((await leerFondoDeFicha(e, 'luna')).bytes.length, webp(720, 1008).length);
  assert.equal((await fondosParaJuego(e, ['luna', 'sol'])).get('luna'), fondo.imagen);
  // El fondo no es el arte: cada capa en su tabla.
  assert.equal(await leerArteDeFicha(e, 'luna'), null);
  assert.equal((await artesParaJuego(e, ['luna'])).size, 0);

  assert.deepEqual(await quitarFondoDeFicha(e, 'luna'), { slug: 'luna', imagen: null });
  assert.equal(await leerFondoDeFicha(e, 'luna'), null);
});

test('un Escenario se guarda para todas o para una facción (Ritcher, 2026-12-21)', async () => {
  const e = nuevo();
  const esc = await crearArma(e, { ...escenarioCreado, facciones: ['hololive'] });
  assert.deepEqual(esc.facciones, ['hololive']);
  const todas = await crearArma(e, escenarioCreado);
  assert.deepEqual(todas.facciones, []);
  await assert.rejects(crearArma(e, { ...escenarioCreado, facciones: ['hololive', 'nijisanji'] }), (err) => err.status === 400);
});
