import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { SaleRow } from "@/components/lottery/sales-table";

const SALE_COLUMNS = "id, reference, quantity, total_cents, paid_cents, payment_status, created_at, seller_id, buyer:buyers!inner(full_name)";

/**
 * Ventas con nombre del comprador y del vendedor (RLS limita lo que cada uno ve).
 * 4.63.0 · Con `q` busca la base de datos (lottery_sales_search): referencia, comprador, vendedor y números de la venta
 * a la vez, sin tildes ni mayúsculas. Antes era o la referencia (con cifras) o el comprador, y «Jose» no daba con «José».
 */
export async function fetchSales(
  supabase: SupabaseClient,
  opts: { campaignId?: string; sellerId?: string; status?: string; q?: string; limit?: number; offset?: number },
) {
  const limit = opts.limit ?? 50;
  const from = opts.offset ?? 0;
  const term = (opts.q ?? "").trim().slice(0, 60);
  let data: unknown[] | null;
  let count: number | null;
  if (term && opts.campaignId) {
    const { data: hits, error } = await supabase.rpc("lottery_sales_search", {
      p_campaign_id: opts.campaignId,
      p_q: term,
      p_status: opts.status || null,
      p_seller_id: opts.sellerId || null,
      p_limit: limit,
      p_offset: from,
    });
    if (error) throw error;
    const found = (hits ?? []) as { id: string; total: number }[];
    count = found.length ? Number(found[0].total) : 0;
    if (!found.length) {
      // Pasada la última página no vuelve ninguna fila (ni el total): se cuenta aparte para que el paginador no se pierda
      if (from > 0) {
        const { data: all } = await supabase.rpc("lottery_sales_search", { p_campaign_id: opts.campaignId, p_q: term, p_status: opts.status || null, p_seller_id: opts.sellerId || null, p_limit: 1, p_offset: 0 });
        count = Number((all as { total: number }[] | null)?.[0]?.total ?? 0);
      }
      data = [];
    } else {
      const order = new Map(found.map((h, i) => [h.id, i]));
      const res = await supabase.from("lottery_sales").select(SALE_COLUMNS).in("id", found.map((h) => h.id));
      data = ((res.data ?? []) as { id: string }[]).sort((a, b) => order.get(a.id)! - order.get(b.id)!);
    }
  } else {
    let q = supabase
      .from("lottery_sales")
      .select(SALE_COLUMNS, { count: "exact" })
      .order("created_at", { ascending: false });
    if (opts.campaignId) q = q.eq("campaign_id", opts.campaignId);
    if (opts.sellerId) q = q.eq("seller_id", opts.sellerId);
    if (opts.status) q = q.eq("payment_status", opts.status);
    q = q.range(from, from + limit - 1);
    ({ data, count } = await q);
  }
  const rows = (data ?? []) as unknown as (SaleRow & { seller_id: string })[];

  const ids = [...new Set(rows.map((r) => r.seller_id))];
  if (ids.length) {
    const { data: people } = await supabase.from("member_directory").select("id, full_name").in("id", ids);
    const names = new Map((people ?? []).map((p) => [p.id, p.full_name]));
    rows.forEach((r) => (r.seller_name = names.get(r.seller_id) ?? "—"));
  }
  return { rows, count: count ?? 0 };
}

export type NumberRow = {
  share_number: number;
  status: "available" | "reserved" | "sold" | "voided";
  sale_id: string | null;
  reference: string | null;
  buyer_name: string | null;
  buyer_phone: string | null;
  seller_name: string | null;
};

/** Números de una campaña con comprador y vendedor (para rifas, sorteo y Excel). */
export async function fetchNumbers(
  supabase: SupabaseClient,
  campaignId: string,
  opts: { from?: number; to?: number; only?: number } = {},
): Promise<NumberRow[]> {
  const rows: NumberRow[] = [];
  const PAGE = 1000;
  for (let offset = 0; ; offset += PAGE) {
    let q = supabase
      .from("lottery_shares")
      .select("share_number, status, sale_id, sale:lottery_sales(reference, seller_id, buyer:buyers(full_name, phone))")
      .eq("campaign_id", campaignId)
      .order("share_number")
      .range(offset, offset + PAGE - 1);
    if (opts.only !== undefined) q = q.eq("share_number", opts.only);
    if (opts.from !== undefined) q = q.gte("share_number", opts.from);
    if (opts.to !== undefined) q = q.lte("share_number", opts.to);
    const { data, error } = await q;
    if (error) throw error;
    const page = (data ?? []) as unknown as {
      share_number: number;
      status: NumberRow["status"];
      sale_id: string | null;
      sale: { reference: string; seller_id: string; buyer: { full_name: string; phone: string | null } | null } | null;
    }[];
    for (const r of page)
      rows.push({
        share_number: r.share_number,
        status: r.status,
        sale_id: r.sale_id,
        reference: r.sale?.reference ?? null,
        buyer_name: r.sale?.buyer?.full_name ?? null,
        buyer_phone: r.sale?.buyer?.phone ?? null,
        seller_name: r.sale?.seller_id ?? null, // se sustituye por el nombre abajo
      });
    if (page.length < PAGE) break;
  }
  const ids = [...new Set(rows.map((r) => r.seller_name).filter(Boolean))] as string[];
  if (ids.length) {
    const { data: people } = await supabase.from("member_directory").select("id, full_name").in("id", ids);
    const names = new Map((people ?? []).map((p) => [p.id, p.full_name as string]));
    rows.forEach((r) => (r.seller_name = r.seller_name ? names.get(r.seller_name) ?? "—" : null));
  }
  return rows;
}

/** 4.30.6 · Números vendidos de una rifa cuya venta todavía no está pagada del todo (entran en el sorteo igual). */
export async function fetchUnpaidNumbers(supabase: SupabaseClient, campaignId: string): Promise<number[]> {
  const { data, error } = await supabase
    .from("lottery_shares")
    .select("share_number, sale:lottery_sales!inner(payment_status)")
    .eq("campaign_id", campaignId)
    .eq("status", "sold")
    .neq("sale.payment_status", "paid")
    .order("share_number");
  if (error) throw error;
  return (data ?? []).map((r) => r.share_number as number);
}
