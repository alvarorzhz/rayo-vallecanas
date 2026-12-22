import { test } from "node:test";
import assert from "node:assert/strict";
import { bootText, goldenBoot, type BootCard, type BootGoal } from "../plantilla/golden-boot.ts";

/** `n` goles de un jugador en la jornada `j`. */
const g = (playerId: string, j: number, n = 1): BootGoal[] =>
  Array.from({ length: n }, () => ({ playerId, matchId: `m${j}`, at: `2026-10-${String(j).padStart(2, "0")} 18:00` }));
/** Cromos con los goles que salen de las actas. */
const cards = (goals: BootGoal[], ids = ["a", "b", "c"]): BootCard[] =>
  ids.map((id) => ({ playerId: id, goals: goals.filter((x) => x.playerId === id).length, before: 0 }));
const boot = (goals: BootGoal[]) => goldenBoot(goals, cards(goals));

test("la luce el máximo goleador", () => {
  assert.deepEqual(boot([...g("a", 1, 3), ...g("b", 1, 2)]), { holders: ["a"], goals: 3 });
});

test("sin goles, o con un solo gol, no hay Bota de oro", () => {
  assert.equal(boot([]), null);
  assert.equal(boot([...g("a", 1), ...g("b", 1)]), null);
});

test("si otro le iguala, no se la quita", () => {
  assert.deepEqual(boot([...g("b", 1, 3), ...g("a", 2, 3)]), { holders: ["b"], goals: 3 });
});

test("si otro le supera, cambia de manos y no vuelve con un empate", () => {
  const goals = [...g("a", 1, 3), ...g("b", 2, 4)];
  assert.deepEqual(boot(goals)?.holders, ["b"]);
  assert.deepEqual(boot([...goals, ...g("a", 3)]), { holders: ["b"], goals: 4 });
});

test("dentro de un mismo partido solo cuenta cómo acaba", () => {
  assert.deepEqual(boot([...g("a", 1, 2), ...g("b", 2, 3), ...g("a", 2, 1)])?.holders, ["a"]);
});

test("si llegan a la vez, la comparten hasta que uno se adelanta", () => {
  const goals = [...g("a", 1, 2), ...g("b", 1, 2)];
  assert.deepEqual(boot(goals)?.holders, ["a", "b"]);
  assert.deepEqual(boot([...goals, ...g("b", 2)])?.holders, ["b"]);
});

test("el orden en que llegan los datos no importa", () => {
  assert.deepEqual(boot([...g("a", 9, 3), ...g("b", 1, 3)])?.holders, ["b"]);
});

test("quien ya no está en la plantilla no cuenta", () => {
  const goals = [...g("x", 1, 9), ...g("a", 2, 2)];
  assert.deepEqual(boot(goals), { holders: ["a"], goals: 2 });
});

test("manda la cifra del cromo: lo de antes de la app va primero y lo que aún no tiene acta, al final", () => {
  const goals = [...g("a", 1, 3)];
  // b traía 3 goles puestos a mano de antes: los tenía primero
  assert.deepEqual(goldenBoot(goals, [{ playerId: "a", goals: 3, before: 0 }, { playerId: "b", goals: 3, before: 3 }])?.holders, ["b"]);
  // b suma 3 en la web de la liga en un partido sin acta: llega después y solo iguala
  assert.deepEqual(goldenBoot(goals, [{ playerId: "a", goals: 3, before: 0 }, { playerId: "b", goals: 3, before: 0 }])?.holders, ["a"]);
  assert.deepEqual(goldenBoot(goals, [{ playerId: "a", goals: 3, before: 0 }, { playerId: "b", goals: 4, before: 0 }]), { holders: ["b"], goals: 4 });
});

test("textos de la ficha", () => {
  assert.equal(bootText({ holders: ["a"], goals: 7 }), "Máximo goleador de la temporada, con 7 goles. La pierde si un compañero le supera.");
  assert.equal(bootText({ holders: ["a", "b"], goals: 2 }), "Máximo goleador de la temporada, con 2 goles, igualado con otro compañero. Se la queda el primero que se adelante.");
  assert.match(bootText({ holders: ["a", "b", "c"], goals: 2 }), /igualado con otros 2 compañeros/);
});
