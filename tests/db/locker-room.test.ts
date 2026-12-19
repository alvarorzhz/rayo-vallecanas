/**
 * 5.2.0 · El vestuario del partido: quién lo puede apuntar y cuándo.
 */
import { after, describe, test } from "node:test";
import assert from "node:assert/strict";
import { admin, as, ok, rejects } from "./helpers.ts";

async function playerOf(email: string) {
  const p = ok(await admin.from("profiles").select("id").eq("email", email).single()) as { id: string };
  return (ok(await admin.from("players").select("id").eq("user_id", p.id).single()) as { id: string }).id;
}

const madridToday = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Madrid" }).format(new Date());

// Los partidos de hoy se borran al acabar: si se quedan, Inicio enseña el día de partido y no la convocatoria
// que esperan las pruebas e2e (que corren después contra la misma base de datos).
const created: string[] = [];
after(async () => { if (created.length) ok(await admin.from("matches").delete().in("id", created)); });

/** Partido con Dani convocado y diciendo «Voy» y Javi convocado sin contestar. */
async function match(p: { today?: boolean; status?: string } = {}) {
  const rival = ok(await admin.from("rivals").select("id").limit(1).single()) as { id: string };
  const d = p.today === false ? new Date(Date.now() + 3 * 86400_000).toISOString().slice(0, 10) : madridToday();
  const m = ok(await admin.from("matches").insert({
    match_date: d, kickoff: "18:30", rival_id: rival.id, competition: "friendly", status: p.status ?? "scheduled",
    callup_published_at: new Date().toISOString(),
    ...(p.status === "played" ? { goals_for: 1, goals_against: 0 } : {}),
  }).select("id").single()) as { id: string };
  ok(await admin.from("match_callups").insert([
    { match_id: m.id, player_id: await playerOf("dani@rayo.test"), reply: "yes" },
    { match_id: m.id, player_id: await playerOf("javi@rayo.test"), reply: "pending" },
  ]));
  created.push(m.id);
  return m.id;
}
const lockerOf = async (id: string) =>
  ok(await admin.from("matches").select("locker_room, locker_room_by, locker_room_at").eq("id", id).single()) as { locker_room: string | null; locker_room_by: string | null; locker_room_at: string | null };

describe("vestuario del partido", () => {
  test("el que va lo apunta el día del partido; repetirlo no cuenta como cambio", async () => {
    const m = await match();
    const dani = await as("dani");
    assert.equal(ok(await dani.db.rpc("set_locker_room", { p_match: m, p_room: "  Vestuario   3 " })), true);
    const l = await lockerOf(m);
    assert.equal(l.locker_room, "Vestuario 3");
    assert.equal(l.locker_room_by, dani.id);
    assert.ok(l.locker_room_at);
    assert.equal(ok(await dani.db.rpc("set_locker_room", { p_match: m, p_room: "Vestuario 3" })), false);
    assert.equal(ok(await dani.db.rpc("set_locker_room", { p_match: m, p_room: "4" })), true);
    assert.equal((await lockerOf(m)).locker_room, "4");
  });

  test("quien no ha dicho «Voy» no puede", async () => {
    const m = await match();
    const javi = await as("javi");
    await rejects(javi.db.rpc("set_locker_room", { p_match: m, p_room: "3" }), /vestuario/i);
    assert.equal((await lockerOf(m)).locker_room, null);
  });

  test("los jugadores solo el día del partido; el gestor también antes, y puede borrarlo", async () => {
    const m = await match({ today: false });
    const dani = await as("dani");
    await rejects(dani.db.rpc("set_locker_room", { p_match: m, p_room: "3" }), /vestuario/i);
    const gestor = await as("gestor");
    assert.equal(ok(await gestor.db.rpc("set_locker_room", { p_match: m, p_room: "2" })), true);
    assert.equal((await lockerOf(m)).locker_room, "2");
    assert.equal(ok(await gestor.db.rpc("set_locker_room", { p_match: m, p_room: "" })), true);
    assert.deepEqual(await lockerOf(m), { locker_room: null, locker_room_by: null, locker_room_at: null });
  });

  test("con el partido jugado, nadie", async () => {
    const m = await match({ status: "played" });
    const gestor = await as("gestor");
    await rejects(gestor.db.rpc("set_locker_room", { p_match: m, p_room: "3" }), /pendiente/i);
  });

  test("nadie lo escribe a mano en la tabla sin ser gestor", async () => {
    const m = await match();
    const dani = await as("dani");
    await dani.db.from("matches").update({ locker_room: "9" }).eq("id", m);
    assert.equal((await lockerOf(m)).locker_room, null);
  });
});
