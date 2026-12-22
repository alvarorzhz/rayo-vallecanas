import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { rayoNegro, type RayoNegroMatch } from "../plantilla/rayo-negro.ts";

const goal = (scorer_id: string | null, assist_id: string | null = null) => ({ scorer_id, assist_id });
/** Partido redondo de «a»: 4-1, tres goles, una asistencia y MVP. */
const perfect: RayoNegroMatch = {
  goals_for: 4, goals_against: 1, mvp_player_id: "a",
  goals: [goal("a"), goal("a", "b"), goal("a"), goal("b", "a")],
};
const has = (m: Partial<RayoNegroMatch>) => rayoNegro([{ ...perfect, ...m }]).has("a");

test("partido redondo: lo gana solo él", () => {
  assert.deepEqual([...rayoNegro([perfect])], ["a"]);
  assert.ok(has({ goals_for: 5, goals: [...perfect.goals, goal("a")] }), "con cuatro goles también");
});

test("si falta una sola cosa, no hay cromo", () => {
  assert.equal(has({ goals: [goal("a"), goal("a"), goal("b", "a"), goal("b")] }), false, "dos goles");
  assert.equal(has({ goals: [goal("a"), goal("a"), goal("a"), goal("b")] }), false, "sin asistencia");
  assert.equal(has({ mvp_player_id: "b" }), false, "el MVP es otro");
  assert.equal(has({ mvp_player_id: null }), false, "votación sin cerrar");
  assert.equal(has({ goals_against: 4 }), false, "empate");
  assert.equal(has({ goals_against: 6 }), false, "derrota");
  assert.equal(has({ goals_for: null, goals_against: null }), false, "sin marcador");
});

test("tiene que ser en el mismo partido, y una vez ganado no se pierde", () => {
  const onlyGoals = { ...perfect, goals: [goal("a"), goal("a"), goal("a")] };
  const onlyAssist = { ...perfect, goals: [goal("b", "a")] };
  assert.equal(rayoNegro([onlyGoals, onlyAssist]).size, 0);
  assert.ok(rayoNegro([perfect, { ...perfect, goals_for: 0, mvp_player_id: "b", goals: [] }]).has("a"));
});

test("el secreto no se cuenta en Novedades ni en el recuadro de la ficha", () => {
  const log = readFileSync(new URL("../sistema/changelog.ts", import.meta.url), "utf8");
  const entry = log.slice(log.indexOf('version: "5.14.0"')).split("\n  },")[0];
  const box = readFileSync(new URL("../../components/squad/secret-card.tsx", import.meta.url), "utf8");
  for (const [name, text] of [["Novedades", entry], ["recuadro", box]] as const) {
    assert.ok(text.length > 100, name);
    assert.doesNotMatch(text, /hat-?trick|tres goles|3 goles|asistencia|MVP|victoria/i, name);
  }
});
