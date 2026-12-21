import { test } from "node:test";
import assert from "node:assert/strict";
import type { LiveEvent } from "../partidos/live.ts";
import { breakNotice, fixedNotice, goalNotice } from "../partidos/live-push.ts";

let t = 0;
const ev = (kind: LiveEvent["kind"], player_id: string | null = null, extra: Partial<LiveEvent> = {}): LiveEvent => ({
  id: `e${t}`, match_id: "m", kind, player_id, assist_id: null, own_goal: false, half: 1, minute: 12,
  created_at: `2026-12-20T10:${String(t++).padStart(2, "0")}:00Z`, ...extra,
});
const NAMES: Record<string, string> = { d: "Dani", j: "Javi" };
const ctx = () => ({ club: "Rayo", rival: "Betis", name: (id: string | null) => (id ? NAMES[id] ?? null : null) });

test("gol del Rayo: marcador en el título; quién marca, de quién es el pase y el minuto debajo", () => {
  const e = ev("goal", "d", { assist_id: "j" });
  assert.deepEqual(goalNotice(e, [e], ctx()), { title: "⚽ ¡GOL! Rayo 1-0 Betis", body: "Dani, a pase de Javi · 1ª parte · 12'" });
});

test("se cuentan los goles que lleva el que marca", () => {
  const list = [ev("goal", "d"), ev("goal_against"), ev("yellow", "d"), ev("goal", "d", { half: 2, minute: 5 })];
  assert.deepEqual(goalNotice(list[3], list, ctx()), { title: "⚽ ¡GOL! Rayo 2-1 Betis", body: "Dani (lleva 2) · 2ª parte · 5'" });
});

test("gol del rival, en propia y sin autor", () => {
  const a = ev("goal_against"), own = ev("goal", null, { own_goal: true }), anon = ev("goal", null, { half: null, minute: null });
  assert.deepEqual(goalNotice(a, [a], ctx()), { title: "🥅 Rayo 0-1 Betis", body: "Gol del rival · 1ª parte · 12'" });
  assert.equal(goalNotice(own, [a, own], ctx()).body, "En propia puerta del rival · 1ª parte · 12'");
  assert.deepEqual(goalNotice(anon, [a, own, anon], ctx()), { title: "⚽ ¡GOL! Rayo 2-1 Betis", body: "Gol del Rayo" });
});

test("descanso con los goleadores, o sin goles", () => {
  assert.deepEqual(breakNotice([ev("goal", "d"), ev("goal", "j"), ev("goal", "d"), ev("goal_against")], ctx()), { title: "⏸️ Descanso: Rayo 3-1 Betis", body: "Goles del Rayo: Dani (2), Javi" });
  assert.equal(breakNotice([], ctx()).title, "⏸️ Descanso: Rayo 0-0 Betis");
});

test("gol borrado: el marcador bueno", () => {
  assert.equal(fixedNotice([ev("goal", "d")], ctx()).title, "✏️ Corregido: Rayo 1-0 Betis");
});
