/**
 * 4.63.0 · Buscador de Sorteos → Ventas (lottery_sales_search): referencia, comprador, vendedor y números a la vez,
 * sin tildes ni mayúsculas, y cada uno solo encuentra las ventas que ya podía ver.
 */
import { describe, test, before } from "node:test";
import assert from "node:assert/strict";
import { admin, as, ok, tag } from "./helpers.ts";

type Hit = { id: string; total: number };

describe("buscador de ventas del sorteo", () => {
  let campaignId = "";
  let prefix = "";
  const sales: Record<string, { id: string; reference: string; numbers: number[] }> = {};
  let javiName = "";

  before(async () => {
    const { db } = await as("gestor");
    prefix = Math.random().toString(36).slice(2, 8).toUpperCase();
    const c = ok(await db.from("lottery_campaigns").insert({
      name: tag("Buscador"), year: new Date().getFullYear(), kind: "raffle", lottery_number: null,
      price_cents: 200, total_shares: 60, numbering_mode: "auto", ref_prefix: prefix, status: "active",
    }).select("id").single()) as { id: string };
    campaignId = c.id;
    for (const who of ["dani", "javi"] as const) {
      const { id } = await as(who);
      ok(await db.from("lottery_campaign_sellers").insert({ campaign_id: campaignId, user_id: id }));
    }
    const sell = async (who: "dani" | "javi", buyer: string, quantity: number) => {
      const { db: sdb } = await as(who);
      const s = ok(await sdb.rpc("lottery_register_sale", {
        p_campaign_id: campaignId, p_buyer_name: buyer, p_buyer_phone: String(610000000 + Math.floor(Math.random() * 1e7)), p_buyer_email: null, p_quantity: quantity,
      })) as { id: string; reference: string };
      const nums = ok(await admin.from("lottery_shares").select("share_number").eq("sale_id", s.id).order("share_number")) as { share_number: number }[];
      return { ...s, numbers: nums.map((n) => n.share_number) };
    };
    sales.jose = await sell("dani", "José Muñoz", 2);
    sales.ana = await sell("javi", "Ana Pérez", 1);
    sales.joseba = await sell("javi", "Joseba Ruiz", 1);
    const { id: javiId } = await as("javi");
    javiName = (ok(await admin.from("profiles").select("full_name").eq("id", javiId).single()) as { full_name: string }).full_name;
  });

  const search = async (who: "gestor" | "dani", q: string, extra: Record<string, unknown> = {}) => {
    const { db } = await as(who);
    return ok(await db.rpc("lottery_sales_search", { p_campaign_id: campaignId, p_q: q, ...extra })) as Hit[];
  };
  const ids = (hits: Hit[]) => hits.map((h) => h.id).sort();

  test("sin tildes ni mayúsculas, y con varias palabras tienen que salir todas", async () => {
    assert.deepEqual(ids(await search("gestor", "jose")), [sales.jose.id, sales.joseba.id].sort());
    assert.deepEqual(ids(await search("gestor", "MUNOZ")), [sales.jose.id]);
    assert.deepEqual(ids(await search("gestor", "pérez")), [sales.ana.id]);
    assert.deepEqual(ids(await search("gestor", "jose munoz")), [sales.jose.id]);
    assert.deepEqual(await search("gestor", "jose perez"), []);
  });

  test("por vendedor, número y referencia", async () => {
    const first = javiName.split(/\s+/)[0];
    assert.deepEqual(ids(await search("gestor", first)), [sales.ana.id, sales.joseba.id].sort());
    assert.deepEqual(ids(await search("gestor", String(sales.jose.numbers[1]))).includes(sales.jose.id), true);
    assert.deepEqual(ids(await search("gestor", `jose ${sales.jose.numbers[0]}`)), [sales.jose.id]);
    const seq = sales.ana.reference.split("-").pop()!;
    assert.ok(ids(await search("gestor", String(Number(seq)))).includes(sales.ana.id), "«7» encuentra la referencia que acaba en 0007");
    assert.deepEqual(ids(await search("gestor", sales.ana.reference.toLowerCase())), [sales.ana.id]);
    // El año de la referencia no hace que salgan todas
    assert.deepEqual(await search("gestor", String(new Date().getFullYear()).slice(2)).then((h) => h.length < 3), true);
  });

  test("con filtros, total para paginar y el orden de la más nueva a la más antigua", async () => {
    const hits = await search("gestor", "jose", { p_limit: 1 });
    assert.equal(hits.length, 1);
    assert.equal(Number(hits[0].total), 2);
    assert.equal(hits[0].id, sales.joseba.id);
    const { id: daniId } = await as("dani");
    assert.deepEqual(ids(await search("gestor", "jose", { p_seller_id: daniId })), [sales.jose.id]);
    assert.deepEqual(await search("gestor", "jose", { p_status: "paid" }), []);
  });

  test("un vendedor sin permiso de Sorteos solo encuentra sus ventas", async () => {
    assert.deepEqual(ids(await search("dani", "jose")), [sales.jose.id]);
  });
});
