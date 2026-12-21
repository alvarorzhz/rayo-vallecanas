import { test } from "node:test";
import assert from "node:assert/strict";
import { actaPending, buildExpressDraft, callupApps, canExpress, fitGoals, mergeLeague, nextCard, withoutKeeper } from "../partidos/acta-express.ts";
import type { DraftApp, ReportDraft } from "../partidos/reports.ts";
import type { LiveEvent } from "../partidos/live.ts";

const app = (o: Partial<DraftApp> = {}): DraftApp => ({ started: false, goalkeeper: false, conceded: 0, yellows: 0, red: false, ...o });
let t = 0;
const ev = (kind: LiveEvent["kind"], player_id: string | null = null, extra: Partial<LiveEvent> = {}): LiveEvent => ({
  id: `e${t}`, match_id: "m", kind, player_id, assist_id: null, own_goal: false, half: 1, minute: 3,
  created_at: `2026-12-13T10:${String(t++).padStart(2, "0")}:00Z`, ...extra,
});
const positions = new Map([["por", "POR"], ["a", "DFC"], ["b", "MC"], ["c", "DC"], ["d", "DC"]]);

test("convocatoria: entran los «Voy» y los de la alineación; titulares y portero de la alineación", () => {
  const apps = callupApps([
    { player_id: "por", reply: "yes", slot: 1 },
    { player_id: "a", reply: "yes", slot: 2 },
    { player_id: "b", reply: "yes", slot: null },
    { player_id: "c", reply: "no", slot: null },
    { player_id: "d", reply: "pending", slot: 5 },
    { player_id: "x", reply: "yes", slot: null }, // no está en la plantilla de la temporada
  ], new Set(positions.keys()), 2);
  assert.deepEqual(Object.keys(apps).sort(), ["a", "b", "d", "por"]);
  assert.deepEqual(apps.por, app({ started: true, goalkeeper: true, conceded: 2 }));
  assert.equal(apps.b.started, false);
});

test("los goles se ajustan al marcador", () => {
  assert.deepEqual(fitGoals([{ scorer: "a", assist: "" }], 3).length, 3);
  assert.deepEqual(fitGoals([{ scorer: "a", assist: "" }, { scorer: "b", assist: "" }], 1), [{ scorer: "a", assist: "" }]);
});

test("la liga suma: manda su lista de quién jugó, pero conserva titulares y asistencias", () => {
  const draft: ReportDraft = {
    apps: { a: app({ started: true }), b: app({ started: true }), c: app() },
    goals: [{ scorer: "a", assist: "b" }],
  };
  const league: ReportDraft = {
    apps: { a: app(), b: app({ yellows: 1 }), por: app({ goalkeeper: true, conceded: 1 }) },
    goals: [{ scorer: "a", assist: "" }, { scorer: "a", assist: "" }, { scorer: "", assist: "" }],
  };
  const out = mergeLeague(draft, league, 3);
  // c dijo «Voy» pero la liga no le pone: fuera. El portero llega de la liga.
  assert.deepEqual(Object.keys(out.apps).sort(), ["a", "b", "por"]);
  assert.equal(out.apps.a.started, true);
  assert.equal(out.apps.b.yellows, 1);
  assert.deepEqual(out.apps.por, app({ goalkeeper: true, conceded: 1 }));
  // El gol con asistencia se queda; el segundo de «a» según la liga va al hueco; el tercero sigue sin autor
  assert.deepEqual(out.goals, [{ scorer: "a", assist: "b" }, { scorer: "a", assist: "" }, { scorer: "", assist: "" }]);
});

test("la liga no quita a quien sale en un gol o tarjeta apuntado en vivo", () => {
  const draft: ReportDraft = { apps: { a: app(), d: app({ red: true }) }, goals: [{ scorer: "a", assist: "" }] };
  const league: ReportDraft = { apps: { b: app() }, goals: [] };
  const out = mergeLeague(draft, league, 1);
  assert.deepEqual(Object.keys(out.apps).sort(), ["a", "b", "d"]);
  assert.equal(out.apps.d.red, true);
});

test("sin datos de la liga no cambia nada (solo ajusta los goles al marcador)", () => {
  const draft: ReportDraft = { apps: { a: app() }, goals: [] };
  assert.deepEqual(mergeLeague(draft, null, 2), { apps: { a: app() }, goals: [{ scorer: "", assist: "" }, { scorer: "", assist: "" }] });
  assert.deepEqual(mergeLeague(draft, { apps: {}, goals: [] }, 0), { apps: { a: app() }, goals: [] });
});

test("dos amarillas entre el directo y la liga = expulsado", () => {
  const out = mergeLeague({ apps: { a: app({ yellows: 2, red: true }) }, goals: [] }, { apps: { a: app({ yellows: 1 }) }, goals: [] }, 0);
  assert.deepEqual(out.apps.a, app({ yellows: 2, red: true }));
});

test("borrador completo: convocatoria + directo + liga + portero", () => {
  const { draft, sources } = buildExpressDraft({
    callups: [{ player_id: "por", reply: "yes", slot: null }, { player_id: "a", reply: "yes", slot: null }, { player_id: "b", reply: "yes", slot: null }],
    live: [ev("goal", "a", { assist_id: "b" }), ev("goal_against"), ev("yellow", "b")],
    league: { apps: { por: app(), a: app(), b: app(), c: app() }, goals: [{ scorer: "a", assist: "" }, { scorer: "c", assist: "" }] },
    positions, goalsFor: 2, goalsAgainst: 1,
  });
  assert.deepEqual(sources, { callups: 3, live: true, league: true });
  assert.deepEqual(Object.keys(draft.apps).sort(), ["a", "b", "c", "por"]);
  assert.deepEqual(draft.goals, [{ scorer: "a", assist: "b" }, { scorer: "c", assist: "" }]);
  assert.equal(draft.apps.b.yellows, 1);
  // Un solo portero de posición: titular, portero y con lo encajado
  assert.deepEqual(draft.apps.por, app({ started: true, goalkeeper: true, conceded: 1 }));
});

test("borrador sin nada más que la convocatoria", () => {
  const { draft, sources } = buildExpressDraft({ callups: [{ player_id: "a", reply: "yes", slot: null }], live: [], league: null, positions, goalsFor: 1, goalsAgainst: 0 });
  assert.deepEqual(sources, { callups: 1, live: false, league: false });
  assert.deepEqual(draft, { apps: { a: app() }, goals: [{ scorer: "", assist: "" }] });
});

test("cuándo se puede hacer el acta express", () => {
  const today = "2026-12-13";
  assert.equal(canExpress({ status: "played", report_saved_at: null, match_date: "2026-12-01" }, today), true);
  assert.equal(canExpress({ status: "played", report_saved_at: "2026-12-13T20:00:00Z", match_date: today }, today), false);
  assert.equal(canExpress({ status: "scheduled", report_saved_at: null, match_date: today }, today), true);
  assert.equal(canExpress({ status: "scheduled", report_saved_at: null, match_date: "2026-12-20" }, today), false);
  assert.equal(canExpress({ status: "postponed", report_saved_at: null, match_date: today }, today), false);
});

test("«Te toca» el acta: tras el resultado o pasado el tiempo de juego, hasta guardarla", () => {
  const base = { status: "played", report_saved_at: null, match_date: "2026-12-13", kickoff: "10:00:00", live_started_at: null, live_second_at: null };
  const ko = new Date("2026-12-13T09:00:00Z");
  assert.equal(actaPending(base, "final", ko), true);
  assert.equal(actaPending(base, "post", ko), true);
  assert.equal(actaPending({ ...base, report_saved_at: "2026-12-13T12:00:00Z" }, "final", ko), false);
  assert.equal(actaPending(base, "day", ko), false);
  assert.equal(actaPending(base, null, ko), false);
  const live = { ...base, status: "scheduled" };
  assert.equal(actaPending(live, "live", ko, new Date("2026-12-13T09:30:00Z")), false);
  assert.equal(actaPending(live, "live", ko, new Date("2026-12-13T11:00:00Z")), true);
});

test("tarjetas con un toque", () => {
  let c = { yellows: 0, red: false };
  const seen = [];
  for (let i = 0; i < 4; i++) { c = nextCard(c); seen.push({ ...c }); }
  assert.deepEqual(seen, [{ yellows: 1, red: false }, { yellows: 2, red: true }, { yellows: 0, red: true }, { yellows: 0, red: false }]);
});

test("5.1.0 · cambio de portero en el directo: manda sobre la liga y reparte lo encajado", () => {
  const { draft } = buildExpressDraft({
    callups: [{ player_id: "por", reply: "yes", slot: 1 }, { player_id: "a", reply: "yes", slot: 2 }, { player_id: "b", reply: "yes", slot: null }],
    live: [ev("goal_against"), ev("keeper", "b"), ev("goal_against"), ev("goal_against")],
    // La liga solo da un portero con los 3 encajados
    league: { apps: { por: app({ goalkeeper: true, conceded: 3 }), a: app(), c: app() }, goals: [] },
    positions, goalsFor: 0, goalsAgainst: 3,
  });
  assert.equal(draft.apps.por.goalkeeper, true);
  assert.equal(draft.apps.por.conceded, 1);
  assert.equal(draft.apps.b.goalkeeper, true);
  assert.equal(draft.apps.b.conceded, 2);
  assert.equal(draft.apps.a.goalkeeper, false);
  assert.ok(draft.apps.c); // la lista de quién jugó sigue siendo la de la liga
});

test("5.3.1 · quitar a uno de dos porteros: el que queda se lleva todo lo encajado", () => {
  const apps = { por: app({ goalkeeper: true, conceded: 3 }), a: app({ goalkeeper: true, conceded: 2 }), b: app() };
  // No jugó: sale del acta
  assert.deepEqual(withoutKeeper(apps, "a", 5, false), { por: app({ goalkeeper: true, conceded: 5 }), b: app() });
  // Jugó, pero no de portero
  assert.deepEqual(withoutKeeper(apps, "a", 5, true), { por: app({ goalkeeper: true, conceded: 5 }), a: app(), b: app() });
  // Quitar a un jugador de campo no toca lo encajado de los porteros
  assert.deepEqual(withoutKeeper(apps, "b", 9, false), { por: apps.por, a: apps.a });
  const one = { por: app({ goalkeeper: true, conceded: 4 }), b: app() };
  assert.equal(withoutKeeper(one, "b", 5, false).por.conceded, 4);
  // Con tres porteros no se adivina a quién van
  const three = { ...apps, b: app({ goalkeeper: true, conceded: 1 }) };
  assert.equal(withoutKeeper(three, "b", 6, false).por.conceded, 3);
});
