/**
 * 4.45.0 · Vendedores sin acceso (un bar patrocinador que vende papeletas impresas):
 * alta, números reservados, ventas apuntadas por un gestor sin teléfono, anular y devolver.
 */
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { admin, as, ok, rejects, tag } from "./helpers.ts";

const YEAR = new Date().getFullYear();

async function campaign(mode: "auto" | "manual" | "booklet", shares = 20) {
  const { db } = await as("gestor");
  const c = ok(await db.from("lottery_campaigns").insert({
    name: tag("Papeletas"), year: YEAR, kind: "raffle", lottery_number: null, price_cents: 200, total_shares: shares,
    numbering_mode: mode, ref_prefix: Math.random().toString(36).slice(2, 8).toUpperCase(), status: "active",
  }).select("id").single()) as { id: string };
  const { id: dani } = await as("dani");
  ok(await db.from("lottery_campaign_sellers").insert({ campaign_id: c.id, user_id: dani }));
  return c.id;
}

/** Como lo hace la app: el servidor crea el usuario bloqueado y el gestor lo marca como externo. */
async function externalSeller(campaignId: string, name = "Bar de prueba") {
  const { data, error } = await admin.auth.admin.createUser({
    email: `vendedor-${crypto.randomUUID()}@externos.invalid`, password: crypto.randomUUID(), email_confirm: true, ban_duration: "876000h",
  });
  if (error) throw error;
  const { db } = await as("gestor");
  ok(await db.rpc("lottery_setup_external_seller", { p_profile_id: data.user.id, p_name: name, p_phone: null, p_sponsor_id: null, p_campaign_id: campaignId }));
  return data.user.id;
}

async function booklet(campaignId: string, sellerId: string, from: number, to: number) {
  const { db } = await as("gestor");
  return ok(await db.from("lottery_booklets").insert({ campaign_id: campaignId, seller_id: sellerId, from_number: from, to_number: to }).select("id").single()) as { id: string };
}

async function statusOf(campaignId: string) {
  const rows = ok(await admin.from("lottery_shares").select("share_number, status").eq("campaign_id", campaignId).order("share_number")) as { share_number: number; status: string }[];
  return Object.fromEntries(rows.map((r) => [r.share_number, r.status]));
}

function externalSale(campaignId: string, sellerId: string, numbers: number[], extra: Record<string, unknown> = {}) {
  return as("gestor").then(({ db }) => db.rpc("lottery_register_sale", {
    p_campaign_id: campaignId, p_buyer_name: "Venta en el bar", p_buyer_phone: null, p_buyer_email: null,
    p_quantity: numbers.length, p_share_numbers: numbers, p_paid_cents: numbers.length * 200, p_seller_id: sellerId, ...extra,
  }));
}

describe("vendedores sin acceso", () => {
  test("el alta deja el usuario sin acceso y apuntado como externo", async () => {
    const c = await campaign("manual");
    const ext = await externalSeller(c, "Bar El Barrio");
    const p = ok(await admin.from("profiles").select("full_name, active").eq("id", ext).single()) as { full_name: string; active: boolean };
    assert.deepEqual(p, { full_name: "Bar El Barrio", active: false });
    assert.ok(ok(await admin.from("lottery_external_sellers").select("profile_id").eq("profile_id", ext).maybeSingle()));
    assert.ok(ok(await admin.from("lottery_campaign_sellers").select("user_id").eq("campaign_id", c).eq("user_id", ext).maybeSingle()));
  });

  test("no se puede convertir en externo a un compañero ni lo puede hacer un jugador", async () => {
    const { id: dani } = await as("dani");
    const { db } = await as("gestor");
    await rejects(db.rpc("lottery_setup_external_seller", { p_profile_id: dani, p_name: "Dani" }), /no se puede convertir/);
    const { db: asDani } = await as("dani");
    await rejects(asDani.rpc("lottery_setup_external_seller", { p_profile_id: dani, p_name: "Dani" }), /permiso/);
    const p = ok(await admin.from("profiles").select("active").eq("id", dani).single()) as { active: boolean };
    assert.equal(p.active, true);
  });

  test("su talonario reserva los números: nadie más los vende, ni a mano ni en automático", async () => {
    const c = await campaign("manual", 10);
    const ext = await externalSeller(c);
    await booklet(c, ext, 1, 5);
    const st = await statusOf(c);
    assert.deepEqual([1, 2, 3, 4, 5].map((n) => st[n]), Array(5).fill("reserved"));
    const { db } = await as("dani");
    await rejects(db.rpc("lottery_register_sale", { p_campaign_id: c, p_buyer_name: "X", p_buyer_phone: "600111222", p_buyer_email: null, p_quantity: 1, p_share_numbers: [3] }), /reservado: 3/);

    const auto = await campaign("auto", 8);
    const ext2 = await externalSeller(auto);
    await booklet(auto, ext2, 1, 3);
    const s = ok(await db.rpc("lottery_register_sale", { p_campaign_id: auto, p_buyer_name: "X", p_buyer_phone: "600111223", p_buyer_email: null, p_quantity: 2 })) as { id: string };
    const nums = (ok(await admin.from("lottery_shares").select("share_number").eq("sale_id", s.id).order("share_number")) as { share_number: number }[]).map((r) => r.share_number);
    assert.deepEqual(nums, [4, 5]);
  });

  test("el gestor apunta lo vendido sin teléfono; fuera de su talonario no vale", async () => {
    const c = await campaign("booklet", 10);
    const ext = await externalSeller(c);
    await booklet(c, ext, 1, 5);
    const sale = ok(await externalSale(c, ext, [2, 4])) as { quantity: number; paid_cents: number; seller_id: string; payment_status: string };
    assert.equal(sale.quantity, 2);
    assert.equal(sale.seller_id, ext);
    assert.equal(sale.payment_status, "paid");
    await rejects(externalSale(c, ext, [7]), /no son de su talonario: 7/);
    await rejects(externalSale(c, ext, [2]), /ya está vendido: 2/);
    // Las ventas normales siguen pidiendo teléfono o correo
    const { db } = await as("dani");
    await rejects(db.rpc("lottery_register_sale", { p_campaign_id: c, p_buyer_name: "X", p_buyer_phone: null, p_buyer_email: null, p_quantity: 1 }), /teléfono o un correo/);
    // Y un jugador no puede apuntar ventas del bar
    await rejects(db.rpc("lottery_register_sale", { p_campaign_id: c, p_buyer_name: "X", p_buyer_phone: null, p_buyer_email: null, p_quantity: 1, p_share_numbers: [3], p_seller_id: ext }), /directiva/);
  });

  test("anular una venta suya devuelve los números a su reserva; devolver el talonario los deja libres", async () => {
    const c = await campaign("manual", 10);
    const ext = await externalSeller(c);
    const b = await booklet(c, ext, 1, 4);
    const sale = ok(await externalSale(c, ext, [1, 2])) as { id: string };
    const { db } = await as("gestor");
    ok(await db.rpc("lottery_cancel_sale", { p_sale_id: sale.id, p_reason: "prueba" }));
    assert.equal((await statusOf(c))[1], "reserved");
    ok(await externalSale(c, ext, [1]));
    const freed = ok(await db.rpc("lottery_release_booklet", { p_id: b.id })) as number;
    assert.equal(freed, 3);
    const st = await statusOf(c);
    assert.deepEqual([1, 2, 3, 4].map((n) => st[n]), ["sold", "available", "available", "available"]);
    await rejects(db.rpc("lottery_release_booklet", { p_id: b.id }), /ya se devolvió/);
    await rejects(db.rpc("lottery_update_booklet", { p_id: b.id, p_seller_id: ext, p_from: 1, p_to: 6 }), /no se cambian/);
    // Lo devuelto ya lo puede vender cualquiera
    const { db: dani } = await as("dani");
    ok(await dani.rpc("lottery_register_sale", { p_campaign_id: c, p_buyer_name: "X", p_buyer_phone: "600111224", p_buyer_email: null, p_quantity: 1, p_share_numbers: [3] }));
  });

  test("quitar su talonario sin ventas deja libres los números", async () => {
    const c = await campaign("manual", 6);
    const ext = await externalSeller(c);
    const b = await booklet(c, ext, 2, 3);
    const { db } = await as("gestor");
    ok(await db.rpc("lottery_delete_booklet", { p_id: b.id }));
    const st = await statusOf(c);
    assert.deepEqual([st[2], st[3]], ["available", "available"]);
  });

  test("no se le reserva un rango con números ya vendidos", async () => {
    const c = await campaign("manual", 6);
    const { db } = await as("dani");
    ok(await db.rpc("lottery_register_sale", { p_campaign_id: c, p_buyer_name: "X", p_buyer_phone: "600111225", p_buyer_email: null, p_quantity: 1, p_share_numbers: [2] }));
    const ext = await externalSeller(c);
    const { db: g } = await as("gestor");
    await rejects(g.from("lottery_booklets").insert({ campaign_id: c, seller_id: ext, from_number: 1, to_number: 3 }), /ya vendidos o reservados: 2/);
  });

  test("4.45.1 · la web pública enseña sus números como «En venta en …», no como libres", async () => {
    const c = await campaign("manual", 10);
    const ext = await externalSeller(c, "Bar Público");
    await booklet(c, ext, 3, 5);
    const slug = `prueba-${Math.random().toString(36).slice(2, 10)}`;
    ok(await admin.from("lottery_campaigns").update({ public_enabled: true, public_slug: slug }).eq("id", c));
    ok(await admin.from("lottery_shares").update({ status: "reserved" }).eq("campaign_id", c).eq("share_number", 9));
    const pub = ok(await admin.rpc("raffle_public", { p_slug: slug })) as { reserved: { seller: string | null; numbers: number[] }[] };
    assert.deepEqual(pub.reserved, [{ seller: "Bar Público", numbers: [3, 4, 5] }, { seller: null, numbers: [9] }]);
  });
});
