/** 5.40.0 · Mensajes de la web: quién los escribe, quién los ve, los topes y el borrado a los 3 meses. */
import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import { createClient } from "@supabase/supabase-js";
import { admin, as, ok, rejects, URL_ } from "./helpers.ts";

const anon = createClient(URL_, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, { auth: { persistSession: false } });
const msg = (o: Record<string, unknown> = {}) => ({ p_kind: "probar", p_name: "Marcos", p_contact: "34600123456", p_position: "medio", p_org: null, p_proposal: null, p_message: "Hola", p_ip_hash: null, ...o });
const send = async (o?: Record<string, unknown>) => ok(await admin.rpc("send_web_message", msg(o)));
const clean = async () => { ok(await admin.from("web_messages").delete().gte("created_at", "2000-01-01")); };
const row = async () => ok(await admin.from("web_messages").select("*").order("created_at", { ascending: false }).limit(1).single()) as Record<string, string | null> & { id: string };

describe("mensajes de la web", () => {
  before(clean);
  after(clean);

  test("sin la clave de servicio no se puede escribir ni leer", async () => {
    const { db: dani } = await as("dani");
    for (const c of [anon, dani]) {
      assert.ok((await c.rpc("send_web_message", msg())).error);
      assert.ok((await c.rpc("purge_web_messages")).error);
      assert.ok((await c.from("web_messages").insert({ kind: "probar", name: "Marcos", contact: "34600123456" })).error);
    }
    assert.ok((await anon.from("web_messages").select("id")).error);
  });

  test("lo ven los gestores, no los jugadores, y nadie lee la huella de la conexión", async () => {
    assert.equal(await send({ p_ip_hash: "x" }), "ok");
    const [{ db: ruben }, { db: dani }] = [await as("gestor"), await as("dani")];
    assert.equal((ok(await ruben.from("web_messages").select("id, name")) as unknown[]).length, 1);
    assert.equal((ok(await dani.from("web_messages").select("id, name")) as unknown[]).length, 0);
    assert.ok((await ruben.from("web_messages").select("ip_hash")).error);
  });

  test("contestado queda con quién y cuándo, se deshace, y solo un gestor puede", async () => {
    const [{ db: ruben }, { db: dani }] = [await as("gestor"), await as("dani")];
    const { id } = await row();
    await rejects(dani.rpc("answer_web_message", { p_id: id, p_done: true }), /permiso/);
    ok(await ruben.rpc("answer_web_message", { p_id: id, p_done: true }));
    let m = await row();
    assert.ok(m.answered_at && m.answered_by);
    ok(await ruben.rpc("answer_web_message", { p_id: id, p_done: false }));
    m = await row();
    assert.deepEqual([m.answered_at, m.answered_by], [null, null]);
    assert.equal((ok(await dani.from("web_messages").delete().eq("id", id).select("id")) as unknown[]).length, 0);
    assert.equal((ok(await ruben.from("web_messages").delete().eq("id", id).select("id")) as unknown[]).length, 1);
  });

  test("topes: repetido, 3 por conexión y 10 por hora entre todos, aunque lleguen a la vez", async () => {
    await clean();
    assert.equal(await send({ p_ip_hash: "a" }), "ok");
    assert.equal(await send({ p_ip_hash: "b" }), "repeat");
    const same = await Promise.all([1, 2, 3, 4].map((n) => send({ p_ip_hash: "a", p_contact: `3460000000${n}` })));
    assert.equal(same.filter((v) => v === "ok").length, 2);
    const all = await Promise.all(Array.from({ length: 12 }, (_, n) => send({ p_ip_hash: `c${n}`, p_contact: `346111111${10 + n}` })));
    assert.equal(all.filter((v) => v === "ok").length, 7);
    assert.ok(all.includes("busy"));
  });

  test("a los 3 meses deja de verse y se borra; la huella se borra antes", async () => {
    await clean();
    const at = (days: number) => new Date(Date.now() - days * 86400_000).toISOString();
    ok(await admin.from("web_messages").insert([
      { kind: "probar", name: "Antiguo", contact: "a@e.es", created_at: at(93), ip_hash: "a" },
      { kind: "probar", name: "De ayer", contact: "b@e.es", created_at: at(1), ip_hash: "b" },
    ]));
    const seen = ok(await (await as("gestor")).db.from("web_messages").select("name")) as { name: string }[];
    assert.deepEqual(seen.map((m) => m.name), ["De ayer"]);
    ok(await admin.rpc("purge_web_messages"));
    const left = ok(await admin.from("web_messages").select("name, ip_hash")) as { name: string; ip_hash: string | null }[];
    assert.deepEqual(left, [{ name: "De ayer", ip_hash: null }]);
  });
});
