"use server";
import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { lotteryManagers, sendPush } from "@/lib/push/push";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { euros, parseEuros, parseRanges, phoneE164 } from "@/lib/comun/format";
import { loadReceipt } from "@/lib/loteria/receipt-data";
import { fetchUnpaidNumbers } from "@/lib/loteria/queries";
import { receiptText } from "@/lib/loteria/receipt";
import { sendReceiptEmail, sendReceiptWhatsApp } from "@/lib/loteria/notify";
import { logDbError, must } from "@/lib/comun/db-result";

export type ActionState = { error?: string; ok?: string } | undefined;

const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const errMsg = (e: unknown) =>
  e instanceof Error ? e.message : typeof e === "object" && e && "message" in e ? String((e as { message: string }).message) : String(e);

/** 4.38.3 · La rifa pública se guarda hecha 2 min: lo que cambia lo que ve el comprador la renueva al momento. */
function refreshPublic() {
  revalidatePath("/rifa", "layout");
}

// ---------------------------------------------------------------- Campañas
function campaignFromForm(f: FormData) {
  const kind = str(f, "kind") === "raffle" ? "raffle" : "lottery";
  const lottery_number = kind === "raffle" ? null : str(f, "lottery_number").padStart(5, "0");
  if (lottery_number !== null && !/^\d{5}$/.test(lottery_number)) throw new Error("El número de lotería debe tener 5 cifras");
  const total_shares = Number(str(f, "total_shares"));
  if (!Number.isInteger(total_shares) || total_shares < 1) throw new Error("Número de participaciones no válido");
  const price_cents = parseEuros(f.get("price"));
  if (price_cents <= 0) throw new Error("Indica el precio de la participación");
  const played_cents = kind === "raffle" ? 0 : parseEuros(f.get("played"));
  const donation_cents = kind === "raffle" ? 0 : parseEuros(f.get("donation"));
  if (played_cents && played_cents + donation_cents > price_cents)
    throw new Error("Importe jugado + donativo no puede superar el precio");
  const name = str(f, "name");
  if (!name) throw new Error("Pon un nombre a la campaña");
  return {
    kind,
    name,
    year: Number(str(f, "year")),
    lottery_number,
    draw_type: str(f, "draw_type") || (kind === "raffle" ? "Rifa" : "Sorteo Extraordinario de Navidad"),
    draw_date: str(f, "draw_date") || null,
    price_cents,
    played_cents,
    donation_cents,
    total_shares,
    numbering_mode: str(f, "numbering_mode") || "auto",
    ref_prefix: (str(f, "ref_prefix") || "RV").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6) || "RV",
    notes: str(f, "notes") || null,
    prize_text: kind === "raffle" ? str(f, "prize_text").slice(0, 300) || null : null,
    public_purpose: kind === "raffle" ? str(f, "public_purpose").slice(0, 600) || null : null,
    // 4.42.0 · Casilla «Llevar la recaudación a Finanzas» (marcada salvo que se quite)
    to_finances: f.get("to_finances") === "1",
  };
}

export async function createCampaign(_: ActionState, f: FormData): Promise<ActionState> {
  let id: string;
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.from("lottery_campaigns").insert(campaignFromForm(f)).select("id").single();
    if (error) throw error;
    id = data.id;
  } catch (e) {
    return { error: errMsg(e) };
  }
  revalidatePath("/loteria");
  redirect(`/loteria/${id}`);
}

export async function updateCampaign(id: string, _: ActionState, f: FormData): Promise<ActionState> {
  try {
    const supabase = await createClient();
    const { error } = await supabase.from("lottery_campaigns").update(campaignFromForm(f)).eq("id", id);
    if (error) throw error;
  } catch (e) {
    return { error: errMsg(e) };
  }
  refreshPublic();
  revalidatePath(`/loteria/${id}`);
  redirect(`/loteria/${id}`);
}

// ---------------------------------------------------------------- Archivar / eliminar (solo superadmin)
export async function archiveCampaign(id: string, archive: boolean) {
  const supabase = await createClient();
  const patch: Record<string, unknown> = { archived_at: archive ? new Date().toISOString() : null };
  if (archive) {
    const { data } = await supabase.from("lottery_campaigns").select("status").eq("id", id).single();
    if (data?.status === "active") patch.status = "closed";
  }
  const { error } = await supabase.from("lottery_campaigns").update(patch).eq("id", id);
  if (error) throw new Error(error.message);
  refreshPublic();
  revalidatePath(`/loteria/${id}`);
  revalidatePath("/loteria");
  revalidatePath("/");
}

export async function deleteCampaign(id: string, _: ActionState, f: FormData): Promise<ActionState> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("lottery_delete_campaign", { p_campaign_id: id, p_confirm_name: str(f, "confirm_name") });
  if (error) return { error: errMsg(error) };
  refreshPublic();
  revalidatePath("/loteria");
  revalidatePath("/");
  redirect("/loteria?eliminada=1");
}

export async function setCampaignStatus(id: string, status: string) {
  const supabase = await createClient();
  const { data: c, error } = await supabase.from("lottery_campaigns").update({ status }).eq("id", id).select("name").single();
  if (error) throw new Error(error.message);
  if (status === "active") {
    after(async () => {
      const { data: sellers } = await supabase.from("lottery_campaign_sellers").select("user_id").eq("campaign_id", id);
      await sendPush((sellers ?? []).map((r) => r.user_id), {
        title: "¡Ya puedes vender! 🎟️",
        body: `${c.name} está abierta. Entra y registra tus ventas.`,
        url: `/loteria/${id}`,
        tag: `campaign-${id}`,
      });
    });
  }
  refreshPublic();
  revalidatePath(`/loteria/${id}`);
  revalidatePath("/loteria");
}

// ---------------------------------------------------------------- Página pública de la rifa
const slugify = (t: string) =>
  t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 40).replace(/^-+|-+$/g, "") || "rifa";

export async function setRafflePublic(id: string, enabled: boolean) {
  const supabase = await createClient();
  const { data: c, error: e1 } = await supabase.from("lottery_campaigns").select("name, kind, public_slug").eq("id", id).single();
  if (e1 || !c) throw new Error(e1?.message ?? "Campaña no encontrada");
  if (c.kind !== "raffle") throw new Error("Solo las rifas tienen página pública");
  const patch: Record<string, unknown> = { public_enabled: enabled };
  // Enlace estable: se crea la primera vez y no cambia aunque se apague y se vuelva a encender.
  if (enabled && !c.public_slug) {
    const rnd = Array.from(crypto.getRandomValues(new Uint8Array(3)), (b) => b.toString(36).padStart(2, "0")).join("").slice(0, 5);
    patch.public_slug = `${slugify(c.name)}-${rnd}`;
  }
  const { error } = await supabase.from("lottery_campaigns").update(patch).eq("id", id);
  if (error) throw new Error(error.message);
  refreshPublic();
  revalidatePath(`/loteria/${id}`);
}

export async function setWinningPrize(id: string, _: ActionState, f: FormData): Promise<ActionState> {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("lottery_campaigns")
      .update({ winning_prize_cents: parseEuros(f.get("prize")), status: "drawn" })
      .eq("id", id)
      .select("id");
    if (error) throw error;
    if (!data?.length) throw new Error("No tienes permiso para cambiar este sorteo");
  } catch (e) {
    return { error: errMsg(e) }; // 5.47.3 · un importe mal escrito se dice en el formulario, no con la pantalla de fallo
  }
  refreshPublic();
  revalidatePath(`/loteria/${id}`);
}

export async function drawRaffle(id: string, _: ActionState, f: FormData): Promise<ActionState> {
  try {
    const manual = str(f, "mode") === "random" ? "" : str(f, "number");
    if (str(f, "mode") === "manual" && !manual) throw new Error("Escribe el número ganador o pulsa «Sortear al azar»");
    const supabase = await createClient();
    // 4.30.6 · Con números vendidos sin cobrar hay que confirmar que entran
    if (str(f, "unpaid_ok") !== "1" && (await fetchUnpaidNumbers(supabase, id)).length)
      throw new Error("Hay números vendidos sin pagar: marca que entran en el sorteo o cóbralos antes");
    const { data, error } = await supabase.rpc("lottery_draw_winner", {
      p_campaign_id: id,
      p_number: manual ? Number(manual) : null,
    });
    if (error) throw error;
    const w = (data as { winning_number: number; buyer_name: string | null }[])[0];
    after(() => announceWinner(id, w.winning_number, w.buyer_name));
    refreshPublic();
    revalidatePath(`/loteria/${id}`);
    return { ok: `Número ganador: ${w.winning_number}${w.buyer_name ? ` · ${w.buyer_name}` : " · no estaba vendido"}` };
  } catch (e) {
    return { error: errMsg(e) };
  }
}

/** Dirección pública de las fotos de entrega de una rifa (solo se aceptan las de su carpeta). */
const deliveryPhotoBase = (id: string) => `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/raffle-photos/${id}/`;

/** 4.51.0 · Marca el premio de la rifa como entregado, con la foto de la entrega si se ha subido. */
export async function markPrizeDelivered(id: string, photoUrl: string | null): Promise<ActionState> {
  try {
    if (photoUrl && (!photoUrl.startsWith(deliveryPhotoBase(id)) || photoUrl.length > 500)) throw new Error("La foto no es válida");
    const supabase = await createClient();
    const { data, error } = await supabase.from("lottery_campaigns")
      .update({ prize_delivered_at: new Date().toISOString(), prize_photo_url: photoUrl }).eq("id", id).select("id");
    if (error) throw error;
    if (!data?.length) throw new Error("No tienes permiso para cambiar esta rifa");
    refreshPublic();
    revalidatePath(`/loteria/${id}`);
    return { ok: "Premio entregado" };
  } catch (e) {
    return { error: errMsg(e) };
  }
}

/** 4.51.0 · Deshace «Premio entregado» (y borra la foto). */
export async function undoPrizeDelivered(id: string): Promise<ActionState> {
  try {
    const supabase = await createClient();
    const { data: c } = await supabase.from("lottery_campaigns").select("prize_photo_url").eq("id", id).single();
    const { data, error } = await supabase.from("lottery_campaigns").update({ prize_delivered_at: null, prize_photo_url: null }).eq("id", id).select("id");
    if (error) throw error;
    if (!data?.length) throw new Error("No tienes permiso para cambiar esta rifa");
    const path = c?.prize_photo_url?.startsWith(deliveryPhotoBase(id)) ? c.prize_photo_url.split("/raffle-photos/")[1] : null;
    if (path) logDbError(await supabase.storage.from("raffle-photos").remove([decodeURIComponent(path)]), "foto de la entrega (borrar)");
    refreshPublic();
    revalidatePath(`/loteria/${id}`);
    return { ok: "Quitado" };
  } catch (e) {
    return { error: errMsg(e) };
  }
}

/**
 * 4.51.0 · Los avisos del número ganador:
 * - Quien gestiona sorteos y los vendedores de la rifa: el número y a quién le ha tocado (como hasta ahora).
 * - Quien vendió el número premiado: uno especial, que abre su venta con el botón para avisar al comprador.
 * - El resto del equipo: el número y quién lo vendió (sin el nombre del comprador), que abre Inicio con el bombo.
 */
async function announceWinner(id: string, number: number, buyer: string | null) {
  const admin = createAdminClient();
  const [{ data: c }, { data: sellers }, { data: share }, { data: people }, managers] = await Promise.all([
    admin.from("lottery_campaigns").select("name").eq("id", id).single(),
    admin.from("lottery_campaign_sellers").select("user_id").eq("campaign_id", id),
    admin.from("lottery_shares").select("sale:lottery_sales!inner(id, seller_id, cancelled_at, seller:profiles!lottery_sales_seller_id_fkey(full_name))")
      .eq("campaign_id", id).eq("share_number", number).eq("status", "sold").maybeSingle(),
    admin.from("profiles").select("id").eq("active", true),
    lotteryManagers(),
  ]);
  const name = c?.name ?? "Rifa";
  const sale = (share?.sale ?? null) as unknown as { id: string; seller_id: string; cancelled_at: string | null; seller: { full_name: string } | null } | null;
  const winSeller = sale && !sale.cancelled_at ? sale : null;
  const sellerFirst = winSeller?.seller?.full_name.split(" ")[0] ?? null;

  if (winSeller) {
    await sendPush([winSeller.seller_id], {
      title: `🎉 ¡Has vendido el número premiado!`,
      body: `${name}: el ${number}${buyer ? ` es de ${buyer}` : ""}. Avísale con un toque desde la venta.`,
      url: `/loteria/venta/${winSeller.id}`,
      tag: `rifa-ganador-${id}`,
    });
  }
  const insiders = [...new Set([...(sellers ?? []).map((r) => r.user_id as string), ...managers])].filter((u) => u !== winSeller?.seller_id);
  await sendPush(insiders, {
    title: `🏆 Número ganador: ${number}`,
    body: `${name}${buyer ? ` · le ha tocado a ${buyer}` : " · el número no estaba vendido"}`,
    url: `/loteria/${id}`,
  });
  const taken = new Set([...insiders, winSeller?.seller_id]);
  await sendPush((people ?? []).map((p) => p.id as string).filter((u) => !taken.has(u)), {
    title: `🏆 ${name}: ¡ha salido el ${number}!`,
    body: winSeller ? `Lo vendió ${sellerFirst}. Mira el bombo en Inicio. ⚡` : "El número no se había vendido. Mira el bombo en Inicio.",
    url: "/",
  });
}

// ---------------------------------------------------------------- Vendedores y talonarios
export async function assignSellers(campaignId: string, f: FormData) {
  const ids = f.getAll("user_id").map(String).filter(Boolean);
  if (!ids.length) return;
  const supabase = await createClient();
  const { error } = await supabase
    .from("lottery_campaign_sellers")
    .upsert(
      ids.map((user_id) => ({ campaign_id: campaignId, user_id })),
      { ignoreDuplicates: true },
    );
  if (error) throw new Error(error.message);
  revalidatePath(`/loteria/${campaignId}/vendedores`);
}

export async function removeSeller(campaignId: string, userId: string): Promise<{ error?: string }> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("lottery_campaign_sellers").delete().eq("campaign_id", campaignId).eq("user_id", userId).select("user_id");
  if (error) return { error: /foreign key|23503/.test(error.message) ? "No se puede quitar: tiene ventas o talonarios en este sorteo" : error.message };
  if (!data?.length) return { error: "No se ha podido quitar: ya no estaba o no tienes permiso" };
  revalidatePath(`/loteria/${campaignId}/vendedores`);
  return {};
}

export async function addBooklet(campaignId: string, _: ActionState, f: FormData): Promise<ActionState> {
  try {
    const supabase = await createClient();
    const { error } = await supabase.from("lottery_booklets").insert({
      campaign_id: campaignId,
      seller_id: str(f, "seller_id"),
      label: str(f, "label") || null,
      from_number: Number(str(f, "from_number")),
      to_number: Number(str(f, "to_number")),
    });
    if (error) throw error;
  } catch (e) {
    return { error: errMsg(e) };
  }
  refreshPublic(); // 4.45.1 · los de un vendedor sin acceso salen reservados en la web
  revalidatePath(`/loteria/${campaignId}/vendedores`);
  return { ok: "Talonario asignado" };
}

// ---------------------------------------------------------------- Participaciones
/** 4.31.1 · Corregir un talonario (rango, vendedor o nombre) sin dejar fuera números ya vendidos. */
export async function updateBooklet(campaignId: string, bookletId: string, _: ActionState, f: FormData): Promise<ActionState> {
  try {
    const supabase = await createClient();
    const { error } = await supabase.rpc("lottery_update_booklet", {
      p_id: bookletId,
      p_seller_id: str(f, "seller_id"),
      p_from: Number(str(f, "from_number")),
      p_to: Number(str(f, "to_number")),
      p_label: str(f, "label") || null,
    });
    if (error) throw error;
  } catch (e) {
    return { error: errMsg(e) };
  }
  revalidatePath(`/loteria/${campaignId}/vendedores`);
  return { ok: "Talonario corregido" };
}

/** 4.31.1 · Quitar un talonario que todavía no tiene números vendidos. */
export async function deleteBooklet(campaignId: string, bookletId: string): Promise<ActionState> {
  try {
    const supabase = await createClient();
    const { error } = await supabase.rpc("lottery_delete_booklet", { p_id: bookletId });
    if (error) throw error;
  } catch (e) {
    return { error: errMsg(e) };
  }
  refreshPublic();
  revalidatePath(`/loteria/${campaignId}/vendedores`);
  return { ok: "Talonario quitado" };
}

export async function setShareStatus(campaignId: string, _: ActionState, f: FormData): Promise<ActionState> {
  try {
    const numbers = parseRanges(str(f, "numbers"));
    if (!numbers.length) throw new Error("Indica qué participaciones");
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("lottery_set_share_status", {
      p_campaign_id: campaignId,
      p_numbers: numbers,
      p_status: str(f, "status"),
    });
    if (error) throw error;
    revalidatePath(`/loteria/${campaignId}/participaciones`);
    return { ok: `${data} participaciones actualizadas (las vendidas no se tocan)` };
  } catch (e) {
    return { error: errMsg(e) };
  }
}

// ---------------------------------------------------------------- Ventas
/** 5.48.0 · El identificador del envío (useSaleAction) y si esa venta ya se guardó en un intento anterior. */
async function saleRequest(supabase: Awaited<ReturnType<typeof createClient>>, f: FormData) {
  const id = str(f, "request_id");
  if (!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)) return { id: null, repeated: false };
  const { data } = must(await supabase.from("lottery_sales").select("id").eq("request_id", id).limit(1), "No se ha podido comprobar la venta");
  return { id, repeated: !!data?.length };
}

export async function registerSale(campaignId: string, _: ActionState, f: FormData): Promise<ActionState> {
  let saleId: string;
  let channel: string;
  let repeated = false;
  try {
    const quantity = Number(str(f, "quantity"));
    const manual = str(f, "share_numbers");
    const numbers = manual ? parseRanges(manual) : null;
    const paidMode = str(f, "paid_mode"); // none | full | partial
    const total = Number(str(f, "unit_price_cents")) * quantity;
    const paid = paidMode === "full" ? total : paidMode === "partial" ? parseEuros(f.get("paid_amount")) : 0;
    channel = str(f, "channel");

    const supabase = await createClient();
    const request = await saleRequest(supabase, f);
    repeated = request.repeated;
    const { data, error } = await supabase.rpc("lottery_register_sale", {
      p_campaign_id: campaignId,
      p_buyer_name: str(f, "buyer_name"),
      p_buyer_phone: str(f, "buyer_phone") || null,
      p_buyer_email: str(f, "buyer_email") || null,
      p_quantity: quantity,
      p_share_numbers: numbers,
      p_paid_cents: paid,
      p_payment_method: str(f, "payment_method") || "cash",
      p_seller_id: str(f, "seller_id") || null,
      p_preferred_channel: channel === "email" || channel === "whatsapp" ? channel : null,
      p_notes: str(f, "notes") || null,
      p_marketing_consent: false,
      p_request_id: request.id,
    });
    if (error) throw error;
    saleId = (data as { id: string }).id;
    const sid = saleId;
    // Si la venta es de un intento anterior, el aviso y el justificante ya salieron entonces
    if (!repeated) after(async () => {
      const { data: sale } = await supabase
        .from("lottery_sales")
        .select("seller_id, quantity, total_cents, campaign:lottery_campaigns(name, kind)")
        .eq("id", sid)
        .single();
      if (!sale) return;
      const camp = sale.campaign as unknown as { name: string; kind: string };
      const { data: seller } = await supabase.from("member_directory").select("full_name").eq("id", sale.seller_id).single();
      const unit = camp.kind === "raffle" ? (sale.quantity === 1 ? "número" : "números") : sale.quantity === 1 ? "participación" : "participaciones";
      await sendPush(await lotteryManagers(sale.seller_id), {
        title: "Nueva venta 💶",
        body: `${seller?.full_name ?? "Un vendedor"} ha vendido ${sale.quantity} ${unit} de ${camp.name} (${euros(sale.total_cents)})`,
        url: `/loteria/venta/${sid}`,
      });
    });
  } catch (e) {
    return { error: errMsg(e) };
  }

  // Envío automático del justificante. Si falla, la venta ya está registrada y se puede reenviar.
  let sent = "";
  if (!repeated && (channel === "email" || (channel === "whatsapp" && process.env.WHATSAPP_TOKEN))) {
    const r = await deliverReceipt(saleId, channel as "email" | "whatsapp");
    sent = r.ok ? `&enviado=${channel}` : `&envio_error=${encodeURIComponent(r.error ?? "")}`;
  }
  refreshPublic();
  revalidatePath(`/loteria/${campaignId}`);
  redirect(`/loteria/venta/${saleId}?nueva=1${sent}`);
}

export async function addPayment(saleId: string, _: ActionState, f: FormData): Promise<ActionState> {
  try {
    const sign = str(f, "kind") === "refund" ? -1 : 1;
    const amount = parseEuros(f.get("amount")) * sign;
    if (!amount) throw new Error("Indica el importe");
    const supabase = await createClient();
    const { error } = await supabase.rpc("lottery_add_payment", {
      p_sale_id: saleId,
      p_amount_cents: amount,
      p_method: str(f, "method") || "cash",
      p_notes: str(f, "notes") || null,
    });
    if (error) throw error;
  } catch (e) {
    return { error: errMsg(e) };
  }
  refreshPublic();
  revalidatePath(`/loteria/venta/${saleId}`);
  return { ok: "Cobro registrado" };
}

export async function cancelSale(saleId: string, _: ActionState, f: FormData): Promise<ActionState> {
  try {
    const supabase = await createClient();
    const { error } = await supabase.rpc("lottery_cancel_sale", {
      p_sale_id: saleId,
      p_reason: str(f, "reason"),
      p_release: str(f, "release") !== "void",
    });
    if (error) throw error;
  } catch (e) {
    return { error: errMsg(e) };
  }
  refreshPublic();
  revalidatePath(`/loteria/venta/${saleId}`);
  return { ok: "Venta anulada" };
}

// ---------------------------------------------------------------- Justificantes
async function deliverReceipt(saleId: string, channel: "email" | "whatsapp"): Promise<{ ok: boolean; error?: string }> {
  const supabase = await createClient();
  const r = await loadReceipt(supabase, saleId);
  if (!r) return { ok: false, error: "Venta no encontrada" };
  if (r.cancelled) return { ok: false, error: "La venta está anulada" };

  const recipient = channel === "email" ? r.buyer.email : phoneE164(r.buyer.phone);
  if (!recipient)
    return { ok: false, error: channel === "email" ? "El comprador no tiene email" : "El comprador no tiene un teléfono válido" };

  const { data: notif, error: insErr } = await supabase
    .from("notifications")
    .insert({ sale_id: saleId, channel, recipient })
    .select("id")
    .single();
  if (insErr) return { ok: false, error: insErr.message };

  const { result, attempts } =
    channel === "email"
      ? await sendReceiptEmail(recipient, r.data)
      : await sendReceiptWhatsApp(recipient, r.data, euros(r.data.totalCents));

  const marked = await supabase
    .from("notifications")
    .update({
      status: result.ok ? "sent" : "failed",
      attempts,
      provider_id: result.ok ? result.providerId : null,
      error: result.ok ? null : result.error,
      sent_at: result.ok ? new Date().toISOString() : null,
    })
    .eq("id", notif.id);
  logDbError(marked, "justificante (resultado del envío)");

  return result.ok ? { ok: true } : { ok: false, error: result.error };
}

export async function sendReceipt(saleId: string, channel: "email" | "whatsapp"): Promise<ActionState> {
  const r = await deliverReceipt(saleId, channel);
  revalidatePath(`/loteria/venta/${saleId}`);
  return r.ok
    ? { ok: channel === "email" ? "Justificante enviado por email" : "Justificante enviado por WhatsApp" }
    : { error: r.error };
}

/** Envío manual desde el WhatsApp del propio vendedor (mientras no haya cuenta de WhatsApp Business). */
export async function openWhatsAppManual(saleId: string): Promise<{ url?: string; error?: string }> {
  const supabase = await createClient();
  const r = await loadReceipt(supabase, saleId);
  if (!r) return { error: "Venta no encontrada" };
  const phone = phoneE164(r.buyer.phone);
  if (!phone) return { error: "El comprador no tiene un teléfono válido" };
  const logged = await supabase.from("notifications").insert({
    sale_id: saleId,
    channel: "whatsapp",
    recipient: phone,
    status: "sent",
    attempts: 1,
    provider_id: "manual (whatsapp)",
    sent_at: new Date().toISOString(),
  });
  logDbError(logged, "justificante por WhatsApp (registro)");
  // Se devuelve el enlace y lo abre el navegador: una redirección del servidor estropeaba
  // las comillas (&#34;) y los emojis del mensaje. Se usa api.whatsapp.com directamente:
  // la redirección de wa.me vuelve a codificar el texto y rompe los emojis (salen como �).
  return { url: `https://api.whatsapp.com/send?phone=${phone}&text=${encodeURIComponent(receiptText(r.data))}` };
}

// ---------------------------------------------------------------- Cuentas de vendedores (4.20.0)
const HANDOVER_METHODS = ["cash", "bizum", "transfer", "card", "other"];

/** Apunta lo que un vendedor entrega al club de lo que ha cobrado. */
export async function addHandover(campaignId: string, sellerId: string, _: ActionState, f: FormData): Promise<ActionState> {
  try {
    const amount = parseEuros(f.get("amount"));
    if (amount <= 0) throw new Error("Pon cuánto ha entregado");
    const method = HANDOVER_METHODS.includes(str(f, "method")) ? str(f, "method") : "cash";
    const supabase = await createClient();
    const { error } = await supabase.rpc("lottery_add_handover", {
      p_campaign_id: campaignId, p_seller_id: sellerId, p_amount_cents: amount, p_method: method, p_notes: str(f, "notes") || null,
    });
    if (error) throw error;
  } catch (e) {
    return { error: errMsg(e) };
  }
  revalidatePath(`/loteria/${campaignId}/cuentas`);
  revalidatePath("/mis-ventas");
  return { ok: "Entrega apuntada" };
}

export async function voidHandover(campaignId: string, id: string): Promise<void> {
  const supabase = await createClient();
  must(await supabase.rpc("lottery_void_handover", { p_id: id }), "No se ha podido anular la entrega");
  revalidatePath(`/loteria/${campaignId}/cuentas`);
  revalidatePath("/mis-ventas");
}

// ---------------------------------------------------------------- Vendedores sin acceso (4.45.0)
/**
 * Da de alta un vendedor que no entra en la app (por ejemplo, un bar patrocinador).
 * Por dentro es un usuario con el acceso bloqueado: así sus ventas, talonarios y cuentas
 * funcionan como las de cualquiera. La BD solo deja marcar como externo a un usuario
 * recién creado por aquí que nunca ha entrado.
 */
export async function addExternalSeller(campaignId: string, _: ActionState, f: FormData): Promise<ActionState> {
  const sponsorId = str(f, "sponsor_id") || null;
  const name = str(f, "name");
  const phone = str(f, "phone") || null;
  if (name.length < 2) return { error: "Escribe el nombre (por ejemplo, el del bar)" };
  const supabase = await createClient();
  const { data: canDo } = await supabase.rpc("has_perm", { p_module: "lottery_admin", p_action: "update" });
  if (!canDo) return { error: "No tienes permiso para añadir vendedores" };

  const admin = createAdminClient();
  const email = `vendedor-${crypto.randomUUID()}@externos.invalid`;
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password: `${crypto.randomUUID()}${crypto.randomUUID()}`, // nadie la conoce
    email_confirm: true,
    ban_duration: "876000h", // y además no puede entrar nunca
    user_metadata: { full_name: name },
  });
  if (error || !data.user) return { error: error?.message ?? "No se ha podido crear el vendedor" };
  const { error: setupErr } = await supabase.rpc("lottery_setup_external_seller", {
    p_profile_id: data.user.id, p_name: name, p_phone: phone, p_sponsor_id: sponsorId, p_campaign_id: campaignId,
  });
  if (setupErr) {
    await admin.auth.admin.deleteUser(data.user.id);
    return { error: errMsg(setupErr) };
  }
  revalidatePath(`/loteria/${campaignId}/vendedores`);
  return { ok: `${name} ya es vendedor de este sorteo. Ahora resérvale sus números en Talonarios.` };
}

/** Devuelve los números que no ha vendido un vendedor sin acceso: vuelven a estar libres. */
export async function releaseBooklet(campaignId: string, bookletId: string): Promise<ActionState> {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("lottery_release_booklet", { p_id: bookletId });
    if (error) throw error;
    refreshPublic();
    revalidatePath(`/loteria/${campaignId}`, "layout");
    const n = Number(data ?? 0);
    return { ok: n ? `${n} ${n === 1 ? "número vuelve" : "números vuelven"} a estar libres` : "No le quedaba ningún número sin vender" };
  } catch (e) {
    return { error: errMsg(e) };
  }
}

/**
 * Apunta lo que ha vendido un vendedor sin acceso con sus papeletas impresas.
 * Una venta por cada comprador apuntado en la matriz, o una sola con todos los números.
 * Si el dinero ya lo tiene el club, se apunta también la entrega (Cuentas cuadra solo).
 */
export async function registerExternalSale(campaignId: string, sellerId: string, _: ActionState, f: FormData): Promise<ActionState> {
  try {
    const numbers = [...new Set(f.getAll("n").map((v) => Number(v)).filter((n) => Number.isInteger(n) && n > 0))].sort((a, b) => a - b);
    if (!numbers.length) return { error: "Marca los números que ha vendido" };
    const supabase = await createClient();
    const { data: seller } = await supabase.from("member_directory").select("full_name").eq("id", sellerId).single();
    const buyer = str(f, "buyer_name") || `Venta en ${seller?.full_name ?? "vendedor externo"}`;
    const paid = f.get("paid") === "on";
    const method = HANDOVER_METHODS.includes(str(f, "payment_method")) ? str(f, "payment_method") : "cash";
    const { data: camp } = await supabase.from("lottery_campaigns").select("price_cents").eq("id", campaignId).single();
    const total = (camp?.price_cents ?? 0) * numbers.length;
    const request = await saleRequest(supabase, f);
    const { data, error } = await supabase.rpc("lottery_register_sale", {
      p_campaign_id: campaignId,
      p_buyer_name: buyer,
      p_buyer_phone: str(f, "buyer_phone") || null,
      p_buyer_email: null,
      p_quantity: numbers.length,
      p_share_numbers: numbers,
      p_paid_cents: paid ? total : 0,
      p_payment_method: method,
      p_seller_id: sellerId,
      p_preferred_channel: null,
      p_notes: str(f, "notes") || `Papeletas impresas · ${seller?.full_name ?? "vendedor externo"}`,
      p_marketing_consent: false,
      p_request_id: request.id,
    });
    if (error) throw error;
    const sale = data as { id: string; reference: string; paid_cents: number };
    let extra = "";
    if (paid && f.get("handed") === "on" && sale.paid_cents > 0) {
      // 5.48.0 · La entrega lleva la referencia de la venta: si es un reenvío y ya se apuntó, no se apunta otra vez
      const { data: handed } = request.repeated
        ? must(await supabase.from("lottery_handovers").select("id").eq("campaign_id", campaignId).eq("seller_id", sellerId).like("notes", `%(${sale.reference})`).limit(1), "No se ha podido comprobar la entrega")
        : { data: null };
      const { error: hErr } = handed?.length ? { error: null } : await supabase.rpc("lottery_add_handover", {
        p_campaign_id: campaignId, p_seller_id: sellerId, p_amount_cents: sale.paid_cents, p_method: method,
        p_notes: `Papeletas: ${numbers.length} ${numbers.length === 1 ? "número" : "números"} (${sale.reference})`,
      });
      extra = hErr ? ` (la entrega no se pudo apuntar: ${hErr.message})` : " y entregado al club";
    }
    refreshPublic();
    revalidatePath(`/loteria/${campaignId}`, "layout");
    return { ok: `Apuntados ${numbers.length} ${numbers.length === 1 ? "número" : "números"}${paid ? `, cobrados (${euros(total)})` : " sin cobrar"}${extra}` };
  } catch (e) {
    return { error: errMsg(e) };
  }
}
