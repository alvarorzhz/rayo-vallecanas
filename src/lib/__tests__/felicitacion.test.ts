import { test } from "node:test";
import assert from "node:assert/strict";
import { fraseInicial, frasesNavidad, navidadDe } from "../fiestas/felicitacion.ts";

test("la felicitación sale el 24 y el 25 de diciembre, con hora de Madrid", () => {
  const en = (iso: string) => navidadDe(new Date(iso));
  assert.equal(en("2026-12-23T22:59:00Z"), null);
  assert.equal(en("2026-12-23T23:00:00Z"), 2026);
  assert.equal(en("2026-12-25T22:59:00Z"), 2026);
  assert.equal(en("2026-12-25T23:00:00Z"), null);
});

test("se puede forzar para probarla, siempre con la Navidad de la temporada", () => {
  assert.equal(navidadDe(new Date("2026-12-21T12:00:00Z"), "navidad"), 2026);
  assert.equal(navidadDe(new Date("2027-02-01T12:00:00Z"), "navidad"), 2026);
  assert.equal(navidadDe(new Date("2026-12-21T12:00:00Z"), "reyes"), null);
});

test("frases: distintas, cortas para que quepan, con el año que viene y dos propias de cada puesto", () => {
  const todas = (["GK", "DEF", "MID", "FWD"] as const).map((l) => frasesNavidad(l, 2026));
  for (const f of todas) {
    assert.equal(new Set(f).size, f.length);
    for (const x of f) assert.ok(x.length <= 75, x);
    assert.ok(f.some((x) => x.includes("2027")) && !f.some((x) => x.includes("2026")));
  }
  assert.equal(new Set(todas.flatMap((f) => f.slice(0, 2))).size, 8);
});

test("la frase de entrada es estable y existe", () => {
  for (const id of ["a", "b", "c0ffee"]) {
    const i = fraseInicial(id, 2026, 8);
    assert.equal(i, fraseInicial(id, 2026, 8));
    assert.ok(i >= 0 && i < 8);
  }
});
