import { test } from "node:test";
import assert from "node:assert/strict";
import { CREST_ART, MATCH_ART, artLabel, artTilt, pickArt } from "../noticias/news-art.ts";

const ids = Array.from({ length: 200 }, (_, i) => `00000000-0000-4000-8000-${String(i).padStart(12, "0")}`);

test("cada noticia tiene siempre el mismo fondo", () => {
  for (const id of ids.slice(0, 20)) assert.equal(pickArt(id, MATCH_ART), pickArt(id, MATCH_ART));
});

test("los fondos se reparten: salen todos y ninguno se come la portada", () => {
  for (const list of [MATCH_ART, CREST_ART] as const) {
    const count = new Map<string, number>();
    for (const id of ids) count.set(pickArt(id, list), (count.get(pickArt(id, list)) ?? 0) + 1);
    assert.equal(count.size, list.length);
    for (const n of count.values()) assert.ok(n > ids.length / list.length / 2, `reparto desigual: ${[...count]}`);
  }
});

test("la inclinación es pequeña", () => {
  for (const id of ids) assert.ok(Math.abs(artTilt(id)) <= 2);
});

test("rótulo de la esquina", () => {
  const m = { status: "played", goals_for: 3, goals_against: 1, round: "Jornada 6" };
  assert.equal(artLabel("cronica", m), "Final · Victoria");
  assert.equal(artLabel("cronica", { ...m, goals_for: 1 }), "Final · Empate");
  assert.equal(artLabel("cronica", { ...m, goals_for: 0 }), "Final · Derrota");
  assert.equal(artLabel("previa", { ...m, status: "scheduled", goals_for: null, goals_against: null }), "Jornada 6");
  assert.equal(artLabel("previa", { ...m, status: "scheduled", goals_for: null, goals_against: null, round: null }), "La previa");
  assert.equal(artLabel("cronica", { ...m, status: "scheduled", goals_for: null }), null);
});
