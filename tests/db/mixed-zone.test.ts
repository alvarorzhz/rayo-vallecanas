/**
 * 5.42.0 · Zona mixta: contesta solo el preguntado, nadie cambia las palabras de otro, la redacción quita y
 * solo el superadministrador saca una respuesta a la web.
 */
import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import { createClient } from "@supabase/supabase-js";
import { admin, as, ok, rejects, tag, URL_ } from "./helpers.ts";

type Row = { id: string; answer: string | null; status: string; web: boolean; hidden: boolean };
const anon = createClient(URL_, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, { auth: { persistSession: false } });
const slug = `zona-${Date.now()}`;
let match = "", rival = "", article = "", dani = "", javi = "", q = "";

const row = async () => ok(await admin.from("mixed_zone").select("id, answer, status, web, hidden").eq("id", q).single()) as Row;
const web = async () => ok(await anon.rpc("news_public_zone", { p_slugs: [slug] })) as { name: string; answer: string }[];

before(async () => {
  rival = (ok(await admin.from("rivals").insert({ name: tag("Zona") }).select("id").single()) as { id: string }).id;
  match = (ok(await admin.from("matches").insert({ rival_id: rival, match_date: "2026-12-20", is_home: true, status: "played", goals_for: 1, goals_against: 0 }).select("id").single()) as { id: string }).id;
  const [d, j] = await Promise.all([as("dani"), as("javi")]);
  dani = (ok(await admin.from("players").select("id").eq("user_id", d.id).single()) as { id: string }).id;
  javi = (ok(await admin.from("players").select("id").eq("user_id", j.id).single()) as { id: string }).id;
  article = (ok(await admin.from("news_articles").insert({ kind: "cronica", title: tag("Zona"), status: "published", published_at: new Date().toISOString(), match_id: match, is_public: true, public_slug: slug }).select("id").single()) as { id: string }).id;
  q = (ok(await admin.from("mixed_zone").insert({ match_id: match, player_id: dani, question: "¿Qué tal?" }).select("id").single()) as { id: string }).id;
});
after(async () => {
  if (article) await admin.from("news_articles").delete().eq("id", article);
  if (match) await admin.from("matches").delete().eq("id", match);
  if (rival) await admin.from("rivals").delete().eq("id", rival);
});

describe("zona mixta", () => {
  test("mientras no contesta, solo la ven él y la redacción", async () => {
    const [d, j, s] = await Promise.all([as("dani"), as("javi"), as("superadmin")]);
    const seen = async (db: typeof d.db) => (ok(await db.from("mixed_zone").select("id").eq("id", q)) as unknown[]).length;
    assert.deepEqual([await seen(d.db), await seen(j.db), await seen(s.db)], [1, 0, 1]);
    assert.equal(((await anon.from("mixed_zone").select("id").eq("id", q)).data ?? []).length, 0);
  });

  test("contesta solo él, en 140 letras, y se guarda en una línea", async () => {
    const [d, j, s] = await Promise.all([as("dani"), as("javi"), as("superadmin")]);
    await rejects(j.db.rpc("answer_mixed_zone", { p_id: q, p_answer: "Yo por él" }), /no es para ti/);
    await rejects(s.db.rpc("answer_mixed_zone", { p_id: q, p_answer: "Yo por él" }), /no es para ti/);
    await rejects(d.db.rpc("answer_mixed_zone", { p_id: q, p_answer: "a".repeat(141) }), /140/);
    assert.ok((await anon.rpc("answer_mixed_zone", { p_id: q, p_answer: "Hola" })).error);
    assert.equal(ok(await d.db.rpc("answer_mixed_zone", { p_id: q, p_answer: "  Si entra,\n me retiro " })), "answered");
    assert.equal((await row()).answer, "Si entra, me retiro");
    assert.equal((ok(await j.db.from("mixed_zone").select("answer").eq("id", q)) as unknown[]).length, 1, "contestada, la ve el equipo");
  });

  test("nadie escribe a mano ni cambia lo que dijo otro", async () => {
    const [d, s] = await Promise.all([as("dani"), as("superadmin")]);
    for (const who of [d, s]) assert.ok((await who.db.from("mixed_zone").update({ answer: "Otra cosa" }).eq("id", q)).error);
    assert.ok((await d.db.from("mixed_zone").insert({ match_id: match, player_id: javi, question: "¿Y tú?", asked_by: d.id })).error);
    assert.ok((await s.db.from("mixed_zone").insert({ match_id: match, player_id: javi, question: "¿Y tú?", asked_by: s.id, status: "answered", answer: "Inventada" })).error);
    await s.db.from("mixed_zone").delete().eq("id", q);
    assert.equal((await row()).answer, "Si entra, me retiro", "lo contestado no se borra: se quita de la crónica");
  });

  test("a la web solo con el visto bueno del superadministrador, y se pierde si cambia la respuesta", async () => {
    const [d, s, g] = await Promise.all([as("dani"), as("superadmin"), as("gestor")]);
    assert.deepEqual(await web(), []);
    const mine = { p_id: q, p_answer: "Si entra, me retiro", p_hidden: false, p_web: true };
    await rejects(d.db.rpc("review_mixed_zone", mine), /permiso/);
    await rejects(g.db.rpc("review_mixed_zone", mine), /permiso|superadministrador/);
    await rejects(s.db.rpc("review_mixed_zone", { ...mine, p_answer: "Lo que leí antes" }), /léela otra vez/);
    ok(await s.db.rpc("review_mixed_zone", mine));
    const out = await web();
    assert.deepEqual(out.map((x) => x.answer), ["Si entra, me retiro"]);
    assert.deepEqual(Object.keys(out[0]).sort(), ["answer", "name", "question", "slug"], "ni ids ni nombre completo");
    ok(await d.db.rpc("answer_mixed_zone", { p_id: q, p_answer: "Lo he pensado mejor" }));
    assert.deepEqual(await web(), []);
  });

  test("lo que se quita no lo ve el equipo ni la web", async () => {
    const [j, s] = await Promise.all([as("javi"), as("superadmin")]);
    ok(await s.db.rpc("review_mixed_zone", { p_id: q, p_answer: "Lo he pensado mejor", p_hidden: true, p_web: true }));
    assert.equal((ok(await j.db.from("mixed_zone").select("id").eq("id", q)) as unknown[]).length, 0);
    assert.equal((await row()).web, false);
  });

  test("«Hoy no hablo» y, pasado el plazo, ya no se contesta", async () => {
    const d = await as("dani");
    assert.equal(ok(await d.db.rpc("answer_mixed_zone", { p_id: q, p_answer: null })), "declined");
    assert.equal((await row()).answer, null);
    ok(await admin.from("mixed_zone").update({ closes_at: new Date(Date.now() - 1000).toISOString() }).eq("id", q).select("id"));
    await rejects(d.db.rpc("answer_mixed_zone", { p_id: q, p_answer: "Tarde" }), /cerrado/);
  });
});
