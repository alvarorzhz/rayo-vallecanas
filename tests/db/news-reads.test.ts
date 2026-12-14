/**
 * 4.68.0 · Lectores de La Voz: cada uno apunta su lectura (una fila por persona y artículo, solo publicados)
 * y solo el superadministrador ve quién ha leído qué.
 */
import { after, describe, test } from "node:test";
import assert from "node:assert/strict";
import { admin, as, ok, tag } from "./helpers.ts";

const made: string[] = [];
after(async () => { if (made.length) await admin.from("news_articles").delete().in("id", made); });

describe("lectores de La Voz", () => {
  test("se apunta una vez por persona, solo publicados, y solo lo ve el superadmin", async () => {
    const [sup, gestor, dani] = await Promise.all([as("superadmin"), as("gestor"), as("dani")]);
    const now = new Date().toISOString();
    const pub = ok(await admin.from("news_articles").insert({ kind: "comunicado", title: tag("Lectores"), status: "published", published_at: now }).select("id").single()) as { id: string };
    const draft = ok(await admin.from("news_articles").insert({ kind: "comunicado", title: tag("Borrador") }).select("id").single()) as { id: string };
    made.push(pub.id, draft.id);

    for (const who of [dani, dani, gestor]) ok(await who.db.rpc("mark_news_read", { p_article: pub.id }));
    ok(await dani.db.rpc("mark_news_read", { p_article: draft.id }));

    const rows = ok(await sup.db.from("news_reads").select("user_id, article_id").in("article_id", made)) as { user_id: string; article_id: string }[];
    assert.equal(rows.length, 2, "dos personas, el borrador no cuenta");
    assert.deepEqual(new Set(rows.map((r) => r.user_id)), new Set([dani.id, gestor.id]));

    for (const who of [gestor, dani]) {
      const seen = ok(await who.db.from("news_reads").select("user_id").in("article_id", made)) as unknown[];
      assert.equal(seen.length, 0, "ni gestores ni jugadores lo ven");
    }
    const ins = await dani.db.from("news_reads").insert({ article_id: pub.id, user_id: gestor.id });
    assert.ok(ins.error, "nadie escribe a mano");
  });
});
