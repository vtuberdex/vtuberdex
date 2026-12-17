/** Habilidades del TCG del mantenedor: CRUD, validación estructurada y asignación a cartas. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';

import { ejecutorSqlite } from '../src/solicitudes.mjs';
import {
  TcgError,
  armasParaJuego,
  asignacionesParaJuego,
  asignarACarta,
  crearArma,
  crearHabilidad,
  editarArma,
  editarHabilidad,
  eliminarArma,
  eliminarHabilidad,
  guardarImagenDeArma,
  leerImagenDeArma,
  listarTcg,
  quitarImagenDeArma,
} from '../src/tcg-habilidades.mjs';
import { validarArma, validarHabilidad, validarAsignacion } from '../../shared/tcg-habilidades.mjs';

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
