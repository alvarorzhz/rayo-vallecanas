import Link from "next/link";
import { notFound } from "next/navigation";
import { Printer } from "lucide-react";
import { requirePerm } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { euros, ranges } from "@/lib/format";
import { PageHeader } from "@/components/ui";
import { ReleaseButton, SettleForm } from "@/components/lottery/external-seller";
import { registerExternalSale, releaseBooklet } from "../../../actions";

export const metadata = { title: "Papeletas del vendedor" };

/**
 * 4.45.0 · Talonario de un vendedor sin acceso (un bar patrocinador…): imprimir sus papeletas,
 * apuntar lo que ha vendido y devolver lo que le sobra.
 */
export default async function ExternalBookletPage({ params }: { params: Promise<{ id: string; bookletId: string }> }) {
  const { id, bookletId } = await params;
  await requirePerm("lottery_admin", "update");
  const supabase = await createClient();
  const [{ data: c }, { data: b }] = await Promise.all([
    supabase.from("lottery_campaigns").select("id, name, kind, status, price_cents").eq("id", id).single(),
    supabase.from("lottery_booklets").select("id, campaign_id, seller_id, label, from_number, to_number, released_at").eq("id", bookletId).single(),
  ]);
  if (!c || !b || b.campaign_id !== id) notFound();

  const [{ data: seller }, { data: ext }, { data: soldRows }, { data: sales }] = await Promise.all([
    supabase.from("member_directory").select("full_name").eq("id", b.seller_id).single(),
    supabase.from("lottery_external_sellers").select("profile_id").eq("profile_id", b.seller_id).maybeSingle(),
    supabase.from("lottery_shares").select("share_number").eq("booklet_id", bookletId).eq("status", "sold").order("share_number"),
    supabase.from("lottery_sales").select("id, reference, quantity, total_cents, paid_cents, buyer:buyers(full_name), shares:lottery_shares(share_number)")
      .eq("campaign_id", id).eq("seller_id", b.seller_id).is("cancelled_at", null).order("created_at", { ascending: false }),
  ]);
  if (!ext) notFound();

  const name = seller?.full_name ?? "Vendedor";
  const numbers = Array.from({ length: b.to_number - b.from_number + 1 }, (_, i) => b.from_number + i);
  const sold = (soldRows ?? []).map((r) => r.share_number as number);
  const left = b.released_at ? 0 : numbers.length - sold.length;
  const active = c.status === "active" && !b.released_at;
  const totals = (sales ?? []).reduce((a, s) => ({ q: a.q + s.quantity, t: a.t + s.total_cents, p: a.p + s.paid_cents }), { q: 0, t: 0, p: 0 });
  const unit = c.kind === "raffle" ? "números" : "participaciones";

  return (
    <>
      <PageHeader title={name} subtitle={`${b.label || "Talonario"} · ${b.from_number}–${b.to_number} · ${c.name}`}
        back={{ href: `/loteria/${id}/vendedores`, label: "Vendedores" }} />

      <section className="card mb-6 space-y-3">
        <div className="grid grid-cols-3 gap-3 text-center">
          <div><div className="sport text-2xl">{sold.length}</div><div className="text-xs text-negro/65">vendidos</div></div>
          <div><div className="sport text-2xl">{left}</div><div className="text-xs text-negro/65">{b.released_at ? "devuelto" : "por vender"}</div></div>
          <div><div className="sport text-2xl">{euros(totals.p)}</div><div className="text-xs text-negro/65">cobrado de {euros(totals.t)}</div></div>
        </div>
        <div className="flex flex-wrap gap-2">
          <a href={`/api/loteria/${id}/papeletas/${bookletId}`} target="_blank" rel="noopener" className="btn-dark min-h-11">
            <Printer size={16} aria-hidden /> Imprimir papeletas
          </a>
          <Link href={`/loteria/${id}/cuentas`} className="btn-ghost min-h-11">Cuentas del sorteo</Link>
        </div>
        {!b.released_at && (
          <p className="text-xs text-negro/65">
            Estos {unit} están reservados: nadie más puede venderlos. Al sorteo solo entran los apuntados aquí,
            así que apunta lo que haya vendido {name} <b>antes de cerrar las ventas</b>.
          </p>
        )}
      </section>

      <section className="card mb-6">
        <h2 className="mb-3 font-bold">{active ? "Apuntar lo vendido" : "Su talonario"}</h2>
        <SettleForm action={registerExternalSale.bind(null, id, b.seller_id)} numbers={numbers} sold={sold}
          sellerName={name} priceCents={c.price_cents} active={active} />
        {left > 0 && (
          <div className="mt-5 border-t border-black/5 pt-4">
            <p className="mb-2 text-sm text-negro/70">
              ¿Ya te ha devuelto las papeletas que no vendió? Devuélvelas aquí y esos números quedarán libres para el resto.
            </p>
            <ReleaseButton action={releaseBooklet.bind(null, id, bookletId)} left={left} sellerName={name} />
          </div>
        )}
      </section>

      <section className="card">
        <h2 className="mb-3 font-bold">Ventas apuntadas ({totals.q} {unit})</h2>
        {sales?.length ? (
          <ul className="divide-y divide-black/5">
            {sales.map((s) => {
              const buyer = s.buyer as unknown as { full_name: string } | null;
              const nums = ((s.shares ?? []) as { share_number: number }[]).map((x) => x.share_number);
              return (
                <li key={s.id}>
                  <Link href={`/loteria/venta/${s.id}`} className="flex items-center justify-between gap-3 py-2.5 hover:bg-gris">
                    <div className="min-w-0">
                      <div className="truncate font-semibold">{buyer?.full_name ?? "—"}</div>
                      <div className="font-mono text-xs text-negro/65">{s.reference} · nº {ranges(nums)}</div>
                    </div>
                    <div className="shrink-0 text-right text-sm">
                      <div className="font-bold">{euros(s.total_cents)}</div>
                      <div className={`text-xs ${s.paid_cents >= s.total_cents ? "text-green-800" : "text-rojo"}`}>
                        {s.paid_cents >= s.total_cents ? "Cobrado" : `Falta ${euros(s.total_cents - s.paid_cents)}`}
                      </div>
                    </div>
                  </Link>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="text-sm text-negro/65">Todavía no hay ventas apuntadas.</p>
        )}
      </section>
    </>
  );
}
