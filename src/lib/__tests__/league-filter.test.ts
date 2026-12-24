import { test } from "node:test";
import assert from "node:assert/strict";
import { leagueOf, pickLeague } from "../partidos/league-filter.ts";
import { keepSaved } from "../liga/saved-table.ts";

const m = (match_date: string, league_competition: string | null = null) => ({ match_date, league_competition });
const APE = "15868", CLA = "16001";
const season = [m("2027-02-06", CLA), m("2026-09-27", APE), m("2027-01-10", APE), m("2027-01-31", CLA)];

test("5.32.0 · con las dos ligas, por defecto sale la que está en curso", () => {
  assert.deepEqual(pickLeague(season, { inCourse: CLA, currentSeason: true }), { leagues: [APE, CLA], selected: CLA });
  assert.equal(pickLeague(season, { asked: APE, inCourse: CLA, currentSeason: true }).selected, APE);
  assert.equal(pickLeague(season, { asked: "todas", inCourse: CLA, currentSeason: true }).selected, null);
  assert.equal(pickLeague(season, { asked: "999", inCourse: CLA, currentSeason: true }).selected, CLA);
});

test("5.32.0 · con una sola liga no hay filtro; en una temporada pasada salen todas", () => {
  // Recién cambiada a la Clausura, sin sus partidos todavía: el Apertura se sigue viendo entero
  assert.deepEqual(pickLeague([m("2026-09-27", APE), m("2026-10-10")], { inCourse: CLA, currentSeason: true }), { leagues: [], selected: null });
  assert.deepEqual(pickLeague([], { inCourse: CLA, currentSeason: true }), { leagues: [], selected: null });
  assert.equal(pickLeague(season, { inCourse: "17000", currentSeason: false }).selected, null);
});

test("5.32.0 · un amistoso va con la liga de esos días; en el parón, con la siguiente", () => {
  const of = leagueOf(season);
  assert.equal(of(m("2026-09-10")), APE);
  assert.equal(of(m("2026-11-01")), APE);
  assert.equal(of(m("2027-01-20")), CLA);
  assert.equal(of(m("2027-06-20")), CLA);
  assert.equal(of(m("2027-03-01", APE)), APE);
});

test("5.32.0 · la clasificación guardada solo manda si la web se ha vaciado", () => {
  const t = (...p: number[]) => ({ rows: p.map((played) => ({ played })) });
  assert.equal(keepSaved(null, t(1, 1)), false);
  assert.equal(keepSaved(t(10, 10, 10), t(11, 11, 10)), false);
  assert.equal(keepSaved(t(10, 10, 10), t(9, 9)), false, "un equipo retirado no la congela");
  assert.equal(keepSaved(t(10, 10, 10), t(0, 0, 0)), true);
  assert.equal(keepSaved(t(0, 0), t(0, 0)), false);
});
