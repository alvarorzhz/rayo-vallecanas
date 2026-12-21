import { test } from "node:test";
import assert from "node:assert/strict";
import { clockLabel, clockText, draftFromLive, eventText, keeperSpells, liveClock, liveOver, liveOverAt, liveScore, type LiveEvent } from "../partidos/live.ts";

let t = 0;
const ev = (kind: LiveEvent["kind"], player_id: string | null = null, extra: Partial<LiveEvent> = {}): LiveEvent => ({
  id: `e${t}`, match_id: "m", kind, player_id, assist_id: null, own_goal: false, half: 1, minute: 3,
  created_at: `2026-11-14T10:${String(t++).padStart(2, "0")}:00Z`, ...extra,
});
const app = (o: Partial<{ started: boolean; goalkeeper: boolean }> = {}) => ({ started: false, goalkeeper: false, conceded: 0, yellows: 0, red: false, ...o });

test("marcador según lo apuntado", () => {
  assert.deepEqual(liveScore([ev("goal", "a"), ev("goal_against"), ev("goal", "b"), ev("yellow", "a")]), { gf: 2, ga: 1 });
});

test("minuto de cada parte", () => {
  const start = "2026-11-14T10:00:00Z";
  assert.equal(liveClock({ live_started_at: null }), null);
  assert.deepEqual(liveClock({ live_started_at: start }, new Date("2026-11-14T10:12:30Z")), { half: 1, minute: 13 });
  assert.deepEqual(liveClock({ live_started_at: start, live_second_at: "2026-11-14T10:40:00Z" }, new Date("2026-11-14T10:45:10Z")), { half: 2, minute: 6 });
  assert.equal(clockLabel({ half: 2, minute: 6 }), "6' 2ª");
  assert.equal(clockLabel({ half: 1, minute: 13 }), "13'");
});

test("el minutero no pasa de lo que dura una parte", () => {
  const start = "2026-11-29T15:00:00Z";
  const c = liveClock({ live_started_at: start }, new Date("2026-11-29T17:29:00Z"));
  assert.deepEqual(c, { half: 1, minute: 35, extra: true });
  assert.equal(clockText(c!), "1ª parte · 35'+");
  assert.equal(clockText(liveClock({ live_started_at: start }, new Date("2026-11-29T15:34:10Z"))!), "1ª parte · 35'");
});

test("el partido se da por acabado pasado su tiempo aunque no haya resultado", () => {
  const kickoff = "2026-11-29T15:00:00Z";
  // Sin acta en vivo: 80 minutos desde la hora del partido
  assert.equal(liveOver({ kickoff }, new Date("2026-11-29T16:19:00Z")), false);
  assert.equal(liveOver({ kickoff }, new Date("2026-11-29T16:20:00Z")), true);
  // El pitido inicial manda sobre la hora
  assert.equal(liveOver({ kickoff, started: "2026-11-29T15:10:00Z" }, new Date("2026-11-29T16:25:00Z")), false);
  // Con la segunda parte en marcha, 45 minutos desde su pitido
  assert.equal(liveOver({ kickoff, started: kickoff, second: "2026-11-29T15:50:00Z" }, new Date("2026-11-29T16:30:00Z")), false);
  assert.equal(liveOverAt({ kickoff, started: kickoff, second: "2026-11-29T15:50:00Z" })?.toISOString(), "2026-11-29T16:35:00.000Z");
  assert.equal(liveOver({}), false);
});

test("el acta sale rellena: convocados, tarjetas, goles con asistencia y encajados del portero", () => {
  const pool = new Set(["gk", "a", "b", "c"]);
  const base = { gk: app({ started: true, goalkeeper: true }), a: app({ started: true }), b: app() };
  const events = [
    ev("goal", "a", { assist_id: "b" }),
    ev("yellow", "b"),
    ev("goal_against"),
    ev("goal", null, { own_goal: true }),
    ev("goal", "c"), // no estaba en la convocatoria: entra en el acta
    ev("yellow", "b"),
    ev("goal_against"),
  ];
  const d = draftFromLive(events, base, pool, 2);
  assert.deepEqual(Object.keys(d.apps).sort(), ["a", "b", "c", "gk"]);
  assert.equal(d.apps.gk.conceded, 2);
  assert.equal(d.apps.b.yellows, 2);
  assert.equal(d.apps.b.red, true);
  assert.deepEqual(d.goals, [{ scorer: "a", assist: "b" }, { scorer: "own", assist: "" }, { scorer: "c", assist: "" }]);
});

test("un jugador que ya no está en la plantilla no entra", () => {
  const d = draftFromLive([ev("goal", "x")], {}, new Set(["a"]), 0);
  assert.deepEqual(d.apps, {});
  assert.deepEqual(d.goals, [{ scorer: "", assist: "" }]);
});

test("5.1.0 · cambio de portero: cada gol del rival va al que estaba en la portería", () => {
  const pool = new Set(["gk", "a", "b"]);
  const base = { gk: app({ started: true, goalkeeper: true }), a: app({ started: true }), b: app() };
  const events = [ev("goal_against"), ev("keeper", "a"), ev("goal_against"), ev("goal_against"), ev("goal", "gk")];
  const d = draftFromLive(events, base, pool, 3);
  assert.equal(d.apps.gk.goalkeeper, true);
  assert.equal(d.apps.gk.conceded, 1);
  assert.equal(d.apps.a.goalkeeper, true);
  assert.equal(d.apps.a.conceded, 2);
  assert.equal(d.apps.b.goalkeeper, false);
  // El portero de siempre que acaba de campo sigue contando como portero en ese partido (lo fue un rato) y marca
  assert.deepEqual(d.goals, [{ scorer: "gk", assist: "" }]);
});

test("5.1.0 · vuelve el portero de partida: sus goles se suman en sus dos ratos", () => {
  const pool = new Set(["gk", "a"]);
  const base = { gk: app({ started: true, goalkeeper: true }), a: app({ started: true }) };
  const events = [ev("goal_against"), ev("keeper", "a"), ev("goal_against"), ev("keeper", "gk"), ev("goal_against")];
  const d = draftFromLive(events, base, pool, 3);
  assert.equal(d.apps.gk.conceded, 2);
  assert.equal(d.apps.a.conceded, 1);
});

test("5.1.0 · sin portero en la convocatoria: los goles de antes van al primero que se apunta", () => {
  const s = keeperSpells([ev("goal_against"), ev("keeper", "x"), ev("goal_against"), ev("keeper", "y")], null);
  assert.deepEqual(s.keepers, ["x", "y"]);
  assert.equal(s.conceded.get("x"), 2);
  assert.equal(s.conceded.get("y"), 0);
  assert.equal(s.current, "y");
  assert.equal(s.unassigned, 0);
  assert.equal(keeperSpells([ev("goal_against")], null).unassigned, 1);
});

test("5.1.0 · el marcado de portero que nunca estuvo en la portería deja de serlo; el marcador manda", () => {
  const pool = new Set(["gk", "a"]);
  const base = { gk: app({ started: true, goalkeeper: true }), a: app({ started: true }) };
  // Ya antes del primer gol, «a» está en la portería; el marcador guardado tiene un gol más de los apuntados
  const swapFirst = [ev("keeper", "a"), ev("goal_against")];
  const d = draftFromLive(swapFirst, base, pool, 2);
  assert.equal(d.apps.gk.goalkeeper, true); // empezó él (convocatoria) aunque no encajara
  assert.equal(d.apps.gk.conceded, 0);
  assert.equal(d.apps.a.conceded, 2);
  // Si la convocatoria no dice quién empezó, solo cuentan los apuntados
  const d2 = draftFromLive(swapFirst, { gk: app({ goalkeeper: true }), x: app({ goalkeeper: true }), a: app() }, new Set(["gk", "x", "a"]), 1);
  assert.equal(d2.apps.gk.goalkeeper, false);
  assert.equal(d2.apps.x.goalkeeper, false);
  assert.equal(d2.apps.a.conceded, 1);
});

test("5.1.0 · texto del cambio de portero", () => {
  assert.equal(eventText({ kind: "keeper", own_goal: false }, (id) => (id === "a" ? "Rubén" : null), { player_id: "a", assist_id: null }), "Rubén se pone de portero");
});

test("5.5.0 · en el descanso el minutero se para y pone «Descanso»; la 2ª parte vuelve a contar", () => {
  const m = { live_started_at: "2026-12-20T10:00:00Z", live_break_at: "2026-12-20T10:27:30Z" };
  const c = liveClock(m, new Date("2026-12-20T10:36:00Z"))!;
  assert.deepEqual(c, { half: 1, minute: 28, rest: true });
  assert.equal(clockText(c), "Descanso");
  assert.equal(clockText(liveClock({ ...m, live_second_at: "2026-12-20T10:37:00Z" }, new Date("2026-12-20T10:40:00Z"))!), "2ª parte · 4'");
});
