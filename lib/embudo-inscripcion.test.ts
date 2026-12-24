// @vitest-environment node
// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
/**
 * Embudo de la inscripción: hasta qué paso llega la gente, qué campo la frena y qué falla en su navegador. Lo que
 * importa tanto como lo que se cuenta es lo que NO se guarda: nada escrito, nada que señale a una persona.
 */
import { DatabaseSync } from "node:sqlite";

import { beforeEach, describe, expect, test } from "vitest";

import {
  faltasDelPaso,
  type PasoInscripcion,
} from "@/components/solicitudes/validar-inscripcion";
import {
  EVENTOS_POR_MINUTO,
  recibirEventoDeInscripcion,
  reiniciarFrenoDeEventos,
} from "@/lib/embudo-inscripcion.mjs";
import {
  anotarEvento,
  limpiarEvento,
  resumenDeFormularios,
  resumenDelEmbudo,
  VIDA_EMBUDO_DIAS,
} from "@/server/src/embudo-inscripcion.mjs";
import { registrarRechazo } from "@/server/src/rechazos.mjs";
import { ejecutorSqlite } from "@/server/src/solicitudes.mjs";

const IPHONE =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1";
const DIA = 24 * 60 * 60 * 1000;

let db: DatabaseSync;
let ejecutor: ReturnType<typeof ejecutorSqlite>;
beforeEach(() => {
  db = new DatabaseSync(":memory:");
  ejecutor = ejecutorSqlite(db);
  reiniciarFrenoDeEventos();
});

const anotar = (cuerpo: unknown, extra: Record<string, unknown> = {}) =>
  anotarEvento(ejecutor, {
    cuerpo,
    navegador: "safari",
    so: "ios",
    ...extra,
  });

const peticion = (cuerpo: unknown, cabeceras: Record<string, string> = {}) =>
  new Request("http://localhost/api/inscripciones/evento", {
    method: "POST",
    headers: { host: "localhost", "user-agent": IPHONE, ...cabeceras },
    body: typeof cuerpo === "string" ? cuerpo : JSON.stringify(cuerpo),
  });

describe("resumenDelEmbudo", () => {
  test("cuenta cuántas llegan a cada paso y cuántas envían, también por dispositivo", async () => {
    await anotar({ evento: "llega", paso: 1 });
    await anotar({ evento: "llega", paso: 1 });
    await anotar({ evento: "llega", paso: 2 });
    await anotar(
      { evento: "llega", paso: 1 },
      { navegador: "chrome", so: "android" },
    );
    await anotar(
      { evento: "enviada", paso: 5 },
      { navegador: "chrome", so: "android" },
    );
    const r = await resumenDelEmbudo(ejecutor);
    expect(r.pasos).toEqual([
      { paso: 1, n: 3 },
      { paso: 2, n: 1 },
      { paso: 3, n: 0 },
      { paso: 4, n: 0 },
      { paso: 5, n: 0 },
    ]);
    expect(r.enviadas).toBe(1);
    expect(r.porDispositivo).toEqual([
      { navegador: "safari", so: "ios", empezaron: 2, enviaron: 0 },
      { navegador: "chrome", so: "android", empezaron: 1, enviaron: 1 },
    ]);
  });

  test("quien abre el enlace del correo no se cuenta dos veces en el paso 2", async () => {
    await anotar({ evento: "llega", paso: 2 });
    await anotar({ evento: "llega", paso: 2, detalle: "enlace" });
    const r = await resumenDelEmbudo(ejecutor);
    expect(r.pasos[1]).toEqual({ paso: 2, n: 1 });
    expect(r.porEnlace).toBe(1);
  });

  test("agrupa las faltas por campo y los fallos por código y dispositivo", async () => {
    const faltas = [
      { campo: "socials", motivo: "invalido" },
      { campo: "name", motivo: "vacio" },
    ];
    await anotar({ evento: "falta", paso: 3, faltas });
    await anotar({ evento: "falta", paso: 3, faltas: [faltas[0]] });
    await anotar({ evento: "fallo", paso: 4, detalle: "imagen_navegador" });
    const r = await resumenDelEmbudo(ejecutor);
    expect(r.faltas).toEqual([
      { paso: 3, campo: "socials", motivo: "invalido", n: 2 },
      { paso: 3, campo: "name", motivo: "vacio", n: 1 },
    ]);
    expect(r.fallos).toEqual([
      {
        paso: 4,
        codigo: "imagen_navegador",
        navegador: "safari",
        so: "ios",
        n: 1,
      },
    ]);
  });

  test("solo cuenta la ventana pedida y poda lo viejo", async () => {
    const ahora = new Date("2026-12-24T12:00:00Z");
    const llega = { evento: "llega", paso: 1 };
    await anotar(llega, { ahora: new Date(ahora.getTime() - 10 * DIA) });
    await anotar(llega, { ahora });
    const en = async (dias: number) =>
      (await resumenDelEmbudo(ejecutor, { dias, ahora })).pasos[0].n;
    expect(await en(7)).toBe(1);
    expect(await en(30)).toBe(2);
    await anotar(llega, {
      ahora: new Date(ahora.getTime() + (VIDA_EMBUDO_DIAS - 5) * DIA),
    });
    // Quedan el de `ahora` y el nuevo; el de diez días antes se podó (sin poda serían 3).
    expect(await en(30)).toBe(2);
  });
});

test("el mantenedor recibe los rechazos del servidor y el embudo juntos", async () => {
  await registrarRechazo(ejecutor, {
    formulario: "inscripcion",
    codigo: "payload_invalido",
    status: 400,
  });
  await anotar({ evento: "llega", paso: 1 });
  const r = await resumenDeFormularios(ejecutor, { dias: 7 });
  expect(r.total).toBe(1);
  expect(r.embudo.pasos[0].n).toBe(1);
});

describe("limpiarEvento: lista blanca", () => {
  test.each([
    ["un evento desconocido", { evento: "hola", paso: 1 }],
    ["un paso que no existe", { evento: "llega", paso: 9 }],
    ["un código inventado", { evento: "fallo", paso: 1, detalle: "luna@x.com" }],
    [
      "un campo inventado",
      { evento: "falta", paso: 1, faltas: [{ campo: "clave", motivo: "vacio" }] },
    ],
    ["algo que no es un objeto", null],
    ["un código http imposible", { evento: "fallo", paso: 1, detalle: "http_99999" }],
  ])("descarta %s", (_, cuerpo) => {
    expect(limpiarEvento(cuerpo)).toEqual([]);
  });

  test("conoce todos los campos que el formulario puede marcar como falta", () => {
    const vacio = {
      name: "",
      email: "",
      codigo: "",
      languages: [],
      socials: [],
      imageId: "",
      logoId: "",
      cardText: "",
      perfil: {
        modeler: "",
        hashtag: "",
        height: "",
        birthday: "",
        favoriteFood: "",
        dislikedFood: "",
        favoriteGame: "",
        favoriteSeries: "",
        favoriteMusic: "",
        favoriteAnime: "",
        favoriteAnimal: "",
        favoriteColor: "",
      },
      acepta: false,
    };
    for (const paso of [1, 2, 3, 4, 5] as PasoInscripcion[]) {
      const faltas = faltasDelPaso(paso, vacio);
      expect(limpiarEvento({ evento: "falta", paso, faltas })).toHaveLength(
        faltas.length,
      );
    }
  });
});

describe("POST /api/inscripciones/evento", () => {
  test("guarda la familia del navegador y nada de la persona", async () => {
    const res = await recibirEventoDeInscripcion(
      peticion(
        {
          evento: "fallo",
          paso: 1,
          detalle: "red",
          email: "luna@example.com",
          navegador: "mentira",
        },
        { "x-forwarded-for": "203.0.113.9" },
      ),
      ejecutor,
    );
    expect(res.status).toBe(204);
    const filas = db.prepare("SELECT * FROM embudo_inscripcion").all();
    expect(filas).toHaveLength(1);
    expect(Object.keys(filas[0]).sort()).toEqual(
      ["detalle", "dia", "evento", "n", "navegador", "paso", "so"].sort(),
    );
    expect(filas[0]).toMatchObject({ navegador: "safari", so: "ios", n: 1 });
    expect(JSON.stringify(filas)).not.toMatch(/luna|203\.0|mentira|iPhone/);
  });

  test("responde 204 a un cuerpo ilegible, a un robot y a otro origen, sin guardar nada", async () => {
    const llega = { evento: "llega", paso: 1 };
    for (const p of [
      peticion("{no es json"),
      peticion(llega, { "user-agent": "Googlebot/2.1" }),
      peticion(llega, { origin: "https://otro.example" }),
    ]) {
      expect((await recibirEventoDeInscripcion(p, ejecutor)).status).toBe(204);
    }
    expect((await resumenDelEmbudo(ejecutor)).pasos[0].n).toBe(0);
  });

  test("un cuerpo enorme se rechaza", async () => {
    const p = peticion({ evento: "llega", paso: 1, x: "a".repeat(5000) });
    expect((await recibirEventoDeInscripcion(p, ejecutor)).status).toBe(413);
  });

  test("tiene un tope por minuto: una avalancha no llega a la base", async () => {
    for (let i = 0; i < EVENTOS_POR_MINUTO + 20; i += 1) {
      await recibirEventoDeInscripcion(
        peticion({ evento: "llega", paso: 1 }),
        ejecutor,
      );
    }
    expect((await resumenDelEmbudo(ejecutor)).pasos[0].n).toBe(
      EVENTOS_POR_MINUTO,
    );
  });

  test("si la base falla, la persona no se entera", async () => {
    const rota = {
      execute: () => Promise.reject(new Error("caída")),
      exec: () => Promise.reject(new Error("caída")),
    };
    const res = await recibirEventoDeInscripcion(
      peticion({ evento: "llega", paso: 1 }),
      rota,
    );
    expect(res.status).toBe(204);
  });
});
