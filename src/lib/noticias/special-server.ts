import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { logDbError } from "@/lib/comun/db-result";
import { getCompetitionStandings } from "@/lib/liga/league-table";
import { fetchZones } from "@/lib/noticias/mixed-zone-server";
import { quotesOf, shirtOf, who } from "@/lib/noticias/news-layout";
import { CARD, fetchSpeakers, type ArticleCard } from "@/lib/noticias/news-queries";
import { mvpsOf, pickPhotos, pickQuotes, scorersOf, specialsOf, stepsOf, type SaidQuote, type Special } from "@/lib/noticias/special";
import { splitSentences } from "@/lib/noticias/president";
import { todayMadrid } from "@/lib/partidos/matches";
import { shirtName, type Player } from "@/lib/plantilla/squad";
import type { LeagueGame } from "@/lib/temporada/balance";
import { fetchBalanceFacts, readBalancePress } from "@/lib/temporada/balance-server";
import { teamSummary } from "@/lib/temporada/season-summary";
import { competitionShort, fetchSummaryData } from "@/lib/temporada/season-summary-queries";

/** 5.46.0 · El número especial al acabar una liga. Sin tablas nuevas: todo se calcula de lo que ya hay. */
type DB = Awaited<ReturnType<typeof createClient>>;
export type SpecialRef = Special & { league: string };

type Row = { league_competition: string; season: string; match_date: string; status: string; goals_for: number | null; goals_against: number | null };

/** Los números especiales que hay o están a punto de salir. */
export const fetchSpecials = cache(async (): Promise<SpecialRef[]> => {
  const supabase = await createClient();
  const [games, comps] = await Promise.all([
    supabase.from("matches").select("league_competition, season, match_date, status, goals_for, goals_against").eq("competition", "league").not("league_competition", "is", null)
      .order("match_date", { ascending: false }).limit(1000).returns<Row[]>(),
    supabase.from("league_competitions").select("competition, name").returns<{ competition: string; name: string | null }[]>(),
  ]);
  logDbError(games, "números especiales");
  logDbError(comps, "ligas de los números especiales");
  const name = new Map((comps.data ?? []).map((c) => [c.competition, c.name]));
  return specialsOf((games.data ?? []).map((r): LeagueGame => ({ competition: r.league_competition, season: r.season, date: r.match_date, status: r.status, gf: r.goals_for, ga: r.goals_against })), todayMadrid())
    .map((x) => ({ ...x, league: competitionShort(name.get(x.competition)) }));
});

/** El que se pide, si quien mira puede verlo: ya ha salido, o es un superadministrador ensayando. */
export async function findSpecial(competition: string, isSuper: boolean): Promise<SpecialRef | null> {
  const s = (await fetchSpecials()).find((x) => x.competition === competition);
  return s && (s.out || (isSuper && s.preview)) ? s : null;
}

/** Todo lo que cuenta. Llamar después de comprobar los permisos de La Voz y de Partidos. */
export async function loadSpecial(supabase: DB, ref: SpecialRef) {
  const data = await fetchSummaryData(supabase, { kind: "competition", competition: ref.competition, name: ref.league, season: ref.season, finished: ref.out });
  const ids = data.matches.map((m) => m.id);
  const people = [...new Set([...data.goals.map((g) => g.scorer_id), ...data.matches.map((m) => m.mvp_player_id)].filter((x): x is string => !!x))];
  const stage = { competition: ref.competition, season: ref.season, final: ref.out, left: ref.left, key: ref.key, league: ref.league, next: null };
  const [rounds, players, news, zones, standings, press, facts] = await Promise.all([
    supabase.from("matches").select("id, round").in("id", ids).returns<{ id: string; round: string | null }[]>(),
    supabase.from("players").select("id, first_name, last_name, nickname").in("id", people).returns<Pick<Player, "id" | "first_name" | "last_name" | "nickname">[]>(),
    supabase.from("news_articles").select(CARD).eq("kind", "cronica").eq("status", "published").in("match_id", ids).order("published_at", { ascending: false }).returns<ArticleCard[]>(),
    fetchZones(supabase, ids),
    getCompetitionStandings(supabase, ref.competition, 2500).catch(() => null),
    readBalancePress(stage).catch(() => null),
    fetchBalanceFacts(stage).catch(() => null),
  ]);
  logDbError(rounds, "jornadas del especial");
  logDbError(players, "jugadores del especial");
  logDbError(news, "crónicas del especial");
  const reports = news.data ?? [];
  const [speakers, reacts] = await Promise.all([
    fetchSpeakers(supabase, reports.map((a) => a.body)),
    reports.length ? supabase.from("news_reactions").select("article_id").in("article_id", reports.map((a) => a.id)).returns<{ article_id: string }[]>() : Promise.resolve(null),
  ]);
  if (reacts) logDbError(reacts, "reacciones del especial");
  const count = new Map<string, number>();
  for (const r of reacts?.data ?? []) count.set(r.article_id, (count.get(r.article_id) ?? 0) + 1);

  const names = new Map((players.data ?? []).map((p) => [p.id, shirtName(p)]));
  const nameOf = (id: string) => names.get(id) ?? "un excompañero";
  const round = new Map((rounds.data ?? []).map((r) => [r.id, r.round]));
  const reportOf = new Map(reports.map((a) => [a.match_id!, a.id]));
  const said = reports.flatMap((a): SaidQuote[] => {
    const base = { round: a.match?.round ?? null, date: a.match?.match_date ?? "" };
    return [
      ...(zones.get(a.match_id!) ?? []).map((z) => ({ ...base, zone: true, text: z.answer, name: z.name, number: z.number, photo: z.photo, href: `/la-voz/${a.id}#zona-mixta` })),
      ...quotesOf(a.body).flatMap((q) => {
        if (!q.by) return [];
        const p = speakers[who(q.by)];
        return [{ ...base, zone: false, text: q.text, name: q.by.split(",")[0].trim(), number: shirtOf(q.by) ?? p?.number ?? null, photo: p?.photo ?? null, href: `/la-voz/${a.id}` }];
      }),
    ];
  });
  const team = teamSummary(data.matches);
  const row = standings?.table.rows.find((r) => r.teamId === standings.us) ?? null;
  const report = press?.facts.report ?? facts?.report ?? null;
  return {
    ref, team, points: row?.points ?? team.W * 3 + team.D, row,
    steps: stepsOf(data.matches.map((m) => ({ ...m, round: round.get(m.id) }))).map((x) => ({ ...x, href: reportOf.has(x.id) ? `/la-voz/${reportOf.get(x.id)}` : `/partidos/${x.id}`, report: reportOf.has(x.id) })),
    ...pickPhotos(reports, count),
    scorers: scorersOf(data.goals, nameOf), mvps: mvpsOf(data.matches, nameOf), quotes: pickQuotes(said),
    // De lo que dijo Don Rayo, el final: es donde pone la nota
    grade: report && { final: report.final, average: report.average, verdict: report.verdict, text: press ? splitSentences(press.text).slice(-3).join(" ") : null },
  };
}
export type SpecialData = Awaited<ReturnType<typeof loadSpecial>>;
