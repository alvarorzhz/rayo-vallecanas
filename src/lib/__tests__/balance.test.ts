import { test } from "node:test";
import assert from "node:assert/strict";
import { BALANCE_MAX, balanceStage, buildBalancePrompt, fallbackBalance, gradeWords, highlightsOf, reportCard, saysGrade, verdictOf, type BalanceData, type BalanceFacts, type LeagueGame } from "../temporada/balance.ts";
import { parsePress, speechScript, splitSentences } from "../noticias/president.ts";

const g = (date: string, gf: number | null, ga: number | null, status = gf == null ? "scheduled" : "played", competition = "1"): LeagueGame => ({ competition, season: "2026/27", date, status, gf, ga });
/** El Apertura de verdad: diez jugados y el último, después del parón. */
const APERTURA = [
  g("2026-09-27", 1, 1), g("2026-10-03", 7, 10), g("2026-10-17", 2, 3), g("2026-10-24", 0, 9), g("2026-11-08", 1, 1),
  g("2026-11-14", 3, 1), g("2026-11-22", 0, 6), g("2026-11-29", 2, 3), g("2026-12-12", 1, 8), g("2026-12-20", 1, 2), g("2027-01-10", null, null),
];

test("cuándo toca: en el parón, provisional; acabada la liga, definitiva", () => {
  assert.equal(balanceStage(APERTURA, "2026-12-21"), null, "al día siguiente aún no");
  assert.deepEqual(balanceStage(APERTURA, "2026-12-22"), { competition: "1", season: "2026/27", final: false, left: 1, key: "c1-10-18-44" });
  assert.ok(balanceStage(APERTURA, "2027-01-08"));
  assert.equal(balanceStage(APERTURA, "2027-01-09"), null, "la víspera manda el partido");
  assert.equal(balanceStage(APERTURA, "2027-01-11"), null, "jugado y sin resultado apuntado");
  const done = [...APERTURA.slice(0, 10), g("2027-01-10", 4, 2)];
  assert.equal(balanceStage(done, "2027-01-11"), null);
  const st = balanceStage(done, "2027-01-12")!;
  assert.equal(st.final, true);
  assert.notEqual(st.key, "c1-10-18-44", "con otro partido, otro balance");
  assert.ok(balanceStage(done, "2027-01-31"));
  assert.equal(balanceStage(done, "2027-02-01"), null, "a las tres semanas se quita");
});

test("cuándo no toca: liga a medias, sin parón o con pocos partidos", () => {
  assert.equal(balanceStage(APERTURA.slice(0, 4), "2026-10-27"), null);
  assert.equal(balanceStage([...APERTURA, g("2027-01-17", null, null), g("2027-01-24", null, null)], "2026-12-23"), null, "faltan tres");
  assert.equal(balanceStage([...APERTURA.slice(0, 10), g("2026-12-27", null, null)], "2026-12-22"), null, "se juega a la semana");
  assert.equal(balanceStage([...APERTURA.slice(0, 10), g("2027-01-10", null, null, "cancelled")], "2026-12-22")?.final, true, "un partido suspendido no cuenta");
  // Empieza la Clausura: sigue siendo el Apertura
  assert.equal(balanceStage([...APERTURA.slice(0, 10), g("2027-01-10", 4, 2), g("2027-01-17", null, null, "scheduled", "2")], "2027-01-13")?.competition, "1");
});

const match = (id: string, gf: number, ga: number, mvp: string | null = null) => ({ id, match_date: "2026-10-01", status: "played", goals_for: gf, goals_against: ga, mvp_player_id: mvp, rival: `Rival ${id}`, is_home: true });
const app = (match_id: string, player_id: string, yellows = 0, red = false) => ({ match_id, player_id, goalkeeper: false, conceded: 0, yellows, red });
const data = (o: Partial<BalanceData>): BalanceData => ({ matches: [], apps: [], goals: [], callups: [], ...o });

test("las notas salen de los partidos", () => {
  assert.equal(reportCard(data({}), null), null);
  // Lo normal en la liga es un 5
  const mid = reportCard(data({ matches: [match("a", 3, 3), match("b", 3, 3)] }), { pos: 6, total: 12, avgGoals: 3 })!;
  assert.deepEqual(mid.subjects.map((s) => [s.key, s.grade]), [["resultados", 3.5], ["ataque", 5], ["defensa", 5]], "sin convocatorias ni actas, esas dos no salen");
  // Todo ganado sin encajar
  const top = reportCard(data({
    matches: [match("a", 6, 0), match("b", 6, 0)], apps: [app("a", "x"), app("b", "x")],
    callups: [{ match_id: "a", player_id: "x", reply: "yes" }, { match_id: "b", player_id: "x", reply: "no" }],
  }), { pos: 1, total: 12, avgGoals: 3 })!;
  assert.deepEqual(top.subjects.map((s) => s.grade), [10, 10, 10, 10, 10], "decir que no también es contestar");
  assert.equal(top.final, 10);
  assert.equal(top.verdict, "Matrícula de honor");
  // Tarjetas y convocatorias sin contestar
  const bad = reportCard(data({
    matches: [match("a", 0, 9), match("b", 0, 6)], apps: [app("a", "x", 1, true), app("b", "x", 2)],
    callups: [{ match_id: "a", player_id: "x", reply: "pending" }, { match_id: "b", player_id: "x", reply: "maybe" }],
  }), { pos: 12, total: 12, avgGoals: 3 })!;
  const by = Object.fromEntries(bad.subjects.map((s) => [s.key, s.grade]));
  assert.deepEqual([by.resultados, by.ataque, by.compromiso, by.limpio], [0, 0, 5, 2.5]);
  assert.equal(bad.final, 5, "el presidente no suspende a los suyos");
  assert.ok(bad.average < 5);
});

test("notas en letra y veredicto", () => {
  assert.equal(gradeWords(6.5), "seis y medio");
  assert.equal(gradeWords(10), "diez");
  assert.equal(gradeWords(0.5), "medio punto");
  assert.equal(verdictOf(5.5), "Aprobado por decreto");
  assert.equal(verdictOf(7), "Notable");
});

test("lo más destacado, con empates", () => {
  const d = data({
    matches: [match("a", 7, 1, "x"), match("b", 2, 1, "x")], apps: [app("a", "x"), app("b", "x"), app("a", "y"), app("b", "y")],
    goals: [{ match_id: "a", scorer_id: "x", assist_id: "y" }, { match_id: "a", scorer_id: "x", assist_id: null }, { match_id: "b", scorer_id: "y", assist_id: null }, { match_id: "b", scorer_id: "y", assist_id: null }],
  });
  const h = highlightsOf(d, (id) => ({ x: "Fuentes", y: "Dani" })[id]!);
  assert.deepEqual(h.map((x) => `${x.label}: ${x.value}`), [
    "Máximo goleador: Dani y Fuentes · 2 goles", "Más veces MVP: Fuentes · 2 veces", "El que más ha jugado: Dani y Fuentes · 2 partidos", "La mejor tarde: 7-1 al Rival a",
  ], "con una sola asistencia no destaca nadie");
});

const facts = (o: Partial<BalanceFacts> = {}): BalanceFacts => ({
  league: "Apertura", played: 10, W: 1, D: 2, L: 7, gf: 18, ga: 44, pos: { pos: 11, total: 12 },
  report: { subjects: [{ key: "ataque", label: "Ataque", emoji: "⚽", grade: 3.5, fact: "", note: "" }], average: 4, final: 6, verdict: "Bien" },
  highlights: [{ emoji: "⚽", label: "Máximo goleador", value: "Fuentes · 7 goles" }], next: "contra RL Redux, el domingo 10 de enero", left: 1, ...o,
});

test("a la IA van las notas ya puestas, y si se las inventa no vale", () => {
  const p = buildBalancePrompt(facts());
  assert.match(p, /Media: cuatro\./);
  assert.match(p, /NOTA DEL PRESIDENTE: seis /);
  assert.match(p, /Fuentes, 7 goles/);
  assert.match(p, /falta un partido.*RL Redux.*provisional/);
  assert.match(p, /sin insultar/);
  assert.match(buildBalancePrompt(facts({ next: null, left: 0 })), /definitiva/);
  const r = facts().report;
  assert.ok(saysGrade("Les pongo un seis, y punto.", r));
  assert.ok(!saysGrade("Les pongo un seis y medio.", r));
  assert.ok(!saysGrade("Les pongo un ocho por seiscientas razones.", r));
  assert.ok(saysGrade("Un Seis y Medio.", { ...r, final: 6.5 }));
});

test("lo escrito a mano vale para la voz y dice la nota", () => {
  for (const f of [facts(), facts({ next: null, left: 0, W: 8, L: 0 }), facts({ highlights: [] })]) {
    const t = fallbackBalance(f);
    assert.ok(saysGrade(t, f.report), t);
    assert.ok(t.length <= BALANCE_MAX);
    assert.equal(parsePress(t, BALANCE_MAX), t);
    assert.ok(splitSentences(t).length >= 5);
    assert.match(speechScript(t, "balance"), /boletín de notas en la mano/);
  }
});
