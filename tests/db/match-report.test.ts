/**
 * 4.32.5 · El acta se guarda de una sola vez: si algo falla a medias, la anterior se queda entera.
 */
import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import { admin, as, ok, rejects } from "./helpers.ts";

let matchId: string, A: string, B: string;

const counts = async () => ({
  apps: (ok(await admin.from("match_appearances").select("player_id").eq("match_id", matchId)) as unknown[]).length,
  goals: (ok(await admin.from("match_goals").select("id").eq("match_id", matchId)) as unknown[]).length,
});

describe("acta del partido de una vez", () => {
  before(async () => {
    const rival = ok(await admin.from("rivals").select("id").limit(1).single()) as { id: string };
    matchId = (ok(await admin.from("matches").insert({ match_date: "2031-04-06", kickoff: "11:00", rival_id: rival.id, competition: "friendly", status: "played", goals_for: 2, goals_against: 0 }).select("id").single()) as { id: string }).id;
    [A, B] = (ok(await admin.from("players").select("id").order("created_at").limit(2)) as { id: string }[]).map((p) => p.id);
  });
  after(async () => { await admin.from("matches").delete().eq("id", matchId); });

  test("un gestor guarda el acta y queda apuntado quién y cuándo", async () => {
    const g = await as("gestor");
    ok(await g.db.rpc("save_match_report", {
      p_match: matchId,
      p_apps: [{ player_id: A, started: true, goalkeeper: false, conceded: 0, yellows: 1, red: false }, { player_id: B, started: true, goalkeeper: true, conceded: 0, yellows: 0, red: false }],
      p_goals: [{ scorer_id: A, assist_id: B, own_goal: false, sort: 0 }, { scorer_id: null, assist_id: null, own_goal: true, sort: 1 }],
    }));
    assert.deepEqual(await counts(), { apps: 2, goals: 2 });
    const m = ok(await admin.from("matches").select("report_by, report_saved_at").eq("id", matchId).single()) as { report_by: string; report_saved_at: string | null };
    assert.equal(m.report_by, g.id);
    assert.ok(m.report_saved_at);
  });

  test("si una fila no vale, no se borra nada: el acta anterior sigue entera", async () => {
    const g = await as("gestor");
    // El mismo jugador como goleador y asistente lo prohíbe la tabla: falla a mitad de camino
    await rejects(g.db.rpc("save_match_report", {
      p_match: matchId,
      p_apps: [{ player_id: A, started: true }],
      p_goals: [{ scorer_id: A, assist_id: A, own_goal: false, sort: 0 }],
    }), /match_goals_check|check constraint/);
    assert.deepEqual(await counts(), { apps: 2, goals: 2 });
  });

  test("un jugador no puede guardar ni borrar el acta", async () => {
    const d = await as("dani");
    await rejects(d.db.rpc("save_match_report", { p_match: matchId, p_apps: [], p_goals: [] }), /permiso/);
    await rejects(d.db.rpc("delete_match_report", { p_match: matchId }), /permiso/);
    assert.deepEqual(await counts(), { apps: 2, goals: 2 });
  });

  test("borrar el acta lo quita todo de una vez", async () => {
    const g = await as("gestor");
    ok(await g.db.rpc("delete_match_report", { p_match: matchId }));
    assert.deepEqual(await counts(), { apps: 0, goals: 0 });
    const m = ok(await admin.from("matches").select("report_saved_at").eq("id", matchId).single()) as { report_saved_at: string | null };
    assert.equal(m.report_saved_at, null);
  });
});
