/** 5.22.0 · Visitas de la web: solo suma el servidor, solo páginas de verdad y solo las lee el superadministrador. */
import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import { admin, as, ok, rejects, tag } from "./helpers.ts";

const source = `prueba-${Date.now()}.test`;
let slug = "", id = "";
before(async () => {
  const a = ok(await admin.from("news_articles").insert({ kind: "comunicado", title: tag("Visitas"), status: "published", published_at: new Date().toISOString(), is_public: true, public_slug: `visitas-${Date.now()}` }).select("id, public_slug").single()) as { id: string; public_slug: string };
  id = a.id; slug = a.public_slug;
});
after(async () => {
  await admin.from("web_visits").delete().eq("source", source);
  await admin.from("news_articles").delete().eq("id", id);
});
const visit = (p_page: string, p_entry: boolean, p_new: boolean, p_device = "movil") => ({ p_page, p_source: source, p_device, p_entry, p_new });

describe("visitas de la web", () => {
  test("suma páginas, visitas y personas; lo inventado no cuenta", async () => {
    for (const v of [visit("club", true, true), visit("club", true, false), visit("club", false, false), visit(slug, false, false), visit("no-existe", true, true), visit("club", true, true, "nevera")]) ok(await admin.rpc("track_web_visit", v));
    const sup = await as("superadmin");
    const rows = ok(await sup.db.from("web_visits").select("page, views, visits, people").eq("source", source).order("views", { ascending: false }));
    assert.deepEqual(rows, [{ page: "club", views: 3, visits: 2, people: 1 }, { page: slug, views: 1, visits: 0, people: 0 }]);
  });

  test("ni gestores ni jugadores las ven, y nadie las escribe a mano", async () => {
    for (const who of ["gestor", "dani"] as const) {
      const { db } = await as(who);
      assert.deepEqual(ok(await db.from("web_visits").select("day").eq("source", source)), []);
    }
    const sup = await as("superadmin");
    await rejects(sup.db.rpc("track_web_visit", visit("club", true, true)), /permission denied/);
    assert.ok((await sup.db.from("web_visits").insert({ day: "2026-12-24", page: "club", source, device: "movil" })).error);
  });
});
