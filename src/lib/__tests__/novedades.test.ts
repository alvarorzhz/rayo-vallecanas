import { test } from "node:test";
import assert from "node:assert/strict";
import { groupOlderReleases } from "../sistema/novedades.ts";

const r = (version: string, date: string) => ({ version, date });

test("las versiones anteriores se agrupan por tandas de diez, la más nueva primero", () => {
  const g = groupOlderReleases([r("4.41.0", "2026-11-30"), r("4.39.2", "2026-11-30"), r("4.30.0", "2026-11-23"), r("4.9.1", "2026-11-12"), r("3.28.2", "2026-11-11")]);
  assert.deepEqual(g.map((x) => x.label), ["Versiones 4.40 a 4.49", "Versiones 4.30 a 4.39", "Versiones 4.0 a 4.9", "Versiones 3.20 a 3.29"]);
  assert.deepEqual(g[1].releases.map((x) => x.version), ["4.39.2", "4.30.0"]);
  assert.equal(g[1].dates, "23 nov – 30 nov");
  assert.equal(g[0].dates, "30 nov");
});

test("4.62.0 · el buscador encuentra sin tildes ni mayúsculas y pide todas las palabras", async () => {
  const { searchWords, searchReleases, highlightParts } = await import("../sistema/novedades.ts");
  const log = [
    { version: "4.35.0", title: "Cumpleaños con más fiesta", list: ["Dedicatorias en la tarjeta de Inicio."] },
    { version: "3.8.0", title: "Historial de convocatorias", list: ["Quién fue convocado y qué contestó."] },
    { version: "3.1.0", title: "Convocatorias", list: ["Voy, Duda o No voy."] },
  ];
  assert.deepEqual(searchWords("  Cumpleaños  CUMPLEAÑOS "), ["cumpleanos"]);
  assert.deepEqual(searchWords(""), []);
  assert.deepEqual(searchReleases(log, []), []);
  assert.deepEqual(searchReleases(log, searchWords("cumpleanos")).map((r) => r.version), ["4.35.0"]);
  assert.deepEqual(searchReleases(log, searchWords("CONVOCATORIA")).map((r) => r.version), ["3.8.0", "3.1.0"]);
  assert.deepEqual(searchReleases(log, searchWords("convocatoria historial")).map((r) => r.version), ["3.8.0"]);
  assert.deepEqual(searchReleases(log, searchWords("v3.1")).map((r) => r.version), ["3.1.0"]);
  assert.deepEqual(searchReleases(log, searchWords("quién")).map((r) => r.version), ["3.8.0"]);
  assert.deepEqual(highlightParts("Cumpleaños con más fiesta", searchWords("cumpleanos mas")), [
    { text: "Cumpleaños", hit: true }, { text: " con ", hit: false }, { text: "más", hit: true }, { text: " fiesta", hit: false },
  ]);
  assert.deepEqual(highlightParts("Sin nada", []), [{ text: "Sin nada", hit: false }]);
});
