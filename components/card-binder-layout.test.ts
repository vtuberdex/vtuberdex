/**
 * Geometría del libro de cartas, fijada sin navegador.
 *
 * jsdom no puede ver la escena WebGL, pero el fallo que más cuesta de depurar en un
 * paso de página 3D es geométrico: una carta que al terminar el giro NO cae en su
 * funda, o que atraviesa la hoja que la tapa. Las matrices son puras, así que se
 * comprueban aquí con números.
 */
import { readFileSync } from "node:fs";

import { Matrix4 } from "three";
import { describe, expect, it } from "vitest";

import { BINDER, RENDER } from "@/components/card3d-config";
import {
  CARD_H,
  CARD_W,
  CARDS_PER_SPREAD,
  advanceFlip,
  allSlotPositions,
  bookDimensions,
  cartasPorHoja,
  columnasParaProporcion,
  easeFlip,
  fitCameraZ,
  isStaticCardVisible,
  planPlacements,
  proporcionDelLibro,
  sheetAngle,
  slotPosition,
  slotSide,
} from "@/components/card-binder-layout";
import {
  sheetCardLocalMatrix,
  sheetMatrix,
  staticCardMatrix,
  worldPosition,
} from "@/components/card-binder-matrices";

const close = (a: number, b: number, eps = 1e-6) => Math.abs(a - b) < eps;

describe("fundas del libro", () => {
  it("hay 8 slots: 4 a la izquierda del lomo y 4 a la derecha, en orden de lectura", () => {
    const positions = allSlotPositions();
    expect(positions).toHaveLength(CARDS_PER_SPREAD);
    positions.slice(0, 4).forEach((p) => expect(p.x).toBeLessThan(0));
    positions.slice(4).forEach((p) => expect(p.x).toBeGreaterThan(0));
    // Fila a fila: el slot 0 está arriba a la izquierda de su hoja y el 1 a su derecha.
    expect(positions[0].y).toBeGreaterThan(positions[2].y);
    expect(positions[0].x).toBeLessThan(positions[1].x);
    expect(positions[4].x).toBeLessThan(positions[5].x);
    expect(slotSide(3)).toBe("left");
    expect(slotSide(4)).toBe("right");
  });

  it("la hoja izquierda es el espejo exacto de la derecha", () => {
    // El slot 0 (arriba-izquierda de la izquierda) refleja al 5 (arriba-derecha de la derecha).
    const left = slotPosition(0);
    const right = slotPosition(5);
    expect(close(left.x, -right.x)).toBe(true);
    expect(close(left.y, right.y)).toBe(true);
  });

  it("ninguna funda se sale de su hoja ni pisa el lomo", () => {
    const { pageW, pageCenterX } = bookDimensions();
    const inner = pageCenterX - pageW / 2;
    const outer = pageCenterX + pageW / 2;
    for (const p of allSlotPositions()) {
      const ax = Math.abs(p.x);
      expect(ax - CARD_W / 2).toBeGreaterThanOrEqual(
        inner + BINDER.pocketPad - 1e-9,
      );
      expect(ax + CARD_W / 2).toBeLessThanOrEqual(
        outer - BINDER.pocketPad + 1e-9,
      );
    }
    expect(inner).toBeGreaterThanOrEqual(BINDER.spine / 2);
  });

  it("las cartas no se solapan entre sí", () => {
    const positions = allSlotPositions();
    for (let i = 0; i < positions.length; i += 1) {
      for (let j = i + 1; j < positions.length; j += 1) {
        const dx = Math.abs(positions[i].x - positions[j].x);
        const dy = Math.abs(positions[i].y - positions[j].y);
        expect(
          dx >= CARD_W + BINDER.gap - 1e-9 || dy >= CARD_H + BINDER.gap - 1e-9,
        ).toBe(true);
      }
    }
  });
});

describe("giro de la hoja", () => {
  it("la curva arranca en 0 y termina en 1, pasando por la mitad en pie", () => {
    expect(easeFlip(0)).toBe(0);
    expect(easeFlip(1)).toBe(1);
    expect(easeFlip(0.5)).toBe(0.5);
    expect(easeFlip(-1)).toBe(0);
    expect(easeFlip(2)).toBe(1);
  });

  it("al avanzar la hoja derecha se levanta HACIA la cámara (z > 0) y aterriza a la izquierda", () => {
    const start = slotPosition(5);
    const local = sheetCardLocalMatrix(start, "front");
    const mid = new Matrix4().multiplyMatrices(
      sheetMatrix(sheetAngle(1, 0.5)),
      local,
    );
    expect(worldPosition(mid).z).toBeGreaterThan(1);
    const end = new Matrix4().multiplyMatrices(
      sheetMatrix(sheetAngle(1, 1)),
      local,
    );
    const landed = worldPosition(end);
    expect(close(landed.x, -start.x, 1e-9)).toBe(true);
    expect(close(landed.y, start.y)).toBe(true);
  });

  it("al retroceder la hoja izquierda también sube hacia la cámara", () => {
    const start = slotPosition(0);
    const local = sheetCardLocalMatrix(start, "front");
    const mid = new Matrix4().multiplyMatrices(
      sheetMatrix(sheetAngle(-1, 0.5)),
      local,
    );
    expect(worldPosition(mid).z).toBeGreaterThan(1);
  });

  it("una carta del DORSO cae exactamente en su funda de destino mirando a la cámara", () => {
    // Avanzar: la carta entrante del slot 0 viaja en el dorso de la hoja derecha.
    const target = slotPosition(0);
    const local = sheetCardLocalMatrix(target, "back");
    // Al empezar está reflejada detrás de la hoja derecha: x opuesta, z negativa.
    const before = worldPosition(
      new Matrix4().multiplyMatrices(sheetMatrix(sheetAngle(1, 0)), local),
    );
    expect(before.x).toBeGreaterThan(0);
    expect(before.z).toBeLessThan(0);
    // Al terminar está en su funda, por encima de la hoja, y su «frente» mira a +z.
    const end = new Matrix4().multiplyMatrices(
      sheetMatrix(sheetAngle(1, 1)),
      local,
    );
    const landed = worldPosition(end);
    expect(close(landed.x, target.x, 1e-9)).toBe(true);
    expect(close(landed.y, target.y)).toBe(true);
    expect(close(landed.z, BINDER.sheetZ + BINDER.cardLift, 1e-9)).toBe(true);
    const normal = {
      x: end.elements[8],
      y: end.elements[9],
      z: end.elements[10],
    };
    expect(normal.z).toBeGreaterThan(0.999);
    // La misma funda, fija: la carta no se mueve al dejar de depender de la hoja.
    const fixed = worldPosition(staticCardMatrix(target));
    expect(close(fixed.x, landed.x, 1e-9)).toBe(true);
    expect(close(fixed.y, landed.y)).toBe(true);
    expect(Math.abs(fixed.z - landed.z)).toBeLessThanOrEqual(
      BINDER.sheetZ + 1e-9,
    );
  });

  it("las cartas tapadas aparecen tras el umbral y las que van a taparse se esconden antes", () => {
    expect(isStaticCardVisible("none", 0)).toBe(true);
    expect(isStaticCardVisible("uncover", 0)).toBe(false);
    expect(isStaticCardVisible("uncover", -(BINDER.revealAngle + 0.01))).toBe(
      true,
    );
    expect(isStaticCardVisible("cover", -Math.PI / 2)).toBe(true);
    expect(
      isStaticCardVisible("cover", -(Math.PI - BINDER.revealAngle + 0.01)),
    ).toBe(false);
  });

  it("el giro se detiene en pie mientras no hay datos y sigue cuando llegan", () => {
    let p = 0;
    for (let i = 0; i < 200; i += 1) {
      p = advanceFlip(p, 0.016, false);
    }
    expect(p).toBe(BINDER.holdProgress);
    p = advanceFlip(p, 0.016, true);
    expect(p).toBeGreaterThan(BINDER.holdProgress);
    for (let i = 0; i < 200; i += 1) {
      p = advanceFlip(p, 0.016, true);
    }
    expect(p).toBe(1);
  });

  it("dura lo que dice la config", () => {
    const frames = Math.ceil(BINDER.flipMs / 16);
    let p = 0;
    for (let i = 0; i < frames - 2; i += 1) {
      p = advanceFlip(p, 0.016, true);
    }
    expect(p).toBeLessThan(1);
    for (let i = 0; i < 3; i += 1) {
      p = advanceFlip(p, 0.016, true);
    }
    expect(p).toBe(1);
  });
});

describe("cámara", () => {
  it("encaja el libro completo en cualquier proporción (gana la dimensión más exigente)", () => {
    const { spreadW, pageH } = bookDimensions();
    const native = fitCameraZ(spreadW / pageH);
    // Más ancho que el libro: manda el alto, la distancia no cambia.
    expect(close(fitCameraZ(3), native, 1e-9)).toBe(true);
    // Más estrecho (móvil en vertical): hay que alejarse para que entre el ancho.
    expect(fitCameraZ(0.6)).toBeGreaterThan(native);
    expect(fitCameraZ(0)).toBeGreaterThan(0);
  });
});

describe("reparto de cartas durante el giro", () => {
  const cards = (from: number) =>
    Array.from({ length: 8 }, (_, i) => ({ id: from + i }));

  it("sin giro, las 8 son fijas en orden de lectura", () => {
    const plan = planPlacements(cards(1), null);
    expect(plan).toHaveLength(8);
    plan.forEach((p, i) => {
      expect(p.slot).toBe(i);
      expect(p.role).toBe("static");
      expect(p.reveal).toBe("none");
    });
  });

  it("al avanzar: salientes derechas en la cara, entrantes izquierdas en el dorso", () => {
    const outgoing = cards(1);
    const incoming = cards(9);
    const plan = planPlacements(incoming, { dir: 1, outgoing });
    const roles = (role: string) =>
      plan.filter((p) => p.role === role).map((p) => p.card.id);
    expect(roles("sheet-front")).toEqual([5, 6, 7, 8]);
    expect(roles("sheet-back")).toEqual([9, 10, 11, 12]);
    expect(
      plan.filter((p) => p.reveal === "cover").map((p) => p.card.id),
    ).toEqual([1, 2, 3, 4]);
    expect(
      plan.filter((p) => p.reveal === "uncover").map((p) => p.card.id),
    ).toEqual([13, 14, 15, 16]);
    // Las entrantes del dorso ocupan los slots de la izquierda (0..3): ahí aterrizan.
    plan
      .filter((p) => p.role === "sheet-back")
      .forEach((p) => expect(p.slot).toBeLessThan(4));
  });

  it("al retroceder es el espejo", () => {
    const plan = planPlacements(cards(1), { dir: -1, outgoing: cards(9) });
    const roles = (role: string) =>
      plan.filter((p) => p.role === role).map((p) => p.card.id);
    expect(roles("sheet-front")).toEqual([9, 10, 11, 12]);
    expect(roles("sheet-back")).toEqual([5, 6, 7, 8]);
    plan
      .filter((p) => p.role === "sheet-back")
      .forEach((p) => expect(p.slot).toBeGreaterThanOrEqual(4));
  });

  it("una carta presente en ambas páginas se queda solo como entrante (sin keys duplicadas)", () => {
    const plan = planPlacements(cards(5), { dir: 1, outgoing: cards(1) });
    const ids = plan.map((p) => p.card.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(plan.find((p) => p.card.id === 5)?.role).toBe("sheet-back");
  });

  it("en una hoja (celular) las 4 cartas van a la derecha y la hoja derecha gira al avanzar", () => {
    const fijo = planPlacements(cards(1).slice(0, 4), null, {
      singleSheet: true,
    });
    expect(fijo.map((p) => p.slot)).toEqual([4, 5, 6, 7]);
    const plan = planPlacements(
      cards(5).slice(0, 4),
      { dir: 1, outgoing: cards(1).slice(0, 4) },
      { singleSheet: true },
    );
    const roles = (role: string) =>
      plan.filter((p) => p.role === role).map((p) => p.card.id);
    // Las salientes se van en la cara de la hoja derecha; las entrantes esperan debajo.
    expect(roles("sheet-front")).toEqual([1, 2, 3, 4]);
    expect(roles("sheet-back")).toEqual([]);
    expect(
      plan.filter((p) => p.reveal === "uncover").map((p) => p.card.id),
    ).toEqual([5, 6, 7, 8]);
    plan.forEach((p) => expect(p.slot).toBeGreaterThanOrEqual(4));
    // Al retroceder, las entrantes llegan en el dorso de la hoja izquierda y aterrizan a la derecha.
    const atras = planPlacements(
      cards(1).slice(0, 4),
      { dir: -1, outgoing: cards(5).slice(0, 4) },
      { singleSheet: true },
    );
    expect(
      atras.filter((p) => p.role === "sheet-back").map((p) => p.slot),
    ).toEqual([4, 5, 6, 7]);
    expect(
      atras.filter((p) => p.reveal === "cover").map((p) => p.card.id),
    ).toEqual([5, 6, 7, 8]);
  });

  it("tolera una página entrante vacía (datos aún en vuelo)", () => {
    const plan = planPlacements([], { dir: 1, outgoing: cards(1) });
    expect(plan).toHaveLength(8);
    expect(plan.every((p) => p.card.id <= 8)).toBe(true);
  });
});

describe("advanceFlip: delta recortado", () => {
  it("un frame con delta enorme (reposo o hipo del hilo) no adelanta la hoja de golpe", () => {
    const paso = advanceFlip(0, 5, true);
    expect(paso).toBeCloseTo(RENDER.maxDeltaMs / BINDER.flipMs);
    expect(paso).toBeLessThan(0.2);
  });

  it("un delta normal (16 ms) no se toca", () => {
    expect(advanceFlip(0, 0.016, true)).toBeCloseTo(16 / BINDER.flipMs);
  });
});

describe("columnas según el ancho disponible", () => {
  it("elige las columnas que llenan el hueco sin encoger el libro", () => {
    // Hueco estrecho, desconocido o roto: las 2 de serie.
    expect(columnasParaProporcion(1)).toBe(BINDER.columns);
    expect(columnasParaProporcion(0)).toBe(BINDER.columns);
    expect(columnasParaProporcion(Number.NaN)).toBe(BINDER.columns);
    // Justo lo que mide el libro de 3 columnas: caben 3, no 4.
    expect(columnasParaProporcion(proporcionDelLibro(3))).toBe(3);
    expect(columnasParaProporcion(proporcionDelLibro(4) - 0.01)).toBe(3);
    // Una pantalla muy ancha y baja no pasa del tope.
    expect(columnasParaProporcion(50)).toBe(BINDER.maxColumns);
  });

  it("más columnas hacen el libro más ancho con el mismo alto", () => {
    const dos = bookDimensions(2);
    const cuatro = bookDimensions(4);
    expect(cuatro.pageH).toBe(dos.pageH);
    expect(cuatro.spreadW).toBeGreaterThan(dos.spreadW);
    expect(proporcionDelLibro(3)).toBeGreaterThan(proporcionDelLibro(2));
  });

  it.each([3, 4])(
    "con %i columnas: 2 filas por hoja, espejo exacto, sin solapes y dentro de su hoja",
    (columnas) => {
      const porHoja = cartasPorHoja(columnas);
      expect(porHoja).toBe(columnas * 2);
      const positions = allSlotPositions(columnas);
      expect(positions).toHaveLength(porHoja * 2);
      positions.slice(0, porHoja).forEach((p) => expect(p.x).toBeLessThan(0));
      positions.slice(porHoja).forEach((p) => expect(p.x).toBeGreaterThan(0));
      expect(slotSide(porHoja - 1, columnas)).toBe("left");
      expect(slotSide(porHoja, columnas)).toBe("right");
      // El slot 0 (arriba-izquierda de la izquierda) refleja al último de la fila de arriba de la derecha.
      const left = slotPosition(0, columnas);
      const right = slotPosition(porHoja + columnas - 1, columnas);
      expect(close(left.x, -right.x)).toBe(true);
      expect(close(left.y, right.y)).toBe(true);

      const { pageW, pageCenterX } = bookDimensions(columnas);
      const inner = pageCenterX - pageW / 2;
      const outer = pageCenterX + pageW / 2;
      for (let i = 0; i < positions.length; i += 1) {
        const ax = Math.abs(positions[i].x);
        expect(ax - CARD_W / 2).toBeGreaterThanOrEqual(inner - 1e-9);
        expect(ax + CARD_W / 2).toBeLessThanOrEqual(outer + 1e-9);
        for (let j = i + 1; j < positions.length; j += 1) {
          const dx = Math.abs(positions[i].x - positions[j].x);
          const dy = Math.abs(positions[i].y - positions[j].y);
          expect(
            dx >= CARD_W + BINDER.gap - 1e-9 ||
              dy >= CARD_H + BINDER.gap - 1e-9,
          ).toBe(true);
        }
      }
    },
  );

  it("una carta del dorso aterriza en su funda también con 4 columnas", () => {
    const target = slotPosition(5, 4);
    const local = sheetCardLocalMatrix(target, "back");
    const before = worldPosition(
      new Matrix4().multiplyMatrices(sheetMatrix(sheetAngle(1, 0)), local),
    );
    // Al empezar está detrás de la hoja derecha, dentro de ella.
    const { pageW, pageCenterX } = bookDimensions(4);
    expect(before.x).toBeGreaterThan(pageCenterX - pageW / 2);
    expect(before.x).toBeLessThan(pageCenterX + pageW / 2);
    const landed = worldPosition(
      new Matrix4().multiplyMatrices(sheetMatrix(sheetAngle(1, 1)), local),
    );
    expect(close(landed.x, target.x, 1e-9)).toBe(true);
    expect(close(landed.y, target.y)).toBe(true);
  });

  it("reparte 16 cartas en dos hojas de 8 y la hoja derecha gira al avanzar", () => {
    const cartas = (desde: number) =>
      Array.from({ length: 16 }, (_, i) => ({ id: desde + i }));
    const fijo = planPlacements(cartas(1), null, { columnas: 4 });
    expect(fijo.map((p) => p.slot)).toEqual(
      Array.from({ length: 16 }, (_, i) => i),
    );
    const plan = planPlacements(
      cartas(101),
      { dir: 1, outgoing: cartas(1) },
      { columnas: 4 },
    );
    const delRol = (rol: string) => plan.filter((p) => p.role === rol);
    expect(delRol("sheet-front").map((p) => p.card.id)).toEqual(
      Array.from({ length: 8 }, (_, i) => 9 + i),
    );
    expect(delRol("sheet-back").map((p) => p.card.id)).toEqual(
      Array.from({ length: 8 }, (_, i) => 101 + i),
    );
    expect(delRol("sheet-back").map((p) => p.slot)).toEqual(
      Array.from({ length: 8 }, (_, i) => i),
    );
  });

  it("en una hoja (celular) se ignoran las columnas: siempre 4 cartas a la derecha", () => {
    const plan = planPlacements(
      Array.from({ length: 4 }, (_, i) => ({ id: i + 1 })),
      null,
      { singleSheet: true, columnas: 4 },
    );
    expect(plan.map((p) => p.slot)).toEqual([4, 5, 6, 7]);
  });
});

describe("la caja del libro en globals.css", () => {
  it("pasa a la proporción de una hoja en el mismo ancho que `BINDER.singleMaxWidth`", () => {
    const css = readFileSync("app/globals.css", "utf8");
    const corte = /@media \(max-width: (\d+)px\) \{\s*\.caja-libro \{\s*--proporcion: var\(--proporcion-hoja\)/.exec(css);
    expect(Number(corte?.[1])).toBe(BINDER.singleMaxWidth - 1);
  });
});
