/**
 * 5.48.0 · Eliminar un partido ya jugado (o con acta) se lleva la historia: solo un superadministrador.
 */
import { after, test } from "node:test";
import assert from "node:assert/strict";
import { admin, as, ok } from "./helpers.ts";

const made: string[] = [];
after(async () => { if (made.length) ok(await admin.from("matches").delete().in("id", made)); });

async function match(status: string) {
  const { id: rival_id } = ok(await admin.from("rivals").select("id").limit(1).single()) as { id: string };
  const goals = status === "played" ? { goals_for: 2, goals_against: 1 } : {};
  const m = ok(await admin.from("matches").insert({ rival_id, match_date: "2026-08-20", competition: "friendly", is_home: true, status, ...goals }).select("id").single()) as { id: string };
  made.push(m.id);
  return m.id;
}
const remove = async (who: "gestor" | "superadmin" | "dani", id: string) =>
  ((await (await as(who)).db.from("matches").delete().eq("id", id).select("id")).data ?? []).length;

test("un gestor elimina un partido sin jugar, pero no uno jugado", async () => {
  assert.equal(await remove("gestor", await match("scheduled")), 1);
  assert.equal(await remove("gestor", await match("played")), 0);
});

test("tampoco si lo pasa antes a pendiente: el acta sigue ahí", async () => {
  const id = await match("played");
  const { id: player_id } = ok(await admin.from("players").select("id").limit(1).single()) as { id: string };
  ok(await admin.from("match_appearances").insert({ match_id: id, player_id }));
  const { db } = await as("gestor");
  ok(await db.from("matches").update({ status: "scheduled", goals_for: null, goals_against: null }).eq("id", id));
  assert.equal(await remove("gestor", id), 0);
  assert.equal(await remove("superadmin", id), 1);
});

test("un superadministrador sí puede, y un jugador nunca", async () => {
  const id = await match("played");
  assert.equal(await remove("dani", id), 0);
  assert.equal(await remove("superadmin", id), 1);
});
