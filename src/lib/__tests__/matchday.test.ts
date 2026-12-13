import { test } from "node:test";
import assert from "node:assert/strict";
import { matchdayPhase } from "../partidos/matchday.ts";

const played = (match_date: string, kickoff: string | null) => ({ match_date, kickoff, status: "played" as const });
// 2026-11-14 es sábado; en noviembre Madrid va a UTC+1
const at = (iso: string) => new Date(iso);

test("el post partido dura como mucho 24 horas después de acabar el partido", () => {
  const m = played("2026-11-14", "18:30:00"); // acaba sobre las 20:30 de Madrid (19:30 UTC)
  assert.equal(matchdayPhase(m, at("2026-11-14T21:00:00Z")), "final");
  assert.equal(matchdayPhase(m, at("2026-11-15T10:00:00Z")), "post");
  assert.equal(matchdayPhase(m, at("2026-11-15T19:29:00Z")), "post");
  assert.equal(matchdayPhase(m, at("2026-11-15T19:31:00Z")), null);
  assert.equal(matchdayPhase(m, at("2026-11-16T10:00:00Z")), null);
});

test("si la votación del MVP cierra al día siguiente, el post partido sigue hasta 12 horas después", () => {
  const m = played("2026-11-29", "16:00:00"); // acaba sobre las 18:00 de Madrid (17:00 UTC)
  const closes = "2026-11-30T22:59:59Z"; // lunes 23:59 de Madrid
  assert.equal(matchdayPhase(m, at("2026-11-30T17:30:00Z")), null);
  assert.equal(matchdayPhase(m, at("2026-11-30T17:30:00Z"), closes), "post");
  assert.equal(matchdayPhase(m, at("2026-12-01T10:30:00Z"), closes), "post");
  assert.equal(matchdayPhase(m, at("2026-12-01T11:30:00Z"), closes), null);
  // Si cierra antes de las 24 horas de siempre, no recorta nada
  assert.equal(matchdayPhase(m, at("2026-11-30T16:30:00Z"), "2026-11-29T22:59:59Z"), "post");
});

test("sin hora, el post partido se cuenta desde las 14:00 de Madrid", () => {
  const m = played("2026-11-14", null);
  assert.equal(matchdayPhase(m, at("2026-11-15T12:59:00Z")), "post");
  assert.equal(matchdayPhase(m, at("2026-11-15T13:01:00Z")), null);
});

test("4.57.1 · el resultado de un amistoso solo sale ese día: al siguiente ya no hay post partido", () => {
  const m = { ...played("2026-11-14", "18:30:00"), competition: "friendly" as const };
  assert.equal(matchdayPhase(m, at("2026-11-14T22:50:00Z")), "final");
  assert.equal(matchdayPhase(m, at("2026-11-14T23:01:00Z")), null);
  assert.equal(matchdayPhase(m, at("2026-11-15T10:00:00Z"), "2026-11-15T12:00:00Z"), null);
  assert.equal(matchdayPhase({ ...m, competition: "league" as const }, at("2026-11-15T10:00:00Z")), "post");
});
