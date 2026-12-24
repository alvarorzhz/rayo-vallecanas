import { test } from "node:test";
import assert from "node:assert/strict";
import { divisionOf, firstGoals, goalReel, isSigning, leaders, leagueTurn, milestoneOf, milestoneTime, namesLine, promoted, reachedOn, readSeen, seasonEnd, seasonOpening, seenField, type TurnGame } from "../temporada/relevo.ts";

const APE = { competition: "1", name: "F7 - LIGA 4ª DIVISIÓN APERTURA | GRUPO I", finished: false };
const CLA = { competition: "2", name: "F7 - LIGA 3ª DIVISIÓN CLAUSURA | GRUPO II", finished: false };
const g = (competition: string | null, date: string, status = "played"): TurnGame => ({ competition, date, status });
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

// 5.31.0 · Las demás escenas

test("cada animación vista se apunta en su casilla, y nada más", () => {
  assert.deepEqual(["cierre-15868", "estreno-2", "fichaje-1", "temporada-2026-27", "vuelta-2027-28", "partidos-50", "gol-1", "dia-2027-01-10"].map(seenField),
    ["relevo", "relevo", "bienvenida", "temporada", "vuelta", "partidos", "gol", "dia"]);
  for (const bad of ["otra-1", "cierre-", "tema-1", "gol-1; x", "constructor-1", null, 5]) assert.equal(seenField(bad), null, String(bad));
  assert.deepEqual(readSeen({ gol: "gol-1", dia: 3, tema: "oscuro" }), { relevo: null, bienvenida: null, temporada: null, partidos: null, gol: "gol-1", dia: null, vuelta: null });
});

test("la bienvenida es para los fichajes nuevos, no para quien ya estaba", () => {
  assert.equal(isSigning("2026-11-06T10:00:00Z", "2026-12-26"), false);
  assert.equal(isSigning("2027-01-20T10:00:00Z", "2027-01-21"), true);
  assert.equal(isSigning("2027-01-20T10:00:00Z", "2027-04-01"), false);
});

test("la temporada se despide al acabar la Clausura, no el Apertura", () => {
  const cla = ["2027-01-24", "2027-05-30"].map((d) => g("2", d));
  const done = { ...CLA, finished: true };
  assert.equal(seasonEnd([{ ...APE, finished: true }], ape, "2027-01-12"), "cerrada", "solo si se cierra a mano");
  assert.equal(seasonEnd([APE, CLA], [...ape, ...cla], "2027-06-01"), "cerrada", "la liga aún no consta terminada");
  assert.equal(seasonEnd([APE, done], [...ape, ...cla], "2027-06-01"), "auto");
  assert.equal(seasonEnd([APE, done], [...ape, ...cla], "2027-05-30"), null, "ese día manda el resultado");
  assert.equal(seasonEnd([APE, done], [...ape, ...cla, g(null, "2027-06-13", "scheduled")], "2027-06-01"), "cerrada", "queda la final de copa");
  assert.equal(seasonEnd([], [], "2026-09-01"), null);
});

test("vuelve el Rayo: con plantilla y partido a la vista, hasta tres semanas después del primero", () => {
  assert.equal(seasonOpening({ start: null, hasNext: true, squad: 14 }, "2027-09-05"), true, "un amistoso basta");
  assert.equal(seasonOpening({ start: null, hasNext: false, squad: 14 }, "2027-09-05"), false);
  assert.equal(seasonOpening({ start: null, hasNext: true, squad: 3 }, "2027-09-05"), false);
  assert.equal(seasonOpening({ start: "2027-10-03", hasNext: true, squad: 14 }, "2027-10-24"), true);
  assert.equal(seasonOpening({ start: "2027-10-03", hasNext: true, squad: 14 }, "2027-10-25"), false);
});

test("50 y 100 partidos: recién alcanzados, contando los de antes de las actas", () => {
  assert.equal(milestoneOf(49, 3), null);
  assert.equal(milestoneOf(50, 1), 50);
  assert.equal(milestoneOf(52, 3), 50);
  assert.equal(milestoneOf(53, 3), null);
  assert.equal(milestoneOf(101, 2), 100);
  assert.equal(milestoneOf(50, 0), null);
  const dates = ["2027-01-10", "2027-01-24", "2027-01-31"];
  assert.equal(reachedOn(dates, 51, 50), "2027-01-24");
  assert.equal(reachedOn(dates, 60, 50), null, "llegó antes de las actas");
  assert.equal(reachedOn(dates, 3, 50), null);
  assert.equal(milestoneTime("2027-01-24", "2027-01-24"), false);
  assert.equal(milestoneTime("2027-01-24", "2027-01-25"), true);
  assert.equal(milestoneTime("2027-01-24", "2027-02-15"), false);
});

test("el primer gol, solo si antes no tenía ninguno", () => {
  const recent = [{ scorer_id: "a", date: "2027-01-24" }, { scorer_id: "a", date: "2027-01-10" }, { scorer_id: "b", date: "2027-01-24" }];
  assert.deepEqual([...firstGoals(recent, new Map([["a", 2], ["b", 4]]))], [["a", "2027-01-10"]]);
});
