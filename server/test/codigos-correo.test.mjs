// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/**
 * Los códigos que una persona TECLEA (inscripción, cambios, baja): cortos, sin caracteres que se confundan y
 * sin importar mayúsculas, espacios ni guiones. Antes eran 43 caracteres base64url sensibles a mayúsculas y
 * la gente no pasaba del paso del código.
 */
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";

import { ejecutorSqlite } from "../src/solicitudes.mjs";
import {
  LARGO_CODIGO,
  consumirToken,
  correoDelToken,
  crearToken,
  normalizarCodigo,
} from "../src/verificacion.mjs";

const nuevoEjecutor = () => ejecutorSqlite(new DatabaseSync(":memory:"));

test("los códigos de formulario son 12 caracteres legibles en grupos de cuatro", async () => {
  const e = nuevoEjecutor();
  for (const proposito of ["inscripcion", "modificacion", "solicitud"]) {
    const codigo = await crearToken(e, { proposito, email: "a@b.cl" });
    assert.match(codigo, /^[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}$/);
    assert.doesNotMatch(codigo, /[01OIL]/, "sin caracteres que se confunden");
    assert.equal(normalizarCodigo(codigo).length, LARGO_CODIGO);
  }
});

test("se acepta en minúsculas, sin guiones o con espacios, y sigue siendo de un solo uso", async () => {
  const e = nuevoEjecutor();
  const codigo = await crearToken(e, { proposito: "inscripcion", email: "a@b.cl" });
  const escrito = ` ${codigo.toLowerCase().replaceAll("-", " ")} `;
  assert.deepEqual(await correoDelToken(e, escrito, "inscripcion"), { email: "a@b.cl" });
  const gastado = await consumirToken(e, escrito, "inscripcion");
  assert.equal(gastado?.email, "a@b.cl");
  assert.equal(await consumirToken(e, codigo, "inscripcion"), null, "no se gasta dos veces");
});

test("un código de un formulario no sirve para otro ni con un carácter cambiado", async () => {
  const e = nuevoEjecutor();
  const codigo = await crearToken(e, { proposito: "inscripcion", email: "a@b.cl" });
  assert.equal(await consumirToken(e, codigo, "modificacion"), null);
  const otro = codigo.startsWith("A") ? `B${codigo.slice(1)}` : `A${codigo.slice(1)}`;
  assert.equal(await consumirToken(e, otro, "inscripcion"), null);
});

test("los enlaces de acceso siguen siendo largos y exactos", async () => {
  const e = nuevoEjecutor();
  const token = await crearToken(e, { proposito: "admin", email: "a@b.cl" });
  assert.ok(token.length >= 40);
  assert.equal(await correoDelToken(e, token.toUpperCase(), "admin"), null);
  assert.deepEqual(await correoDelToken(e, token, "admin"), { email: "a@b.cl" });
});
