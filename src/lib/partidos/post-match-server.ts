import "server-only";
import type { createClient } from "@/lib/supabase/server";
import type { MatchRow } from "@/lib/partidos/matches";
import type { ReportView } from "@/lib/partidos/reports";
import { shirtName } from "@/lib/plantilla/squad";
import { getForecastQuick, getStandings } from "@/lib/liga/league-table";
import { hitos, jornada, type Hito, type HitoGame, type HitoPlayer, type Jornada } from "@/lib/partidos/post-match";

type DB = Awaited<ReturnType<typeof createClient>>;

/**
 * 4.36.0 · «La jornada, de un vistazo» para un partido de liga ya jugado.
 * Solo para el último partido nuestro y mientras su jornada sea la última jugada de la liga
 * (si no, la tabla de hoy ya no dice cómo quedó aquella jornada). null si la liga no responde
 * o aún no tiene nuestro resultado.
 */
export async function fetchJornada(supabase: DB, m: MatchRow): Promise<Jornada | null> {
  if (m.competition !== "league" || m.status !== "played" || !m.ext_id?.startsWith("futormes:")) return null;
  const st = await getStandings(supabase);
  if (!st?.table.games?.length) return null;
  const extId = m.ext_id.slice(9);
  const ours = st.table.games.find((g) => g.extId === extId);
  if (!ours || ours.status !== "played") return null;
  // Nuestro último partido jugado en la liga y la jornada más reciente con resultados
  const mine = st.table.games.filter((g) => (g.homeId === st.us || g.awayId === st.us) && g.status === "played")
    .sort((a, b) => (a.date + (a.time ?? "")).localeCompare(b.date + (b.time ?? "")));
  if (mine.at(-1)?.extId !== extId || (st.table.round && st.table.round !== ours.round)) return null;
  const forecast = await getForecastQuick(st.competition, st.us).catch(() => null);
  return jornada(st.table.rows, st.table.games, st.us, extId, forecast);
}

/**
 * 4.36.0 · «Hitos del partido»: cifras redondas de los jugadores y rachas o récords del equipo.
 * Solo para el último partido jugado (los totales de hoy ya cuentan este partido y ninguno después).
 */
export async function fetchHitos(supabase: DB, m: MatchRow, report: ReportView | null): Promise<Hito[]> {
  if (m.status !== "played" || m.goals_for == null || m.goals_against == null) return [];
  const { data: played } = await supabase.from("matches").select("id, season, match_date, kickoff, goals_for, goals_against")
    .eq("status", "played").neq("competition", "friendly").not("goals_for", "is", null).not("goals_against", "is", null)
    .order("match_date", { ascending: true }).order("kickoff", { ascending: true, nullsFirst: true })
    .returns<{ id: string; season: string; match_date: string; kickoff: string | null; goals_for: number; goals_against: number }[]>();
  const history: HitoGame[] = (played ?? []).map((g) => ({ id: g.id, season: g.season, gf: g.goals_for, ga: g.goals_against }));
  if (history.at(-1)?.id !== m.id) return [];

  // Lo que hizo hoy cada uno
  type Today = HitoPlayer["today"] & { name: string };
  const today = new Map<string, Today>();
  const get = (id: string, name: string) => {
    let t = today.get(id);
    if (!t) today.set(id, t = { name, app: false, goals: 0, assists: 0, mvp: false, clean: false });
    return t;
  };
  for (const a of report?.appearances ?? []) {
    const t = get(a.player_id, shirtName(a.player));
    t.app = true;
    // Igual que en las estadísticas (5.1.0): portería a cero para todos los que se pusieron de portero si no encajamos
    t.clean = a.goalkeeper && m.goals_against === 0;
  }
  for (const g of report?.goals ?? []) {
    if (g.scorer) get(g.scorer.player_id, shirtName(g.scorer.player)).goals++;
    if (g.assist) get(g.assist.player_id, shirtName(g.assist.player)).assists++;
  }
  if (report?.mvp) get(report.mvp.player_id, shirtName(report.mvp.player)).mvp = true;

  const ids = [...today.keys()];
  const [{ data: totals }, { data: seasonRows }] = ids.length
    ? await Promise.all([
        supabase.from("squad_members_full").select("player_id, apps, goals, assists, mvps, clean_sheets").in("player_id", ids)
          .returns<{ player_id: string; apps: number; goals: number; assists: number; mvps: number; clean_sheets: number }[]>(),
        supabase.from("squad_members_full").select("player_id, goals").eq("season", m.season)
          .returns<{ player_id: string; goals: number }[]>(),
      ])
    : [{ data: [] }, { data: [] }];

  const sum = new Map<string, HitoPlayer["total"]>();
  for (const r of totals ?? []) {
    const t = sum.get(r.player_id) ?? { apps: 0, goals: 0, assists: 0, mvps: 0, clean: 0 };
    sum.set(r.player_id, { apps: t.apps + r.apps, goals: t.goals + r.goals, assists: t.assists + r.assists, mvps: t.mvps + r.mvps, clean: t.clean + r.clean_sheets });
  }
  const seasonGoals = new Map((seasonRows ?? []).map((r) => [r.player_id, r.goals]));
  // Sin sus totales (p. ej. sin permiso para ver la plantilla) no se puede saber qué cifra ha alcanzado: se salta
  const players: HitoPlayer[] = ids.filter((id) => sum.has(id)).map((id) => {
    const t = today.get(id)!;
    const s = sum.get(id)!;
    return {
      id, name: t.name,
      // Los totales ya cuentan este partido; por si el acta aún no ha llegado a ellos, nunca menos que lo de hoy
      total: { apps: Math.max(s.apps, +t.app), goals: Math.max(s.goals, t.goals), assists: Math.max(s.assists, t.assists), mvps: Math.max(s.mvps, +t.mvp), clean: Math.max(s.clean, +t.clean) },
      today: { app: t.app, goals: t.goals, assists: t.assists, mvp: t.mvp, clean: t.clean },
      seasonGoals: Math.max(seasonGoals.get(id) ?? 0, t.goals),
    };
  });
  const otherSeasonBest = Math.max(0, ...(seasonRows ?? []).filter((r) => !today.has(r.player_id)).map((r) => r.goals));
  return hitos(players, history, { otherSeasonBest });
}
