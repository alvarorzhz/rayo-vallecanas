import Link from "next/link";
import { notFound } from "next/navigation";
import { CheckCircle2, MessageCircle, ShoppingBag, ShoppingCart, Trophy } from "lucide-react";
import { getSession } from "@/lib/sistema/session";
import { createClient } from "@/lib/supabase/server";
import { euros, fecha, PAYMENT_METHOD_LABEL, ranges, fechaLarga, phoneE164 } from "@/lib/comun/format";
import { whatsappUrl, winnerMessage } from "@/lib/loteria/winner";
import { PageHeader, PaymentBadge } from "@/components/ui";
import { TicketCut, TICKET_CARD } from "@/components/lottery/ticket";
import { TicketTear } from "@/components/fx/ticket-tear";
import { PaidStamp } from "@/components/fx/paid-stamp";
import { CancelForm, PaymentForm, SendReceipt } from "@/components/lottery/sale-actions";
import { loadReceipt } from "@/lib/loteria/receipt-data";
import { headline, headlineLabel } from "@/lib/loteria/receipt";
import { emailConfigured, whatsappConfigured } from "@/lib/loteria/notify";
import { addPayment, cancelSale, openWhatsAppManual, sendReceipt } from "../../actions";

export const metadata = { title: "Venta" };

export default async function SalePage({
  params,
  searchParams,
}: {
  params: Promise<{ saleId: string }>;
  searchParams: Promise<{ nueva?: string; enviado?: string; envio_error?: string }>;
}) {
  const { saleId } = await params;
  const sp = await searchParams;
  const s = await getSession();
  const supabase = await createClient();

  const { data: sale } = await supabase.from("lottery_sales").select("*").eq("id", saleId).single();
  if (!sale) notFound();
  const receipt = await loadReceipt(supabase, saleId);
  if (!receipt) notFound();
  const [{ data: payments }, { data: notifications }, { data: camp }] = await Promise.all([
    supabase.from("lottery_payments").select("*").eq("sale_id", saleId).order("paid_at"),
    supabase.from("notifications").select("*").eq("sale_id", saleId).order("created_at", { ascending: false }),
    supabase.from("lottery_campaigns").select("kind, status, winning_number, prize_text").eq("id", sale.campaign_id).maybeSingle(),
  ]);

  const d = receipt.data;
  const pending = sale.total_cents - sale.paid_cents;
  const cancelled = Boolean(sale.cancelled_at);
  const isOwner = sale.seller_id === s.user.id;
  const canPay = !cancelled && (s.can("lottery_admin", "update") || (isOwner && s.can("lottery_sell", "update")));
  const waApi = whatsappConfigured();
  // 4.51.0 · Esta venta lleva el número premiado de la rifa: botón para avisar al comprador por WhatsApp
  const prized = !cancelled && camp?.kind === "raffle" && camp.status === "drawn" && camp.winning_number != null && d.shareNumbers.includes(camp.winning_number)
    ? camp.winning_number : null;
  const prizedPhone = prized != null ? phoneE164(receipt.buyer.phone) : null;
  const prizedWa = prized != null && prizedPhone
    ? whatsappUrl(prizedPhone, winnerMessage({ buyer: d.buyerName, number: prized, raffle: d.campaignName, prize: camp?.prize_text ?? null, url: d.publicUrl ?? null }))
    : null;

  return (
    <>
      <PageHeader
        title={`Venta ${sale.reference}`}
        subtitle={<span className="flex items-center gap-2"><PaymentBadge status={sale.payment_status} /> {d.campaignName}</span>}
        back={{ href: `/loteria/${sale.campaign_id}`, label: d.campaignName }}
      />

      {sp.nueva && !cancelled && (
        <section className={`${TICKET_CARD} mb-5 animate-fade-up print:hidden`}>
          <div className="flex items-center gap-3 bg-green-700 px-4 py-3 text-white">
            <CheckCircle2 size={28} className="shrink-0" />
            <div className="min-w-0">
              <div className="sport text-2xl leading-tight font-black">¡Venta registrada!</div>
              <div className="text-sm text-white/85">
                {sp.enviado === "email" && "Justificante enviado por email."}
                {sp.enviado === "whatsapp" && "Justificante enviado por WhatsApp."}
                {!sp.enviado && !sp.envio_error && (receipt.preferredChannel === "whatsapp" ? "Falta mandarle el justificante." : `${d.buyerName} ya tiene sus números.`)}
                {sp.envio_error && `No se pudo enviar el justificante: ${sp.envio_error}.`}
              </div>
            </div>
          </div>
          <div className="relative space-y-3 p-4">
            <TicketTear saleId={saleId} buyer={d.buyerName} numbers={headline(d)} />
            {!sp.enviado && (
              <>
                <p className="text-sm text-negro/70">Pulsa el botón verde y en WhatsApp dale a enviar: el mensaje ya va escrito.</p>
                <SendReceipt
                  email={sendReceipt.bind(null, saleId, "email")}
                  whatsappApi={waApi ? sendReceipt.bind(null, saleId, "whatsapp") : undefined}
                  whatsappManual={openWhatsAppManual.bind(null, saleId)}
                  hasEmail={Boolean(receipt.buyer.email)}
                  hasPhone={Boolean(receipt.buyer.phone)}
                  emailEnabled={emailConfigured()}
                  pdfUrl={`/api/loteria/venta/${saleId}/pdf`}
                />
              </>
            )}
            <div className="grid grid-cols-2 gap-2">
              <Link href={`/loteria/${sale.campaign_id}/vender`} className="btn-dark"><ShoppingCart size={16} /> Vender otra</Link>
              <Link href="/mis-ventas" className="btn-ghost"><ShoppingBag size={16} /> Mis ventas</Link>
            </div>
          </div>
        </section>
      )}
      {prized != null && (
        <section className="mb-5 flex flex-wrap items-center gap-3 rounded-2xl bg-dorado p-4 text-negro shadow-lg print:hidden">
          <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-negro text-dorado"><Trophy size={24} /></span>
          <div className="min-w-0 flex-1">
            <p className="sport text-2xl font-black leading-tight">¡El {prized} ha salido premiado!</p>
            <p className="text-sm">{prizedWa ? `Avisa a ${d.buyerName}: el mensaje ya va escrito, solo tienes que darle a enviar.` : `${d.buyerName} no tiene un teléfono válido apuntado: avísale como puedas.`}</p>
          </div>
          {prizedWa && (
            <a href={prizedWa} target="_blank" rel="noopener noreferrer" className="btn-dark w-full sm:w-auto"><MessageCircle size={16} /> Avisar por WhatsApp</a>
          )}
        </section>
      )}
      {cancelled && (
        <div className="mb-4 rounded-xl bg-rojo/10 p-3 text-sm text-rojo">
          Venta anulada el {fecha(sale.cancelled_at, true)}. Motivo: {sale.cancel_reason}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[1fr_22rem]">
        {/* Justificante */}
        <article id="justificante" className={`${TICKET_CARD} self-start ${cancelled ? "opacity-70 grayscale" : ""}`}>
          <header className="relative overflow-hidden bg-negro px-5 pt-5 pb-6 text-center text-white">
            <div aria-hidden className="franja-datos pointer-events-none absolute inset-0 opacity-80" />
            {!cancelled && <PaidStamp id={`sale:${saleId}`} paid={sale.payment_status === "paid"} className="on-dark absolute right-3 top-4 z-10" />}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/escudo.png" alt="" width={56} height={66} className="relative mx-auto drop-shadow" />
            <div className="sport relative mt-1.5 text-xl font-black tracking-wide">RAYO VALLECAÑAS</div>
            <div className="relative text-[11px] font-bold tracking-[0.3em] text-dorado">{d.kind === "raffle" ? "JUSTIFICANTE DE RIFA" : "JUSTIFICANTE DE LOTERÍA"}</div>
            <div className="relative mx-auto mt-4 max-w-full rounded-xl border border-dashed border-dorado/60 bg-black/50 px-4 py-3">
              <div className="text-[11px] font-bold tracking-[0.3em] text-dorado">{headlineLabel(d)}</div>
              <div className={`anim-number-in font-mono font-black ${d.kind === "raffle" ? "break-words text-3xl tracking-wider" : "text-5xl tracking-[0.25em]"}`}>{headline(d)}</div>
              <div className="text-xs text-white/70">{d.drawDate ? `Sorteo: ${fechaLarga(d.drawDate)}` : d.drawType}</div>
            </div>
          </header>
          <TicketCut />
          <div className="space-y-4 p-5">
            <p>¡Gracias por colaborar con nuestro equipo, <b>{d.buyerName}</b>!</p>
            <dl className="divide-y divide-black/5 text-sm">
              {[
                ["Referencia", <span key="r" className="font-mono font-bold">{d.reference}</span>],
                d.kind === "raffle"
                  ? ["Números", String(d.quantity)]
                  : ["Participaciones", `${d.quantity} (nº ${d.shareNumbers.length ? ranges(d.shareNumbers) : "—"})`],
                ["Vendedor", d.sellerName],
                ["Fecha", fecha(d.createdAt, true)],
                ["Pagado", euros(sale.paid_cents)],
                ["Pendiente", euros(pending)],
              ].map(([k, v]) => (
                <div key={String(k)} className="flex justify-between py-2"><dt className="text-negro/60">{k}</dt><dd className="text-right font-semibold">{v}</dd></div>
              ))}
              <div className="flex items-baseline justify-between py-3"><dt className="font-bold">Importe</dt><dd className="sport text-3xl leading-none font-black">{euros(d.totalCents)}</dd></div>
            </dl>
            <p className="text-center font-bold">¡Muchísimas gracias por apoyar al Rayo Vallecañas y mucha suerte! 🍀⚡</p>
          </div>
        </article>

        <aside className="space-y-6 print:hidden">
          <section className="card">
            <h2 className="sport mb-2 text-xl font-black">Comprador</h2>
            <p className="font-semibold">{receipt.buyer.full_name}</p>
            {receipt.buyer.phone && <p className="text-sm text-negro/70">📞 <a href={`tel:${receipt.buyer.phone}`}>{receipt.buyer.phone}</a></p>}
            {receipt.buyer.email && <p className="text-sm text-negro/70">✉️ {receipt.buyer.email}</p>}
            {sale.notes && <p className="mt-2 text-sm text-negro/60">{sale.notes}</p>}
          </section>

          {!cancelled && !(sp.nueva && !sp.enviado) && (
            <section className="card">
              <h2 className="sport mb-3 text-xl font-black">Enviar justificante</h2>
              <SendReceipt
                email={sendReceipt.bind(null, saleId, "email")}
                whatsappApi={waApi ? sendReceipt.bind(null, saleId, "whatsapp") : undefined}
                whatsappManual={openWhatsAppManual.bind(null, saleId)}
                hasEmail={Boolean(receipt.buyer.email)}
                hasPhone={Boolean(receipt.buyer.phone)}
                emailEnabled={emailConfigured()}
                pdfUrl={`/api/loteria/venta/${saleId}/pdf`}
              />
              {(notifications?.length ?? 0) > 0 && (
                <ul className="mt-4 space-y-1 halfway pt-4 text-xs">
                  {notifications!.map((n) => (
                    <li key={n.id} className="flex justify-between gap-2">
                      <span>{n.channel === "email" ? "Email" : "WhatsApp"} · {fecha(n.created_at, true)}</span>
                      <span className={n.status === "sent" ? "text-green-700" : n.status === "failed" ? "text-rojo" : "text-negro/65"} title={n.error ?? ""}>
                        {n.status === "sent" ? (n.provider_id?.startsWith("manual") ? "Abierto" : "Enviado") : n.status === "failed" ? "Error" : "Pendiente"}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}

          <section className="card">
            <h2 className="sport mb-3 text-xl font-black">Cobros</h2>
            {payments?.length ? (
              <ul className="mb-4 space-y-1 text-sm">
                {payments.map((p) => (
                  <li key={p.id} className="flex justify-between">
                    <span className="text-negro/70">{fecha(p.paid_at, true)} · {PAYMENT_METHOD_LABEL[p.method]}</span>
                    <b className={p.amount_cents < 0 ? "text-rojo" : ""}>{euros(p.amount_cents)}</b>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mb-4 text-sm text-negro/65">Sin cobros registrados.</p>
            )}
            {canPay && (pending > 0 || s.can("lottery_admin", "update")) && (
              <PaymentForm action={addPayment.bind(null, saleId)} pendingCents={pending} canRefund={s.can("lottery_admin", "update")} />
            )}
          </section>

          {!cancelled && s.can("lottery_admin", "delete") && (
            <section className="card">
              <h2 className="sport mb-1 text-xl font-black">Anulación controlada</h2>
              <p className="mb-3 text-xs text-negro/65">La venta no se borra: queda marcada como anulada y registrada en auditoría. Si ya se cobró algo, registra la devolución antes.</p>
              <CancelForm action={cancelSale.bind(null, saleId)} />
            </section>
          )}
        </aside>
      </div>
    </>
  );
}
