/** 5.35.0 · El tiempo de cada partido: lo lee el equipo, solo lo escribe el servidor y se va con el partido. */
import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import { admin, as, ok } from "./helpers.ts";

let id = "";
const row = () => ({ match_id: id, match_at: "2025-02-02T18:30", temp: 3, rain_mm: 2.4, wind: 20, code: 61, night: true });

describe("el tiempo de los partidos", () => {
  before(async () => {
    const rival = (ok(await admin.from("rivals").select("id").limit(1)) as { id: string }[])[0].id;
    id = (ok(await admin.from("matches").insert({ match_date: "2025-02-02", kickoff: "18:30", competition: "friendly", rival_id: rival, is_home: true }).select("id")) as { id: string }[])[0].id;
    ok(await admin.from("match_weather").insert(row()));
  });
  after(async () => { await admin.from("matches").delete().eq("id", id); });

  test("un jugador y un gestor lo leen, pero no lo cambian", async () => {
    for (const who of ["dani", "gestor"] as const) {
      const { db } = await as(who);
      assert.equal((ok(await db.from("match_weather").select("temp").eq("match_id", id)) as unknown[]).length, 1, who);
      assert.ok((await db.from("match_weather").update({ temp: 30 }).eq("match_id", id)).error, `${who} lo ha cambiado`);
      assert.ok((await db.from("match_weather").delete().eq("match_id", id)).error, `${who} lo ha borrado`);
    }
  });

  test("guarda la hora de Madrid tal cual y se puede corregir", async () => {
    ok(await admin.from("match_weather").upsert({ ...row(), match_at: "2025-02-02T20:00" }));
    const [r] = ok(await admin.from("match_weather").select("match_at").eq("match_id", id)) as { match_at: string }[];
    assert.equal(r.match_at.slice(0, 16), "2025-02-02T20:00");
  });

  test("al borrar el partido se va su tiempo", async () => {
    ok(await admin.from("matches").delete().eq("id", id));
    assert.equal((ok(await admin.from("match_weather").select("match_id").eq("match_id", id)) as unknown[]).length, 0);
  });
});
