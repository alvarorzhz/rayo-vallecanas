/**
 * 4.59.3 · Los partidos del cromo salen de las actas: lo que la web de la liga tenga de más
 * solo se suma si quedan partidos de liga sin acta en la app (y nunca más partidos que esos).
 */
import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import { admin, ok } from "./helpers.ts";

const SEASON = "2031/32";
let playerId: string, m1: string, m2: string;

const card = async () => ok(await admin.from("squad_members_full").select("apps, goals, yellows").eq("player_id", playerId).eq("season", SEASON).single()) as { apps: number; goals: number; yellows: number };

describe("estadísticas del cromo", () => {
  before(async () => {
    const rival = ok(await admin.from("rivals").select("id").limit(1).single()) as { id: string };
    playerId = (ok(await admin.from("players").insert({ first_name: "Prueba", last_name: "Cromo" }).select("id").single()) as { id: string }).id;
    // La liga dice 2 partidos, 3 goles y 1 amarilla
    ok(await admin.from("squad_members").insert({ player_id: playerId, season: SEASON, position: "MCD", status: "active", league_stats: { apps: 2, goals: 3, yellows: 1, reds: 0, conceded: 0 } }));
    const match = (date: string, ext: string) => ({ match_date: date, kickoff: "11:00", rival_id: rival.id, status: "played", goals_for: 1, goals_against: 0, ext_id: ext, report_saved_at: new Date().toISOString() });
    [m1, m2] = (ok(await admin.from("matches").insert([match("2031-10-05", "futormes:test-1"), match("2031-10-12", "futormes:test-2")]).select("id, match_date").order("match_date")) as { id: string }[]).map((m) => m.id);
    // En las actas de la app: jugó solo el primero y marcó 1
    ok(await admin.from("match_appearances").insert({ match_id: m1, player_id: playerId, started: true }));
    ok(await admin.from("match_goals").insert({ match_id: m1, scorer_id: playerId, sort: 0 }));
  });
  after(async () => {
    await admin.from("matches").delete().in("id", [m1, m2]);
    await admin.from("squad_members").delete().eq("player_id", playerId);
    await admin.from("players").delete().eq("id", playerId);
  });

  test("con todos los partidos de liga con acta, mandan las actas", async () => {
    assert.deepEqual(await card(), { apps: 1, goals: 1, yellows: 0 });
  });

  test("quitado de todas las actas, el cromo dice 0 aunque la liga diga otra cosa", async () => {
    ok(await admin.from("match_appearances").delete().eq("match_id", m1).eq("player_id", playerId));
    ok(await admin.from("match_goals").delete().eq("match_id", m1));
    assert.deepEqual(await card(), { apps: 0, goals: 0, yellows: 0 });
    ok(await admin.from("match_appearances").insert({ match_id: m1, player_id: playerId, started: true }));
    ok(await admin.from("match_goals").insert({ match_id: m1, scorer_id: playerId, sort: 0 }));
  });

  test("con un partido de liga sin acta, se suma lo de la liga, como mucho un partido", async () => {
    ok(await admin.from("matches").update({ report_saved_at: null }).eq("id", m2));
    assert.deepEqual(await card(), { apps: 2, goals: 3, yellows: 1 });
    // La liga no puede meter más partidos que los que faltan por acta
    ok(await admin.from("squad_members").update({ league_stats: { apps: 5, goals: 3, yellows: 1, reds: 0, conceded: 0 } }).eq("player_id", playerId).eq("season", SEASON));
    assert.equal((await card()).apps, 2);
  });
});
