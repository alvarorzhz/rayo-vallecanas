import { test } from "node:test";
import assert from "node:assert/strict";
import { ribbons, ribbonText, type RibbonApp } from "../plantilla/ribbons.ts";

/** `n` partidos para un jugador, uno por jornada desde `from` (jornada 1 = 2026-09-01). */
const games = (playerId: string, n: number, from = 1): RibbonApp[] =>
  Array.from({ length: n }, (_, i) => {
    const j = from + i;
    return { playerId, matchId: `m${String(j).padStart(3, "0")}`, at: `2026-${String(9 + Math.floor((j - 1) / 28)).padStart(2, "0")}-${String(((j - 1) % 28) + 1).padStart(2, "0")} 18:00` };
  });

test("sin 10 partidos no hay cinta", () => {
  assert.equal(ribbons(games("a", 9)).size, 0);
});

test("el primero en llegar a 10 la luce y le faltan 3 compañeros", () => {
  const r = ribbons(games("a", 10)).get("a");
  assert.deepEqual([r?.step, r?.rank, r?.left], [10, 1, 3]);
});

test("se quita cuando otros tres llegan después que él", () => {
  // a llega en la jornada 10, b en la 11, c en la 12, d en la 13
  const apps = [...games("a", 10), ...games("b", 10, 2), ...games("c", 10, 3), ...games("d", 10, 4)];
  const r = ribbons(apps);
  assert.equal(r.get("a"), undefined, "a ya tiene tres por detrás");
  assert.equal(r.get("b")?.left, 1, "por detrás de b llegaron c y d");
  assert.equal(r.get("c")?.left, 2);
  assert.deepEqual([r.get("d")?.rank, r.get("d")?.left], [4, 3]);
});

test("los que llegan en el mismo partido no se la quitan entre sí y comparten puesto", () => {
  const apps = [...games("a", 10), ...games("b", 10), ...games("c", 10), ...games("d", 10)];
  const r = ribbons(apps);
  assert.equal(r.size, 4);
  for (const k of ["a", "b", "c", "d"]) assert.deepEqual([r.get(k)?.rank, r.get(k)?.left], [1, 3]);
});

test("se ve la cifra más alta que siga puesta; si la de 50 se quita, no vuelve la de 10", () => {
  const r1 = ribbons(games("a", 50));
  assert.equal(r1.get("a")?.step, 50);
  const apps = [...games("a", 52), ...games("b", 50, 2), ...games("c", 50, 3), ...games("d", 50, 4)];
  const r2 = ribbons(apps);
  assert.equal(r2.get("a"), undefined);
  assert.equal(r2.get("d")?.step, 50);
});

test("un partido repetido en el acta cuenta una vez", () => {
  const apps = [...games("a", 9), games("a", 1, 9)[0]];
  assert.equal(ribbons(apps).size, 0);
});

test("textos de la ficha", () => {
  assert.deepEqual(ribbonText({ step: 10, rank: 1, left: 3, matchId: "m", at: "" }), {
    title: "Club de los 10",
    detail: "El primero del Rayo en llegar a 10 partidos. La luce hasta que lleguen 3 compañeros más.",
  });
  assert.match(ribbonText({ step: 100, rank: 4, left: 1, matchId: "m", at: "" }).detail, /^4º del Rayo .* hasta que llegue 1 compañero más\.$/);
});

test("los partidos del cromo que no están en las actas cuentan como de antes", () => {
  // a: 4 de antes de la app + 6 actas (llega en la jornada 6); b: 10 actas (llega en la 10)
  const apps = [...games("a", 6), ...games("b", 10)];
  const r = ribbons(apps, new Map([["a", 10], ["b", 10]]));
  assert.deepEqual([r.get("a")?.rank, r.get("a")?.left], [1, 2]);
  assert.equal(r.get("b")?.rank, 2);
  // Viejas glorias: 60 partidos de temporadas antiguas, sin ninguna acta
  assert.equal(ribbons([], new Map([["c", 60]])).get("c")?.step, 50);
  // Si las actas tienen más que el cromo, mandan las actas
  assert.equal(ribbons(games("d", 10), new Map([["d", 3]])).get("d")?.step, 10);
});
