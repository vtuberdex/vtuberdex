// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
import { test } from "node:test";
import assert from "node:assert/strict";

import { cadenaDeMadres, familiaDe, mapaDeMadres } from "../../shared/facciones-madre.mjs";

const CATALOGO = [
  { slug: "netherbane", label: "Netherbane" },
  { slug: "netherbane-oni", label: "Netherbane (Oni)" }, // huérfana: sin madre guardada
  { slug: "oni-rojo", label: "Oni rojo", parentSlug: "netherbane-oni" },
  { slug: "glovecaller", label: "Glovecaller" },
  { slug: "glovecaller-elfs", label: "Elfs", parentSlug: "glovecaller" },
  { slug: "guardia", label: "Guardia [Glovecaller]" }, // corchete con otra madre: no casa por etiqueta
  { slug: "star-wanderers", label: "Star Wanderers" },
  { slug: "terran", label: "Terran" },
];

test("la madre guardada manda; sin ella se deduce del nombre como en la migración", () => {
  const mapa = mapaDeMadres(CATALOGO);
  assert.equal(mapa["netherbane-oni"], "netherbane"); // «Netherbane (Oni)» → Netherbane
  assert.equal(mapa["oni-rojo"], "netherbane-oni");
  assert.equal(mapa["glovecaller-elfs"], "glovecaller");
  assert.equal(mapa.guardia, undefined); // «Guardia» no es una facción
  assert.equal(mapa.netherbane, undefined);
  assert.equal(mapa["star-wanderers"], undefined);
  assert.deepEqual(cadenaDeMadres("oni-rojo", mapa), ["netherbane-oni", "netherbane"]);
});

test("respaldo por slug: «Netherbane Oni» sin paréntesis cuelga de netherbane", () => {
  const mapa = mapaDeMadres([
    { slug: "netherbane", label: "Netherbane" },
    { slug: "netherbane-oni", label: "Netherbane Oni" },
  ]);
  assert.equal(mapa["netherbane-oni"], "netherbane");
});

test("familia: la madre trae a todas sus subfacciones; la hija no trae a la madre", () => {
  const mapa = mapaDeMadres(CATALOGO);
  assert.deepEqual(familiaDe(["netherbane"], CATALOGO, mapa), ["netherbane", "netherbane-oni", "oni-rojo"]);
  assert.deepEqual(familiaDe(["netherbane-oni"], CATALOGO, mapa), ["netherbane-oni", "oni-rojo"]);
  assert.deepEqual(familiaDe(["terran"], CATALOGO, mapa), ["terran"]);
});

test("un ciclo en los datos no cuelga la cadena", () => {
  assert.deepEqual(cadenaDeMadres("a", { a: "b", b: "a" }), ["b"]);
});
