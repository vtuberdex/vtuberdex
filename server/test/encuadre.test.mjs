/** Encuadre del dibujo (`shared/encuadre.mjs`): validación, lectura tolerante y la cuenta del rectángulo. */
import { test } from "node:test";
import assert from "node:assert/strict";

import {
  claveDeEncuadre,
  encuadreDeTexto,
  rectanguloConEncuadre,
  textoDeEncuadre,
  validarEncuadre,
} from "../../shared/encuadre.mjs";

test("validar: ausente o neutro es null; lo demás se redondea a 3 decimales", () => {
  assert.deepEqual(validarEncuadre(undefined), { ok: true, encuadre: null });
  assert.deepEqual(validarEncuadre({ x: 0, y: 0, zoom: 1 }), { ok: true, encuadre: null });
  assert.deepEqual(validarEncuadre({ x: 0.00001, zoom: 1.0002 }), { ok: true, encuadre: null });
  // Un campo que falta vale el neutro.
  assert.deepEqual(validarEncuadre({ zoom: 1.23456 }), { ok: true, encuadre: { x: 0, y: 0, zoom: 1.235 } });
});

test("validar: fuera de rango, no numérico o no objeto se rechaza con mensaje", () => {
  for (const malo of [{ x: 0.6 }, { y: -0.51 }, { zoom: 0.4 }, { zoom: 3.1 }, { x: "0.1" }, { x: Number.NaN }, [1, 2], "x"]) {
    const r = validarEncuadre(malo);
    assert.equal(r.ok, false, JSON.stringify(malo));
    assert.match(r.mensaje, /encuadre/i);
  }
});

test("leer de la base es tolerante: JSON roto o fuera de rango = sin encuadre", () => {
  assert.equal(encuadreDeTexto(null), null);
  assert.equal(encuadreDeTexto("{roto"), null);
  assert.equal(encuadreDeTexto('{"x":9,"y":0,"zoom":1}'), null);
  assert.deepEqual(encuadreDeTexto('{"x":0.1,"y":0,"zoom":2}'), { x: 0.1, y: 0, zoom: 2 });
  assert.equal(textoDeEncuadre({ x: 0, y: 0, zoom: 1 }), null);
  assert.equal(textoDeEncuadre({ x: 0.1, y: 0, zoom: 2 }), '{"x":0.1,"y":0,"zoom":2}');
  assert.equal(claveDeEncuadre(null), "");
  assert.equal(claveDeEncuadre({ x: 0.1, y: 0, zoom: 2 }), "0.1,0,2");
});

test("rectángulo: el neutro deja el encaje de siempre; zoom desde el centro de la ventana y desplazamiento relativo", () => {
  const ventana = { x: 10, y: 10, w: 340, h: 484 };
  const base = { x: 10, y: 10, w: 340, h: 476 };
  assert.equal(rectanguloConEncuadre(base, ventana, null), base);
  assert.equal(rectanguloConEncuadre(base, ventana, { x: 0, y: 0, zoom: 1 }), base);

  // Solo desplazamiento: un 10 % del ancho a la derecha y un 5 % del alto hacia arriba.
  const movido = rectanguloConEncuadre(base, ventana, { x: 0.1, y: -0.05, zoom: 1 });
  assert.equal(movido.x, 10 + 34);
  assert.ok(Math.abs(movido.y - (10 - 24.2)) < 1e-9);
  assert.deepEqual([movido.w, movido.h], [340, 476]);

  // Zoom ×2 sobre una base que llena la ventana: crece alrededor del centro, que no se mueve.
  const lleno = { ...ventana };
  const doble = rectanguloConEncuadre(lleno, ventana, { x: 0, y: 0, zoom: 2 });
  assert.equal(doble.w, 680);
  assert.equal(doble.h, 968);
  assert.equal(doble.x + doble.w / 2, ventana.x + ventana.w / 2);
  assert.equal(doble.y + doble.h / 2, ventana.y + ventana.h / 2);
});
