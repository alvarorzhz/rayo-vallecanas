import { test } from "node:test";
import assert from "node:assert/strict";
import { mentionsFor, type MentionMatch, type MentionPlayer } from "../temporada/gala-mentions.ts";

const p = (id: string, x: Partial<MentionPlayer> = {}): MentionPlayer => ({ id, position: "MCO", armband: null, apps: 0, goals: 0, assists: 0, mvps: 0, clean_sheets: 0, yellows: 0, reds: 0, ...x });
const m = (id: string, gf: number, ga: number, players: string[], x: Partial<MentionMatch> = {}): MentionMatch => ({ id, gf, ga, rival: "Alfaro", players, keepers: [], scorers: [], asked: [], replied: [], ...x });

test("menciones: solo quien no tiene premio, una cada uno y en el orden de la plantilla", () => {
  const out = mentionsFor([p("a"), p("b"), p("c", { apps: 2 })], ["b"], []);
  assert.deepEqual(out.map((x) => [x.player, x.label]), [["a", "De la casa"], ["c", "De los que hacen equipo"]]);
  assert.equal(out[1].fact, "2 partidos con la camiseta del Rayo");
  assert.deepEqual(mentionsFor([p("a")], ["a"], []), []);
});

test("menciones: el gol decisivo solo cuenta en victorias por uno", () => {
  const yes = mentionsFor([p("a", { apps: 1, goals: 1 })], [], [m("1", 3, 2, ["a"], { scorers: ["a"] })])[0];
  assert.equal(yes.fact, "Marcó en el 3-2 contra Alfaro");
  const no = mentionsFor([p("a", { apps: 1, goals: 1 })], [], [m("1", 4, 0, ["a"], { scorers: ["a"] })])[0];
  assert.equal(no.fact, "1 gol");
});

test("menciones: el cerrojo es para la defensa, y las tarjetas quitan el guante blanco", () => {
  const five = [1, 2, 3, 4, 5, 6, 7].map((i) => m(String(i), 0, i === 1 ? 0 : 1, i < 6 ? ["d", "x", "y"] : []));
  const by = new Map(mentionsFor([p("d", { apps: 5, position: "DFC" }), p("x", { apps: 5 }), p("y", { apps: 5, yellows: 1 })], [], five).map((x) => [x.player, x]));
  assert.equal(by.get("d")!.fact, "1 partido en el campo sin encajar");
  assert.equal(by.get("x")!.label, "Guante blanco");
  assert.equal(by.get("y")!.label, "El punto peleado");
});

test("menciones: con todos iguales, ningún mérito sale más de dos veces y no se repite la frase", () => {
  const ids = Array.from({ length: 12 }, (_, i) => `j${i}`);
  const ms = Array.from({ length: 6 }, (_, i) => m(String(i), 2, 1, ids, { asked: ids, replied: ids }));
  const out = mentionsFor(ids.map((id) => p(id, { apps: 6 })), [], ms);
  assert.equal(out.length, 12);
  const real = out.filter((x) => x.label !== "De los que hacen equipo");
  assert.equal(new Set(real.map((x) => x.line)).size, real.length);
  for (const l of new Set(real.map((x) => x.label))) assert.ok(real.filter((x) => x.label === l).length <= 2);
});
