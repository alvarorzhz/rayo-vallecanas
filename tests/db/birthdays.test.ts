/**
 * 4.35.0 · Cumpleaños: la dedicatoria la escribe y la cambia solo quien felicita, se ve en birthday_wishers,
 * y la felicitación de Don Rayo (birthday_greetings) solo la escribe el servidor.
 */
import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import { admin, as, ok } from "./helpers.ts";

const YEAR = 2199;

describe("cumpleaños", () => {
  let player: string;
  before(async () => {
    const p = ok(await admin.from("players").select("id").limit(1).single()) as { id: string };
    player = p.id;
  });
  after(async () => {
    await admin.from("birthday_wishes").delete().eq("year", YEAR);
    await admin.from("birthday_greetings").delete().eq("year", YEAR);
  });

  test("dedicatoria: se escribe, se cambia y la ve el equipo", async () => {
    const dani = await as("dani");
    ok(await dani.db.from("birthday_wishes").insert({ player_id: player, year: YEAR, user_id: dani.id, message: "Que marques de cabeza" }));
    ok(await dani.db.from("birthday_wishes").update({ message: "Que marques de chilena" }).eq("player_id", player).eq("year", YEAR).eq("user_id", dani.id));
    const javi = await as("javi");
    const rows = ok(await javi.db.rpc("birthday_wishers", { p_players: [player], p_year: YEAR })) as { user_id: string; message: string | null }[];
    assert.equal(rows.find((r) => r.user_id === dani.id)?.message, "Que marques de chilena");
  });

  test("nadie cambia la dedicatoria de otro", async () => {
    const dani = await as("dani");
    const javi = await as("javi");
    const { data } = await javi.db.from("birthday_wishes").update({ message: "Hackeado" }).eq("player_id", player).eq("year", YEAR).eq("user_id", dani.id).select("message");
    assert.equal(data?.length ?? 0, 0);
    const row = ok(await admin.from("birthday_wishes").select("message").eq("player_id", player).eq("year", YEAR).eq("user_id", dani.id).single()) as { message: string };
    assert.equal(row.message, "Que marques de chilena");
  });

  test("dedicatoria de más de 140 letras: no", async () => {
    const javi = await as("javi");
    const { error } = await javi.db.from("birthday_wishes").insert({ player_id: player, year: YEAR, user_id: javi.id, message: "x".repeat(141) });
    assert.ok(error);
  });

  test("la felicitación de Don Rayo la lee el equipo pero solo la escribe el servidor", async () => {
    ok(await admin.from("birthday_greetings").insert({ player_id: player, year: YEAR, text: "Felicidades, chaval, que cumplas muchos." }));
    const dani = await as("dani");
    const rows = ok(await dani.db.from("birthday_greetings").select("text").eq("year", YEAR)) as { text: string }[];
    assert.equal(rows.length, 1);
    const { error } = await dani.db.from("birthday_greetings").update({ text: "Otra cosa que diga yo" }).eq("year", YEAR).select();
    const after = ok(await admin.from("birthday_greetings").select("text").eq("year", YEAR).single()) as { text: string };
    assert.ok(error || after.text.startsWith("Felicidades"));
    assert.ok(after.text.startsWith("Felicidades"));
  });
});
