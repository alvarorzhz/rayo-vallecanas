import { test } from "node:test";
import assert from "node:assert/strict";
import { badgeNumber, pendingTargets } from "../sistema/pending.ts";

const match = (id: string, published = true, status = "scheduled") => ({ id, callup_published_at: published ? "2026-12-01T10:00:00Z" : null, status });

test("semana normal: convocatoria y porra del siguiente partido, sin MVP", () => {
  const next = match("b");
  assert.deepEqual(pendingTargets(null, next), { callup: next, porra: next, mvp: null });
  assert.equal(pendingTargets(null, match("b", false)).callup, null);
});

test("víspera y día: todo del partido de la portada", () => {
  const m = match("a");
  for (const phase of ["eve", "day"] as const) assert.deepEqual(pendingTargets({ m, phase }, m), { callup: m, porra: m, mvp: null });
  assert.equal(pendingTargets({ m: match("a", false), phase: "eve" }, m).callup, null);
});

test("post partido: el MVP del jugado y la convocatoria y la porra del siguiente", () => {
  const played = match("a", true, "played");
  const next = match("b");
  for (const phase of ["final", "post"] as const) assert.deepEqual(pendingTargets({ m: played, phase }, next), { callup: next, porra: next, mvp: played });
});

test("en directo no se cuenta nada del partido", () => {
  const m = match("a");
  assert.deepEqual(pendingTargets({ m, phase: "live" }, m), { callup: null, porra: null, mvp: null });
});

test("el número del icono va de 0 a 99", () => {
  assert.equal(badgeNumber(-1), 0);
  assert.equal(badgeNumber(3), 3);
  assert.equal(badgeNumber(250), 99);
});
