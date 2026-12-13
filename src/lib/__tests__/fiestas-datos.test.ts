import { test } from "node:test";
import assert from "node:assert/strict";
import { cartaReyes, golesFantasma, gordo, parejaDelAno, parteMeteo, tablaInocente, type GoalRow, type PlayedRow } from "../fiestas/fiestas-datos.ts";
import type { StandingRow } from "../liga/league-parse.ts";

const names = new Map([["pitu", "Pitu"], ["dani", "Dani"], ["leo", "Leo"]]);
const g = (scorer: string | null, assist: string | null = null, own = false): GoalRow => ({ match_id: "m", scorer_id: scorer, assist_id: assist, own_goal: own });
const p = (gf: number, ga: number, rival = "Helmántica"): PlayedRow => ({ id: `${gf}-${ga}-${rival}`, date: "2026-10-10", gf, ga, rival });

test("carta de Reyes: regalos sacados de los datos y carbón solo para el palo", () => {
  const t = cartaReyes({
    goals: [g("pitu", "dani"), g("pitu", "leo"), g("dani", "leo"), g("leo")],
    voy: ["leo", "leo", "dani"], mvps: ["dani"], names,
    me: { id: "dani", name: "Dani", goals: 1, played: 4 },
  });
  const all = t.lines!.join("\n");
  assert.match(all, /Pitu, el pichichi \(2 goles\)/);
  assert.match(all, /Para Leo \(2 asistencias\)/);
  assert.match(all, /Leo, que es quien más «Voy» ha contestado \(2\)/);
  assert.match(all, /Dani \(1 vez MVP\)/);
  assert.match(all, /carbón para el palo y el larguero/);
  assert.match(all, /Y para ti, Dani: un balón con tu nombre por ese gol/);
  // Sin datos: solo el carbón y tu regalo
  assert.equal(cartaReyes({ goals: [], voy: [], mvps: [], names, me: { id: null, name: null, goals: 0, played: 0 } }).lines!.length, 2);
});

test("parte meteorológico de la estación que acaba", () => {
  const t = parteMeteo("invierno", [p(3, 1), p(4, 2), p(0, 0), p(1, 2)], 5);
  assert.equal(t.title, "Parte meteorológico del Rayo · Invierno");
  assert.match(t.lines![0], /^☀️ Otoño: 2 victorias, 1 empate y 1 derrota\.$/);
  assert.match(t.lines![1], /8 goles a favor y 5 en contra\. Probabilidad de goles: 75 % \(marcamos en 3 de 4\)/);
  assert.match(t.lines!.at(-1)!, /Para el invierno hay 5 partidos/);
  assert.match(parteMeteo("primavera", [], 2).lines![0], /Invierno: sin partidos/);
  assert.match(parteMeteo("primavera", [], 2).lines![1], /Para la primavera/);
  assert.match(parteMeteo("verano", [p(1, 0)], 0).lines!.at(-1)!, /chanclas/);
});

test("la pareja del año: quien pone y quien clava", () => {
  const t = parejaDelAno([g("pitu", "dani"), g("pitu", "dani"), g("dani", "pitu"), g("leo", "dani")], names);
  assert.equal(t.title, "La pareja del año");
  assert.match(t.text, /^Dani y Pitu: 3 goles juntos/);
  assert.ok(t.lines!.includes("Dani la pone"));
  assert.ok(t.lines!.includes("y Pitu la clava."));
  // Con menos de dos goles juntos no hay pareja
  assert.match(parejaDelAno([g("pitu", "dani")], names).text, /no ha salido/);
});

test("goles fantasma: sin goleador, en propia y el partido más terrorífico", () => {
  const t = golesFantasma([g(null), g(null), g(null, null, true), g("pitu")], [p(2, 1), p(1, 6, "Pizarrales"), p(0, 3)]);
  assert.match(t.lines![0], /2 goles fantasma/);
  assert.match(t.lines![1], /1 gol que nos regalaron/);
  assert.match(t.lines![2], /1-6 contra Pizarrales/);
  assert.match(golesFantasma([g("pitu")], [p(1, 0)]).lines![0], /todos los goles tienen dueño/);
});

test("el Gordo nunca dice que no ha tocado; si consta premio, lo celebra", () => {
  const t = gordo({ number: "05721", sold: 12, prizeCents: null, shares: 400 });
  assert.equal(t.number, "05721");
  assert.match(t.lines![0], /Nuestro número: 05721, repartido en 400 participaciones/);
  assert.match(t.lines![1], /has vendido 12 participaciones/);
  assert.ok(!t.lines!.join(" ").match(/no ha tocado|no nos ha tocado/));
  assert.match(gordo({ number: "05721", sold: 0, prizeCents: 2000, shares: 400 }).lines![0], /NOS HA TOCADO! Cada participación lleva 20,00/);
  assert.equal(gordo({ number: null, sold: null, prizeCents: null, shares: null }).lines!.length, 1);
});

test("clasificación de Inocentes: el Rayo primero, invicto y destacado", () => {
  const row = (pos: number, teamId: string, points: number): StandingRow => ({ pos, teamId, name: teamId, played: 5, won: 1, drawn: 1, lost: 3, gf: 4, ga: 9, gd: -5, penalty: 0, points, move: 0, zone: null, form: ["L", "W", "D", "L", "L"] });
  const out = tablaInocente([row(1, "a", 13), row(2, "b", 10), row(3, "rayo", 4)], "rayo");
  assert.deepEqual(out.map((r) => [r.pos, r.teamId]), [[1, "rayo"], [2, "a"], [3, "b"]]);
  assert.equal(out[0].points, 20);
  assert.equal(out[0].lost, 0);
  assert.deepEqual(out[0].form, ["W", "W", "W", "W", "W"]);
  assert.equal(out[0].move, 2);
});
