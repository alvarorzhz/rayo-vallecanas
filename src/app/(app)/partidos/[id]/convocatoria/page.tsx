import { notFound, redirect } from "next/navigation";
import { requirePerm } from "@/lib/sistema/session";
import { createClient } from "@/lib/supabase/server";
import { fetchCallups, fetchMatch } from "@/lib/partidos/match-queries";
import { fetchRoster } from "@/lib/plantilla/squad-queries";
import { fetchDiscipline } from "@/lib/partidos/discipline-queries";
import { fetchSuspensions } from "@/lib/partidos/suspension-queries";
import { SERVES } from "@/lib/partidos/suspensions";
import { hhmm, kickoffPending, longDay } from "@/lib/partidos/matches";
import { PageHeader } from "@/components/ui";
import { CallupEditor, DeleteCallupButton } from "@/components/matches/callup-forms";
import { deleteCallup, saveCallup } from "../../callup-actions";

export const metadata = { title: "Convocatoria" };

export default async function CallupPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await requirePerm("matches", "update");
  const supabase = await createClient();
  const m = await fetchMatch(supabase, id);
  if (!m) notFound();
  if (m.status === "played" || m.status === "cancelled") redirect(`/partidos/${m.id}`);
  const [roster, callups, disc, susp] = await Promise.all([
    fetchRoster(supabase, m.season), fetchCallups(supabase, m),
    // Ciclo de amarillas: solo cuenta en la liga
    m.competition === "league" ? fetchDiscipline(supabase) : Promise.resolve(null),
    // 4.38.1 · Sanciones del comité apuntadas en la ficha: cuentan en liga y copa
    SERVES.has(m.competition) ? fetchSuspensions(supabase) : Promise.resolve(null),
  ]);
  const suspended = Object.fromEntries([...(susp ?? new Map()).entries()]
    .filter(([, v]) => v.active).map(([pid, v]) => [pid, { left: v.active!.left, reason: v.active!.reason }]));
  const called = new Set(callups.map((c) => c.player_id));
  const pool = roster.filter((r) => r.status !== "left" || called.has(r.player_id));
  return (
    <>
      <PageHeader
        title={m.callup_published_at ? "Editar convocatoria" : "Preparar convocatoria"}
        subtitle={<><span className="inline-block first-letter:uppercase">{longDay(m.match_date)}</span>{m.kickoff ? ` · ${hhmm(m.kickoff)}` : kickoffPending(m) ? " · Hora por confirmar" : ""} · {m.is_home ? "En casa" : "Fuera"} contra {m.rival.name}</>}
        back={{ href: `/partidos/${m.id}`, label: "Partido" }}
      />
      <CallupEditor action={saveCallup.bind(null, m.id)} match={m} roster={pool} initial={callups.map((c) => ({ player_id: c.player_id, slot: c.slot }))}
        cards={disc ? Object.fromEntries(disc.byPlayer) : {}} suspended={suspended} />
      {callups.length > 0 && <div className="mt-6"><DeleteCallupButton action={deleteCallup.bind(null, m.id)} /></div>}
    </>
  );
}
