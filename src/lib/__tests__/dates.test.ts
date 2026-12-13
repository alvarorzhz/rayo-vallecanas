import { test } from "node:test";
import assert from "node:assert/strict";
import { madridDay, madridNow, madridToUtc } from "../comun/dates.ts";
import { seasonOf, seasonRange } from "../comun/season.ts";
import { relojMadrid } from "../fiestas/madrugada-reloj.ts";
import { madridInput } from "../mvp/mvp.ts";
import { madridStamp } from "../partidos/suspensions.ts";
import { isoToMadridLocal } from "../sistema/app-settings.ts";

/** 4.65.2 · La hora de Madrid se calcula en comun/dates.ts; el resto de sitios la reutilizan. */
test("madridNow y madridToUtc van y vuelven, también en los cambios de hora", () => {
  // invierno (CET), verano (CEST) y justo antes y después de los dos cambios de 2027
  for (const iso of ["2026-12-13T21:30:00Z", "2027-07-01T08:00:00Z", "2027-03-28T00:59:00Z", "2027-03-28T01:00:00Z", "2027-10-31T00:59:00Z", "2027-10-31T01:00:00Z"]) {
    const s = madridNow(new Date(iso));
    assert.match(s, /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/);
    assert.equal(s.slice(0, 10), madridDay(new Date(iso)));
  }
  assert.equal(madridNow(new Date("2027-03-28T00:59:00Z")), "2027-03-28 01:59");
  assert.equal(madridNow(new Date("2027-03-28T01:00:00Z")), "2027-03-28 03:00");
  assert.equal(madridToUtc(2026, 12, 13, 22, 30).toISOString(), "2026-12-13T21:30:00.000Z");
});

test("los formatos de hora de Madrid de cada apartado salen de madridNow", () => {
  const at = new Date("2027-06-12T21:45:00Z");
  assert.deepEqual(relojMadrid(at), { h: 23, m: 45, day: "2027-06-12" });
  assert.equal(madridInput(at), "2027-06-12T23:45");
  assert.equal(madridStamp(at.toISOString()), "2027-06-12 23:45");
  assert.equal(isoToMadridLocal(at.toISOString()), "2027-06-12T23:45");
  assert.equal(isoToMadridLocal("no es fecha"), "");
});

test("seasonOf y seasonRange viven en comun/season.ts", () => {
  assert.equal(seasonOf("2026-09-01"), "2026/27");
  assert.equal(seasonOf("2026-08-31"), "2025/26");
  assert.deepEqual(seasonRange("2026/27"), { from: "2026-09-01", to: "2027-08-31" });
});
