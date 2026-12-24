import Link from "next/link";
import { notFound } from "next/navigation";
import { Archive, ArchiveRestore, Download, Pencil, ShoppingCart, Users, Grid3x3, List, Trophy, ShieldAlert, Wallet, Globe, ExternalLink, Fingerprint, HandCoins, MoreHorizontal, RotateCcw, Play, MessageCircle, MessagesSquare } from "lucide-react";
import { getSession } from "@/lib/sistema/session";
import { createClient } from "@/lib/supabase/server";
import { euros, fecha, phoneE164 } from "@/lib/comun/format";
import { NUMBERING_MODE_LABEL } from "@/lib/loteria/labels";
import { CampaignBadge, Empty, PageHeader, Progress, Stat } from "@/components/ui";
import { SectionShortcuts } from "@/components/section-shortcuts";
import { SalesTable } from "@/components/lottery/sales-table";
import { fetchNumbers, fetchSales, fetchUnpaidNumbers, type NumberRow } from "@/lib/loteria/queries";
import { DeleteCampaignForm, RaffleDrawForm } from "@/components/lottery/client-forms";
import { ImportCampaignButton } from "@/components/finance/client-forms";
import { importCampaign } from "@/app/(app)/finanzas/actions";
import { archiveCampaign, deleteCampaign, drawRaffle, markPrizeDelivered, setCampaignStatus, setRafflePublic, setWinningPrize, undoPrizeDelivered } from "../actions";
import { ShareImageButton } from "@/components/matches/share-image";
import { PrizeDelivery } from "@/components/lottery/prize-delivery";
import { groupMessage, whatsappUrl, winnerMessage } from "@/lib/loteria/winner";
import { CopyButton } from "@/components/lottery/public-raffle";
import { BomboReplay } from "@/components/lottery/bombo";
import { publicRaffleUrl } from "@/lib/loteria/public";
import type { Campaign, Summary } from "@/lib/loteria/types";
import { must } from "@/lib/comun/db-result";

type Rank = { seller_id: string; full_name: string; sales_count: number; shares: number; sold_cents: number; paid_cents: number; pending_cents: number };

export default async function CampaignPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const s = await getSession();
  const isAdmin = s.can("lottery_admin");
  const supabase = await createClient();

  // 5.20.0 · Lo que solo necesita saber qué sorteo es se pide a la vez (antes, hasta seis consultas en fila)
  const rest = Promise.all([
    supabase.rpc("lottery_campaign_summary", { p_campaign_id: id }),
    fetchSales(supabase, { campaignId: id, sellerId: isAdmin ? undefined : s.user.id, limit: 8 }),
    isAdmin ? supabase.rpc("lottery_seller_ranking", { p_campaign_id: id }).then((r) => (r.data ?? []) as Rank[]) : Promise.resolve([] as Rank[]),
    isAdmin && s.can("finances")
      ? supabase.rpc("finance_campaign_status", { p_campaign_id: id }).then((r) => r.data as { paid_cents: number; transferred_cents: number; last_at: string | null } | null)
      : Promise.resolve(null),
    // Último cierre de ventas (solo lo tienen las rifas)
    isAdmin
      ? supabase.from("lottery_raffle_events").select("created_at, sold_count, fingerprint")
          .eq("campaign_id", id).eq("kind", "closed").order("id", { ascending: false }).limit(1).maybeSingle().then((r) => r.data)
      : Promise.resolve(null),
    // Totales propios (vendedor)
    isAdmin ? Promise.resolve([])
      : supabase.from("lottery_sales").select("quantity, total_cents, paid_cents").eq("campaign_id", id).eq("seller_id", s.user.id).is("cancelled_at", null).then((r) => r.data ?? []),
  ]);
  // Si el sorteo no existe manda el «no existe», aunque alguna de estas también falle
  rest.catch(() => {});
  const { data: c } = await supabase.from("lottery_campaigns").select("*").eq("id", id).single<Campaign>();
  if (!c) notFound();
  const [sum, { rows: latest }, ranking, finance, closed, ownSales] = await rest;
  const summary = must(sum, "No se ha podido calcular el resumen del sorteo").data as Summary;

  const raffle = c.kind === "raffle";
  const toSell = Math.max(0, summary.total - summary.sold - summary.voided);
  const unit = raffle ? "número" : "participación";
  const units = raffle ? "números" : "participaciones";
  const lastClose = raffle ? closed : null;
  // Con ganador, quién lo compró; sin él (4.30.6), los números vendidos sin cobrar, para avisar antes de sortear
  const [winner]: (NumberRow | undefined)[] = raffle && c.winning_number && isAdmin ? await fetchNumbers(supabase, id, { only: c.winning_number }) : [];
  const unpaid = raffle && isAdmin && c.status === "closed" && !c.winning_number ? await fetchUnpaidNumbers(supabase, id) : [];

  // 4.51.0 · Mensajes de WhatsApp ya escritos: al comprador del número ganador y para el grupo
  const pubUrl = c.public_enabled && c.public_slug ? publicRaffleUrl(c.public_slug) : null;
  const winnerPhone = winner?.sale_id ? phoneE164(winner.buyer_phone) : null;
  const winnerWa = raffle && c.winning_number && winnerPhone
    ? whatsappUrl(winnerPhone, winnerMessage({ buyer: winner?.buyer_name ?? null, number: c.winning_number, raffle: c.name, prize: c.prize_text, url: pubUrl }))
    : null;
  const groupWa = raffle && c.winning_number
    ? whatsappUrl(null, groupMessage({ number: c.winning_number, raffle: c.name, prize: c.prize_text, sold: !!winner?.sale_id, soldCount: summary.sold, raisedCents: summary.paid_cents ?? 0, url: pubUrl }))
    : "";

  // Totales propios (vendedor)
  const mine = { count: 0, shares: 0, total: 0, paid: 0 };
  for (const r of ownSales) {
    mine.count += 1;
    mine.shares += r.quantity;
    mine.total += r.total_cents;
    mine.paid += r.paid_cents;
  }

  return (
    <>
      <PageHeader
        title={c.name}
        back={c.archived_at ? { href: "/loteria?archivadas=1", label: "Archivadas" } : { href: "/loteria", label: "Sorteos" }}
        subtitle={
          <span className="flex flex-wrap items-center gap-2">
            <CampaignBadge status={c.status} />
            {c.archived_at && <span className="badge bg-negro/10 text-negro/70">Archivada</span>}
            {c.draw_type} · {fecha(c.draw_date)} · {NUMBERING_MODE_LABEL[c.numbering_mode]}
          </span>
        }
        actions={
          <>
            {c.status === "active" && (
              <Link href={`/loteria/${id}/vender`} className="btn-primary">
                <ShoppingCart size={16} /> Nueva venta
              </Link>
            )}
            {/* 5.19.0 · Cartel con el premio, el precio y el día del sorteo, para Instagram o WhatsApp */}
            {raffle && c.status === "active" && !c.archived_at && (
              <ShareImageButton url={`/api/loteria/${id}/cartel`} name={`rifa-${c.public_slug ?? c.ref_prefix.toLowerCase()}`} title="Cartel de la rifa" label="Cartel" className="btn-ghost" />
            )}
            {/* 4.48.0 · Activar es lo único que se puede hacer con un borrador: va arriba, en lugar de Nueva venta */}
            {c.status === "draft" && !c.archived_at && s.can("lottery_admin", "update") && (
              <form action={setCampaignStatus.bind(null, id, "active")}>
                <button className="btn-primary"><Play size={16} /> Activar ventas</button>
              </form>
            )}
          </>
        }
      />

      <div className="mb-6 grid gap-4 lg:grid-cols-[auto_1fr]">
        <div className="franja-datos flex items-center gap-5 overflow-hidden rounded-2xl bg-negro p-5 text-white shadow-lg">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/escudo.png" alt="" width={56} height={66} />
          <div>
            {raffle ? (
              <>
                <div className="text-xs tracking-[0.3em] text-dorado">RIFA</div>
                <div className="font-mono text-3xl font-black">1 – {c.total_shares}</div>
              </>
            ) : (
              <>
                <div className="text-xs tracking-[0.3em] text-dorado">NÚMERO</div>
                <div className="font-mono text-4xl font-black tracking-[0.25em]">{c.lottery_number}</div>
              </>
            )}
            <div className="mt-1 text-xs text-white/60">
              {euros(c.price_cents)} / {unit}
              {c.played_cents > 0 && ` · juega ${euros(c.played_cents)}`}
              {c.donation_cents > 0 && ` · donativo ${euros(c.donation_cents)}`}
            </div>
          </div>
        </div>
        <div className="card flex flex-col justify-center gap-2">
          <div className="flex justify-between text-sm">
            <span><b>{summary.sold}</b> {raffle ? "vendidos" : "vendidas"} de {summary.total}</span>
            <span className="text-negro/60">
              {summary.available} disponibles{summary.reserved ? ` · ${summary.reserved} ${raffle ? "reservados" : "reservadas"}` : ""}
              {summary.voided ? ` · ${summary.voided} ${raffle ? "anulados" : "anuladas"}` : ""}
            </span>
          </div>
          <Progress value={summary.sold} total={summary.total} />
        </div>
      </div>

      {isAdmin ? (
        <>
          <div className="mb-3 grid grid-cols-2 gap-3">
            <Stat label={raffle ? "Vendidos" : "Vendidas"} value={summary.sold} tone="dark"
              hint={`${euros(summary.sold_cents ?? 0)} · ${summary.sales_count ?? 0} ${summary.sales_count === 1 ? "venta" : "ventas"}`} />
            {/* 4.48.0 · Lo que queda por vender no es un error: en blanco, no en rojo */}
            <Stat label="Pendiente de vender" value={toSell} hint={`${euros(toSell * c.price_cents)} por vender`} />
          </div>
          <PaidLine paid={summary.paid_cents ?? 0} pending={summary.pending_cents ?? 0} pendingSales={summary.pending_sales} />
        </>
      ) : (
        <>
          <div className="mb-3 grid grid-cols-2 gap-3">
            <Stat label="Mis ventas" value={mine.shares} hint={`${units} · ${mine.count} ${mine.count === 1 ? "venta" : "ventas"}`} tone="dark" />
            <Stat label="Vendido" value={euros(mine.total)} tone="gold" />
          </div>
          <PaidLine paid={mine.paid} pending={mine.total - mine.paid} />
        </>
      )}

      {/* 4.48.0 · Panel de la campaña (auditoría UX/UI, hallazgo 8): antes, 9 botones iguales seguidos.
          Ahora Nueva venta va sola arriba, lo que se consulta son entradas como en Partidos y Plantilla,
          y Editar, Excel, Reabrir, Archivar y Eliminar están en «Más opciones», al final. */}
      {isAdmin && (
        <SectionShortcuts label="Más de la campaña" items={[
          { href: `/loteria/${id}/ventas`, icon: List, label: "Ventas" },
          { href: `/loteria/${id}/participaciones`, icon: Grid3x3, label: raffle ? "Números" : "Participaciones" },
          { href: `/loteria/${id}/vendedores`, icon: Users, label: c.numbering_mode === "booklet" ? "Vendedores y talonarios" : "Vendedores" },
          { href: `/loteria/${id}/cuentas`, icon: HandCoins, label: "Cuentas" },
        ]} />
      )}

      {finance && !c.to_finances && (
        <div className="card mb-6">
          <h2 className="mb-1 flex items-center gap-2 font-bold"><Wallet size={18} className="text-rojo" /> Finanzas</h2>
          <p className="text-sm text-negro/60">
            Este sorteo <b>no se lleva a Finanzas</b>: lo cobrado ({euros(finance.paid_cents)}) se queda solo aquí.
            {finance.transferred_cents !== 0 && (
              <> Lo que se pasó antes ({euros(finance.transferred_cents)}) sigue en Finanzas; si no debe estar, anúlalo allí.</>
            )}
            {s.can("lottery_admin", "update") && <> Se cambia en <Link href={`/loteria/${id}/editar`} className="font-semibold text-rojo underline">Editar</Link>.</>}
          </p>
        </div>
      )}

      {finance && c.to_finances && (
        <div className="card mb-6 flex flex-wrap items-center justify-between gap-4">
          <div className="min-w-0">
            <h2 className="mb-1 flex items-center gap-2 font-bold"><Wallet size={18} className="text-rojo" /> Finanzas</h2>
            <p className="text-sm text-negro/60">
              Cobrado: <b>{euros(finance.paid_cents)}</b> · Ya en Finanzas: <b>{euros(finance.transferred_cents)}</b>
              {finance.last_at && <> · último paso el {fecha(finance.last_at)}</>}
            </p>
          </div>
          {finance.paid_cents !== finance.transferred_cents && s.can("finances", "create") ? (
            <ImportCampaignButton action={importCampaign.bind(null, id)}
              label={finance.paid_cents > finance.transferred_cents
                ? `Pasar ${euros(finance.paid_cents - finance.transferred_cents)} a Finanzas`
                : `Apuntar devolución de ${euros(finance.transferred_cents - finance.paid_cents)}`} />
          ) : finance.paid_cents > 0 ? (
            <span className="badge bg-green-100 text-green-800">Todo pasado a Finanzas</span>
          ) : null}
        </div>
      )}

      {isAdmin && c.status !== "draft" && s.can("lottery_admin", "update") && (
        <div className="card mb-6">
          <h2 className="mb-2 flex items-center gap-2 font-bold"><Trophy size={18} className="text-dorado" /> Sorteo</h2>
          {raffle ? (
            c.winning_number ? (
              <div className="flex flex-wrap items-center gap-4">
                <div className="rounded-xl bg-dorado px-4 py-2 text-center text-negro">
                  <div className="text-[11px] font-bold tracking-[0.3em]">GANADOR</div>
                  <div className="font-mono text-3xl font-black">{c.winning_number}</div>
                </div>
                {winner?.sale_id ? (
                  <div className="text-sm">
                    <div>Comprador: <b>{winner.buyer_name}</b>{winner.buyer_phone ? ` · ${winner.buyer_phone}` : ""}</div>
                    <div>Vendido por: <b>{winner.seller_name}</b></div>
                    <Link href={`/loteria/venta/${winner.sale_id}`} className="font-semibold text-rojo">Ver venta {winner.reference}</Link>
                  </div>
                ) : (
                  <p className="text-sm">Ese número no se vendió.</p>
                )}
                <div className="w-full sm:ml-auto sm:w-auto">
                  <BomboReplay campaignId={id} number={c.winning_number} total={c.total_shares} campaign={c.name} sold={!!winner?.sale_id}
                    buyer={winner?.sale_id ? winner.buyer_name ?? null : null} seller={winner?.sale_id ? winner.seller_name ?? null : null} />
                </div>
                {/* 4.51.0 · Anunciarlo: imagen para compartir y mensajes de WhatsApp ya escritos */}
                <div className="flex w-full flex-wrap gap-2 halfway pt-4">
                  <ShareImageButton url={`/api/loteria/${id}/ganador`} name={`rifa-ganador-${c.winning_number}.png`} title="Imagen del ganador" label="Imagen del ganador" />
                  {winnerWa && (
                    <a href={winnerWa} target="_blank" rel="noopener noreferrer" className="btn-ghost text-sm"><MessageCircle size={15} className="text-green-600" /> Avisar al ganador</a>
                  )}
                  <a href={groupWa} target="_blank" rel="noopener noreferrer" className="btn-ghost text-sm"><MessagesSquare size={15} className="text-green-600" /> Mensaje para el grupo</a>
                </div>
                {winner?.sale_id && (
                  <PrizeDelivery campaignId={id} deliveredAt={c.prize_delivered_at} photoUrl={c.prize_photo_url}
                    mark={markPrizeDelivered.bind(null, id)} undo={undoPrizeDelivered.bind(null, id)} />
                )}
              </div>
            ) : (
              c.status === "closed" ? (
                <RaffleDrawForm action={drawRaffle.bind(null, id)} total={c.total_shares} campaignId={id} unpaid={unpaid} />
              ) : (
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="min-w-0 flex-1 text-sm text-negro/70">
                    Para sortear, primero <b>cierra las ventas</b>. Así se guarda la lista de números vendidos y su huella, que puedes compartir en el grupo antes de sacar el ganador.
                  </p>
                  {!c.archived_at && (
                    <form action={setCampaignStatus.bind(null, id, "closed")}>
                      <button className="btn-dark">Cerrar ventas</button>
                    </form>
                  )}
                </div>
              )
            )
          ) : c.status === "drawn" ? (
            <p className="text-sm">
              Premio por participación: <b>{euros(c.winning_prize_cents)}</b>
              {c.winning_prize_cents ? ` · Total a repartir: ${euros((c.winning_prize_cents ?? 0) * summary.sold)}` : " · No ha resultado premiado."}
            </p>
          ) : c.status !== "closed" ? (
            // 4.48.0 · «Registrar resultado» solo cuando las ventas están cerradas (auditoría UX/UI, hallazgo 20)
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="min-w-0 flex-1 text-sm text-negro/70">
                El sorteo es el <b>{fecha(c.draw_date)}</b>. Cuando se celebre, <b>cierra las ventas</b> y aquí podrás apuntar el premio.
              </p>
              {!c.archived_at && (
                <form action={setCampaignStatus.bind(null, id, "closed")}>
                  <button className="btn-dark">Cerrar ventas</button>
                </form>
              )}
            </div>
          ) : (
            <form action={setWinningPrize.bind(null, id)} className="flex flex-wrap items-end gap-2">
              <div>
                <label className="label" htmlFor="prize">Premio por participación tras el sorteo (€)</label>
                <input id="prize" name="prize" inputMode="decimal" className="input" placeholder="0,00" />
              </div>
              <button className="btn-dark">Registrar resultado</button>
            </form>
          )}
        </div>
      )}

      {raffle && isAdmin && (
        <div className="card mb-6 space-y-3">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 className="flex items-center gap-2 font-bold"><Globe size={18} className="text-rojo" /> Página pública</h2>
              <p className="text-sm text-negro/60">
                {c.public_enabled
                  ? "Cualquiera con el enlace ve los números vendidos (nunca a quién), comprueba el suyo con la referencia y consulta el acta del sorteo."
                  : "Apagada. Al encenderla, cualquiera con el enlace podrá ver qué números están vendidos (sin nombres), comprobar el suyo y ver el acta del sorteo."}
              </p>
            </div>
            {s.can("lottery_admin", "update") && (
              <form action={setRafflePublic.bind(null, id, !c.public_enabled)}>
                <button className={c.public_enabled ? "btn-ghost" : "btn-primary"}>{c.public_enabled ? "Apagar" : "Publicar"}</button>
              </form>
            )}
          </div>
          {c.public_enabled && c.public_slug && (
            <div className="flex flex-wrap items-center gap-2">
              <code className="min-w-0 max-w-full truncate rounded-lg bg-gris px-3 py-2 text-xs">{publicRaffleUrl(c.public_slug)}</code>
              <CopyButton text={publicRaffleUrl(c.public_slug)} />
              <a href={`/rifa/${c.public_slug}`} target="_blank" rel="noopener" className="btn-ghost"><ExternalLink size={16} /> Abrir</a>
            </div>
          )}
          {c.public_enabled && c.status === "draft" && (
            <p className="text-xs font-semibold text-rojo">La página se verá cuando actives las ventas.</p>
          )}
          {c.public_enabled && !c.public_purpose && (
            <p className="text-xs text-negro/65">Consejo: en <Link href={`/loteria/${id}/editar`} className="font-semibold text-rojo">Editar</Link> puedes poner el premio y a qué se destina lo recaudado.</p>
          )}
          {lastClose?.fingerprint ? (
            <div className="rounded-xl bg-gris p-3 text-sm">
              <p className="flex items-center gap-2 font-semibold"><Fingerprint size={16} /> Huella del cierre ({lastClose.sold_count} vendidos, {fecha(lastClose.created_at, true)})</p>
              <p className="mt-1 break-all font-mono text-xs text-negro/70">{lastClose.fingerprint}</p>
              <p className="mt-1 text-xs text-negro/65">Compártela en el grupo al cerrar las ventas: así cualquiera puede comprobar después que la lista no ha cambiado.</p>
            </div>
          ) : c.status === "active" ? (
            <p className="text-xs text-negro/65">Al pulsar «Cerrar ventas» se congela la lista de números vendidos y se guarda su huella en el acta.</p>
          ) : null}
        </div>
      )}

      <div className={`grid gap-6 ${isAdmin ? "lg:grid-cols-[1fr_22rem]" : ""}`}>
        <section className="card min-w-0">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-bold">{isAdmin ? "Últimas operaciones" : "Mis últimas ventas"}</h2>
            <Link href={isAdmin ? `/loteria/${id}/ventas` : "/mis-ventas"} className="text-sm font-semibold text-rojo">Ver todas</Link>
          </div>
          {latest.length ? <SalesTable rows={latest} showSeller={isAdmin} unit={raffle ? "núm." : "part."} /> : <Empty art="ticket" title="Talonario sin estrenar">Aún no hay ventas.</Empty>}
        </section>
        {isAdmin && (
          <section className="card min-w-0">
            <h2 className="mb-3 font-bold">Ranking de vendedores</h2>
            {ranking.length ? (
              <ol className="space-y-3">
                {ranking.map((r, i) => (
                  <li key={r.seller_id} className="flex items-center gap-3">
                    <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-black ${i === 0 ? "bg-dorado text-negro" : i < 3 ? "bg-negro text-white" : "bg-gris"}`}>{i + 1}</span>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-semibold">{r.full_name}</div>
                      <div className="text-xs text-negro/65">{r.shares} {raffle ? "núm." : "part."} · pendiente {euros(r.pending_cents)}</div>
                    </div>
                    <div className="text-sm font-bold tabular-nums">{euros(r.sold_cents)}</div>
                  </li>
                ))}
              </ol>
            ) : (
              <Empty art="bench" title="Banquillo vacío">Asigna vendedores a la campaña.</Empty>
            )}
          </section>
        )}
      </div>

      {isAdmin && (
        <details className="card group mt-6">
          <summary className="flex cursor-pointer list-none items-center gap-2 font-bold [&::-webkit-details-marker]:hidden">
            <MoreHorizontal size={18} /> Más opciones
            <span className="ml-auto text-sm font-normal text-negro/60 group-open:hidden">Editar, Excel{s.profile.role === "superadmin" ? ", archivar…" : "…"}</span>
          </summary>
          <div className="mt-4 space-y-5">
            <div className="flex flex-wrap gap-2">
              {s.can("lottery_admin", "update") && <Link href={`/loteria/${id}/editar`} className="btn-ghost"><Pencil size={16} /> Editar</Link>}
              <a href={`/api/loteria/${id}/export`} className="btn-ghost"><Download size={16} /> Excel</a>
              {s.can("lottery_admin", "update") && !c.archived_at && c.status === "closed" && (
                <form action={setCampaignStatus.bind(null, id, "active")}>
                  <button className="btn-ghost"><RotateCcw size={16} /> Reabrir ventas</button>
                </form>
              )}
            </div>
            {s.profile.role === "superadmin" && (
              <div className="space-y-3 halfway pt-4">
                <div>
                  <h2 className="flex items-center gap-2 font-bold"><ShieldAlert size={18} className="text-rojo" /> Archivar o eliminar</h2>
                  <p className="text-sm text-negro/60">
                    Solo lo ven los superadministradores. <b>Archivar</b> quita la campaña de la lista pero conserva todos los datos y se puede recuperar.
                    <b> Eliminar</b> la borra para siempre.
                  </p>
                </div>
                <div className="flex flex-wrap items-start gap-2">
                  <form action={archiveCampaign.bind(null, id, !c.archived_at)}>
                    <button className="btn-dark">
                      {c.archived_at ? <><ArchiveRestore size={16} /> Recuperar de archivadas</> : <><Archive size={16} /> Archivar campaña</>}
                    </button>
                  </form>
                  <DeleteCampaignForm action={deleteCampaign.bind(null, id)} name={c.name} sales={summary.sales_count ?? 0} />
                </div>
                {!c.archived_at && c.status === "active" && (
                  <p className="text-xs text-negro/65">Al archivar, las ventas se cierran automáticamente.</p>
                )}
              </div>
            )}
          </div>
        </details>
      )}
    </>
  );
}

/** Cobrado y pendiente de cobro: dato secundario (casi todo se paga al momento). */
function PaidLine({ paid, pending, pendingSales }: { paid: number; pending: number; pendingSales?: number }) {
  return (
    <p className="mb-6 flex flex-wrap gap-x-4 gap-y-1 rounded-xl bg-white px-4 py-2 text-sm text-negro/60 ring-1 ring-black/5">
      <span>Cobrado: <b className="text-negro">{euros(paid)}</b></span>
      <span>
        Pendiente de cobro: <b className={pending > 0 ? "text-rojo" : "text-negro"}>{euros(pending)}</b>
        {pendingSales ? ` (${pendingSales} ${pendingSales === 1 ? "venta" : "ventas"})` : ""}
      </span>
    </p>
  );
}
