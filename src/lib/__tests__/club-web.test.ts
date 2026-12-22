import { test } from "node:test";
import assert from "node:assert/strict";
import { nextMoment, splitSeason, type ClubMatch } from "../partidos/club-web.ts";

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

test("web del club: lo que viene en orden con lo aplazado al final, y lo jugado del último al primero", () => {
  const at = (match_date: string, status: ClubMatch["status"]) => ({ match_date, status }) as ClubMatch;
  const { coming, played } = splitSeason([at("2026-10-01", "played"), at("2026-10-08", "postponed"), at("2026-10-15", "played"), at("2027-01-10", "scheduled"), at("2027-01-17", "scheduled")]);
  assert.deepEqual(coming.map((x) => x.match_date), ["2027-01-10", "2027-01-17", "2026-10-08"]);
  assert.deepEqual(played.map((x) => x.match_date), ["2026-10-15", "2026-10-01"]);
});
