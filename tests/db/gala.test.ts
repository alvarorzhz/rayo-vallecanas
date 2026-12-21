/**
 * 5.4.0 · Los Rayos de Oro contra la base de datos de verdad: votos secretos, nadie se vota a sí mismo, nada se sabe
 * hasta que se abre la gala (y entonces, sin recuento) y las frases las repasa solo el superadministrador.
 */
import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import { admin, as, ok, rejects } from "./helpers.ts";

const YEAR = 2031; // un año sin gala de verdad
const at = (h: number) => new Date(Date.now() + h * 3600_000).toISOString();
type Row = { award: string; player_id: string; match_id: string | null; nth: number | null; winner: boolean; reason: string | null };
const dates = async (closes: number, opens: number) => ok(await admin.from("gala_editions").update({ closes_at: at(closes), opens_at: at(opens) }).eq("year", YEAR));

async function playerOf(email: string) {
  const p = ok(await admin.from("profiles").select("id").eq("email", email).single()) as { id: string };
  return (ok(await admin.from("players").select("id").eq("user_id", p.id).single()) as { id: string }).id;
}

describe("gala Rayos de Oro", () => {
  let dani: Awaited<ReturnType<typeof as>>, javi: Awaited<ReturnType<typeof as>>, gestor: Awaited<ReturnType<typeof as>>, alvaro: Awaited<ReturnType<typeof as>>;
  let daniP: string, javiP: string, others: string[];
  const vote = (who: typeof dani, award: string, player: string, x: { match?: string; nth?: number; reason?: string } = {}) =>
    who.db.rpc("gala_vote", { p_year: YEAR, p_award: award, p_player: player, p_match: x.match ?? null, p_nth: x.nth ?? null, p_reason: x.reason ?? null });
  const results = async (who: typeof dani) => ok(await who.db.rpc("gala_results", { p_year: YEAR })) as Row[];

  before(async () => {
    [dani, javi, gestor, alvaro] = await Promise.all([as("dani"), as("javi"), as("gestor"), as("superadmin")]);
    [daniP, javiP] = await Promise.all([playerOf("dani@rayo.test"), playerOf("javi@rayo.test")]);
    const squad = ok(await admin.from("squad_members").select("player_id").eq("season", "2026/27").neq("status", "left")) as { player_id: string }[];
    others = squad.map((r) => r.player_id).filter((id) => id !== daniP && id !== javiP).sort();
    assert.ok(others.length >= 2, "hacen falta más jugadores en los datos de ejemplo");
    await admin.from("gala_editions").delete().eq("year", YEAR);
    ok(await admin.from("gala_editions").insert({ year: YEAR, season: "2026/27", closes_at: at(24), opens_at: at(48) }));
  });
  after(async () => { await admin.from("gala_editions").delete().eq("year", YEAR); });

  test("la gala de 2026 está puesta: se cierra el 30 a las 23:59 y se abre el 31 a las 13:00", async () => {
    const e = ok(await admin.from("gala_editions").select("closes_at, opens_at").eq("year", 2026).single()) as { closes_at: string; opens_at: string };
    assert.equal(new Date(e.closes_at).toISOString(), "2026-12-30T23:00:00.000Z");
    assert.equal(new Date(e.opens_at).toISOString(), "2026-12-31T12:00:00.000Z");
  });

  test("se vota, se cambia el voto y nadie se vota a sí mismo", async () => {
    await rejects(vote(dani, "fallo", daniP), /ti mismo/);
    await rejects(vote(dani, "inventado", javiP), /check/);
    ok(await vote(dani, "fallo", others[0]));
    ok(await vote(dani, "fallo", javiP, { reason: "  A   puerta vacía " }));
    const mine = ok(await dani.db.from("gala_votes").select("player_id, reason").eq("year", YEAR)) as { player_id: string; reason: string }[];
    assert.deepEqual(mine, [{ player_id: javiP, reason: "A puerta vacía" }]);
    await rejects(vote(dani, "fallo", javiP, { reason: "x".repeat(141) }), /140/);
    // Nadie escribe en la tabla por su cuenta
    await rejects(dani.db.from("gala_votes").insert({ year: YEAR, user_id: dani.id, award: "rayo_oro", player_id: daniP }), /permission|row-level/i);
  });

  test("el golazo tiene que ser un gol de las actas de ese año", async () => {
    const g = (ok(await admin.from("match_goals").select("match_id, scorer_id, m:matches!inner(match_date, status)").eq("m.status", "played").not("scorer_id", "is", null).neq("scorer_id", daniP).limit(1)) as unknown as { match_id: string; scorer_id: string; m: { match_date: string } }[])[0];
    assert.ok(g, "hace falta un gol en los datos de ejemplo");
    await rejects(vote(dani, "golazo", javiP), /gol/);
    // Mismo gol, pero la gala es de otro año
    await rejects(vote(dani, "golazo", g.scorer_id, { match: g.match_id, nth: 1 }), /actas/);
    if (g.m.match_date.startsWith("2026")) {
      const v = (nth: number) => dani.db.rpc("gala_vote", { p_year: 2026, p_award: "golazo", p_player: g.scorer_id, p_match: g.match_id, p_nth: nth, p_reason: null });
      const { data: e } = await admin.from("gala_editions").select("closes_at").eq("year", 2026).single();
      if (new Date(e!.closes_at) > new Date()) {
        await rejects(v(99), /actas/);
        ok(await v(1));
        await admin.from("gala_votes").delete().eq("year", 2026).eq("user_id", dani.id).eq("award", "golazo");
      }
    }
  });

  test("secreto: ni gestores ni superadministradores leen votos ajenos, ni hay resultados antes de tiempo", async () => {
    ok(await vote(javi, "fallo", others[0], { reason: "Aquella del palo" }));
    ok(await vote(gestor, "fallo", others[0]));
    for (const who of [javi, gestor, alvaro]) {
      const seen = ok(await who.db.from("gala_votes").select("user_id").eq("year", YEAR)) as { user_id: string }[];
      assert.ok(seen.every((r) => r.user_id === who.id));
      assert.deepEqual(await results(who), []);
    }
    assert.equal(ok(await alvaro.db.rpc("gala_voters", { p_year: YEAR })), 3);
    // Ni el servidor, mientras se vota
    assert.deepEqual(ok(await admin.rpc("gala_results", { p_year: YEAR })), []);
    ok(await admin.from("gala_scripts").upsert({ year: YEAR, lines: { closing: "secreto" } }));
    assert.deepEqual(ok(await alvaro.db.from("gala_scripts").select("lines").eq("year", YEAR)), []);
  });

  test("las frases las ve y las quita solo el superadministrador, sin autor", async () => {
    await rejects(gestor.db.rpc("gala_reasons", { p_year: YEAR }), /superadministrador/);
    const rows = ok(await alvaro.db.rpc("gala_reasons", { p_year: YEAR })) as { id: string; reason: string; hidden: boolean }[];
    assert.deepEqual(Object.keys(rows[0]).sort(), ["award", "hidden", "id", "reason"]);
    const palo = rows.find((r) => r.reason === "Aquella del palo")!;
    await rejects(gestor.db.rpc("gala_reason_hide", { p_id: palo.id, p_hidden: true }), /superadministrador/);
    ok(await alvaro.db.rpc("gala_reason_hide", { p_id: palo.id, p_hidden: true }));
    // Volver a votar con la misma frase no la devuelve
    ok(await vote(javi, "fallo", others[0], { reason: "Aquella del palo" }));
    const again = ok(await alvaro.db.rpc("gala_reasons", { p_year: YEAR })) as { id: string; hidden: boolean }[];
    assert.equal(again.find((r) => r.id === palo.id)?.hidden, true);
  });

  test("cerrada: no se vota y solo el servidor ve los resultados; abierta: todos, sin recuento, y el empate se comparte", async () => {
    ok(await vote(dani, "companero", others[0]));
    ok(await vote(javi, "companero", others[1]));
    await dates(-2, 5);
    await rejects(vote(dani, "revelacion", javiP), /cerrada/);
    assert.deepEqual(await results(alvaro), []);
    assert.ok((ok(await admin.rpc("gala_results", { p_year: YEAR })) as Row[]).length > 0);

    await dates(-2, -1);
    const rows = await results(dani);
    assert.deepEqual(Object.keys(rows[0]).sort(), ["award", "match_id", "nth", "player_id", "reason", "winner"]);
    const fallo = rows.filter((r) => r.award === "fallo");
    assert.deepEqual(fallo.filter((r) => r.winner).map((r) => r.player_id), [others[0]]);
    assert.equal(fallo.find((r) => r.winner)!.reason, null, "la frase quitada no sale");
    assert.equal(fallo.find((r) => !r.winner)!.reason, null, "las de los que no ganan, tampoco");
    assert.equal(rows.filter((r) => r.award === "companero" && r.winner).length, 2);
    assert.equal((ok(await dani.db.from("gala_scripts").select("lines").eq("year", YEAR)) as unknown[]).length, 1);
    // Los votos siguen siendo secretos
    assert.ok((ok(await alvaro.db.from("gala_votes").select("user_id").eq("year", YEAR)) as { user_id: string }[]).every((r) => r.user_id === alvaro.id));
  });

  test("premios de la app: solo con la gala abierta, solo los primeros, y las notas con un mínimo de 3 partidos", async () => {
    const who = [dani, javi, gestor];
    const ms = (ok(await admin.from("matches").select("id").eq("status", "played").neq("competition", "friendly").order("match_date").limit(3)) as { id: string }[]).map((m) => m.id);
    assert.equal(ms.length, 3, "hacen falta 3 partidos jugados en los datos de ejemplo");
    // Tres partidos «de 2031» solo para esta prueba: se copian, para no tocar los de ejemplo
    const [src] = ok(await admin.from("matches").select("rival_id").eq("id", ms[0])) as { rival_id: string }[];
    const made = ok(await admin.from("matches").insert([1, 2, 3].map((d) => ({ rival_id: src.rival_id, competition: "cup", match_date: `${YEAR}-02-0${d}`, status: "played", goals_for: 1, goals_against: 0 }))).select("id")) as { id: string }[];
    try {
      ok(await admin.from("mvp_polls").insert(made.map((m) => ({ match_id: m.id, candidates: others.slice(0, 2), closes_at: at(-1), closed_at: at(-1) }))));
      const rate = (id: string, score: number, n: number) => made.slice(0, n).map((m) => ({ match_id: m.id, voter_id: id, player_id: others[0], score }));
      // El gestor pone un 1, pero solo en dos partidos: no cuenta
      ok(await admin.from("player_ratings").insert([...rate(dani.id, 9, 3), ...rate(javi.id, 4.5, 3), ...rate(gestor.id, 1, 2)]));
      type P = { award: string; player_id: string | null; name: string; value: number };
      const read = async (x: typeof dani) => ok(await x.db.rpc("gala_people", { p_year: YEAR })) as P[];
      await dates(-2, 5);
      for (const x of who) assert.deepEqual(await read(x), []);
      await dates(-2, -1);
      const rows = await read(javi);
      assert.deepEqual(Object.keys(rows[0]).sort(), ["award", "name", "player_id", "value"]);
      assert.deepEqual(rows.filter((r) => r.award === "notas_altas").map((r) => [r.player_id, Number(r.value)]), [[daniP, 9]]);
      assert.deepEqual(rows.filter((r) => r.award === "notas_bajas").map((r) => [r.player_id, Number(r.value)]), [[javiP, 4.5]]);
      // Lo hecho fuera de ese año no cuenta como participar
      assert.equal(rows.filter((r) => r.award === "participa").length, 0);
      // En 2026 sí ha participado alguien, y se cuenta con la votación cerrada
      const { data: e } = await admin.from("gala_editions").select("closes_at, opens_at").eq("year", 2026).single();
      try {
        ok(await admin.from("gala_editions").update({ closes_at: at(1 / 3600), opens_at: at(10) }).eq("year", 2026));
        await new Promise((r) => setTimeout(r, 1500));
        const top = (ok(await admin.rpc("gala_people", { p_year: 2026 })) as P[]).filter((r) => r.award === "participa");
        assert.ok(top.length > 0 && Number(top[0].value) > 0);
      } finally {
        await admin.from("gala_editions").update(e!).eq("year", 2026);
      }
    } finally {
      await admin.from("matches").delete().in("id", made.map((m) => m.id));
    }
  });
});
