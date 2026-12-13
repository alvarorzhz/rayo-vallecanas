import { test } from "node:test";
import assert from "node:assert/strict";
import { anchorShift } from "../sistema/nav-anchor.ts";

// iPhone grande: 932 px de alto, teclado ~350 px
const base = { innerHeight: 932, vvHeight: 932, vvOffsetTop: 0, vvScale: 1, typing: false, standalone: true, naturalBottom: 932 };

test("4.63.2 · todo en su sitio: no se mueve", () => {
  assert.deepEqual(anchorShift(base), { keyboard: false, shift: 0 });
});

test("4.63.2 · escribiendo con el teclado: se esconde y no se mueve", () => {
  assert.deepEqual(anchorShift({ ...base, typing: true, vvHeight: 582 }), { keyboard: true, shift: 0 });
});

test("4.63.2 · teclado cerrado pero iOS se queda con la altura vieja: la barra NO sube a media pantalla", () => {
  // Lo de la captura de Alvaro (12-12): sin foco en ningún campo, visualViewport sigue midiendo 582
  assert.deepEqual(anchorShift({ ...base, vvHeight: 582 }), { keyboard: false, shift: 0 });
  assert.deepEqual(anchorShift({ ...base, standalone: false, vvHeight: 582 }), { keyboard: false, shift: 0 });
  // También con el foco en un botón o casilla (no cuenta como escribir)
  assert.deepEqual(anchorShift({ ...base, vvHeight: 600, vvOffsetTop: 10 }), { keyboard: false, shift: 0 });
});

test("4.63.2 · en la app instalada nunca se sube, ni un poco", () => {
  assert.equal(anchorShift({ ...base, vvHeight: 908 }).shift, 0); // los 24 px que se quedan en iOS 26
});

test("4.63.2 · en Safari sí se sube un poco por su barra de abajo", () => {
  assert.equal(anchorShift({ ...base, standalone: false, vvHeight: 870 }).shift, -62);
  assert.equal(anchorShift({ ...base, standalone: false, vvHeight: 800 }).shift, 0); // más de 100 px: medida vieja
});

test("4.12.1 · si flota por encima del borde se baja, también en la app instalada", () => {
  assert.equal(anchorShift({ ...base, naturalBottom: 880 }).shift, 52);
  assert.equal(anchorShift({ ...base, naturalBottom: 880, standalone: false }).shift, 52);
  assert.equal(anchorShift({ ...base, naturalBottom: 400 }).shift, 0); // hueco absurdo: no se toca
});

test("4.12.1 · con zoom de pellizco no se toca", () => {
  assert.equal(anchorShift({ ...base, vvScale: 1.5, naturalBottom: 880 }).shift, 0);
});
