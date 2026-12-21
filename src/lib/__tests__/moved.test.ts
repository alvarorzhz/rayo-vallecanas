import { test } from "node:test";
import assert from "node:assert/strict";
import { dayMoved, MOVED_PATCH } from "../partidos/moved.ts";
import { matchdayPhase } from "../partidos/matchday.ts";

const today = "2027-01-08";
const before = { match_date: "2027-01-10" };

test("5.3.1 · cambia de día solo si la fecha es otra y el partido sigue por jugar", () => {
  assert.equal(dayMoved(before, { match_date: "2027-01-17", status: "scheduled" }, today), true);
  assert.equal(dayMoved(before, { match_date: "2027-01-10", status: "scheduled" }, today), false); // solo la hora
  assert.equal(dayMoved(before, { match_date: "2027-01-17", status: "played" }, today), false);
  assert.equal(dayMoved(before, { match_date: "2027-01-02", status: "scheduled" }, today), false); // corregir una fecha pasada
});

test("5.3.1 · suspendido a medias y movido: el nuevo día no empieza «en juego»", () => {
  const m = { match_date: "2027-01-17", kickoff: "12:00:00", status: "scheduled" as const, live_started_at: "2027-01-10T11:00:00Z" };
  const morning = new Date("2027-01-17T08:00:00Z");
  assert.equal(matchdayPhase({ ...m, ...MOVED_PATCH }, morning), "day");
});
