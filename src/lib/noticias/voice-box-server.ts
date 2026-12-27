import "server-only";
import type { createClient } from "@/lib/supabase/server";
import { logDbError } from "@/lib/comun/db-result";
import { KIND_LABEL } from "@/lib/noticias/news";
import { frontQuote } from "@/lib/noticias/news-layout";
import { zoneBy } from "@/lib/noticias/mixed-zone";
import { fetchZones } from "@/lib/noticias/mixed-zone-server";
import { CARD, type ArticleCard } from "@/lib/noticias/news-queries";
import { pickSaid, quotesBy, type ResultGoal, type Said } from "@/lib/noticias/voice-box";
import { shirtName, type Player } from "@/lib/plantilla/squad";

/** 5.45.0 · Lo que ha publicado La Voz de un partido y de un jugador, para enseñarlo en sus pantallas. */
type DB = Awaited<ReturnType<typeof createClient>>;

export type MatchVoice = {
  report: ArticleCard | null; preview: ArticleCard | null;
  quote: { text: string; by: string | null; zone: boolean } | null;
};

export async function fetchMatchVoice(supabase: DB, matchId: string): Promise<MatchVoice | null> {
  const [r, zones] = await Promise.all([
    supabase.from("news_articles").select(CARD).eq("match_id", matchId).eq("status", "published").in("kind", ["cronica", "previa"])
      .order("published_at", { ascending: false }).returns<ArticleCard[]>(),
    fetchZones(supabase, [matchId]),
  ]);
  logDbError(r, "La Voz en el partido");
  const report = r.data?.find((a) => a.kind === "cronica") ?? null;
  const preview = r.data?.find((a) => a.kind === "previa") ?? null;
  if (!report && !preview) return null;
  // La zona mixta se lee dentro de la crónica: hasta que no la haya, no se adelanta
  const q = report && frontQuote([report], Date.parse(report.published_at ?? ""), () => (zones.get(matchId) ?? []).map((z) => ({ text: z.answer, by: zoneBy(z) })));
  return { report, preview, quote: q && { text: q.text, by: q.by, zone: q.zone } };
}

/** La crónica publicada de un partido (para llegar a ella desde su previa). */
export async function fetchReportId(supabase: DB, matchId: string): Promise<string | null> {
  const r = await supabase.from("news_articles").select("id").eq("match_id", matchId).eq("kind", "cronica").eq("status", "published")
    .order("published_at", { ascending: false }).limit(1).returns<{ id: string }[]>();
  logDbError(r, "crónica del partido");
  return r.data?.[0]?.id ?? null;
}

/** Quién marcó los nuestros en un partido, por su mote. */
export async function fetchGoalNames(supabase: DB, matchId: string): Promise<ResultGoal[]> {
  const r = await supabase.from("match_goals").select("own_goal, sort, scorer:players!match_goals_scorer_id_fkey(first_name, last_name, nickname)").eq("match_id", matchId).order("sort")
    .returns<{ own_goal: boolean; scorer: Pick<Player, "first_name" | "last_name" | "nickname"> | null }[]>();
  logDbError(r, "goles del resultado");
  return (r.data ?? []).map((g) => ({ name: g.scorer ? shirtName(g.scorer) : null, own: g.own_goal }));
}

export type PlayerVoice = { said: Said[]; interviews: ArticleCard[] };

export async function fetchPlayerVoice(supabase: DB, player: Pick<Player, "id" | "first_name" | "last_name" | "nickname">, numbers: (number | null)[]): Promise<PlayerVoice | null> {
  const name = shirtName(player);
  const [iv, zone, named] = await Promise.all([
    supabase.from("news_articles").select(CARD).eq("kind", "entrevista").eq("player_id", player.id).eq("status", "published")
      .order("published_at", { ascending: false }).limit(2).returns<ArticleCard[]>(),
    supabase.from("mixed_zone").select("id, match_id, answer, answered_at").eq("player_id", player.id).eq("status", "answered").eq("hidden", false)
      .order("answered_at", { ascending: false }).limit(6).returns<{ id: string; match_id: string; answer: string; answered_at: string }[]>(),
    supabase.from("news_articles").select(CARD).in("kind", ["cronica", "previa", "entrevista"]).eq("status", "published").ilike("body", `%${name.replace(/[\\%_]/g, "\\$&")}%`)
      .order("published_at", { ascending: false }).limit(20).returns<ArticleCard[]>(),
  ]);
  logDbError(iv, "entrevistas del jugador");
  logDbError(zone, "zona mixta del jugador");
  logDbError(named, "citas del jugador");
  const ids = [...new Set((zone.data ?? []).map((z) => z.match_id))];
  const reports = ids.length
    ? await supabase.from("news_articles").select("id, match_id, match:matches(round)").eq("kind", "cronica").eq("status", "published").in("match_id", ids)
        .returns<{ id: string; match_id: string; match: { round: string | null } | null }[]>()
    : null;
  if (reports) logDbError(reports, "crónicas de la zona mixta");
  const byMatch = new Map((reports?.data ?? []).map((a) => [a.match_id, a]));
  const interviews = iv.data ?? [];
  const said = pickSaid([
    ...(zone.data ?? []).flatMap((z) => {
      const a = byMatch.get(z.match_id);
      return a ? [{ id: z.id, text: z.answer, where: "Zona mixta", round: a.match?.round ?? null, href: `/la-voz/${a.id}#zona-mixta`, at: z.answered_at }] : [];
    }),
    ...quotesBy(named.data ?? [], name, numbers, (a) => KIND_LABEL[a.kind]),
  ], interviews.map((a) => a.title));
  return said.length || interviews.length ? { said, interviews } : null;
}
