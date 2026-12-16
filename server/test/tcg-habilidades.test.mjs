/** Habilidades del TCG del mantenedor: CRUD, validación estructurada y asignación a cartas. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';

import { ejecutorSqlite } from '../src/solicitudes.mjs';
import {
  TcgError,
  asignacionesParaJuego,
  asignarACarta,
  crearHabilidad,
  editarHabilidad,
  eliminarHabilidad,
  listarTcg,
} from '../src/tcg-habilidades.mjs';
import { validarHabilidad, validarAsignacion } from '../../shared/tcg-habilidades.mjs';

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
