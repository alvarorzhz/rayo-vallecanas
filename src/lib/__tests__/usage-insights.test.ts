import { test } from "node:test";
import assert from "node:assert/strict";
import {
  callupInsights, dayKind, driftingAway, hourGrid, hoursText, matchdayStats, mondayOf, pushGroup, pushStats, weeklyStats,
  type CallupRow,
} from "../auditoria/usage-insights.ts";

test("lunes de la semana", () => {
  assert.equal(mondayOf("2026-12-14"), "2026-12-14"); // lunes
  assert.equal(mondayOf("2026-12-20"), "2026-12-14"); // domingo
  assert.equal(mondayOf("2026-12-13"), "2026-12-07");
});

const people = new Set(["a", "b", "c", "d"]);
const weeks = [
  { user_id: "a", week: "2026-11-30", days: 3 },
  { user_id: "a", week: "2026-12-07", days: 2 },
  { user_id: "a", week: "2026-12-14", days: 1 },
  { user_id: "b", week: "2026-11-23", days: 2 },
  { user_id: "b", week: "2026-11-30", days: 2 },
  { user_id: "b", week: "2026-12-14", days: 1 },
  { user_id: "c", week: "2026-12-14", days: 1 },
  { user_id: "d", week: "2026-11-16", days: 4 },
  { user_id: "d", week: "2026-11-30", days: 1 },
  { user_id: "x", week: "2026-12-14", days: 5 }, // sin acceso: no cuenta
];

test("semanas: nuevos, habituales, vuelven y perdidos", () => {
  const w = weeklyStats(weeks, "2026-12-16", 3, people);
  assert.deepEqual(w.map((x) => x.week), ["2026-11-30", "2026-12-07", "2026-12-14"]);
  assert.deepEqual(w[0], { week: "2026-11-30", active: 3, nuevos: 1, habituales: 1, vuelven: 1, perdidos: 0 });
  assert.deepEqual(w[1], { week: "2026-12-07", active: 1, nuevos: 0, habituales: 1, vuelven: 0, perdidos: 2 });
  assert.deepEqual(w[2], { week: "2026-12-14", active: 3, nuevos: 1, habituales: 1, vuelven: 1, perdidos: 0 });
});

test("se descuelgan: entraban antes y ni la semana pasada ni esta", () => {
  const d = driftingAway(weeks, "2026-12-16", people);
  assert.deepEqual(d, [{ user_id: "d", daysBefore: 5, lastWeek: "2026-11-30" }]);
  assert.deepEqual(driftingAway(weeks, "2026-12-16", people, 6), [], "con poco uso antes, no salen");
});

test("tipo de día respecto a los partidos", () => {
  const m = new Set(["2026-12-13"]);
  assert.equal(dayKind("2026-12-12", m), "vispera");
  assert.equal(dayKind("2026-12-13", m), "partido");
  assert.equal(dayKind("2026-12-14", m), "despues");
  assert.equal(dayKind("2026-12-10", m), "resto");
  // Dos partidos seguidos: el sábado es día de partido aunque sea víspera del domingo
  assert.equal(dayKind("2026-12-12", new Set(["2026-12-12", "2026-12-13"])), "partido");
});

test("día de partido frente al resto: personas de media y lo que más se abre", () => {
  const rows = [
    { day: "2026-12-13", user_id: "a", area: "inicio", hits: 3 },
    { day: "2026-12-13", user_id: "a", area: "directo", hits: 3 },
    { day: "2026-12-13", user_id: "b", area: "directo", hits: 1 },
    { day: "2026-12-14", user_id: "a", area: "acta", hits: 1 },
    { day: "2026-12-10", user_id: "a", area: "porra", hits: 1 },
    { day: "2026-12-10", user_id: "a", area: "b_locutor_off", hits: 1 },
  ];
  const s = matchdayStats(rows, new Set(["2026-12-13"]), "2026-12-08", "2026-12-14");
  const by = Object.fromEntries(s.map((x) => [x.kind, x]));
  assert.equal(by.partido.days, 1);
  assert.equal(by.partido.avgPeople, 2);
  assert.deepEqual(by.partido.top, [{ key: "directo", label: "Acta en vivo", people: 2 }]);
  assert.equal(by.despues.avgPeople, 1);
  assert.equal(by.resto.days, 4);
  assert.equal(by.resto.avgPeople, 0.25);
});

test("convocatorias: quién contesta, cuándo y cuánto tarda", () => {
  const dayOf = (iso: string) => iso.slice(0, 10);
  const matches = [
    { id: "m1", match_date: "2026-12-13", callup_published_at: "2026-12-08T10:00:00Z" },
    { id: "m2", match_date: "2026-12-20", callup_published_at: null }, // sin publicar: no cuenta
  ];
  const base = { match_id: "m1", created_at: "2026-12-08T10:00:00Z" };
  const callups: CallupRow[] = [
    { ...base, player_id: "p1", reply: "yes", replied_at: "2026-12-08T12:00:00Z", replied_by: "u1" },
    { ...base, player_id: "p2", reply: "no", replied_at: "2026-12-12T09:00:00Z", replied_by: "u2" },
    { ...base, player_id: "p3", reply: "yes", replied_at: "2026-12-13T08:00:00Z", replied_by: "gestor" },
    { ...base, player_id: "p4", reply: "pending", replied_at: null, replied_by: null },
    { ...base, player_id: "p5", reply: "yes", replied_at: "2026-12-11T12:00:00Z", replied_by: "gestor", created_at: "2026-12-11T10:00:00Z" },
    { match_id: "m2", player_id: "p1", reply: "pending", replied_at: null, replied_by: null, created_at: "2026-12-15T10:00:00Z" },
  ];
  const userOf = new Map<string, string | null>([["p1", "u1"], ["p2", "u2"], ["p3", "u3"], ["p4", "u4"], ["p5", null]]);
  const r = callupInsights(callups, matches, userOf, dayOf);
  assert.equal(r.matches, 1);
  assert.equal(r.total, 5);
  assert.equal(r.self, 2);
  assert.equal(r.byStaff, 2, "lo que contesta un gestor por otro no cuenta como suyo");
  assert.equal(r.unanswered, 1);
  assert.deepEqual(r.when, { pronto: 1, dos_dias: 1, vispera: 1, dia: 1, tarde: 0 });
  assert.equal(r.players[0].player_id, "p4", "primero quien no contesta");
  const p1 = r.players.find((p) => p.player_id === "p1")!;
  assert.equal(p1.avgHours, 2);
  assert.equal(r.players.find((p) => p.player_id === "p3")!.avgHours, null);
});

test("horas en texto", () => {
  assert.equal(hoursText(0.4), "menos de 1 h");
  assert.equal(hoursText(5.2), "5 h");
  assert.equal(hoursText(24), "1 día");
  assert.equal(hoursText(52), "2 días y 4 h");
});

test("avisos: tipo por etiqueta y aperturas solo de los avisos que ya se cuentan", () => {
  assert.equal(pushGroup("convocatoria-abc"), "Convocatorias");
  assert.equal(pushGroup("mvp-gala-abc"), "Gala del MVP");
  assert.equal(pushGroup("mvp-abc"), "MVP y notas");
  assert.equal(pushGroup("vestuario-abc"), "Partidos");
  assert.equal(pushGroup("marcador-abc"), "Liga");
  assert.equal(pushGroup("ayuda-acceso-abc"), "Acceso a la app");
  assert.equal(pushGroup(null), "Otros");
  const logs = [
    { id: 1, title: "Convocatoria", tag: "convocatoria-1", created_at: "2026-12-15T10:00:00Z", people: 10, reached: 8 },
    { id: 2, title: "Convocatoria", tag: "convocatoria-2", created_at: "2026-12-16T10:00:00Z", people: 10, reached: 2 },
    { id: 3, title: "Antiguo", tag: "convocatoria-0", created_at: "2026-12-01T10:00:00Z", people: 10, reached: null },
  ];
  const opens = [{ log_id: 1, user_id: "a" }, { log_id: 1, user_id: "b" }, { log_id: 2, user_id: "a" }, { log_id: 3, user_id: "a" }];
  const s = pushStats(logs, opens);
  assert.deepEqual(s.groups, [{ label: "Convocatorias", sent: 2, reached: 10, opened: 3 }]);
  assert.deepEqual(s.recent.map((r) => [r.id, r.opened]), [[2, 1], [1, 2]]);
});

test("mapa de horas por día de la semana", () => {
  const g = hourGrid([
    { day: "2026-12-14", hour: 21, hits: 4 }, // lunes
    { day: "2026-12-21", hour: 21, hits: 2 }, // lunes
    { day: "2026-12-13", hour: 10, hits: 5 }, // domingo
  ]);
  assert.equal(g.grid[0][21], 6);
  assert.equal(g.grid[6][10], 5);
  assert.equal(g.total, 11);
  assert.equal(g.max, 6);
  assert.deepEqual(g.peak, { weekday: 0, hour: 21 });
});
