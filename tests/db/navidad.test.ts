/** 5.10.1 · Aviso de la felicitación de Navidad: solo el 24, una vez al año y a los jugadores de la plantilla con acceso. */
import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import { admin, ok, PEOPLE } from "./helpers.ts";
import { navidadPush, navidadTag } from "@/lib/fiestas/navidad-push";

// Navidad de 2031, con una plantilla propia: Dani sigue y Javi está de baja
const SEASON = "2031/32";
const TAG = navidadTag(2031);
const pushed = async () => ok(await admin.from("push_log").select("people, url").eq("tag", TAG)) as { people: number; url: string }[];

describe("aviso de Navidad", () => {
  before(async () => {
    const id = async (email: string) => {
      const u = ok(await admin.from("profiles").select("id").eq("email", email).single()) as { id: string };
      return (ok(await admin.from("players").select("id").eq("user_id", u.id).single()) as { id: string }).id;
    };
    ok(await admin.from("squad_members").insert([
      { player_id: await id(PEOPLE.dani), season: SEASON, position: "MCO", status: "active" },
      { player_id: await id(PEOPLE.javi), season: SEASON, position: "MD", status: "left" },
    ]));
  });
  after(async () => {
    await admin.from("push_log").delete().eq("tag", TAG);
    await admin.from("squad_members").delete().eq("season", SEASON);
  });

  test("ni la víspera ni el 25", async () => {
    await navidadPush(new Date("2031-12-23T08:00:00Z"));
    await navidadPush(new Date("2031-12-25T08:00:00Z"));
    assert.equal((await pushed()).length, 0);
  });

  test("el 24 sale una sola vez, sin las bajas", async () => {
    await navidadPush(new Date("2031-12-24T08:00:00Z"));
    await navidadPush(new Date("2031-12-24T08:40:00Z"));
    assert.deepEqual(await pushed(), [{ people: 1, url: "/" }]);
  });
});
