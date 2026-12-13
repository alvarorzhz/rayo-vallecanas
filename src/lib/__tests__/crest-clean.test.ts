import { test } from "node:test";
import assert from "node:assert/strict";
import { cleanCrest, crestIsProcessed, frameColor, removeBackground } from "../liga/crest-clean.ts";

/** Imagen w×h de un color con un «escudo» (cuadrado de otro color) en medio. */
function img(w: number, h: number, bg: number[], fg: number[], box: { x: number; y: number; w: number; h: number }) {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const inBox = x >= box.x && x < box.x + box.w && y >= box.y && y < box.y + box.h;
      data.set(inBox ? fg : bg, (y * w + x) * 4);
    }
  return { data, width: w, height: h };
}
const alphaAt = (p: { data: ArrayLike<number>; width: number }, x: number, y: number) => p.data[(y * p.width + x) * 4 + 3];

test("quita un fondo blanco y deja el escudo en un cuadrado justo", () => {
  const r = cleanCrest(img(40, 30, [255, 255, 255, 255], [200, 0, 0, 255], { x: 10, y: 5, w: 10, h: 20 }));
  assert.equal(r.removedBackground, true);
  assert.equal(r.width, 20);
  assert.equal(r.height, 20);
  assert.equal(alphaAt(r, 0, 0), 0); // relleno transparente a los lados
  assert.equal(alphaAt(r, 10, 10), 255); // el escudo, entero
});

test("quita un fondo negro semitransparente como el de futormes", () => {
  const r = removeBackground(img(30, 30, [0, 0, 0, 219], [230, 200, 60, 255], { x: 5, y: 5, w: 20, h: 20 }));
  assert.equal(r.removedBackground, true);
  assert.equal(alphaAt(r, 1, 1), 0);
  assert.equal(alphaAt(r, 15, 15), 255);
});

test("no toca lo blanco de dentro del escudo si no está unido al borde", () => {
  const p = img(30, 30, [255, 255, 255, 255], [0, 0, 200, 255], { x: 5, y: 5, w: 20, h: 20 });
  for (let y = 12; y < 18; y++) for (let x = 12; x < 18; x++) p.data.set([255, 255, 255, 255], (y * 30 + x) * 4);
  const r = removeBackground(p);
  assert.equal(alphaAt(r, 15, 15), 255);
});

test("un escudo ya transparente solo se recorta", () => {
  const r = cleanCrest(img(30, 30, [0, 0, 0, 0], [0, 120, 0, 255], { x: 10, y: 4, w: 10, h: 22 }));
  assert.equal(r.removedBackground, false);
  assert.equal(frameColor(img(30, 30, [0, 0, 0, 0], [0, 0, 0, 255], { x: 1, y: 1, w: 2, h: 2 })), "transparent");
  assert.equal(r.width, 22);
});

test("si el marco no es de un solo color (escudo a sangre) no se borra nada", () => {
  const p = img(20, 20, [0, 0, 0, 255], [0, 0, 0, 255], { x: 0, y: 0, w: 0, h: 0 });
  for (let i = 0; i < 400; i++) p.data.set([(i * 37) % 256, (i * 91) % 256, (i * 53) % 256, 255], i * 4);
  const r = removeBackground(p);
  assert.equal(r.removedBackground, false);
  assert.equal(alphaAt(r, 0, 0), 255);
});

test("«dejar el fondo» no quita nada pero recorta igual", () => {
  const r = cleanCrest(img(40, 30, [255, 255, 255, 255], [200, 0, 0, 255], { x: 10, y: 5, w: 10, h: 20 }), { keepBackground: true });
  assert.equal(r.removedBackground, false);
  assert.equal(r.width, 40);
  assert.equal(alphaAt(r, 0, 5), 255);
});

test("reconoce los escudos ya limpiados por el nombre del archivo", () => {
  assert.equal(crestIsProcessed("https://x/rival-crests/a/1733-limpio.png"), true);
  assert.equal(crestIsProcessed("https://x/rival-crests/a/1733-tal-cual.png"), true);
  assert.equal(crestIsProcessed("https://x/rival-crests/a/1733.png"), false);
  assert.equal(crestIsProcessed(null), false);
});

test("quita también un fondo en degradado (captura de pantalla con el escudo en un círculo)", () => {
  const w = 60, h = 60;
  const data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const inCircle = (x - 30) ** 2 + (y - 30) ** 2 < 22 ** 2;
      const v = 40 + Math.max(0, x + y - 80); // oscuro, aclarándose hacia una esquina (de 40 a 78)
      data.set(inCircle ? [255, 255, 255, 255] : [v, v, v + 5, 255], (y * w + x) * 4);
    }
  const r = removeBackground({ data, width: w, height: h });
  assert.equal(r.removedBackground, true);
  assert.equal(alphaAt(r, 0, 0), 0);
  assert.equal(alphaAt(r, 59, 59), 0); // la esquina más clara del degradado también se va
  assert.equal(alphaAt(r, 30, 30), 255);
});
