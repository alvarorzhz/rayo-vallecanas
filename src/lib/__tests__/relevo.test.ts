import { test } from "node:test";
import assert from "node:assert/strict";
import { divisionOf, goalReel, leaders, leagueTurn, namesLine, promoted, type TurnGame } from "../temporada/relevo.ts";

const APE = { competition: "1", name: "F7 - LIGA 4ª DIVISIÓN APERTURA | GRUPO I", finished: false };
const CLA = { competition: "2", name: "F7 - LIGA 3ª DIVISIÓN CLAUSURA | GRUPO II", finished: false };
const g = (competition: string, date: string, status = "played"): TurnGame => ({ competition, date, status });
const ape = ["2026-11-01", "2026-11-08", "2026-11-15", "2026-11-22", "2027-01-10"].map((d) => g("1", d));

test("el cierre sale desde el día siguiente al último partido, tres semanas", () => {
  assert.equal(leagueTurn([APE], ape, "2027-01-10"), null, "ese día manda el resultado");
  assert.deepEqual(leagueTurn([APE], ape, "2027-01-11"), { kind: "cierre", competition: "1", key: "cierre-1" });
  assert.equal(leagueTurn([APE], ape, "2027-01-31")?.kind, "cierre");
  assert.equal(leagueTurn([APE], ape, "2027-02-01"), null);
});

test("con un partido pendiente o aplazado no se ha acabado, salvo que se dé por terminada", () => {
  const more = [...ape, g("1", "2026-12-13", "postponed")];
  assert.equal(leagueTurn([APE], more, "2027-01-12"), null);
  assert.equal(leagueTurn([{ ...APE, finished: true }], more, "2027-01-12")?.kind, "cierre");
  assert.equal(leagueTurn([APE], [...ape, g("1", "2026-12-13", "cancelled")], "2027-01-12")?.kind, "cierre");
});

test("el estreno sale en cuanto la Clausura tiene partidos y releva al cierre", () => {
  const games = [...ape, g("2", "2027-01-24", "scheduled"), g("2", "2027-01-31", "scheduled")];
  assert.deepEqual(leagueTurn([APE, CLA], games, "2027-01-13"), { kind: "estreno", competition: "2", key: "estreno-2" });
  assert.equal(leagueTurn([APE, CLA], games, "2027-02-14")?.kind, "estreno");
  assert.equal(leagueTurn([APE, CLA], games, "2027-02-15"), null);
  assert.equal(leagueTurn([APE, CLA], ape, "2027-01-13")?.kind, "cierre", "guardada pero sin partidos: aún no");
});

test("sin Apertura, o recién empezado, no hay nada que relevar", () => {
  assert.equal(leagueTurn([CLA], [g("2", "2027-01-24")], "2027-01-25"), null);
  assert.equal(leagueTurn([APE], ape.slice(0, 3), "2026-11-20"), null);
});

test("la división y el grupo, del nombre de la liga", () => {
  assert.deepEqual(divisionOf(APE.name), { level: 4, label: "4ª División, grupo I" });
  assert.deepEqual(divisionOf("Liga 3a Division"), { level: 3, label: "3ª División" });
  assert.equal(divisionOf("Copa"), null);
  assert.equal(divisionOf(null), null);
});

test("los goles salen en orden y cuadran con el marcador aunque el acta esté incompleta", () => {
  const goals = [{ match_id: "b", scorer_id: "j" }, { match_id: "a", scorer_id: "d" }, { match_id: "a", scorer_id: null }];
  assert.deepEqual(goalReel([{ id: "a", goals_for: 3 }, { id: "b", goals_for: 1 }, { id: "c", goals_for: 0 }], goals, (x) => x.toUpperCase()), ["D", "", "", "J"]);
});

test("los primeros de cada cuenta, con sus empates", () => {
  assert.deepEqual(leaders(["a", "b", "a", null, "b", "c"]), { ids: ["a", "b"], n: 2 });
  assert.equal(leaders([null]), null);
  assert.equal(namesLine(["Dani"]), "Dani");
  assert.equal(namesLine(["Dani", "Javi"]), "Dani y Javi");
  assert.equal(namesLine(["Dani", "Javi", "Hugo", "Óscar"]), "Dani, Javi y 2 más");
});

test("el ascenso solo se canta con la clasificación cerrada", () => {
  const rows = Array.from({ length: 12 }, (_, i) => ({ pos: i + 1, played: 11 }));
  assert.equal(promoted(rows, 6), true);
  assert.equal(promoted(rows, 7), false);
  assert.equal(promoted(rows.map((r) => (r.pos === 9 ? { ...r, played: 10 } : r)), 2), false);
  assert.equal(promoted([], 1), false);
});
