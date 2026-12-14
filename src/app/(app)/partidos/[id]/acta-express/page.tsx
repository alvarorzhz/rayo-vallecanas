import { notFound, redirect } from "next/navigation";
import { requirePerm } from "@/lib/sistema/session";
import { createClient } from "@/lib/supabase/server";
import { fetchCallups, fetchMatch, fetchReportPool } from "@/lib/partidos/match-queries";
import { fetchLiveEvents } from "@/lib/partidos/live-queries";
import { fetchDiscipline } from "@/lib/partidos/discipline-queries";
import { fetchLeagueDraft } from "@/lib/partidos/league-draft-server";
import { liveScore } from "@/lib/partidos/live";
import { buildExpressDraft, canExpress } from "@/lib/partidos/acta-express";
import { CLUB_NAME, todayMadrid } from "@/lib/partidos/matches";
import { lineOf, shirtName } from "@/lib/plantilla/squad";
import { PageHeader } from "@/components/ui";
import { ActaExpress, type ExpressPlayer } from "@/components/matches/acta-express";
import { saveExpress } from "../../report-actions";

export const metadata = { title: "Acta express" };
export const maxDuration = 30;

/** La web de la liga a veces tarda: si no contesta en este tiempo, el acta sale sin ella (se puede sumar luego). */
const LEAGUE_WAIT_MS = 6000;

export default async function ActaExpressPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ directo?: string }> }) {
  const [{ id }, { directo }] = await Promise.all([params, searchParams]);
  await requirePerm("matches", "update");
  const supabase = await createClient();
  const m = await fetchMatch(supabase, id);
  if (!m) notFound();
  if (m.report_saved_at) redirect(`/partidos/${m.id}/acta`);
  if (!canExpress(m, todayMadrid())) redirect(`/partidos/${m.id}`);

  const fromLeague = !!m.ext_id?.startsWith("futormes:");
  const [callups, pool, live, disc, league] = await Promise.all([
    fetchCallups(supabase, m),
    fetchReportPool(supabase, m.season),
    fetchLiveEvents(supabase, m.id),
    m.competition === "league" ? fetchDiscipline(supabase) : Promise.resolve(null),
    // 4.66.0 · El acta llega preparada con lo que diga la liga (si ya lo ha publicado)
    fromLeague
      ? Promise.race([fetchLeagueDraft(supabase, m.id), new Promise<{ error: string }>((r) => setTimeout(() => r({ error: "La web de la liga no contesta" }), LEAGUE_WAIT_MS))])
      : Promise.resolve(null),
  ]);

  // Marcador: el guardado; si no, el del acta en vivo; si no, lo que sumen los goleadores de la liga
  const ls = liveScore(live);
  const leagueGoals = league && "draft" in league && league.draft ? league.draft.goals.length : 0;
  const scoreFrom: "match" | "live" | "league" | null = m.status === "played" ? "match" : live.length ? "live" : leagueGoals ? "league" : null;
  const gf = m.status === "played" ? m.goals_for ?? 0 : live.length ? ls.gf : leagueGoals;
  const ga = m.status === "played" ? m.goals_against ?? 0 : live.length ? ls.ga : 0;

  const positions = new Map(pool.map((p) => [p.player_id, p.position]));
  const { draft, sources } = buildExpressDraft({
    callups, live, league: league && "draft" in league ? league.draft ?? null : null, positions, goalsFor: gf, goalsAgainst: ga,
  });
  const going = new Set(callups.filter((c) => c.reply === "yes" || c.slot != null).map((c) => c.player_id));
  const players: ExpressPlayer[] = pool.map((p) => ({
    id: p.player_id, name: shirtName(p.player), number: p.number, gk: lineOf(p.position) === "GK",
    going: going.has(p.player_id), inCycle: disc ? disc.byPlayer.get(p.player_id)?.inCycle ?? 0 : null,
  }));

  return (
    <>
      <PageHeader title="Acta express" subtitle={m.is_home ? `${CLUB_NAME} vs ${m.rival.name}` : `${m.rival.name} vs ${CLUB_NAME}`}
        back={{ href: `/partidos/${m.id}`, label: "Partido" }} />
      <ActaExpress
        matchId={m.id} home={m.is_home} rival={m.rival} players={players} initial={draft}
        score={{ gf, ga, from: scoreFrom }}
        sources={{ ...sources, leagueNote: fromLeague && !sources.league && league && "error" in league ? league.error ?? null : null }}
        hasLineup={callups.some((c) => c.slot != null)}
        startAtSummary={directo === "1"}
        save={saveExpress.bind(null, m.id)}
      />
    </>
  );
}
