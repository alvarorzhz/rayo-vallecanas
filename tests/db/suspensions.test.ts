/**
 * 4.38.1 · Sanciones del comité: las ve quien ve la plantilla; solo gestores y superadmin las apuntan.
 */
import { after, describe, test } from "node:test";
import assert from "node:assert/strict";
import { admin, as, ok } from "./helpers.ts";

const made: string[] = [];
after(async () => { if (made.length) await admin.from("player_suspensions").delete().in("id", made); });

describe("sanciones", () => {
  test("el gestor y el superadmin la apuntan; el jugador la ve pero no la toca", async () => {
    const [sup, gestor, dani] = await Promise.all([as("superadmin"), as("gestor"), as("dani")]);
    const { id: player } = ok(await admin.from("players").select("id").limit(1).single()) as { id: string };

    for (const who of [gestor, sup]) {
      const row = ok(await who.db.from("player_suspensions").insert({ player_id: player, matches: 1, reason: "Roja directa" }).select("id, created_by").single()) as { id: string; created_by: string };
      made.push(row.id);
      assert.equal(row.created_by, who.id);
    }

    const seen = ok(await dani.db.from("player_suspensions").select("id").in("id", made)) as { id: string }[];
    assert.equal(seen.length, 2, "el jugador ve las sanciones");
    const ins = await dani.db.from("player_suspensions").insert({ player_id: player, matches: 1 });
    assert.match(ins.error?.message ?? "", /row-level security/);
    const del = await dani.db.from("player_suspensions").delete({ count: "exact" }).eq("id", made[0]);
    assert.equal(del.count ?? 0, 0, "el jugador no puede quitarla");

    const bad = await gestor.db.from("player_suspensions").insert({ player_id: player, matches: 0 });
    assert.ok(bad.error, "0 partidos no vale");

    const gone = await gestor.db.from("player_suspensions").delete({ count: "exact" }).eq("id", made[1]);
    assert.equal(gone.count, 1);
    const log = ok(await admin.from("audit_log").select("action").eq("table_name", "player_suspensions").limit(5)) as { action: string }[];
    assert.ok(log.length >= 2, "queda en la auditoría");
  });
});
