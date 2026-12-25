/** 5.32.0 · La clasificación guardada de cada liga: la lee el equipo y solo la escribe el servidor. */
import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import { admin, as, ok } from "./helpers.ts";

const COMP = "999001";
const clean = async () => ok(await admin.from("league_competitions").delete().eq("competition", COMP));

describe("clasificación guardada", () => {
  before(async () => {
    await clean();
    ok(await admin.from("league_competitions").insert({ competition: COMP, name: "Liga de prueba", team: "1" }));
    ok(await admin.from("league_tables").insert({ competition: COMP, data: { rows: [{ pos: 1, played: 3 }] } }));
  });
  after(clean);

  test("un jugador la lee, pero ni él ni un gestor la cambian", async () => {
    for (const who of ["dani", "gestor"] as const) {
      const { db } = await as(who);
      assert.equal((ok(await db.from("league_tables").select("competition").eq("competition", COMP)) as unknown[]).length, 1, who);
      assert.ok((await db.from("league_tables").update({ data: { rows: [] } }).eq("competition", COMP)).error, `${who} la ha cambiado`);
      assert.ok((await db.from("league_tables").delete().eq("competition", COMP)).error, `${who} la ha borrado`);
    }
  });

  test("no admite una clasificación sin equipos", async () => {
    assert.ok((await admin.from("league_tables").update({ data: { otra: 1 } }).eq("competition", COMP)).error);
  });
});
