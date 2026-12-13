import { test } from "node:test";
import assert from "node:assert/strict";
import { nextSeason, offSeason } from "../temporada/off-season.ts";

test("la temporada siguiente", () => {
  assert.equal(nextSeason("2026/27"), "2027/28");
  assert.equal(nextSeason("2099/00"), "2100/01");
});

test("con la temporada cerrada, Inicio carga la siguiente", () => {
  assert.deepEqual(offSeason({ season: "2026/27", closed: "2026/27", hasNext: false, seasonMatches: 30 }), { kind: "season", title: "la temporada 2027/28" });
});

test("un partido programado acaba con el parón", () => {
  assert.equal(offSeason({ season: "2026/27", closed: "2026/27", hasNext: true, seasonMatches: 30 }), null);
  assert.equal(offSeason({ season: "2027/28", closed: null, hasNext: true, seasonMatches: 1 }), null);
});

test("si nadie la cierra, el 1 de septiembre entra solo (temporada nueva sin partidos)", () => {
  assert.deepEqual(offSeason({ season: "2027/28", closed: null, hasNext: false, seasonMatches: 0 }), { kind: "season", title: "la temporada 2027/28" });
  assert.deepEqual(offSeason({ season: "2027/28", closed: "2026/27", hasNext: false, seasonMatches: 0 }), { kind: "season", title: "la temporada 2027/28" });
});

test("en plena temporada, sin partido a la vista, no hay parón (p. ej. entre Apertura y Clausura)", () => {
  assert.equal(offSeason({ season: "2026/27", closed: null, hasNext: false, seasonMatches: 12 }), null);
  assert.equal(offSeason({ season: "2026/27", closed: "2025/26", hasNext: false, seasonMatches: 12 }), null);
});

test("entre Apertura y Clausura: cargando la Clausura (la temporada sigue)", () => {
  assert.deepEqual(offSeason({ season: "2026/27", closed: null, hasNext: false, seasonMatches: 12, leagueDone: "F7 4ª División Apertura" }), { kind: "league", title: "la Clausura" });
  assert.deepEqual(offSeason({ season: "2026/27", closed: null, hasNext: false, seasonMatches: 12, leagueDone: "Copa" }), { kind: "league", title: "la siguiente liga" });
  // Con la temporada cerrada manda el parón de verano
  assert.equal(offSeason({ season: "2026/27", closed: "2026/27", hasNext: false, seasonMatches: 12, leagueDone: "Clausura" })?.kind, "season");
  assert.equal(offSeason({ season: "2026/27", closed: null, hasNext: true, seasonMatches: 12, leagueDone: "Apertura" }), null);
});
