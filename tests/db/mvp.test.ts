/**
 * 4.28.3 · Recuento del MVP contra la base de datos de verdad. Orden: más votos; si empatan,
 * la mejor nota media del partido (con 2 notas o más); luego más goles; y si aún siguen
 * empatados, lo elige un gestor.
 */
import { before, describe, test } from "node:test";
import assert from "node:assert/strict";
import { admin, as, ok, PEOPLE, rejects } from "./helpers.ts";

type Finish = { just_closed: boolean; winner_id: string | null; votes: number; tie: boolean };

const people: Record<string, string> = {};
let A: string, B: string, C: string; // tres jugadores que jugaron

/**
 * Partido jugado con su votación ya cerrada. Los votos, notas y goles se meten con la clave de
 * servicio (las reglas de quién vota a quién ya las vigila mvp_vote/rating_set).
 * votes: jugador votado por cada persona · ratings: [jugador, nota] por persona · goals: goleadores.
 */
async function closedPoll(p: { votes: string[]; ratings?: Record<string, [string, number][]>; goals?: string[] }) {
  const rival = ok(await admin.from("rivals").select("id").limit(1).single()) as { id: string };
  const m = ok(await admin.from("matches").insert({
    match_date: "2031-03-02", kickoff: "11:00", rival_id: rival.id, competition: "friendly",
    status: "played", goals_for: p.goals?.length ?? 0, goals_against: 0,
  }).select("id").single()) as { id: string };
  ok(await admin.from("mvp_polls").insert({ match_id: m.id, candidates: [A, B, C], closes_at: new Date(Date.now() + 3600_000).toISOString() }));
  const voters = Object.values(people);
  if (p.votes.length) ok(await admin.from("mvp_votes").insert(p.votes.map((c, i) => ({ match_id: m.id, voter_id: voters[i], candidate_id: c }))));
  const rows = Object.entries(p.ratings ?? {}).flatMap(([who, list]) => list.map(([player, score]) => ({ match_id: m.id, voter_id: people[who], player_id: player, score })));
  if (rows.length) ok(await admin.from("player_ratings").insert(rows));
  if (p.goals?.length) ok(await admin.from("match_goals").insert(p.goals.map((g, i) => ({ match_id: m.id, scorer_id: g, sort: i }))));
  ok(await admin.from("mvp_polls").update({ closes_at: new Date(Date.now() - 60_000).toISOString() }).eq("match_id", m.id));
  return m.id;
}

async function finish(matchId: string) {
  const gestor = await as("gestor");
  const r = ok(await gestor.db.rpc("mvp_finish", { p_match: matchId })) as Finish;
  const poll = ok(await admin.from("mvp_polls").select("winner_id, tie_ids").eq("match_id", matchId).single()) as { winner_id: string | null; tie_ids: string[] | null };
  const match = ok(await admin.from("matches").select("mvp_player_id").eq("id", matchId).single()) as { mvp_player_id: string | null };
  await admin.from("matches").delete().eq("id", matchId);
  return { r, poll, mvp: match.mvp_player_id };
}

describe("desempate del MVP", () => {
  before(async () => {
    for (const [k, email] of Object.entries(PEOPLE)) people[k] = (ok(await admin.from("profiles").select("id").eq("email", email).single()) as { id: string }).id;
    const ps = ok(await admin.from("players").select("id").order("created_at").limit(3)) as { id: string }[];
    [A, B, C] = ps.map((x) => x.id);
  });

  test("sin empate gana el más votado, aunque tenga peor nota y menos goles", async () => {
    const m = await closedPoll({ votes: [A, A, B, C], ratings: { superadmin: [[B, 10]], gestor: [[B, 10]] }, goals: [B, B] });
    const { r, mvp } = await finish(m);
    assert.equal(r.winner_id, A);
    assert.equal(r.votes, 2);
    assert.equal(mvp, A);
  });

  test("empate a votos: gana la mejor nota del partido, aunque el otro marcara más", async () => {
    const m = await closedPoll({
      votes: [A, A, B, B],
      ratings: { superadmin: [[A, 6], [B, 8]], gestor: [[A, 7], [B, 8.5]], dani: [[A, 9]] },
      goals: [A, A, A],
    });
    const { r, poll, mvp } = await finish(m);
    assert.equal(r.winner_id, B);
    assert.equal(r.tie, false);
    assert.equal(poll.tie_ids, null);
    assert.equal(mvp, B);
  });

  test("una nota suelta no hace media: va detrás de quien tiene 2 o más", async () => {
    const m = await closedPoll({ votes: [A, A, B, B], ratings: { superadmin: [[A, 10], [B, 5]], gestor: [[B, 5.5]] } });
    const { r } = await finish(m);
    assert.equal(r.winner_id, B);
  });

  test("solo cuenta la nota de los empatados: un tercero con mejor nota no se mete", async () => {
    const m = await closedPoll({
      votes: [A, A, B, B],
      ratings: { superadmin: [[A, 7], [B, 6], [C, 10]], gestor: [[A, 7], [B, 6], [C, 10]] },
    });
    const { r } = await finish(m);
    assert.equal(r.winner_id, A);
  });

  test("empate a votos y a nota: gana el que más goles metió", async () => {
    const m = await closedPoll({
      votes: [A, A, B, B],
      ratings: { superadmin: [[A, 8], [B, 7]], gestor: [[A, 7], [B, 8]] },
      goals: [B, A, B],
    });
    const { r } = await finish(m);
    assert.equal(r.winner_id, B);
  });

  test("sin notas suficientes de nadie, se pasa directamente a los goles", async () => {
    const m = await closedPoll({ votes: [A, A, B, B], ratings: { superadmin: [[A, 10]] }, goals: [B] });
    const { r } = await finish(m);
    assert.equal(r.winner_id, B);
  });

  test("empate a votos, nota y goles: decide un gestor entre los empatados", async () => {
    const m = await closedPoll({
      votes: [A, A, B, B],
      ratings: { superadmin: [[A, 8], [B, 8]], gestor: [[A, 7], [B, 7]] },
      goals: [A, B],
    });
    const { r, poll, mvp } = await finish(m);
    assert.equal(r.winner_id, null);
    assert.equal(r.tie, true);
    assert.deepEqual([...(poll.tie_ids ?? [])].sort(), [A, B].sort());
    assert.equal(mvp, null);
  });

  test("el gestor elige al MVP entre los empatados", async () => {
    const m = await closedPoll({ votes: [A, A, B, B] });
    const gestor = await as("gestor");
    const r = ok(await gestor.db.rpc("mvp_finish", { p_match: m })) as Finish;
    assert.equal(r.tie, true);
    ok(await gestor.db.rpc("mvp_pick", { p_match: m, p_player: B }));
    const match = ok(await admin.from("matches").select("mvp_player_id").eq("id", m).single()) as { mvp_player_id: string | null };
    assert.equal(match.mvp_player_id, B);
    await admin.from("matches").delete().eq("id", m);
  });

  test("4.38.7 · cerrar ya: con la hora adelantada, el recuento sale al momento y las notas se cierran", async () => {
    const rival = ok(await admin.from("rivals").select("id").limit(1).single()) as { id: string };
    const m = (ok(await admin.from("matches").insert({
      match_date: "2031-03-09", kickoff: "11:00", rival_id: rival.id, competition: "friendly", status: "played", goals_for: 0, goals_against: 0,
    }).select("id").single()) as { id: string }).id;
    ok(await admin.from("mvp_polls").insert({ match_id: m, candidates: [A, B, C], closes_at: new Date(Date.now() + 6 * 3600_000).toISOString() }));
    const voters = Object.values(people);
    ok(await admin.from("mvp_votes").insert([A, A, B].map((c, i) => ({ match_id: m, voter_id: voters[i], candidate_id: c }))));
    const superadmin = await as("superadmin");
    const dani = await as("dani");
    // Abierta: el recuento no se adelanta solo
    const early = ok(await superadmin.db.rpc("mvp_finish", { p_match: m })) as Finish;
    assert.equal(early.just_closed, false);
    // Lo que hace «Cerrar la votación ya»: la hora de cierre pasa a ahora (con la clave de servicio)
    // y el recuento lo hace el superadministrador con su sesión
    ok(await admin.from("mvp_polls").update({ closes_at: new Date().toISOString() }).eq("match_id", m).is("closed_at", null));
    const r = ok(await superadmin.db.rpc("mvp_finish", { p_match: m })) as Finish;
    assert.equal(r.just_closed, true);
    assert.equal(r.winner_id, A);
    assert.equal(r.votes, 2);
    await rejects(dani.db.rpc("rating_set", { p_match: m, p_player: C, p_score: 8 }), /cerradas/);
    await rejects(dani.db.rpc("mvp_vote", { p_match: m, p_candidate: C }), /cerrada/);
    // Sin la clave de servicio nadie puede tocar la hora de cierre
    const g = await as("gestor");
    const { data: touched } = await g.db.from("mvp_polls").update({ closes_at: new Date().toISOString() }).eq("match_id", m).select("match_id");
    assert.equal((touched ?? []).length, 0);
    const match = ok(await admin.from("matches").select("mvp_player_id").eq("id", m).single()) as { mvp_player_id: string | null };
    assert.equal(match.mvp_player_id, A);
    await admin.from("matches").delete().eq("id", m);
  });
  test("4.38.8 · reabrir, volver a cerrar con otro ganador y repetir la gala", async () => {
    const rival = ok(await admin.from("rivals").select("id").limit(1).single()) as { id: string };
    const m = (ok(await admin.from("matches").insert({
      match_date: "2031-03-16", kickoff: "11:00", rival_id: rival.id, competition: "friendly", status: "played", goals_for: 0, goals_against: 0,
    }).select("id").single()) as { id: string }).id;
    ok(await admin.from("mvp_polls").insert({ match_id: m, candidates: [A, B, C], closes_at: new Date(Date.now() + 3600_000).toISOString() }));
    const voters = Object.values(people);
    ok(await admin.from("mvp_votes").insert([A, A, B].map((c, i) => ({ match_id: m, voter_id: voters[i], candidate_id: c }))));
    ok(await admin.from("mvp_polls").update({ closes_at: new Date(Date.now() - 60_000).toISOString() }).eq("match_id", m));
    const superadmin = await as("superadmin");
    const first = ok(await superadmin.db.rpc("mvp_finish", { p_match: m })) as Finish;
    assert.equal(first.winner_id, A);

    // Lo que hace «Reabrir la votación» (clave de servicio): nueva hora, sin recuento ni ganador, también en el partido
    ok(await admin.from("mvp_polls").update({ closes_at: new Date(Date.now() + 2 * 3600_000).toISOString(), closed_at: null, winner_id: null, tie_ids: null, picked_by: null }).eq("match_id", m));
    ok(await admin.from("matches").update({ mvp_player_id: null }).eq("id", m));
    const dani = await as("dani");
    const open = ok(await dani.db.rpc("mvp_board", { p_match: m })) as { open: boolean; counted: boolean; voters: number; tally: unknown };
    assert.equal(open.open, true);
    assert.equal(open.counted, false);
    assert.equal(open.voters, 3, "se quedan los votos que había");
    assert.equal(open.tally, null, "abierta, el recuento vuelve a ser secreto");
    // Se puede volver a votar (y cambiar el voto) y poner notas
    const javi = await as("javi");
    const gestor = await as("gestor");
    ok(await javi.db.rpc("mvp_vote", { p_match: m, p_candidate: B }));
    ok(await gestor.db.rpc("mvp_vote", { p_match: m, p_candidate: B }));
    ok(await dani.db.rpc("rating_set", { p_match: m, p_player: C, p_score: 8 }));

    // Se vuelve a cerrar: ahora gana B
    ok(await admin.from("mvp_polls").update({ closes_at: new Date().toISOString() }).eq("match_id", m).is("closed_at", null));
    const second = ok(await superadmin.db.rpc("mvp_finish", { p_match: m })) as Finish;
    assert.equal(second.just_closed, true);
    assert.equal(second.winner_id, B);
    assert.equal(second.votes, 3);
    const match = ok(await admin.from("matches").select("mvp_player_id").eq("id", m).single()) as { mvp_player_id: string | null };
    assert.equal(match.mvp_player_id, B);

    // «Repetir la gala»: la hora de cierre (ya pasada) pasa a ahora; sigue cerrada, con el mismo ganador
    const before = ok(await admin.from("mvp_polls").select("closes_at, closed_at").eq("match_id", m).single()) as { closes_at: string; closed_at: string };
    await new Promise((r) => setTimeout(r, 20));
    ok(await admin.from("mvp_polls").update({ closes_at: new Date().toISOString() }).eq("match_id", m).not("closed_at", "is", null));
    const after = ok(await dani.db.rpc("mvp_board", { p_match: m })) as { open: boolean; counted: boolean; winner_id: string; closes_at: string };
    assert.equal(after.open, false);
    assert.equal(after.counted, true);
    assert.equal(after.winner_id, B);
    assert.notEqual(after.closes_at, before.closes_at, "cambia la marca de la gala");
    const again = ok(await superadmin.db.rpc("mvp_finish", { p_match: m })) as Finish;
    assert.equal(again.just_closed, false, "no se hace otro recuento ni sale otro aviso");
    await rejects(dani.db.rpc("rating_set", { p_match: m, p_player: C, p_score: 9 }), /cerradas/);
    await rejects(dani.db.rpc("mvp_vote", { p_match: m, p_candidate: C }), /cerrada/);
    await admin.from("matches").delete().eq("id", m);
  });
  test("4.64.2 · vota y pone notas todo el equipo, aunque no jugara el partido (por si fue a verlo)", async () => {
    const rival = ok(await admin.from("rivals").select("id").limit(1).single()) as { id: string };
    const m = (ok(await admin.from("matches").insert({
      match_date: "2031-03-23", kickoff: "11:00", rival_id: rival.id, competition: "friendly", status: "played", goals_for: 0, goals_against: 0,
    }).select("id").single()) as { id: string }).id;
    // Jugaron solo dos jugadores que no son de dani ni del gestor
    const dani = await as("dani");
    const gestor = await as("gestor");
    const mine = [dani.id, gestor.id];
    const all = ok(await admin.from("players").select("id, user_id").order("created_at")) as { id: string; user_id: string | null }[];
    const played = all.filter((p) => !p.user_id || !mine.includes(p.user_id)).slice(0, 2).map((p) => p.id);
    assert.equal(played.length, 2);
    ok(await admin.from("mvp_polls").insert({ match_id: m, candidates: played, closes_at: new Date(Date.now() + 3600_000).toISOString() }));

    ok(await dani.db.rpc("mvp_vote", { p_match: m, p_candidate: played[0] }));
    ok(await gestor.db.rpc("mvp_vote", { p_match: m, p_candidate: played[0] }));
    ok(await dani.db.rpc("rating_set", { p_match: m, p_player: played[1], p_score: 7.5 }));
    ok(await gestor.db.rpc("rating_set", { p_match: m, p_player: played[1], p_score: 8 }));
    const board = ok(await dani.db.rpc("mvp_board", { p_match: m })) as { voters: number; my_vote: string };
    assert.equal(board.voters, 2);
    assert.equal(board.my_vote, played[0]);
    // A los que no jugaron no se les puede votar ni poner nota
    const benched = all.find((p) => !played.includes(p.id))!;
    await rejects(dani.db.rpc("mvp_vote", { p_match: m, p_candidate: benched.id }), /no se puede votar/);
    await rejects(dani.db.rpc("rating_set", { p_match: m, p_player: benched.id, p_score: 6 }), /no jugó/);
    await admin.from("matches").delete().eq("id", m);
  });
});
