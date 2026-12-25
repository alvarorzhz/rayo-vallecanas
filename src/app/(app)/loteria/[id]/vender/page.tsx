import { notFound } from "next/navigation";
import { getSession } from "@/lib/sistema/session";
import { createClient } from "@/lib/supabase/server";
import { euros, fecha, ranges } from "@/lib/comun/format";
import { TicketHead, TicketNumber, TICKET_CARD } from "@/components/lottery/ticket";
import { Empty, PageHeader } from "@/components/ui";
import { SaleForm } from "@/components/lottery/sale-form";
import { emailConfigured, whatsappConfigured } from "@/lib/loteria/notify";
import { registerSale } from "../../actions";
import type { Campaign } from "@/lib/loteria/types";
import { must } from "@/lib/comun/db-result";

export const metadata = { title: "Nueva venta" };

export default async function SellPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  // 4.21.1 · Sesión, campaña y vendedores asignados a la vez
  const [s, { data: c }, { data: assigned }] = await Promise.all([
    getSession(),
    supabase.from("lottery_campaigns").select("*").eq("id", id).single<Campaign>(),
    supabase.from("lottery_campaign_sellers").select("user_id").eq("campaign_id", id),
  ]);
  if (!c) notFound();
  const isAdmin = s.can("lottery_admin", "create");

  const back = { href: `/loteria/${id}`, label: c.name };
  if (c.status !== "active") {
    return (
      <>
        <PageHeader title="Nueva venta" back={back} />
        <Empty art="whistle" title="Partido parado">La campaña no está activa ahora mismo.</Empty>
      </>
    );
  }

  const assignedIds = (assigned ?? []).map((a) => a.user_id as string);
  if (!isAdmin && !assignedIds.includes(s.user.id)) {
    return (
      <>
        <PageHeader title="Nueva venta" back={back} />
        <Empty art="bench" title="No estás convocado">No estás asignado como vendedor en esta campaña. Pídeselo a un gestor.</Empty>
      </>
    );
  }

  // Disponibilidad y lista de vendedores, todo a la vez
  const booklet = c.numbering_mode === "booklet";
  const free = supabase.from("lottery_shares").select("id", { count: "exact", head: true }).eq("status", "available");
  type ShareRow = { share_number: number; status: string; booklet?: { seller_id: string } };
  // 4.43.2 · Todos los números (libres y vendidos) para pintar la cuadrícula completa. Supabase da como
  // mucho 1000 filas por consulta, así que se piden por tandas hasta tenerlos todos.
  const allShares = async (withBooklet: boolean): Promise<ShareRow[]> => {
    const out: ShareRow[] = [];
    for (let from = 0; from < 20000; from += 1000) {
      let q = supabase.from("lottery_shares")
        .select(withBooklet ? "share_number, status, booklet:lottery_booklets!inner(seller_id)" : "share_number, status")
        .eq("campaign_id", id);
      if (withBooklet && !isAdmin) q = q.eq("booklet.seller_id", s.user.id);
      const { data } = must(await q.order("share_number").range(from, from + 999), "No se han podido leer los números");
      out.push(...((data ?? []) as unknown as ShareRow[]));
      if ((data?.length ?? 0) < 1000) break;
    }
    return out;
  };
  const [bookletsRes, countRes, sharesRes, sellersRes] = await Promise.all([
    booklet ? supabase.from("lottery_booklets").select("id").eq("campaign_id", id).eq("seller_id", s.user.id) : Promise.resolve(null),
    booklet
      // Libres en los talonarios de este vendedor
      ? supabase.from("lottery_shares").select("id, booklet:lottery_booklets!inner(seller_id)", { count: "exact", head: true })
          .eq("campaign_id", id).eq("status", "available").eq("booklet.seller_id", s.user.id)
      : free.eq("campaign_id", id),
    // Modo manual: todos los números del sorteo. Talonarios (4.31.1): los de cada talonario (la directiva ve los de todos)
    c.numbering_mode === "manual" || booklet ? allShares(booklet) : Promise.resolve(null),
    isAdmin && assignedIds.length
      // 4.45.0 · Sin los vendedores sin acceso (acceso deshabilitado): lo suyo se apunta desde su talonario
      ? supabase.from("member_directory").select("id, full_name").in("id", [...new Set([...assignedIds, s.user.id])]).eq("active", true).order("full_name")
      : Promise.resolve(null),
  ]);

  let bookletNumbers: Record<string, number[]> | undefined;
  let bookletTaken: Record<string, number[]> | undefined;
  let freeNumbers: number[] | undefined;
  let takenNumbers: number[] | undefined;
  if (sharesRes && booklet) {
    bookletNumbers = {};
    bookletTaken = {};
    for (const r of sharesRes) {
      const target = r.status === "available" ? bookletNumbers : bookletTaken;
      (target[r.booklet!.seller_id] ??= []).push(r.share_number);
    }
  } else if (sharesRes) {
    freeNumbers = sharesRes.filter((r) => r.status === "available").map((r) => r.share_number);
    takenNumbers = sharesRes.filter((r) => r.status !== "available").map((r) => r.share_number);
  }

  const available = countRes.count ?? 0;
  let hint: string | undefined;
  if (booklet && !(bookletsRes?.data ?? []).length) hint = "No tienes talonario asignado.";
  if (freeNumbers) hint = freeNumbers.length ? `Libres: ${ranges(freeNumbers)}` : "No quedan libres.";
  const sellers: { id: string; full_name: string }[] | undefined = sellersRes ? (sellersRes.data ?? []) : undefined;

  return (
    <>
      <PageHeader title="Nueva venta" back={back} />
      <div className="mx-auto max-w-2xl ancho:max-w-none">
        <SaleForm
          ticket={
            <div className={`${TICKET_CARD} animate-fade-up`}>
              <TicketHead
                eyebrow={<>{c.kind === "raffle" ? "Rifa" : "Lotería"}{c.draw_date ? ` · ${fecha(c.draw_date)}` : ""}</>}
                title={c.name}
                sub={c.draw_type}
                aside={
                  <div className="text-right">
                    <div className="text-[11px] font-bold uppercase tracking-widest text-dorado">{c.kind === "raffle" ? "Cada número" : "Cada una"}</div>
                    <div className="sport text-2xl leading-tight font-black">{euros(c.price_cents)}</div>
                  </div>
                }
              >
                <div className="flex flex-wrap items-center gap-2">
                  {c.kind !== "raffle" && <TicketNumber label="NÚMERO"><span className="tracking-[0.2em]">{c.lottery_number}</span></TicketNumber>}
                  <span className="rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-white/80">
                    {available} {c.kind === "raffle" ? (available === 1 ? "número libre" : "números libres") : (available === 1 ? "libre" : "libres")}
                    {c.numbering_mode === "booklet" ? " en tu talonario" : ""}
                  </span>
                </div>
              </TicketHead>
            </div>
          }
          action={registerSale.bind(null, id)}
          priceCents={c.price_cents}
          available={available}
          mode={c.numbering_mode}
          availableHint={hint}
          sellers={sellers}
          currentUserId={s.user.id}
          whatsappApi={whatsappConfigured()}
          emailEnabled={emailConfigured()}
          raffle={c.kind === "raffle"}
          availableNumbers={freeNumbers}
          bookletNumbers={bookletNumbers}
          takenNumbers={takenNumbers}
          bookletTaken={bookletTaken}
        />
      </div>
    </>
  );
}
