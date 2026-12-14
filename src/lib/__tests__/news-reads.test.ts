import { test } from "node:test";
import assert from "node:assert/strict";
import { readersLabel, readersSummary, readsByArticle } from "../noticias/news-reads.ts";

const members = [
  { id: "a", full_name: "Álvaro", active: true },
  { id: "b", full_name: "Rubén", active: true },
  { id: "c", full_name: "Dani", active: true },
  { id: "x", full_name: "Antiguo", active: false },
];

test("reparte lectores y pendientes, el primero en leer arriba", () => {
  const s = readersSummary([
    { user_id: "b", first_read_at: "2026-12-14T10:00:00Z" },
    { user_id: "a", first_read_at: "2026-12-14T09:00:00Z" },
    { user_id: "x", first_read_at: "2026-12-14T08:00:00Z" },
  ], members);
  assert.deepEqual(s.read.map((r) => r.name), ["Álvaro", "Rubén"]);
  assert.deepEqual(s.unread.map((r) => r.name), ["Dani"]);
  assert.equal(s.total, 3);
  assert.equal(s.former, 1);
});

test("una persona cuenta una vez aunque venga repetida", () => {
  const s = readersSummary([
    { user_id: "a", first_read_at: "2026-12-14T09:00:00Z" },
    { user_id: "a", first_read_at: "2026-12-13T09:00:00Z" },
  ], members);
  assert.equal(s.read.length, 1);
  assert.equal(s.read[0].at, "2026-12-13T09:00:00Z");
});

test("lectores distintos por artículo, solo con acceso si se pide", () => {
  const rows = [
    { article_id: "n1", user_id: "a" }, { article_id: "n1", user_id: "b" }, { article_id: "n1", user_id: "a" },
    { article_id: "n2", user_id: "x" },
  ];
  assert.equal(readsByArticle(rows).get("n1"), 2);
  assert.equal(readsByArticle(rows).get("n2"), 1);
  assert.equal(readsByArticle(rows, new Set(["a", "b", "c"])).get("n2"), undefined);
});

test("el texto de la cifra", () => {
  assert.equal(readersLabel(0, 18), "Nadie lo ha leído aún");
  assert.equal(readersLabel(14, 18), "Leído por 14 de 18");
  assert.equal(readersLabel(18, 18), "Lo ha leído todo el equipo (18)");
});
