import "server-only";
import type { createClient } from "@/lib/supabase/server";
import type { CumpleApp, TeamGame } from "@/lib/fiestas/absurdo-cumple";

type DB = Awaited<ReturnType<typeof createClient>>;

/** 4.35.0 · Para los datos absurdos del cumple: los partidos de cada jugador y los del Rayo (team: null si no se han podido leer). */
export async function fetchCumpleGames(supabase: DB, ids: string[]): Promise<{ apps: Map<string, CumpleApp[]>; team: TeamGame[] | null }> {
  const [apps, goals, team] = await Promise.all([
    supabase.from("match_appearances").select("player_id, match_id, match:matches!inner(match_date, status, mvp_player_id)").in("player_id", ids).eq("match.status", "played")
      .returns<{ player_id: string; match_id: string; match: { match_date: string; mvp_player_id: string | null } }[]>().then((r) => r.data ?? []),
    supabase.from("match_goals").select("match_id, scorer_id, assist_id").or(`scorer_id.in.(${ids.join(",")}),assist_id.in.(${ids.join(",")})`)
      .returns<{ match_id: string; scorer_id: string | null; assist_id: string | null }[]>().then((r) => r.data ?? []),
    supabase.from("matches").select("match_date, goals_for, goals_against").eq("status", "played").not("goals_for", "is", null).not("goals_against", "is", null)
      .order("match_date", { ascending: false }).limit(200)
      .returns<{ match_date: string; goals_for: number; goals_against: number }[]>().then((r) => r.data ?? null),
  ]);
  const byPlayer = new Map<string, CumpleApp[]>();
  for (const a of apps) {
    const mine = goals.filter((g) => g.match_id === a.match_id);
    byPlayer.set(a.player_id, [...(byPlayer.get(a.player_id) ?? []), {
      date: a.match.match_date,
      goals: mine.filter((g) => g.scorer_id === a.player_id).length,
      assists: mine.filter((g) => g.assist_id === a.player_id).length,
      mvp: a.match.mvp_player_id === a.player_id,
    }]);
  }
  return { apps: byPlayer, team: team && team.map((m) => ({ date: m.match_date, gf: m.goals_for, ga: m.goals_against })) };
}
