import "server-only";
import type { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { seasonOf } from "@/lib/comun/season";
import { COMPETITION_LABEL, form, hhmm, longDay, outcomeOf, relativeDay, shortDay, type MatchRow } from "@/lib/partidos/matches";
import { fetchCallups, fetchMatch, fetchMatchday, fetchReport } from "@/lib/partidos/match-queries";
import { getStandings, type StandingRow } from "@/lib/liga/league-table";
import { leagueStarted, rivalRow } from "@/lib/liga/standings";
import { POSITION_LABEL, shirtName, type Membership, type Player } from "@/lib/plantilla/squad";
import type { FrontGoal, Speakers } from "@/lib/noticias/news-layout";
import { quotesOf, who } from "@/lib/noticias/news-layout";
import type { ReportView } from "@/lib/partidos/reports";
import { birthdays, type BirthdayRow } from "@/lib/plantilla/birthdays";
import type { Article, InterviewQA, InterviewStatus, MatchFacts, NewsKind, PlayerFacts } from "@/lib/noticias/news";

type DB = Awaited<ReturnType<typeof createClient>>;

/** Para las tarjetas de la portada: el partido y el jugador de cada pieza, en una sola consulta. */
export type ArticleCard = Article & {
  match: (Pick<MatchRow, "id" | "match_date" | "is_home" | "goals_for" | "goals_against" | "status" | "round" | "competition"> & { rival: Pick<MatchRow["rival"], "name" | "short_name" | "crest_url" | "color"> }) | null;
  player: Pick<Player, "id" | "first_name" | "last_name" | "nickname" | "photo_url"> | null;
  /** Promoción: lo público del patrocinador (nunca su contacto ni su acuerdo). */
  sponsor?: SponsorCard | null;
};

export type SponsorCard = { id: string; name: string; tier: "main" | "partner"; logo_url: string | null; website: string | null };

/**
 * Nombre, logo y web de los patrocinadores de las promociones. Los jugadores no pueden leer la tabla de
 * patrocinadores (tiene contactos y dinero), así que se leen aquí solo estos campos.
 */
export async function sponsorCards(ids: (string | null | undefined)[]): Promise<Map<string, SponsorCard>> {
  const list = [...new Set(ids.filter((x): x is string => !!x))];
  if (!list.length) return new Map();
  const { data } = await createAdminClient().from("sponsors").select("id, name, tier, logo_url, website").in("id", list).returns<SponsorCard[]>();
  return new Map((data ?? []).map((x) => [x.id, x]));
}

/** Añade el patrocinador a las promociones. */
export async function withSponsors<T extends ArticleCard>(cards: T[]): Promise<T[]> {
  const map = await sponsorCards(cards.filter((c) => c.kind === "promocion").map((c) => c.sponsor_id));
  return map.size ? cards.map((c) => (c.sponsor_id ? { ...c, sponsor: map.get(c.sponsor_id) ?? null } : c)) : cards;
}

/** Patrocinadores para elegir en el editor (los activos). */
export async function fetchSponsorOptions(supabase: DB): Promise<SponsorCard[]> {
  const { data } = await supabase.rpc("sponsor_showcase");
  return ((data ?? []) as SponsorCard[]);
}

export const CARD = "*, match:matches(id, match_date, is_home, goals_for, goals_against, status, round, competition, rival:rivals(name, short_name, crest_url, color)), player:players(id, first_name, last_name, nickname, photo_url)";

/** Piezas publicadas, de la más reciente a la más antigua. */
export async function fetchPublished(supabase: DB, opts: { kind?: NewsKind | null; limit?: number } = {}): Promise<ArticleCard[]> {
  let q = supabase.from("news_articles").select(CARD).eq("status", "published");
  if (opts.kind) q = q.eq("kind", opts.kind);
  const { data } = await q.order("published_at", { ascending: false }).limit(opts.limit ?? 40).returns<ArticleCard[]>();
  return withSponsors(data ?? []);
}

/** Borradores (solo los ve quien puede escribir: la base de datos lo filtra). */
export async function fetchDrafts(supabase: DB): Promise<ArticleCard[]> {
  const { data } = await supabase.from("news_articles").select(CARD).eq("status", "draft").order("updated_at", { ascending: false }).limit(30).returns<ArticleCard[]>();
  return withSponsors(data ?? []);
}

export async function fetchArticle(supabase: DB, id: string): Promise<ArticleCard | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const { data } = await supabase.from("news_articles").select(CARD).eq("id", id).maybeSingle<ArticleCard>();
  return data ? (await withSponsors([data]))[0] : null;
}

/** 4.39.2 · Fecha de la última pieza publicada (para el sello «¡Nuevo!» de la cabecera). */
export async function fetchLatestNewsAt(supabase: DB): Promise<string | null> {
  const { data } = await supabase.from("news_articles").select("published_at").eq("status", "published")
    .order("published_at", { ascending: false }).limit(1).maybeSingle<{ published_at: string | null }>();
  return data?.published_at ?? null;
}

/** Cuántas piezas hay publicadas (el número de la cabecera). */
export async function countPublished(supabase: DB) {
  const { count } = await supabase.from("news_articles").select("id", { count: "exact", head: true }).eq("status", "published");
  return count ?? 0;
}

// ------------------------------------------------------------------ Datos del partido
export type MatchSheet = { m: MatchRow; facts: MatchFacts; report: ReportView | null };

/** Todo lo que se sabe de un partido, con los jugadores por su apodo: para la ficha técnica y para el prompt. */
export async function fetchMatchSheet(supabase: DB, matchId: string, opts: { standings?: boolean } = {}): Promise<MatchSheet | null> {
  const m = await fetchMatch(supabase, matchId);
  if (!m) return null;
  const played = m.status === "played" && m.goals_for != null && m.goals_against != null;
  const [report, callups, recent, standings] = await Promise.all([
    played && m.report_saved_at ? fetchReport(supabase, m) : Promise.resolve(null),
    played ? Promise.resolve([]) : fetchCallups(supabase, m),
    supabase.from("matches").select("*, rival:rivals!inner(*)").eq("season", m.season).eq("status", "played").lte("match_date", m.match_date)
      .order("match_date", { ascending: false }).limit(6).returns<MatchRow[]>(),
    opts.standings !== false && m.competition === "league" && m.season === seasonOf() ? getStandings(supabase, 2500) : Promise.resolve(null),
  ]);
  // Solo en la previa: en la crónica ya no toca
  const birthdays = played ? [] : await birthdayNames(supabase, m);

  const name = (p: { player: Player } | null | undefined) => (p ? shirtName(p.player) : null);
  const scorers = new Map<string, number>();
  const assists = new Map<string, number>();
  let ownGoals = 0;
  for (const g of report?.goals ?? []) {
    if (g.own_goal) ownGoals++;
    const s = name(g.scorer);
    if (s) scorers.set(s, (scorers.get(s) ?? 0) + 1);
    const a = name(g.assist);
    if (a) assists.set(a, (assists.get(a) ?? 0) + 1);
  }
  const apps = report?.appearances ?? [];
  const rank = (r: { pos: number; points: number } | null | undefined, total: number) => (r ? { pos: r.pos, points: r.points, total } : null);
  const rows = standings && leagueStarted(standings.table.rows) ? standings.table.rows : [];
  const before = (recent.data ?? []).filter((x) => x.id !== m.id || played);
  const outcomes = form(before, 5).map((x) => ({ W: "V", D: "E", L: "D" })[outcomeOf(x)!]).join("");

  const facts: MatchFacts = {
    rival: m.rival.name,
    home: m.is_home,
    date: longDay(m.match_date),
    competition: COMPETITION_LABEL[m.competition],
    round: m.round,
    venue: m.venue,
    kickoff: hhmm(m.kickoff),
    played,
    goalsFor: m.goals_for,
    goalsAgainst: m.goals_against,
    scorers: [...scorers].map(([n, goals]) => ({ name: n, goals })).sort((a, b) => b.goals - a.goals),
    ownGoals,
    assists: [...assists].map(([n, count]) => ({ name: n, count })).sort((a, b) => b.count - a.count),
    starters: apps.filter((a) => a.started).map((a) => shirtName(a.player)),
    subs: apps.filter((a) => !a.started).map((a) => shirtName(a.player)),
    goalkeeper: apps.find((a) => a.goalkeeper) ? shirtName(apps.find((a) => a.goalkeeper)!.player) : null,
    cards: apps.filter((a) => a.yellows || a.red).map((a) => ({ name: shirtName(a.player), yellows: a.yellows, red: a.red })),
    mvp: name(report?.mvp),
    usRank: standings ? rank(rows.find((r) => r.teamId === standings.us), rows.length) : null,
    rivalRank: standings ? rank(rivalRow(rows, m.rival), rows.length) : null,
    callup: callups.filter((c) => c.reply === "yes").map((c) => shirtName(c.player)),
    form: outcomes || null,
    birthdays,
  };
  return { m, facts, report };
}

/** 4.35.0 · Quién de la plantilla cumple años el día del partido (solo si quien pregunta ve la plantilla). */
async function birthdayNames(supabase: DB, m: MatchRow): Promise<string[]> {
  const { data } = await supabase.rpc("squad_birthdays", { p_season: m.season });
  const ids = birthdays((data ?? []) as BirthdayRow[], m.match_date, 0).today.map((r) => r.player_id);
  if (!ids.length) return [];
  const { data: ps } = await supabase.from("players").select("*").in("id", ids).returns<Player[]>();
  return (ps ?? []).map((p) => shirtName(p));
}

/** El entrevistado con su dorsal, su posición y sus números de la temporada. */
export async function fetchPlayerFacts(supabase: DB, playerId: string): Promise<(PlayerFacts & { player: Player }) | null> {
  if (!/^[0-9a-f-]{36}$/i.test(playerId)) return null;
  const season = seasonOf();
  const [{ data: p }, { data: sm }] = await Promise.all([
    supabase.from("players").select("*").eq("id", playerId).maybeSingle<Player>(),
    supabase.from("squad_members_full").select("*").eq("player_id", playerId).eq("season", season).maybeSingle<Membership>(),
  ]);
  if (!p) return null;
  return {
    player: p,
    name: shirtName(p),
    position: POSITION_LABEL[sm?.position ?? ""] ?? "Jugador",
    number: sm?.number ?? null,
    season,
    stats: { apps: sm?.apps ?? 0, goals: sm?.goals ?? 0, assists: sm?.assists ?? 0, mvps: sm?.mvps ?? 0 },
  };
}

// ------------------------------------------------------------------ Para el editor
export type MatchOption = { id: string; label: string; played: boolean; hasReport: boolean; date: string };

/** Partidos de la temporada para elegir en el editor: los jugados (más recientes primero) y los próximos. */
export async function fetchMatchOptions(supabase: DB): Promise<MatchOption[]> {
  const { data } = await supabase.from("matches").select("id, match_date, is_home, status, goals_for, goals_against, report_saved_at, round, rival:rivals!inner(name)")
    .eq("season", seasonOf()).in("status", ["played", "scheduled", "postponed"]).order("match_date", { ascending: false }).limit(60)
    .returns<{ id: string; match_date: string; is_home: boolean; status: string; goals_for: number | null; goals_against: number | null; report_saved_at: string | null; round: string | null; rival: { name: string } }[]>();
  return (data ?? []).map((x) => {
    const played = x.status === "played" && x.goals_for != null;
    const score = played ? (x.is_home ? ` ${x.goals_for}-${x.goals_against}` : ` ${x.goals_against}-${x.goals_for}`) : "";
    const vs = x.is_home ? `Rayo${score} ${x.rival.name}` : `${x.rival.name}${score} Rayo`;
    return { id: x.id, date: x.match_date, played, hasReport: !!x.report_saved_at, label: `${longDay(x.match_date).replace(/^\w+, /, "")} · ${vs}${x.round ? ` · ${x.round}` : ""}` };
  });
}

/** hasUser: tiene usuario en la app (se le puede mandar la entrevista para que la conteste él). */
export type PlayerOption = { id: string; label: string; name: string; number: number | null; hasUser: boolean };

export async function fetchPlayerOptions(supabase: DB): Promise<PlayerOption[]> {
  const { data } = await supabase.from("squad_members").select("number, status, player:players!inner(id, first_name, last_name, nickname, user_id)").eq("season", seasonOf()).neq("status", "left")
    .returns<{ number: number | null; status: string; player: Pick<Player, "id" | "first_name" | "last_name" | "nickname" | "user_id"> }[]>();
  return (data ?? []).map((r) => ({ id: r.player.id, name: shirtName(r.player), number: r.number, hasUser: !!r.player.user_id, label: `${r.number != null ? `${r.number} · ` : ""}${shirtName(r.player)}` }))
    .sort((a, b) => a.label.localeCompare(b.label, "es", { numeric: true }));
}

/** El último partido jugado con acta que aún no tiene crónica (para proponerla en Inicio y en la portada). */
export async function fetchPendingChronicle(supabase: DB): Promise<{ id: string; rival: string } | null> {
  // 4.31.5 · Una sola consulta: el último partido con acta y, a la vez, si ya tiene crónica (antes eran dos seguidas)
  const { data: last } = await supabase.from("matches").select("id, report_saved_at, rival:rivals!inner(name), cronica:news_articles(id)").eq("status", "played")
    .not("report_saved_at", "is", null).eq("cronica.kind", "cronica").order("match_date", { ascending: false }).limit(1)
    .returns<{ id: string; report_saved_at: string; rival: { name: string }; cronica: { id: string }[] }[]>();
  const m = last?.[0];
  if (!m) return null;
  // Solo si es de las dos últimas semanas
  if (Date.now() - new Date(m.report_saved_at).getTime() > 14 * 86_400_000) return null;
  return m.cronica?.length ? null : { id: m.id, rival: m.rival.name };
}

// ------------------------------------------------------------------ Entrevistas en la app (4.2.0)
export type Interview = {
  id: string;
  article_id: string;
  player_id: string;
  questions: InterviewQA[];
  status: InterviewStatus;
  sent_by: string | null;
  sent_at: string;
  answered_at: string | null;
};

/** La entrevista mandada desde un borrador (si la hay). */
export async function fetchInterview(supabase: DB, articleId: string): Promise<Interview | null> {
  const { data } = await supabase.from("news_interviews").select("*").eq("article_id", articleId).maybeSingle<Interview>();
  return data;
}

/** Una entrevista para contestarla (la base de datos solo deja ver las propias, o todas a la redacción). */
export async function fetchInterviewById(supabase: DB, id: string): Promise<(Interview & { player: Pick<Player, "id" | "first_name" | "last_name" | "nickname" | "photo_url" | "user_id"> }) | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const { data } = await supabase.from("news_interviews").select("*, player:players!inner(id, first_name, last_name, nickname, photo_url, user_id)").eq("id", id)
    .maybeSingle<Interview & { player: Pick<Player, "id" | "first_name" | "last_name" | "nickname" | "photo_url" | "user_id"> }>();
  return data;
}

/** Las entrevistas que me han mandado y aún no he entregado (para la tarjeta de Inicio). */
export async function fetchMyPendingInterviews(supabase: DB, userId: string): Promise<Pick<Interview, "id" | "questions" | "sent_at">[]> {
  const { data } = await supabase.from("news_interviews").select("id, questions, sent_at, player:players!inner(user_id)").eq("status", "pending").eq("player.user_id", userId)
    .order("sent_at", { ascending: false }).limit(3).returns<(Pick<Interview, "id" | "questions" | "sent_at">)[]>();
  return data ?? [];
}

// ------------------------------------------------------------------ 4.7.0: la franja de datos de la portada
export type NewsStrip = {
  last: { id: string; score: string; outcome: "W" | "D" | "L"; rival: string } | null;
  league: { pos: number; points: number } | null;
  /** 5.25.0 · La clasificación entera, para el recuadro de la portada (null si nuestro equipo no sale en ella). */
  table: { rows: StandingRow[]; us: string } | null;
  next: { id: string; day: string; time: string | null; rival: string; home: boolean } | null;
  /** 5.41.0 · Ese mismo próximo partido, para el recuadro grande. */
  fixture: Fixture | null;
};

/** El próximo partido, como lo cuentan la portada y la crónica. `row`: el rival en la clasificación. */
export type Fixture = {
  href: string | null; date: string; kickoff: string | null; round: string | null; home: boolean;
  rival: Pick<MatchRow["rival"], "name" | "short_name" | "crest_url" | "color">;
  row: { pos: number; points: number } | null;
};

/** Último resultado, puesto en liga y próximo partido: los tres datos de un vistazo bajo la cabecera. */
export async function fetchNewsStrip(supabase: DB): Promise<NewsStrip | null> {
  const [{ next, recent }, standings] = await Promise.all([fetchMatchday(supabase, 1), getStandings(supabase, 1500)]);
  const l = recent[0];
  const lastOutcome = l ? outcomeOf(l) : null;
  const started = !!standings && leagueStarted(standings.table.rows);
  const us = started ? standings.table.rows.find((r) => r.teamId === standings.us) ?? null : null;
  const strip: NewsStrip = {
    last: l && lastOutcome
      ? { id: l.id, score: l.is_home ? `${l.goals_for}-${l.goals_against}` : `${l.goals_against}-${l.goals_for}`, outcome: lastOutcome, rival: l.rival.name }
      : null,
    league: us ? { pos: us.pos, points: us.points } : null,
    table: standings && us ? { rows: standings.table.rows, us: standings.us } : null,
    // «Hoy», «Mañana» o «lun 16» (corto, para que quepa en el móvil)
    next: next ? { id: next.id, day: ["Hoy", "Mañana"].includes(relativeDay(next.match_date) ?? "") ? relativeDay(next.match_date)! : shortDay(next.match_date).replace(/\s\S+$/, "").replace(",", ""), time: hhmm(next.kickoff), rival: next.rival.name, home: next.is_home } : null,
    fixture: next ? {
      href: `/partidos/${next.id}`, date: next.match_date, kickoff: next.kickoff, round: next.round, home: next.is_home, rival: next.rival,
      row: next.competition === "league" && started ? rivalRow(standings.table.rows, next.rival) : null,
    } : null,
  };
  return strip.last || strip.league || strip.next ? strip : null;
}

/** 5.41.0 · Foto y dorsal de quienes hablan en las citas (la base de datos solo los da a quien ve la plantilla). */
export async function fetchSpeakers(supabase: DB, bodies: string[]): Promise<Speakers> {
  const names = new Set(bodies.flatMap((b) => quotesOf(b)).flatMap((q) => (q.by ? [who(q.by)] : [])));
  if (!names.size) return {};
  const { data } = await supabase.from("squad_members").select("number, player:players!inner(first_name, last_name, nickname, photo_url)").eq("season", seasonOf())
    .returns<{ number: number | null; player: Pick<Player, "first_name" | "last_name" | "nickname" | "photo_url"> }[]>();
  return Object.fromEntries((data ?? []).map((r) => [shirtName(r.player).toLowerCase(), { photo: r.player.photo_url, number: r.number }] as const).filter(([n]) => names.has(n)));
}

/** 5.41.0 · Quién marcó en los últimos partidos con acta de la temporada, del más reciente al más antiguo. */
export async function fetchRecentGoals(supabase: DB): Promise<FrontGoal[][]> {
  const { data } = await supabase.from("matches").select("goals_for, goals:match_goals(sort, scorer:players!match_goals_scorer_id_fkey(first_name, last_name, nickname))")
    .eq("season", seasonOf()).eq("status", "played").neq("competition", "friendly").not("report_saved_at", "is", null)
    .order("match_date", { ascending: false }).limit(6)
    .returns<{ goals_for: number | null; goals: { sort: number; scorer: Pick<Player, "first_name" | "last_name" | "nickname"> | null }[] }[]>();
  return (data ?? []).map((m) => {
    const goals: FrontGoal[] = [...m.goals].sort((a, b) => a.sort - b.sort).map((g) => (g.scorer ? shirtName(g.scorer) : null));
    // Si en el acta falta algún gol por apuntar, cuenta igual en el total
    while (goals.length < (m.goals_for ?? 0)) goals.push(null);
    return goals;
  });
}
