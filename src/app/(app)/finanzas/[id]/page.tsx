import Link from "next/link";
import { notFound } from "next/navigation";
import { Paperclip, Pencil, Shirt, Ticket } from "lucide-react";
import { requirePerm } from "@/lib/sistema/session";
import { createClient } from "@/lib/supabase/server";
import { euros, fecha, PAYMENT_METHOD_LABEL } from "@/lib/comun/format";
import { PageHeader } from "@/components/ui";
import { CategoryIcon } from "@/components/finance/category-icon";
import { TicketCut } from "@/components/lottery/ticket";
import { VoidMovementForm } from "@/components/finance/client-forms";
import { KIND_LABEL, MOVEMENT_SELECT, type MovementRow } from "@/lib/finanzas/finance";
import { voidMovement } from "../actions";
import { PiggyFlash } from "@/components/fx/piggy-flash";
import { BoardMessage } from "@/components/board-message";

export const metadata = { title: "Movimiento" };

export default async function MovementPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ ok?: string }> }) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const s = await requirePerm("finances");
  const supabase = await createClient();
  const { data: m } = await supabase.from("finance_movements").select(MOVEMENT_SELECT).eq("id", id).single<MovementRow>();
  if (!m) notFound();
  const [{ data: voider }, { data: campaign }, { data: player }] = await Promise.all([
    m.voided_by ? supabase.from("member_directory").select("full_name").eq("id", m.voided_by).single() : Promise.resolve({ data: null }),
    m.campaign_id ? supabase.from("lottery_campaigns").select("id, name").eq("id", m.campaign_id).single() : Promise.resolve({ data: null }),
    m.player_id ? supabase.from("players").select("id, first_name, last_name").eq("id", m.player_id).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  const income = m.kind === "income";

  const rows: [string, React.ReactNode][] = [
    ["Fecha", fecha(m.op_date)],
    ["Temporada", m.season],
    [income ? "Método de cobro" : "Método de pago", PAYMENT_METHOD_LABEL[m.method] ?? m.method],
    [income ? "Persona o entidad" : "Proveedor o destinatario", m.counterparty ?? "—"],
    ...(m.notes ? [["Observaciones", <span key="n" className="whitespace-pre-line">{m.notes}</span>] as [string, React.ReactNode]] : []),
    ["Apuntado por", `${m.author?.full_name ?? "—"} · ${fecha(m.created_at, true)}`],
  ];
  if (m.updated_at !== m.created_at && !m.voided_at) rows.push(["Última modificación", fecha(m.updated_at, true)]);

  return (
    <>
      <PageHeader title={m.concept} subtitle={KIND_LABEL[m.kind]} back={{ href: "/finanzas", label: "Finanzas" }}
        actions={!m.voided_at && s.can("finances", "update") && (
          <Link href={`/finanzas/${id}/editar`} className="btn-ghost"><Pencil size={16} /> Editar</Link>
        )} />
      {sp.ok === "2" && <BoardMessage className="mb-4">Cambios guardados.</BoardMessage>}
      {sp.ok && sp.ok !== "2" && <PiggyFlash kind={m.kind} text={income ? "Ingreso guardado. ¡A la hucha!" : "Gasto guardado."} playKey={`piggy:${m.id}`} />}
      {m.voided_at && (
        <div className="mb-4 rounded-xl bg-black/5 p-4 text-sm">
          <b>Anulado</b> el {fecha(m.voided_at, true)}{voider ? ` por ${voider.full_name}` : ""}. Motivo: {m.void_reason}. No cuenta en el saldo.
        </div>
      )}
      <div className="grid gap-6 lg:grid-cols-[1fr_20rem]">
        {/* 5.26.0 · Recibo de taquilla: matriz negra con el importe y el sello, línea de corte y los datos debajo */}
        <div className="recibo-sombra self-start">
          <section aria-label={income ? "Recibo de ingreso" : "Recibo de gasto"} className="recibo rounded-t-2xl bg-white pb-6">
            <div className="relative overflow-hidden rounded-t-2xl bg-negro p-5 text-white">
              <div aria-hidden className="franja-datos pointer-events-none absolute inset-0" />
              <div className="relative flex items-center gap-3">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/escudo.png" alt="" className="h-11 w-auto drop-shadow" />
                <div className="min-w-0">
                  <div className="sport text-lg leading-tight font-black">Rayo Vallecañas</div>
                  <div className="text-[11px] font-bold uppercase tracking-[0.18em] text-dorado">{income ? "Recibo de ingreso" : "Recibo de gasto"}</div>
                </div>
              </div>
              <div className="relative mt-4 flex flex-wrap items-center justify-between gap-3">
                <div className={`sport text-4xl leading-none font-black tabular-nums sm:text-5xl ${m.voided_at ? "text-white/60 line-through" : ""}`}>
                  {income ? "+" : "−"}{euros(m.amount_cents)}
                </div>
                {m.voided_at
                  ? <span className="paid-stamp border-red-400! text-red-400!">Anulado</span>
                  : <span className="paid-stamp on-dark">{income ? "Cobrado" : "Pagado"}</span>}
              </div>
            </div>
            <TicketCut />
            <div className="px-5 pt-4">
              <div className="mb-2 flex items-center gap-3">
                <CategoryIcon name={m.category?.name} kind={m.kind} size={44} muted={!!m.voided_at} />
                <div className="min-w-0">
                  <div className="text-xs text-negro/65">Categoría</div>
                  <div className="font-bold">{m.category?.name}</div>
                </div>
              </div>
              <dl className="divide-y divide-dashed divide-black/15 text-sm">
                {rows.map(([k, v]) => (
                  <div key={k} className="grid grid-cols-[8.5rem_1fr] gap-3 py-2.5"><dt className="text-negro/65">{k}</dt><dd className="min-w-0 break-words text-right font-semibold">{v}</dd></div>
                ))}
              </dl>
            </div>
          </section>
        </div>
        <aside className="space-y-4">
          {m.attachment_path && (
            <a href={`/api/finanzas/justificante/${m.id}`} target="_blank" rel="noopener" className="btn-ghost w-full">
              <Paperclip size={16} /> Ver justificante
            </a>
          )}
          {player && (
            <Link href={`/plantilla/${player.id}${m.fee_season ? `?temporada=${m.fee_season.replace("/", "-")}` : ""}`} className="btn-ghost w-full">
              <Shirt size={16} /> {m.fee_season ? `Cuota ${m.fee_season} · ` : ""}{`${player.first_name} ${player.last_name}`.trim()}
            </Link>
          )}
          {campaign && (
            <Link href={`/loteria/${campaign.id}`} className="btn-ghost w-full"><Ticket size={16} /> {campaign.name}</Link>
          )}
          {!m.voided_at && s.can("finances", "delete") && <VoidMovementForm action={voidMovement.bind(null, id)} />}
        </aside>
      </div>
    </>
  );
}
