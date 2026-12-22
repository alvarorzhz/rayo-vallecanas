import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { CalendarDays, Clock, MapPin } from "lucide-react";
import { AuthShell } from "@/components/auth-shell";
import { ReplyBox } from "@/components/matches/callup-forms";
import { getPublicStatus } from "@/lib/sistema/app-settings-server";
import { createAdminClient } from "@/lib/supabase/admin";
import { verifyCallupLink } from "@/lib/convocatorias/callup-wa-server";
import { callupVs, callupWhen } from "@/lib/convocatorias/callup-wa";
import { hhmm } from "@/lib/partidos/matches";
import type { Reply } from "@/lib/convocatorias/callups";
import { replyFromLink } from "./actions";

export const dynamic = "force-dynamic";
// Enlace personal: ni Google ni la vista previa deben guardarlo
export const metadata: Metadata = { title: "Convocatoria", robots: { index: false, follow: false } };

function Gone({ title, text }: { title: string; text: string }) {
  return (
    <AuthShell title="Convocatoria" subtitle={title}>
      <div className="space-y-4 text-center">
        <p className="text-negro/80">{text}</p>
        <a href="/login" className="btn-primary w-full">Abrir la app</a>
      </div>
    </AuthShell>
  );
}

/**
 * 4.60.0 · Página del enlace que llega por WhatsApp: el jugador ve el partido y contesta Voy / Duda / No voy
 * sin iniciar sesión. Abrirla no cambia nada (WhatsApp la abre sola para la vista previa); solo cuenta al pulsar.
 */
export default async function CallupLinkPage({ params }: { params: Promise<{ token: string }> }) {
  if ((await getPublicStatus()).maintenance) redirect("/mantenimiento");
  const token = decodeURIComponent((await params).token);
  const who = await verifyCallupLink(token);
  if (!who) return <Gone title="ENLACE CADUCADO" text="Este enlace ya no vale. Contesta desde la app o pídele uno nuevo a un gestor." />;

  const admin = createAdminClient();
  const [{ data: m }, { data: player }, { data: row }] = await Promise.all([
    admin.from("matches").select("id, status, callup_published_at, is_home, match_date, kickoff, venue, meet_time, meet_place, callup_notes, rival:rivals!inner(name)").eq("id", who.matchId).maybeSingle(),
    admin.from("players").select("first_name, nickname").eq("id", who.playerId).maybeSingle(),
    admin.from("match_callups").select("reply, reply_note").eq("match_id", who.matchId).eq("player_id", who.playerId).maybeSingle(),
  ]);
  if (!m || !player) return <Gone title="NO ENCONTRADA" text="No encontramos esta convocatoria." />;
  if (!m.callup_published_at || !["scheduled", "postponed"].includes(m.status as string)) return <Gone title="CERRADA" text="Esta convocatoria ya está cerrada." />;
  if (!row) return <Gone title="FUERA DE LA LISTA" text="Ya no estás en esta convocatoria. Si crees que es un error, díselo a un gestor." />;

  const rival = (Array.isArray(m.rival) ? m.rival[0] : m.rival) as { name: string };
  const match = { ...m, rival } as Parameters<typeof callupVs>[0] & Parameters<typeof callupWhen>[0];
  const name = (player.nickname as string | null)?.trim() || (player.first_name as string);
  const when = callupWhen(match).replace(/^el /, "");
  const reply = row.reply as Reply;

  return (
    <AuthShell title="¡Estás convocado!" subtitle={`HOLA, ${name.toUpperCase()}`}>
      <div className="space-y-4">
        <div className="space-y-1.5">
          <p className="sport text-xl font-black leading-tight">{callupVs(match)}</p>
          <p className="flex items-start gap-2 text-sm"><CalendarDays size={16} className="mt-0.5 shrink-0 text-dorado" /> <span>{when.charAt(0).toUpperCase() + when.slice(1)}</span></p>
          {m.venue && <p className="flex items-start gap-2 text-sm"><MapPin size={16} className="mt-0.5 shrink-0 text-dorado" /> <span>{m.venue as string}</span></p>}
          {(m.meet_time || m.meet_place) && (
            <p className="flex items-start gap-2 text-sm"><Clock size={16} className="mt-0.5 shrink-0 text-dorado" />
              <span>Quedamos{m.meet_time && <> a las <b>{hhmm(m.meet_time as string)}</b></>}{m.meet_place && <> en <b>{m.meet_place as string}</b></>}</span>
            </p>
          )}
          {m.callup_notes && <p className="whitespace-pre-line rounded-xl bg-gris p-3 text-sm">{m.callup_notes as string}</p>}
        </div>
        <p className="text-sm font-semibold text-negro/70">{reply === "pending" ? "¿Vienes? Toca tu respuesta:" : "Ya contestaste. Si cambia algo, toca otra respuesta:"}</p>
        <ReplyBox action={replyFromLink.bind(null, token)} reply={reply} note={(row.reply_note as string | null) ?? null} />
        <a href={`/partidos/${m.id}`} className="block text-center text-xs text-negro/60 underline hover:text-rojo">Ver el partido en la app</a>
      </div>
    </AuthShell>
  );
}
