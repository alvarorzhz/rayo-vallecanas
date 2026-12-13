/**
 * 4.65.0 · Recordatorio del MVP la noche antes del cierre, contra la base de datos de verdad:
 * solo a quien no ha votado, solo a las 23:xx de Madrid, y una sola vez por votación.
 */
import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import { admin, ok, PEOPLE } from "./helpers.ts";
import { remindMvpVoters } from "@/lib/mvp/mvp-remind";
import { mvpRemindTag } from "@/lib/mvp/mvp";

const people: Record<string, string> = {};
let matchId = "";
// Domingo 2 de marzo de 2031 (invierno, UTC+1): acta a las 19:00 de Madrid, cierra el lunes a las 23:59
const OPENED = "2031-03-02T18:00:00Z";
const CLOSES = "2031-03-03T22:59:59Z";
const at = (iso: string) => new Date(iso);

async function pushed() {
  return ok(await admin.from("push_log").select("title, body, people, url").eq("tag", mvpRemindTag(matchId, CLOSES))) as { title: string; body: string; people: number; url: string }[];
}

describe("recordatorio del MVP", () => {
  before(async () => {
    for (const [k, email] of Object.entries(PEOPLE)) people[k] = (ok(await admin.from("profiles").select("id").eq("email", email).single()) as { id: string }).id;
    const ps = ok(await admin.from("players").select("id").order("created_at").limit(2)) as { id: string }[];
    const rival = ok(await admin.from("rivals").select("id").limit(1).single()) as { id: string };
    matchId = (ok(await admin.from("matches").insert({
      match_date: "2031-03-02", kickoff: "11:00", rival_id: rival.id, competition: "friendly", status: "played", goals_for: 2, goals_against: 1,
    }).select("id").single()) as { id: string }).id;
    ok(await admin.from("mvp_polls").insert({ match_id: matchId, candidates: ps.map((p) => p.id), closes_at: CLOSES, created_at: OPENED }));
    // Dos personas ya han votado
    ok(await admin.from("mvp_votes").insert([
      { match_id: matchId, voter_id: people.superadmin, candidate_id: ps[0].id },
      { match_id: matchId, voter_id: people.gestor, candidate_id: ps[1].id },
    ]));
  });
  after(async () => {
    await admin.from("push_log").delete().eq("tag", mvpRemindTag(matchId, CLOSES));
    await admin.from("matches").delete().eq("id", matchId);
  });

  test("a las 22:xx de Madrid (la tarea de las 21:00 UTC en invierno) no avisa", async () => {
    const r = await remindMvpVoters(at("2031-03-02T21:20:00Z"));
    assert.equal(r.madrid_hour, 22);
    assert.equal((await pushed()).length, 0);
  });

  test("a las 23:xx de Madrid avisa solo a los que faltan por votar", async () => {
    const { count: active } = await admin.from("profiles").select("id", { count: "exact", head: true }).eq("active", true);
    const r = await remindMvpVoters(at("2031-03-02T22:40:00Z"));
    assert.equal(r.madrid_hour, 23);
    assert.ok(r.reminded >= 1);
    const log = await pushed();
    assert.equal(log.length, 1);
    assert.equal(log[0].people, (active ?? 0) - 2);
    assert.equal(log[0].title, "⭐ Aún no has votado al MVP");
    assert.match(log[0].body, /cierra mañana a las 23:59/);
    assert.equal(log[0].url, `/partidos/${matchId}#mvp`);
  });

  test("si la tarea vuelve a correr esa noche, no lo repite", async () => {
    await remindMvpVoters(at("2031-03-02T22:55:00Z"));
    assert.equal((await pushed()).length, 1);
  });

  test("la noche del cierre ya no avisa (cierra hoy, no mañana)", async () => {
    await remindMvpVoters(at("2031-03-03T22:30:00Z"));
    assert.equal((await pushed()).length, 1);
  });

  test("si ya ha votado todo el mundo, no sale ningún aviso", async () => {
    await admin.from("push_log").delete().eq("tag", mvpRemindTag(matchId, CLOSES));
    const ps = ok(await admin.from("mvp_polls").select("candidates").eq("match_id", matchId).single()) as { candidates: string[] };
    const all = ok(await admin.from("profiles").select("id").eq("active", true)) as { id: string }[];
    const rows = all.filter((p) => p.id !== people.superadmin && p.id !== people.gestor).map((p) => ({ match_id: matchId, voter_id: p.id, candidate_id: ps.candidates[0] }));
    if (rows.length) ok(await admin.from("mvp_votes").insert(rows));
    await remindMvpVoters(at("2031-03-02T22:40:00Z"));
    assert.equal((await pushed()).length, 0);
  });
});
