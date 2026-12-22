/** 5.15.0 · Web pública del club: club_public() enseña el próximo partido y el resultado solo durante un día. */
import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import { createClient } from "@supabase/supabase-js";
import { admin, ok, URL_ } from "./helpers.ts";
import { madridNow } from "../../src/lib/comun/dates.ts";

type Card = Record<string, unknown> & { match_date: string; goals_for: number | null };
const anon = createClient(URL_, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, { auth: { persistSession: false } });
const web = async () => ok(await anon.rpc("club_public")) as { next: Card | null; last: Card | null };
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

  test("sin sesión no se pueden leer los partidos por otro lado", async () => {
    const { data } = await anon.from("matches").select("id").limit(1);
    assert.equal(data?.length ?? 0, 0);
  });
});
