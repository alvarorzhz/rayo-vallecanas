/**
 * 4.59.4 · Los amistosos no cuentan en las cifras de la temporada: ni en el cromo
 * (squad_members_full) ni en la nota media (rating_season). Copa y torneo sí cuentan.
 */
import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import { admin, as, ok, PEOPLE } from "./helpers.ts";

const SEASON = "2033/34";
let playerId: string, gk: string, friendlyId: string, voters: string[];
const ids: string[] = [];

type Card = { apps: number; starts: number; goals: number; assists: number; yellows: number; reds: number; mvps: number; conceded: number; clean_sheets: number };
const card = async (id: string) =>
  ok(await admin.from("squad_members_full").select("apps, starts, goals, assists, yellows, reds, mvps, conceded, clean_sheets").eq("player_id", id).eq("season", SEASON).single()) as Card;

describe("amistosos fuera de la temporada", () => {
  before(async () => {
    const rival = ok(await admin.from("rivals").select("id").limit(1).single()) as { id: string };
    [playerId, gk] = (ok(await admin.from("players").insert([
      { first_name: "Prueba", last_name: "Amistoso" },
      { first_name: "Portero", last_name: "Amistoso" },
    ]).select("id, first_name")) as { id: string; first_name: string }[])
      .sort((a, b) => (a.first_name === "Prueba" ? -1 : 1) - (b.first_name === "Prueba" ? -1 : 1)).map((p) => p.id);
    ok(await admin.from("squad_members").insert([
      { player_id: playerId, season: SEASON, position: "DC", status: "active" },
      { player_id: gk, season: SEASON, position: "POR", status: "active" },
    ]));
    const match = (date: string, competition: string, gf: number, ga: number) => ({
      match_date: date, kickoff: "11:00", rival_id: rival.id, status: "played", competition, goals_for: gf, goals_against: ga,
      report_saved_at: new Date().toISOString(), mvp_player_id: playerId,
    });
    // Un partido de liga, uno de copa y un amistoso: en los tres juega, marca y es MVP
    const rows = ok(await admin.from("matches").insert([
      match("2033-10-05", "league", 1, 0),
      match("2033-10-12", "cup", 2, 1),
      match("2033-10-19", "friendly", 5, 0),
    ]).select("id, competition")) as { id: string; competition: string }[];
    const by = (c: string) => rows.find((r) => r.competition === c)!.id;
    ids.push(...rows.map((r) => r.id));
    const [league, cup, friendly] = [by("league"), by("cup"), by("friendly")];
    friendlyId = friendly;
    // Todas las filas con las mismas columnas (si no, PostgREST rellena con null)
    const app = (match_id: string, player_id: string, o: { yellows?: number; red?: boolean; goalkeeper?: boolean; conceded?: number } = {}) =>
      ({ match_id, player_id, started: true, yellows: 0, red: false, goalkeeper: false, conceded: 0, ...o });
    ok(await admin.from("match_appearances").insert([
      app(league, playerId),
      app(cup, playerId, { yellows: 1 }),
      // En el amistoso: amarilla y roja
      app(friendly, playerId, { yellows: 1, red: true }),
      app(league, gk, { goalkeeper: true, conceded: 0 }),
      app(cup, gk, { goalkeeper: true, conceded: 1 }),
      app(friendly, gk, { goalkeeper: true, conceded: 0 }),
    ]));
    ok(await admin.from("match_goals").insert([
      { match_id: league, scorer_id: playerId, assist_id: null, sort: 0 },
      { match_id: cup, scorer_id: playerId, assist_id: null, sort: 0 },
      // Tres goles y una asistencia en el amistoso
      { match_id: friendly, scorer_id: playerId, assist_id: null, sort: 0 },
      { match_id: friendly, scorer_id: playerId, assist_id: null, sort: 1 },
      { match_id: friendly, scorer_id: playerId, assist_id: null, sort: 2 },
      { match_id: friendly, scorer_id: gk, assist_id: playerId, sort: 3 },
    ]));

    // Notas: un 6 en liga y un 10 en el amistoso, de dos personas en cada partido (votación cerrada)
    const people = ok(await admin.from("profiles").select("id, email").in("email", [PEOPLE.superadmin, PEOPLE.gestor])) as { id: string }[];
    voters = people.map((p) => p.id);
    const closed = new Date(Date.now() - 3600_000).toISOString();
    ok(await admin.from("mvp_polls").insert([league, friendly].map((match_id) => ({ match_id, candidates: [playerId, gk], closes_at: closed, closed_at: closed }))));
    ok(await admin.from("player_ratings").insert([
      ...voters.map((voter_id) => ({ match_id: league, voter_id, player_id: playerId, score: 6 })),
      ...voters.map((voter_id) => ({ match_id: friendly, voter_id, player_id: playerId, score: 10 })),
    ]));
  });
  after(async () => {
    await admin.from("matches").delete().in("id", ids);
    await admin.from("squad_members").delete().in("player_id", [playerId, gk]);
    await admin.from("players").delete().in("id", [playerId, gk]);
  });

  test("el cromo cuenta liga y copa, pero no el amistoso", async () => {
    assert.deepEqual(await card(playerId), { apps: 2, starts: 2, goals: 2, assists: 0, yellows: 1, reds: 0, mvps: 2, conceded: 0, clean_sheets: 0 });
  });

  test("el portero: ni encajados ni porterías a cero del amistoso", async () => {
    const c = await card(gk);
    assert.equal(c.apps, 2);
    assert.equal(c.goals, 0);
    assert.equal(c.conceded, 1);
    assert.equal(c.clean_sheets, 1);
  });

  test("la nota media de la temporada no lleva la del amistoso", async () => {
    const { db } = await as("superadmin");
    const rows = ok(await db.rpc("rating_season", { p_season: SEASON })) as { player_id: string; avg_score: number; matches: number }[];
    const mine = rows.find((r) => r.player_id === playerId);
    assert.ok(mine);
    assert.equal(Number(mine.avg_score), 6);
    assert.equal(mine.matches, 1);
  });

  test("si el amistoso pasa a ser de liga, vuelve a contar", async () => {
    ok(await admin.from("matches").update({ competition: "league" }).eq("id", friendlyId));
    const c = await card(playerId);
    assert.equal(c.apps, 3);
    assert.equal(c.goals, 5);
    assert.equal(c.assists, 1);
    assert.equal(c.mvps, 3);
    ok(await admin.from("matches").update({ competition: "friendly" }).eq("id", friendlyId));
  });
});
