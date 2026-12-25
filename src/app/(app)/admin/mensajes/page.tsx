import { WebMessageCard, type InboxItem } from "@/components/admin/web-inbox";
import { Empty, PageHeader } from "@/components/ui";
import { madridDay, madridFormat } from "@/lib/comun/dates";
import { must } from "@/lib/comun/db-result";
import { waSendUrl } from "@/lib/convocatorias/callup-wa";
import { requirePerm } from "@/lib/sistema/session";
import { createClient } from "@/lib/supabase/server";
import { WEB_KINDS, contactLabel, isEmail, webMessageExpiry, webReply, type WebMessageRow } from "@/lib/web/web-messages";

export const metadata = { title: "Mensajes de la web" };

const hour = madridFormat({ hour: "2-digit", minute: "2-digit" });
const day = madridFormat({ day: "numeric", month: "long" });

function when(iso: string): string {
  const d = new Date(iso), now = new Date();
  if (madridDay(d) === madridDay(now)) return `hoy, ${hour.format(d)}`;
  if (madridDay(d) === madridDay(new Date(now.getTime() - 86400_000))) return `ayer, ${hour.format(d)}`;
  return day.format(d);
}

/** 5.40.0 · Lo que escribe la gente en «Juega con nosotros» de la web. Se borra solo a los 3 meses. */
export default async function WebInboxPage() {
  await requirePerm("users", "update");
  const supabase = await createClient();
  const [messages, people] = await Promise.all([
    supabase.from("web_messages").select("id, kind, name, contact, position, org, proposal, message, created_at, answered_at, answered_by").order("created_at", { ascending: false }).returns<WebMessageRow[]>(),
    supabase.from("member_directory").select("id, full_name"),
  ]);
  const rows = must(messages, "leer los mensajes de la web").data ?? [];
  const names = new Map((people.data ?? []).map((p) => [p.id as string, p.full_name as string]));

  const item = (m: WebMessageRow): InboxItem => {
    const email = isEmail(m.contact);
    const expires = `Se borra solo el ${day.format(webMessageExpiry(m.created_at))}.`;
    const by = m.answered_by ? names.get(m.answered_by) : null;
    return {
      id: m.id, title: WEB_KINDS.find((k) => k.key === m.kind)?.title ?? "Mensaje", who: [m.name, m.position ?? m.org].filter(Boolean).join(", "), when: when(m.created_at),
      proposal: m.proposal, message: m.message, contact: contactLabel(m.contact), email,
      href: email ? `mailto:${encodeURIComponent(m.contact).replace("%40", "@")}?subject=${encodeURIComponent("Tu mensaje al Rayo Vallecañas")}&body=${encodeURIComponent(webReply(m))}` : waSendUrl(`+${m.contact}`, webReply(m)) ?? "#",
      answered: m.answered_at ? `Contestado${by ? ` por ${by}` : ""}. ${expires}` : null, expires,
    };
  };
  const open = rows.filter((m) => !m.answered_at), done = rows.filter((m) => m.answered_at);

  return (
    <>
      <PageHeader title="Mensajes de la web" subtitle={rows.length ? (open.length ? `${open.length} sin contestar` : "Todo contestado") : "Lo que escribe la gente en «Juega con nosotros»"} />
      {!rows.length && <Empty title="Todavía no hay mensajes">Cuando alguien escriba desde la web para probar, pedir un amistoso o patrocinar, saldrá aquí y te llegará un aviso.</Empty>}
      {open.length > 0 && <div className="grid items-start gap-4 lg:grid-cols-2">{open.map((m) => <WebMessageCard key={m.id} m={item(m)} />)}</div>}
      {done.length > 0 && (
        <section className="mt-8">
          <h2 className="sport mb-3 text-xl font-black">Contestados</h2>
          <div className="grid items-start gap-4 lg:grid-cols-2">{done.map((m) => <WebMessageCard key={m.id} m={item(m)} />)}</div>
        </section>
      )}
    </>
  );
}
