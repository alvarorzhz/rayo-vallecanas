import { test } from "node:test";
import assert from "node:assert/strict";
import { crossed, hitos, jornada, type HitoGame, type HitoPlayer } from "../partidos/post-match.ts";
import type { LeagueRow, StandingRow } from "../liga/league-parse.ts";

const UP = { label: "Ascenso 3ª Div.", color: "#0a0" };
const row = (pos: number, teamId: string, points: number, gd = 0, gf = 10): StandingRow => ({
  pos, teamId, name: `Equipo ${teamId}`, played: 9, won: 0, drawn: 0, lost: 0, gf, ga: gf - gd, gd, penalty: 0, points, move: 0,
  zone: pos <= 2 ? UP : null, form: [],
});
const game = (extId: string, round: string, homeId: string, awayId: string, gh: number | null, ga: number | null): LeagueRow => ({
  extId, round, date: round === "Jornada 9" ? "2026-11-28" : "2026-11-21", time: "10:00", venue: null, address: null,
  homeId, homeName: `EQUIPO ${homeId}`, awayId, awayName: `EQUIPO ${awayId}`, goalsHome: gh, goalsAway: ga,
  status: gh == null ? "scheduled" : "played",
});

// Tras la jornada 9: nosotros (R) 2º con 19, ganando 3-1 a D. Antes: A 18, B 17, R 16, C 15, D 12, E 10
const rows = [row(1, "A", 19, 8), row(2, "R", 19, 6), row(3, "B", 17, 4), row(4, "C", 16, 2), row(5, "E", 13, 0), row(6, "D", 12, -4)];
const games = [
  game("g1", "Jornada 9", "R", "D", 3, 1),
  game("g2", "Jornada 9", "A", "B", 1, 1),
  game("g3", "Jornada 9", "C", "E", 0, 3),
  game("g0", "Jornada 8", "R", "A", 0, 0),
  game("g4", "Jornada 10", "R", "B", null, null),
];

test("la jornada: subimos puestos, entramos en zona y los de al lado pinchan", () => {
  // Antes: A 18, B 17, R 16, C 16 (pierde), E 10, D 12 → R era 3º o 4º según diferencia
  const j = jornada(rows, games, "R", "g1", { pUp: 0.62, delta: 9, upSure: false, upGone: false, lastGame: { round: "Jornada 9" } });
  assert.ok(j);
  assert.equal(j.round, "Jornada 9");
  assert.equal(j.gf, 3);
  assert.equal(j.ga, 1);
  assert.equal(j.pos, 2);
  assert.ok(j.move > 0);
  assert.equal(j.headline, "¡Entramos en zona de ascenso!");
  assert.equal(j.zoneLine, "En zona de ascenso · 2 pts sobre el 3º");
  // Cerca (±3 pts de nuestros 16): A 18, B 17, C 16 (antes de la jornada: C tenía 16). A y B empatan, C pierde
  assert.equal(j.neighbours, "Los de al lado: ninguno de los 3 ganó 👌");
  assert.deepEqual(j.pUp, { now: 0.62, delta: 9, sure: false, gone: false });
  assert.equal(j.others.length, 2);
  assert.equal(j.others[0].home, "Equipo A");
  assert.equal(j.others[0].gh, 1);
  assert.ok(j.others.every((g) => g.near));
});

test("la jornada: sin nuestro resultado en la liga no sale nada", () => {
  assert.equal(jornada(rows, games, "R", "g4"), null);
  assert.equal(jornada(rows, games, "R", "nada"), null);
  assert.equal(jornada(rows, games, "X", "g1"), null);
});

test("la jornada: la probabilidad solo si la previsión es de esta jornada", () => {
  const j = jornada(rows, games, "R", "g1", { pUp: 0.5, delta: 3, upSure: false, upGone: false, lastGame: { round: "Jornada 8" } });
  assert.equal(j?.pUp, null);
});

test("la jornada: si seguimos igual y fuera de zona, a cuánto estamos", () => {
  const DOWN = { label: "Descenso", color: "#a00" };
  const r2 = [row(1, "A", 22, 8), row(2, "B", 20, 4), row(3, "R", 16, 6), row(4, "C", 12, 2), row(5, "D", 10), row(6, "E", 8), { ...row(7, "F", 5), zone: DOWN }, { ...row(8, "G", 3), zone: DOWN }];
  const g2 = [game("g1", "Jornada 9", "R", "C", 1, 0), game("g2", "Jornada 9", "A", "B", 2, 0)];
  const j = jornada(r2, g2, "R", "g1");
  assert.equal(j?.move, 0);
  assert.equal(j?.headline, "Seguimos 3º");
  assert.equal(j?.zoneLine, "A 4 pts del ascenso (2º)");
});

test("crossed: el escalón más alto que se pasa hoy", () => {
  assert.equal(crossed([1, 5, 10], 1, 1), 1);
  assert.equal(crossed([1, 5, 10], 5, 2), 5);
  assert.equal(crossed([1, 5, 10], 6, 1), null);
  assert.equal(crossed([1, 5, 10], 11, 7), 10);
  assert.equal(crossed([1, 5, 10], 10, 0), null);
});

const p = (id: string, name: string, total: Partial<HitoPlayer["total"]>, today: Partial<HitoPlayer["today"]>, seasonGoals = 0): HitoPlayer => ({
  id, name,
  total: { apps: 0, goals: 0, assists: 0, mvps: 0, clean: 0, ...total },
  today: { app: true, goals: 0, assists: 0, mvp: false, clean: false, ...today },
  seasonGoals,
});
const g = (gf: number, ga: number, season = "2026/27", id = `${gf}-${ga}-${Math.random()}`): HitoGame => ({ id, season, gf, ga });

test("hitos de jugadores: debut, primer gol, hat-trick, cifras redondas, MVP y pichichi", () => {
  const list = hitos([
    p("1", "Lucas", { apps: 1, goals: 1 }, { goals: 1 }, 1),
    p("2", "Pichi", { apps: 30, goals: 10 }, { goals: 3 }, 8),
    p("3", "Muro", { apps: 50, clean: 5 }, { clean: true }),
    p("4", "Tito", { apps: 12, assists: 5, mvps: 1 }, { assists: 2, mvp: true }),
    p("5", "Nada", { apps: 33, goals: 4 }, {}),
  ], [g(1, 1), g(2, 0), g(1, 3), g(4, 0)], { otherSeasonBest: 6 });
  const texts = list.map((h) => h.text);
  assert.ok(texts.includes("Lucas debuta con el Rayo"));
  assert.ok(texts.includes("Primer gol de Lucas con el Rayo"));
  assert.ok(texts.includes("Hat-trick de Pichi"));
  assert.ok(texts.includes("Pichi llega a 10 goles con el Rayo"));
  assert.ok(texts.includes("Pichi se pone pichichi del equipo (8 goles)"));
  assert.ok(texts.includes("Muro cumple 50 partidos con el Rayo y entra en el Club de los 50"));
  assert.ok(texts.includes("Muro llega a 5 porterías a cero"));
  assert.ok(texts.includes("Tito llega a 5 asistencias"));
  assert.ok(texts.includes("Primer MVP de Tito"));
  assert.ok(!texts.some((t) => t.includes("Nada")));
  // Los más gordos primero: el hat-trick va por delante del debut
  assert.ok(texts.indexOf("Hat-trick de Pichi") < texts.indexOf("Lucas debuta con el Rayo"));
});

test("hitos: no es pichichi si ya lo era antes o si otro tiene más", () => {
  const already = hitos([p("1", "A", { goals: 9 }, { goals: 1 }, 9)], [g(1, 0)], { otherSeasonBest: 5 });
  assert.ok(!already.some((h) => h.text.includes("pichichi")));
  const behind = hitos([p("1", "A", { goals: 9 }, { goals: 2 }, 7)], [g(2, 0)], { otherSeasonBest: 8 });
  assert.ok(!behind.some((h) => h.text.includes("pichichi")));
});

test("hitos del equipo: rachas, récord, sequía, goleada y portería a cero", () => {
  const t = (list: HitoGame[]) => hitos([], list).map((h) => h.text);
  // 4 victorias seguidas, la mejor racha anterior era de 2
  assert.ok(t([g(1, 0), g(2, 1), g(0, 1), g(3, 1), g(2, 0), g(1, 0), g(2, 1)]).includes("4 victorias seguidas: ¡nunca habíamos ganado tantas!"));
  // 3 seguidas sin récord (antes hubo 3)
  assert.ok(t([g(1, 0), g(1, 0), g(1, 0), g(0, 1), g(2, 1), g(2, 1), g(2, 1)]).includes("3 victorias seguidas"));
  // Sin perder (con empates)
  assert.ok(t([g(0, 2), g(1, 1), g(2, 0), g(1, 1), g(2, 2)]).includes("4 partidos seguidos sin perder"));
  // Sequía: 3 sin ganar y hoy victoria
  assert.ok(t([g(2, 0), g(0, 1), g(1, 1), g(0, 3), g(2, 1)]).includes("Se acabó la sequía: primera victoria en 4 partidos"));
  // Mayor goleada de la temporada
  assert.ok(t([g(2, 0), g(3, 1), g(0, 1), g(6, 1)]).includes("La mayor goleada de la temporada (6-1)"));
  // Primera portería a cero de la temporada (la de la temporada pasada no cuenta)
  assert.ok(t([g(1, 0, "2025/26"), g(1, 2), g(2, 3), g(1, 0)]).includes("Primera portería a cero de la temporada"));
  // Derrota sin nada especial: sin hitos
  assert.deepEqual(t([g(1, 0), g(0, 2), g(1, 1), g(0, 1)]), []);
});

test("hitos del equipo: goles de la temporada y partidos en la app", () => {
  const list = [...Array.from({ length: 49 }, () => g(0, 1, "2025/26")), g(1, 1)];
  assert.ok(hitos([], list).some((h) => h.text === "Partido número 50 del Rayo en la app"));
  const goals = [g(10, 0), g(10, 0), g(6, 1)];
  assert.ok(hitos([], goals).some((h) => h.text === "Ya van 25 goles del Rayo esta temporada"));
});

test("la jornada: si suben 6 y bajan 6 (sin zona de en medio), se habla de subir, no de descenso", () => {
  const plain = (pos: number, id: string, points: number) => ({ ...row(pos, id, points), zone: null });
  const r3 = Array.from({ length: 12 }, (_, i) => plain(i + 1, i === 7 ? "R" : `T${i}`, 24 - i * 2));
  const j = jornada(r3, [game("g1", "Jornada 9", "R", "T11", 4, 1)], "R", "g1");
  assert.equal(j?.zoneLine, "A 4 pts del ascenso (6º)");
  // Nuestro rival no cuenta entre «los de al lado»
  assert.equal(j?.neighbours, null);
});
