/** 5.15.0 · Web pública del club: club_public() enseña el próximo partido y el resultado solo durante un día. */
import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import { createClient } from "@supabase/supabase-js";
import { admin, ok, URL_ } from "./helpers.ts";
import { madridNow } from "../../src/lib/comun/dates.ts";

type Card = Record<string, unknown> & { match_date: string; goals_for: number | null };
const anon = createClient(URL_, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, { auth: { persistSession: false } });
const web = async () => ok(await anon.rpc("club_public")) as { next: Card | null; last: Card | null; recent: Card[]; scorers: Record<string, unknown>[] };
/** Día y hora de Madrid de hace (o dentro de) N horas. */
const at = (hours: number) => {
  const [match_date, kickoff] = madridNow(new Date(Date.now() + hours * 3600_000)).split(" ");
  return { match_date, kickoff };
};
let id: string;

describe("web pública del club", () => {
  before(async () => {
    const rival = ok(await admin.from("rivals").select("id").limit(1).single()) as { id: string };
    id = (ok(await admin.from("matches").insert({
      ...at(-25.5), rival_id: rival.id, status: "played", goals_for: 9, goals_against: 8,
      notes: "secreto", meet_place: "secreto", locker_room: "secreto",
    }).select("id").single()) as { id: string }).id;
  });
  after(async () => { ok(await admin.from("matches").delete().eq("id", id)); });

  test("el resultado sale hasta 24 horas después de acabar y luego desaparece", async () => {
    assert.equal((await web()).last?.goals_for, 9);
    ok(await admin.from("matches").update(at(-26.5)).eq("id", id));
    assert.notEqual((await web()).last?.goals_for, 9);
  });

  test("el próximo partido es el primero pendiente; los aplazados no salen", async () => {
    ok(await admin.from("matches").update({ ...at(0.05), status: "scheduled", goals_for: null, goals_against: null }).eq("id", id));
    assert.equal((await web()).next?.match_date, at(0.05).match_date);
    ok(await admin.from("matches").update({ status: "postponed" }).eq("id", id));
    assert.notEqual((await web()).next?.status, "postponed");
  });

  test("solo salen los datos del partido, nada de dentro", async () => {
    ok(await admin.from("matches").update({ ...at(-3), status: "played", goals_for: 9, goals_against: 8 }).eq("id", id));
    const w = await web();
    assert.deepEqual(Object.keys(w.last!).sort(), ["competition", "goals_against", "goals_for", "is_home", "kickoff", "maps_url", "match_date", "rival", "round", "status", "venue"]);
    assert.deepEqual(Object.keys(w.last!.rival as object).sort(), ["color", "crest_url", "name", "short_name"]);
    assert.ok(!JSON.stringify(w).includes("secreto"));
  });

  test("5.40.0 · los cinco últimos resultados, del más antiguo al más reciente, y nada de dentro", async () => {
    ok(await admin.from("matches").update({ ...at(-3), status: "played", goals_for: 9, goals_against: 8 }).eq("id", id));
    const w = await web();
    assert.deepEqual(Object.keys(w).sort(), ["last", "next", "recent", "scorers"]);
    assert.ok(w.recent.length > 1 && w.recent.length <= 5);
    assert.equal(w.recent.at(-1)!.goals_for, 9);
    assert.deepEqual(w.recent.map((m) => m.match_date), w.recent.map((m) => m.match_date).sort());
    assert.deepEqual(Object.keys(w.recent[0]).sort(), Object.keys(w.last!).sort());
  });

  test("5.40.0 · el goleador sale con su mote, dorsal y goles; sin mote no sale nadie", async () => {
    const [top] = (await web()).scorers;
    assert.deepEqual(Object.keys(top).sort(), ["goals", "nickname", "number"]);
    const who = ok(await admin.from("players").select("id, nickname").eq("nickname", top.nickname as string).single()) as { id: string; nickname: string };
    try {
      ok(await admin.from("players").update({ nickname: null }).eq("id", who.id));
      assert.deepEqual((await web()).scorers, []);
    } finally { ok(await admin.from("players").update({ nickname: who.nickname }).eq("id", who.id)); }
  });

  test("la temporada: están los jugados y los aplazados, no los cancelados, y nada de dentro", async () => {
    const season = async () => ok(await anon.rpc("club_season_public")) as { season: string; matches: Card[]; rivals: Card[] };
    // Un marcador que no tiene ningún otro partido, para reconocerlo
    ok(await admin.from("matches").update({ ...at(-300), status: "played", goals_for: 77, goals_against: 8 }).eq("id", id));
    const s = await season();
    const mine = s.matches.find((m) => m.goals_for === 77)!;
    assert.deepEqual(Object.keys(s).sort(), ["league", "matches", "rivals", "season"]);
    assert.deepEqual(Object.keys(mine).sort(), ["competition", "goals_against", "goals_for", "is_home", "kickoff", "maps_url", "match_date", "rival", "round", "status", "venue"]);
    assert.deepEqual(Object.keys(mine.rival as object).sort(), ["color", "crest_url", "name", "short_name"]);
    assert.ok(!JSON.stringify(s).includes("secreto"));
    const { match_date, kickoff } = at(-300);
    const same = (m: Card) => m.match_date === match_date && String(m.kickoff).startsWith(kickoff);
    ok(await admin.from("matches").update({ status: "postponed", goals_for: null, goals_against: null }).eq("id", id));
    assert.equal((await season()).matches.find(same)?.status, "postponed");
    ok(await admin.from("matches").update({ status: "cancelled" }).eq("id", id));
    assert.equal((await season()).matches.some(same), false);
  });

  test("sin sesión no se pueden leer los partidos por otro lado", async () => {
    const { data } = await anon.from("matches").select("id").limit(1);
    assert.equal(data?.length ?? 0, 0);
  });
});
