import Link from "next/link";
import { redirect } from "next/navigation";
import { BellRing, MessageCircle, MessagesSquare, Vote } from "lucide-react";
import { getSession } from "@/lib/sistema/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/ui";
import { NoticeCatalog, NoticeHistory, type LogRow } from "@/components/notice-panels";
import { NoticeForm } from "@/components/notice-form";
import { PollForm } from "@/components/polls/poll-forms";
import { createPoll } from "@/app/(app)/votaciones/actions";
import { areaOf, type NoticeArea } from "@/lib/push/notifications";
import { sendNotice } from "./actions";
import { SITE_URL } from "@/lib/comun/site";
import { phoneE164 } from "@/lib/comun/format";
import { madridFormat } from "@/lib/comun/dates";
import { logDbError } from "@/lib/comun/db-result";
import { whatsappUrl } from "@/lib/loteria/winner";
import { pushGroupWaText, pushWaText } from "@/lib/push/push-wa";

export const metadata = { title: "Avisos" };


export default async function NoticesPage({ searchParams }: { searchParams: Promise<{ tipo?: string }> }) {
  const { tipo } = await searchParams;
  const s = await getSession();
  if (!s.can("users", "update") && !s.can("lottery_admin", "update")) redirect("/?error=permiso");
  const isPoll = tipo === "votacion";
  const admin = createAdminClient();
  const supabase = await createClient();
  const [{ data: subs }, { data: people }, { data: log }, { count: openPolls }] = await Promise.all([
    admin.from("push_subscriptions").select("user_id"),
    admin.from("profiles").select("id, full_name, phone").eq("active", true).order("full_name"),
    supabase.from("push_log").select("*").order("created_at", { ascending: false }).limit(60).returns<LogRow[]>(),
    supabase.from("polls").select("id", { count: "exact", head: true }).gt("closes_at", new Date().toISOString()),
  ]);
  const active = people ?? [];
  const subscribed = new Set((subs ?? []).map((r) => r.user_id));
  // 5.37.0 · A quién no le llega nada, con el WhatsApp ya escrito. El teléfono de la ficha se lee con los permisos de quien mira.
  const missing = s.can("users", "update") ? active.filter((p) => !subscribed.has(p.id)) : [];
  const { data: cards } = missing.length
    ? await supabase.from("players").select("user_id, priv:player_private(phone)").in("user_id", missing.map((p) => p.id)).returns<{ user_id: string; priv: { phone: string | null } | null }[]>()
    : { data: [] };
  // 5.48.0 · Desde cuándo no entra (solo superadministradores, como en Usuarios): quien no abre la app no ve el recordatorio de Inicio
  const seenRes = missing.length && s.profile.role === "superadmin"
    ? await supabase.from("user_activity").select("user_id, last_seen_at").in("user_id", missing.map((p) => p.id))
    : null;
  if (seenRes) logDbError(seenRes, "avisos (última vez en la app)");
  const seenOn = new Map((seenRes?.data ?? []).map((a) => [a.user_id as string, madridFormat({ day: "numeric", month: "short" }).format(new Date(a.last_seen_at as string))]));
  const cardPhone = new Map((cards ?? []).map((c) => [c.user_id, c.priv?.phone ?? null]));

  // Cada uno ve en el historial solo los avisos de lo que puede ver (los de ventas o patrocinios llevan importes)
  const sees: Record<NoticeArea, boolean> = {
    manual: true, polls: true, matches: s.can("matches"), squad: s.can("squad"), news: s.can("news"), league: s.can("matches"), lottery: s.can("lottery_admin"), sponsors: s.can("sponsors"),
    fees: s.can("finances"), backup: s.profile.role === "superadmin", access: s.can("users", "update"), web: s.can("users", "update"),
  };
  const recent = (log ?? []).filter((r) => sees[areaOf(r.url, r.tag)]).slice(0, 25);

  const tab = (on: boolean) => `flex flex-1 items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-sm font-bold transition sm:flex-none ${on ? "tab-on bg-negro text-white shadow" : "text-negro/70 hover:text-rojo"}`;

  return (
    <>
      <PageHeader title="Avisos" subtitle="Manda una notificación o lanza una votación al móvil de los miembros del equipo."
        actions={<Link href="/votaciones" className="btn-ghost px-3 py-1.5 text-sm"><Vote size={15} className="text-rojo" /> Ver votaciones{openPolls ? ` (${openPolls} abierta${openPolls > 1 ? "s" : ""})` : ""}</Link>} />
      <div className="grid gap-6 lg:grid-cols-[1fr_18rem]">
        <section className="card space-y-4">
          <div role="tablist" className="flex gap-1 rounded-xl bg-gris p-1">
            <Link href="/admin/avisos" replace scroll={false} role="tab" aria-selected={!isPoll} className={tab(!isPoll)}><BellRing size={15} /> Aviso</Link>
            <Link href="/admin/avisos?tipo=votacion" replace scroll={false} role="tab" aria-selected={isPoll} className={tab(isPoll)}><Vote size={15} /> Votación</Link>
          </div>
          {isPoll ? <PollForm action={createPoll} /> : <NoticeForm action={sendNotice} />}
        </section>
        <aside className="card space-y-2 text-sm">
          <div className="text-xs font-bold uppercase tracking-wider text-negro/65">Avisos activados</div>
          <div className="text-3xl font-black">{active.filter((p) => subscribed.has(p.id)).length} <span className="text-base font-semibold text-negro/65">de {active.length} personas</span></div>
          <p className="text-negro/60">La app se lo recuerda en Inicio a quien no los tiene. También se activan en <b>Mi perfil</b>.</p>
          <p className="text-negro/60">Abajo tienes los avisos que manda la app sola y los últimos que han salido.</p>
          {missing.length > 0 && (
            <div className="border-t border-black/5 pt-3">
              <h2 className="font-bold">Sin avisos ({missing.length})</h2>
              <p className="mt-0.5 text-xs text-negro/65">Escríbeles: el mensaje va hecho, con el enlace para activarlos. Quien no abre la app no ve el recordatorio.</p>
              <a href={whatsappUrl(null, pushGroupWaText(SITE_URL))} target="_blank" rel="noopener" className="btn-ghost mt-2 w-full text-sm">
                <MessagesSquare size={16} className="text-green-700" aria-hidden /> Mensaje para el grupo
              </a>
              <ul className="mt-1 divide-y divide-black/5">
                {missing.map((p) => {
                  const phone = phoneE164(p.phone) ?? phoneE164(cardPhone.get(p.id));
                  return (
                    <li key={p.id} className="flex items-center gap-2 py-1">
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-semibold">{p.full_name}</span>
                        {seenOn.has(p.id) && <span className="block text-xs text-negro/65">Última vez en la app: {seenOn.get(p.id)}</span>}
                        {!phone && <span className="block text-xs text-negro/65">Sin teléfono: eliges tú el chat</span>}
                      </span>
                      <a href={whatsappUrl(phone, pushWaText(p.full_name, SITE_URL))} target="_blank" rel="noopener" aria-label={`Escribir por WhatsApp a ${p.full_name}`}
                        className="grid size-11 shrink-0 place-items-center rounded-lg text-green-700 hover:bg-gris"><MessageCircle size={20} aria-hidden /></a>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </aside>
      </div>

      <NoticeHistory rows={recent} />
      <NoticeCatalog />
    </>
  );
}
