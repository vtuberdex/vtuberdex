import assert from "node:assert/strict";
import test from "node:test";

import { responderErrorInterno } from "../src/http-errores.mjs";

function respuestaFalsa() {
  return {
    codigo: 0,
    cuerpo: undefined,
    status(n) {
      this.codigo = n;
      return this;
    },
    json(c) {
      this.cuerpo = c;
      return this;
    },
  };
}

test("un error interno responde solo el código, sin el mensaje ni la traza", (t) => {
  t.mock.method(console, "error", () => {});
  const res = respuestaFalsa();
  responderErrorInterno(res, new Error("SQLITE_CONSTRAINT: /var/lib/vtuberdex/db.sqlite"), "error_al_guardar");
  assert.equal(res.codigo, 500);
  assert.deepEqual(res.cuerpo, { error: "error_al_guardar" });
  assert.equal(console.error.mock.callCount(), 1);
});

test("acepta otro status, como el 503 de la cola de solicitudes", (t) => {
  t.mock.method(console, "error", () => {});
  const res = respuestaFalsa();
  responderErrorInterno(res, new Error("x"), "solicitudes_no_disponibles", 503);
  assert.equal(res.codigo, 503);
  assert.deepEqual(res.cuerpo, { error: "solicitudes_no_disponibles" });
});
