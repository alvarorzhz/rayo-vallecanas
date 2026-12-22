import { test } from "node:test";
import assert from "node:assert/strict";
import { nextMoment } from "../partidos/club-web.ts";

const m = { match_date: "2027-01-10", kickoff: "11:00:00", status: "scheduled" as const };

test("web del club: el próximo partido pasa de semana a víspera, día, en juego y acabado", () => {
  const at = (iso: string) => nextMoment(m, new Date(iso));
  assert.equal(at("2027-01-05T12:00:00+01:00"), "week");
  assert.equal(at("2027-01-09T00:30:00+01:00"), "eve");
  assert.equal(at("2027-01-10T10:59:00+01:00"), "day");
  assert.equal(at("2027-01-10T11:00:00+01:00"), "live");
  assert.equal(at("2027-01-10T12:59:00+01:00"), "live");
  assert.equal(at("2027-01-10T13:00:00+01:00"), "over");
});

test("web del club: sin hora puesta, el día del partido no se da por empezado", () => {
  assert.equal(nextMoment({ ...m, kickoff: null }, new Date("2027-01-10T18:00:00+01:00")), "day");
});
