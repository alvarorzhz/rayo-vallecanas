import { test } from "node:test";
import assert from "node:assert/strict";
import { callupReminderKind, daysBetween, reminderDays, weekdayOf } from "../convocatorias/callup-remind.ts";

const now = new Date("2026-12-17T08:00:00Z"); // jueves, 9:00 en Madrid

test("el recordatorio toca dos días antes, la víspera y el mismo día", () => {
  const pub = "2026-12-14T19:00:00Z";
  assert.equal(callupReminderKind({ match_date: "2026-12-19", callup_published_at: pub }, "2026-12-17", now), "two_days");
  assert.equal(callupReminderKind({ match_date: "2026-12-18", callup_published_at: pub }, "2026-12-17", now), "eve");
  assert.equal(callupReminderKind({ match_date: "2026-12-17", callup_published_at: pub }, "2026-12-17", now), "today");
  assert.equal(callupReminderKind({ match_date: "2026-12-20", callup_published_at: pub }, "2026-12-17", now), null);
  assert.equal(callupReminderKind({ match_date: "2026-12-16", callup_published_at: pub }, "2026-12-17", now), null);
});

test("sin convocatoria publicada no hay recordatorio", () => {
  assert.equal(callupReminderKind({ match_date: "2026-12-18", callup_published_at: null }, "2026-12-17", now), null);
});

test("si la convocatoria acaba de salir no se manda el de dos días antes", () => {
  const m = (pub: string) => callupReminderKind({ match_date: "2026-12-19", callup_published_at: pub }, "2026-12-17", now);
  assert.equal(m("2026-12-17T07:30:00Z"), null); // publicada hace media hora
  assert.equal(m("2026-12-16T21:00:00Z"), null); // anoche, hace 11 h
  assert.equal(m("2026-12-16T20:00:00Z"), "two_days"); // hace 12 h justas
  // La víspera y el mismo día salen aunque se publique en el momento
  assert.equal(callupReminderKind({ match_date: "2026-12-18", callup_published_at: "2026-12-17T07:59:00Z" }, "2026-12-17", now), "eve");
});

test("días entre fechas y días que se miran, también con el cambio de hora", () => {
  assert.equal(daysBetween("2026-03-28", "2026-03-30"), 2);
  assert.equal(daysBetween("2026-10-24", "2026-10-26"), 2);
  assert.equal(daysBetween("2026-12-31", "2027-01-01"), 1);
  assert.deepEqual(reminderDays("2026-12-31"), ["2026-12-31", "2027-01-01", "2027-01-02"]);
  assert.equal(weekdayOf("2026-12-19"), "sábado");
});
