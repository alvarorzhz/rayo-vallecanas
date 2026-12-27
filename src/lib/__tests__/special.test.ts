import { test } from "node:test";
import assert from "node:assert/strict";
import { decreeOf, mvpsOf, nextTitle, pickPhotos, pickQuotes, pointsText, scorersOf, specialDeck, specialTitle, specialsOf, stepsOf } from "../noticias/special.ts";
import { balanceStage } from "../temporada/balance.ts";

const game = (date: string, gf: number | null, ga: number | null, competition = "1", status = gf == null ? "scheduled" : "played") => ({ competition, season: "2026/27", date, status, gf, ga });
const apertura = [game("2026-11-01", 1, 3), game("2026-11-08", 0, 2), game("2026-11-15", 3, 1), game("2026-11-22", 2, 2), game("2026-12-22", 2, 1)];

test("5.46.0 · el especial sale solo dos días después del último partido y abre la portada tres semanas", () => {
  const before = [...apertura, game("2027-01-10", null, null)];
  assert.deepEqual(specialsOf(before, "2027-01-05").map((x) => [x.out, x.preview, x.left]), [[false, true, 1]]);
  const all = [...apertura, game("2027-01-10", 2, 0), game("2027-01-03", null, null, "1", "cancelled")];
  const at = (today: string) => { const x = specialsOf(all, today)[0]; return [x.out, x.front]; };
  assert.deepEqual(at("2027-01-11"), [false, false]);
  assert.deepEqual(at("2027-01-12"), [true, true]);
  assert.deepEqual(at("2027-01-31"), [true, true]);
  assert.deepEqual(at("2027-02-01"), [true, false]);
  // Con un aplazado por jugar no ha acabado
  assert.equal(specialsOf([...all, game("2027-01-03", null, null, "1", "postponed")], "2027-01-20")[0].out, false);
  assert.deepEqual(specialsOf(apertura.slice(1), "2027-01-20"), []);
  // La misma clave que el balance, para encontrar lo que dijo Don Rayo
  assert.equal(specialsOf(all, "2027-01-12")[0].key, balanceStage(all, "2027-01-12")!.key);
  // Con el Clausura en marcha, el Apertura sigue estando
  assert.deepEqual(specialsOf([...all, ...["2027-02-01", "2027-02-08", "2027-02-15", "2027-02-22", "2027-03-01"].map((d) => game(d, 1, 0, "2")), game("2027-03-08", null, null, "2")], "2027-03-02").map((x) => [x.competition, x.out]), [["2", false], ["1", true]]);
});

test("5.46.0 · los titulares y los números", () => {
  assert.equal(specialTitle("Apertura"), "Así fue el Apertura");
  assert.equal(specialTitle("Liga"), "Así fue la liga");
  assert.equal(nextTitle("Apertura"), "Y ahora, el Clausura");
  assert.equal(nextTitle("Clausura"), "Y ahora, a por la siguiente");
  assert.equal(specialDeck({ played: 8, W: 4, D: 1, L: 3, gf: 15, ga: 11 }), "Ocho partidos, cuatro victorias y 15 goles.");
  assert.equal(specialDeck({ played: 14, W: 1, D: 1, L: 12, gf: 1, ga: 11 }), "14 partidos, una victoria y 1 gol.");
  assert.equal(pointsText(13, { pos: 5, zone: { label: "Ascenso" } }), "puntos. Quintos, en puesto de ascenso");
  assert.equal(pointsText(13, { pos: 7, zone: { label: "Descenso" } }), "puntos. Séptimos");
  assert.equal(pointsText(1, null), "punto en la liga");
  assert.equal(decreeOf("Notable"), "Notable por decreto");
  assert.equal(decreeOf("Aprobado por decreto"), "Aprobado por decreto");
});

const m = (id: string, gf: number, ga: number, mvp: string | null = null, round: string | null = null) => ({ id, match_date: "2026-11-08", status: "played", goals_for: gf, goals_against: ga, mvp_player_id: mvp, rival: "Alfaro", is_home: false, round });
test("5.46.0 · partido a partido, goleadores y MVP sin partir empates", () => {
  assert.deepEqual(stepsOf([m("a", 1, 3, null, "Jornada 1"), m("b", 2, 2)]).map((x) => [x.label, x.score, x.outcome]), [["J1", "1-3", "L"], ["8/11", "2-2", "D"]]);
  const goal = (id: string | null) => ({ match_id: "a", scorer_id: id, assist_id: null });
  const s = scorersOf([..."aaabbcdefgh"].map((x) => goal(x)).concat(goal(null)), (x) => x.toUpperCase());
  assert.deepEqual(s.top, [{ name: "A", n: 3 }, { name: "B", n: 2 }]);
  assert.equal(s.rest.map((x) => x.name).join(""), "CDEFGH");
  const v = mvpsOf(["a", "a", "b", "c", "d"].map((x, i) => m(String(i), 1, 0, x)), (x) => x);
  assert.deepEqual([v.top.map((x) => x.name), v.rest.map((x) => x.name)], [["a"], ["b", "c", "d"]]);
  assert.deepEqual(mvpsOf(["a", "b", "c", "d"].map((x, i) => m(String(i), 1, 0, x)), (x) => x).top, []);
});

test("5.46.0 · una frase por jugador y dos fotos distintas", () => {
  const q = (name: string, text: string, date: string, zone = false) => ({ name, text, date, zone, number: null, photo: null, round: null, href: "" });
  const got = pickQuotes([q("Dani", "Una frase bastante larga de Dani", "2026-12-22"), q("dani", "La vi dentro", "2026-12-01"), q("Javi", "Yo ya corría más que nadie", "2026-12-22", true), q("Javi", "Yo ya corría", "2026-12-22"), q("Iván", "Sí", "2026-12-22")]);
  assert.deepEqual(got.map((x) => x.text), ["Yo ya corría más que nadie", "La vi dentro"]);
  const a = (id: string, cover: boolean, gf: number, ga: number) => ({ id, cover_url: cover ? "x" : null, published_at: id, match: { goals_for: gf, goals_against: ga } });
  const items = [a("1", true, 4, 0), a("2", true, 2, 1), a("3", false, 9, 0)];
  const pick = (r: [string, number][], xs = items) => { const p = pickPhotos(xs, new Map(r)); return [p.hero?.id, p.loved?.id]; };
  assert.deepEqual(pick([["2", 5], ["1", 3], ["3", 9]]), ["1", "2"]);
  assert.deepEqual(pick([]), ["1", undefined]);
  assert.deepEqual(pick([["1", 2]], items.slice(0, 1)), ["1", undefined]);
  assert.deepEqual(pick([], []), [undefined, undefined]);
});
