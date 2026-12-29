import { test } from "node:test";
import assert from "node:assert/strict";
import { rehearsalShow } from "../temporada/gala-rehearsal.ts";
import type { RosterEntry } from "../plantilla/squad.ts";
import { AWARDS, askAgain, buildGalaPrompt, closesText, fallbackLines, galaFirst, galaStage, galaTime, goalId, isAward, joinNames, whenText, justOpened, numberAwards, numberGoals, onHome, parseGalaLines, peopleAwards, reserveGoes, turnoutOf, voiceWanted } from "../temporada/rayos-oro.ts";

const e = { closes_at: "2026-12-30T23:00:00Z", opens_at: "2026-12-31T12:00:00Z" };

test("momentos de la gala: se vota, recuento y abierta", () => {
  assert.equal(galaStage(e, new Date("2026-12-30T22:59:59Z")), "voting");
  assert.equal(galaStage(e, new Date("2026-12-30T23:00:00Z")), "counting");
  assert.equal(galaStage(e, new Date("2026-12-31T11:59:59Z")), "counting");
  assert.equal(galaStage(e, new Date("2026-12-31T12:00:00Z")), "open");
  assert.ok(onHome(e, new Date("2027-01-06T20:00:00Z")));
  assert.ok(!onHome(e, new Date("2027-01-08T00:00:00Z")));
});

test("siete premios y el Rayo de Oro, el último", () => {
  assert.equal(AWARDS.length, 7);
  assert.equal(AWARDS.at(-1)!.key, "rayo_oro");
  assert.ok(isAward("golazo"));
  assert.ok(!isAward("toString"));
});

test("cada gol se numera por jugador y partido, sin contar los de propia puerta", () => {
  const g = (sort: number, scorer: string | null, own = false) => ({ match_id: "m1", scorer_id: scorer, assist_id: null, own_goal: own, sort });
  const out = numberGoals([g(3, "dani"), g(0, "dani"), g(1, null, true), g(2, "javi")]);
  assert.deepEqual(out.map((x) => [goalId(x), x.order]), [["m1:dani:1", 1], ["m1:javi:1", 3], ["m1:dani:2", 4]]);
});

test("premios de las cifras: compartidos si empatan, fuera si nadie suma o empatan demasiados", () => {
  const r = (player_id: string, goals: number, apps: number) => ({ player_id, goals, apps, assists: 0, mvps: 0, clean_sheets: 0 });
  const out = numberAwards([r("a", 5, 9), r("b", 5, 9), r("c", 1, 9), r("d", 0, 9)]);
  assert.deepEqual(out, [{ label: "Bota de Oro", emoji: "👟", players: ["a", "b"], value: "5 goles" }]);
});

test("nombres juntos", () => {
  assert.equal(joinNames(["Dani"]), "Dani");
  assert.equal(joinNames(["Dani", "Javi", "Rubén"]), "Dani, Javi y Rubén");
});

test("la IA: solo premiados en el encargo, y lo que falta sale de las frases de reserva", () => {
  const w = { fallo: ["Pitu"], rayo_oro: ["Dani", "Javi"] };
  const p = buildGalaPrompt(2026, w, { numbers: ["Bota de Oro: Dani, 9 goles"] });
  assert.match(p, /fallo = Fallo del año .*Ganador: Pitu\./);
  assert.match(p, /Dani y Javi \(premio compartido\)/);
  assert.doesNotMatch(p, /- golazo =/);
  const fb = fallbackLines(2026, w);
  assert.match(fb.winners.rayo_oro!, /compartido para Dani y Javi/);
  assert.equal(fb.winners.golazo, undefined);
  const ok = parseGalaLines('```json\n{"winners":{"fallo":"Pitu, eso no lo falla ni mi nieta con los ojos cerrados.","golazo":"no toca, no hay ganador aquí"},"closing":"Feliz año a todos, que os lo habéis ganado con creces."}\n```', fb)!;
  assert.match(ok.winners.fallo!, /mi nieta/);
  assert.equal(ok.winners.rayo_oro, fb.winners.rayo_oro);
  assert.equal(ok.winners.golazo, undefined);
  assert.equal(parseGalaLines("no puedo ayudarte", fb), null);
  assert.equal(parseGalaLines('{"winners":{}}', fb), null);
});

test("las horas se dicen en Madrid, y un cierre a medianoche es el último minuto del día anterior", () => {
  assert.equal(whenText("2026-12-31T00:00:00+01:00"), "30 de diciembre a las 23:59");
  assert.equal(whenText("2026-12-31T12:00:00Z"), "31 de diciembre a las 13:00");
});

test("la gala va la primera en Inicio solo el primer día", () => {
  const e = { closes_at: "2026-12-30T23:00:00Z", opens_at: "2026-12-31T12:00:00Z" };
  assert.equal(justOpened(e, new Date("2026-12-31T11:59:00Z")), false);
  assert.equal(justOpened(e, new Date("2026-12-31T12:00:00Z")), true);
  assert.equal(justOpened(e, new Date("2027-01-01T12:00:00Z")), false);
  // 5.11.0 · Portada de Inicio y voz: desde las 00:00 del 31 hasta las 13:00 del 1
  for (const f of [galaFirst, voiceWanted]) {
    assert.equal(f(e, new Date("2026-12-30T22:59:00Z")), false);
    assert.equal(f(e, new Date("2026-12-30T23:01:00Z")), true);
    assert.equal(f(e, new Date("2026-12-31T20:00:00Z")), true);
    assert.equal(f(e, new Date("2027-01-01T12:00:00Z")), false);
  }
});

test("el balance de Don Rayo se aparta mientras la gala está en Inicio", () => {
  for (const [now, gala] of [
    ["2026-12-22T14:00:00Z", false], ["2026-12-30T22:59:59Z", false], // votando
    ["2026-12-30T23:00:00Z", true], ["2026-12-31T12:00:00Z", true], ["2027-01-01T12:00:00Z", true], ["2027-01-07T11:59:59Z", true],
    ["2027-01-07T12:00:00Z", false],
  ] as const) assert.equal(galaTime(e, new Date(now)), gala, now);
});

test("premios de la app: con o sin ficha de jugador, compartidos si empatan", () => {
  const out = peopleAwards([
    { award: "participa", player_id: "a", name: "Dani", value: 42 },
    { award: "notas_altas", player_id: null, name: "Marta", value: 8.3 },
    { award: "notas_altas", player_id: "b", name: "Javi", value: 8.3 },
  ]);
  assert.deepEqual(out, [
    { label: "El que más participa en la app", emoji: "📱", players: ["a"], value: "42 veces", app: true },
    { label: "El que mejores notas pone", emoji: "🥰", players: ["b"], value: "8,3 de media", app: true, others: ["Marta"] },
  ]);
});

test("participación: terminado, a medias y sin empezar, sin contar a quien ya no está en activo", () => {
  const votes = [...AWARDS.map(() => ({ user_id: "a" })), { user_id: "b" }, { user_id: "b" }, { user_id: "baja" }];
  assert.deepEqual(turnoutOf([{ id: "c", full_name: "Zoe" }, { id: "b", full_name: "Berta" }, { id: "a", full_name: "Ana" }, { id: "d", full_name: null }], votes), {
    total: 4, voters: 2, done: ["Ana"], partial: [{ name: "Berta", n: 2 }], none: ["Sin nombre", "Zoe"],
  });
});

test("ensayo de la gala: los siete premios, un empate, finalistas distintos y nada sin plantilla", () => {
  const roster = ["Ana", "Berta", "Carla", "Dora", "Eva"].map((n, i) => ({ player_id: n, number: i, position: "MC", player: { id: n, first_name: n, last_name: "", nickname: n, photo_url: null, user_id: n } })) as unknown as RosterEntry[];
  assert.equal(rehearsalShow(2026, roster.slice(0, 2), "Ana"), null);
  const g = rehearsalShow(2026, roster, "Ana")!;
  assert.deepEqual(g.awards.map((a) => a.key), AWARDS.map((a) => a.key));
  for (const a of g.awards) {
    assert.equal(new Set(a.nominees.map((n) => n.key)).size, 3);
    assert.equal(a.nominees.filter((n) => n.winner).length, a.key === "revelacion" ? 2 : 1);
    assert.ok(a.after);
  }
  assert.equal(g.numbers.length, 8);
  const won = new Set(g.awards.flatMap((a) => a.nominees.filter((n) => n.winner).map((n) => n.name)).concat(g.numbers.map((n) => n.names)));
  assert.deepEqual(new Set([...won, ...g.mentions.map((m) => m.name)]).size, roster.length, "alguien se va de vacío");
  assert.ok(g.mentions.every((m) => !won.has(m.name)));
});

test("5.7.2 · el recordatorio dice «mañana» o «hoy» según el día en que sale", () => {
  const closes = "2026-12-31T00:00:00+01:00";
  assert.equal(closesText(closes, new Date("2026-12-29T08:15:00Z")), "mañana a las 23:59");
  assert.equal(closesText(closes, new Date("2026-12-29T23:30:00Z")), "hoy a las 23:59"); // ya es día 30 en Madrid
  assert.equal(closesText(closes, new Date("2026-12-30T12:00:00Z")), "hoy a las 23:59");
  assert.equal(closesText(closes, new Date("2026-12-27T12:00:00Z")), "el 30 de diciembre a las 23:59");
});

test("5.46.3 · si la IA no contestó, el guion de reserva se vuelve a pedir hasta la gala, y no se graba antes de la mañana", () => {
  const at = (iso: string) => new Date(iso);
  const night = at("2026-12-30T23:01:00Z"), cron = at("2026-12-31T08:15:00Z"), started = at("2026-12-31T12:00:00Z");
  assert.ok(askAgain({ reserve: true, closing_url: null }, e, night));
  assert.ok(askAgain({ reserve: true, closing_url: null }, e, cron));
  assert.ok(!askAgain({ reserve: true, closing_url: "x" }, e, cron), "ya grabado, no se cambia el texto");
  assert.ok(!askAgain({ closing_url: null }, e, night), "un guion bueno no se vuelve a pedir");
  assert.ok(!askAgain({ reserve: true, closing_url: null }, e, started), "con la gala empezada no se cambia");
  assert.ok(!reserveGoes(e, night));
  assert.ok(reserveGoes(e, cron), "la tarea de las 09:15 graba lo que haya");
});
