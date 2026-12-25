import "server-only";
import type { createClient } from "@/lib/supabase/server";
import { seasonOf } from "@/lib/comun/season";
import { CLUB_SHORT, byKickoff, outcomeOf, rivalShort, todayMadrid, type Match, type MatchRow, type Rival } from "@/lib/partidos/matches";
import { sortCallups, type Callup, type CallupRow } from "@/lib/convocatorias/callups";
import { shirtName, sortRoster, type Player, type SquadStatus } from "@/lib/plantilla/squad";
import { datoDonRayo, informeAbsurdo, type Dato, type HistMatch, type Upcoming } from "@/lib/fiestas/absurdo";
import type { Appearance, MatchGoal, ReportPlayer, ReportView } from "@/lib/partidos/reports";
import { getStandings } from "@/lib/liga/league-table";
import { matchRanks, stakes } from "@/lib/liga/standings";
import { POST_DAYS, addDays, matchdayPhase, type MatchdayPhase } from "@/lib/partidos/matchday";

type DB = Awaited<ReturnType<typeof createClient>>;

const SELECT = "*, rival:rivals!inner(*)";

/** Partidos de una temporada, por fecha. */
export async function fetchMatches(supabase: DB, season: string): Promise<MatchRow[]> {
  const { data } = await supabase.from("matches").select(SELECT).eq("season", season).returns<MatchRow[]>();
  return (data ?? []).sort(byKickoff);
}

/** 4.70.0 · Partidos de todas las temporadas, para buscar por rival (son pocos: un equipo amateur). */
export async function fetchAllMatches(supabase: DB): Promise<MatchRow[]> {
  const { data } = await supabase.from("matches").select(SELECT).returns<MatchRow[]>();
  return (data ?? []).sort(byKickoff);
}

export async function fetchMatch(supabase: DB, id: string): Promise<MatchRow | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const { data } = await supabase.from("matches").select(SELECT).eq("id", id).maybeSingle<MatchRow>();
  return data;
}

/** Próximo partido pendiente o aplazado sin fecha nueva (desde hoy) y los últimos resultados. */
export async function fetchMatchday(supabase: DB, last = 5) {
  const today = todayMadrid();
  const [{ data: next }, { data: recent }] = await Promise.all([
    supabase.from("matches").select(SELECT).eq("status", "scheduled").gte("match_date", today)
      .order("match_date").order("kickoff", { nullsFirst: false }).limit(1).returns<MatchRow[]>(),
    supabase.from("matches").select(SELECT).eq("status", "played")
      .order("match_date", { ascending: false }).order("kickoff", { ascending: false, nullsFirst: false }).limit(last).returns<MatchRow[]>(),
  ]);
  return { next: next?.[0] ?? null, recent: recent ?? [] };
}

/** Partido del Matchday: el de hoy (pendiente o ya jugado); si no hay, el de mañana; si tampoco, el de los últimos días (post partido). */
export async function fetchMatchdayFocus(supabase: DB): Promise<{ m: MatchRow; phase: MatchdayPhase } | null> {
  const today = todayMadrid();
  const { data } = await supabase.from("matches").select(SELECT).in("status", ["scheduled", "played"])
    .gte("match_date", addDays(today, -POST_DAYS)).lte("match_date", addDays(today, 1)).returns<MatchRow[]>();
  const now = new Date();
  // 4.37.1 · El post partido dura hasta que se pueda ver el MVP (si la votación cierra al día siguiente)
  const playedIds = (data ?? []).filter((m) => m.status === "played" && m.match_date < today).map((m) => m.id);
  const { data: polls } = playedIds.length
    ? await supabase.from("mvp_polls").select("match_id, closes_at").in("match_id", playedIds)
    : { data: [] as { match_id: string; closes_at: string }[] };
  const closes = new Map((polls ?? []).map((p) => [p.match_id as string, p.closes_at as string]));
  const rows = (data ?? []).sort(byKickoff).map((m) => ({ m, phase: matchdayPhase(m, now, closes.get(m.id) ?? null) })).filter((x): x is { m: MatchRow; phase: MatchdayPhase } => !!x.phase);
  // Hoy manda sobre mañana; si hoy hay dos, el que aún no se ha jugado
  // La víspera manda sobre el post partido; del post partido, el más reciente
  return rows.find((x) => x.phase === "day" || x.phase === "live") ?? rows.find((x) => x.phase === "final")
    ?? rows.find((x) => x.phase === "eve") ?? rows.filter((x) => x.phase === "post").pop() ?? null;
}

/** Previa: último partido contra el rival y nuestro máximo goleador de la temporada. */
export type HotPlayer = { player: Player; number: number | null; position: string; goals: number; mvp: boolean };

export async function fetchMatchdayPreview(supabase: DB, m: MatchRow) {
  const [{ data: last }, { data: top }, { data: prev }, standings] = await Promise.all([
    supabase.from("matches").select(SELECT).eq("rival_id", m.rival_id).eq("status", "played").neq("id", m.id)
      .order("match_date", { ascending: false }).limit(1).returns<MatchRow[]>(),
    supabase.from("squad_members_full").select("goals, number, position, status, player:players!inner(*)").eq("season", m.season)
      .neq("status", "left").gt("goals", 0).order("goals", { ascending: false }).limit(1)
      .returns<{ goals: number; number: number | null; position: string; status: SquadStatus; player: Player }[]>(),
    // Los dos últimos partidos jugados de la temporada: quién marcó y el MVP del último
    supabase.from("matches").select("id, mvp_player_id").eq("season", m.season).eq("status", "played").neq("id", m.id)
      .order("match_date", { ascending: false }).order("kickoff", { ascending: false, nullsFirst: false }).limit(2)
      .returns<{ id: string; mvp_player_id: string | null }[]>(),
    // Posición y puntos de los dos equipos (solo partidos de liga de esta temporada)
    m.competition === "league" && m.season === seasonOf() ? getStandings(supabase) : Promise.resolve(null),
  ]);

  let hot: HotPlayer[] = [];
  if (prev?.length) {
    const { data: goals } = await supabase.from("match_goals").select("scorer_id").in("match_id", prev.map((x) => x.id)).not("scorer_id", "is", null)
      .returns<{ scorer_id: string }[]>();
    const count = new Map<string, number>();
    for (const g of goals ?? []) count.set(g.scorer_id, (count.get(g.scorer_id) ?? 0) + 1);
    const mvpId = prev[0].mvp_player_id;
    const ids = [...new Set([...(mvpId ? [mvpId] : []), ...count.keys()])];
    if (ids.length) {
      const { data: rows } = await supabase.from("squad_members_full").select("number, position, player:players!inner(*)").eq("season", m.season).in("player_id", ids)
        .returns<{ number: number | null; position: string; player: Player }[]>();
      hot = (rows ?? []).map((r) => ({ ...r, goals: count.get(r.player.id) ?? 0, mvp: r.player.id === mvpId }))
        .sort((a, b) => Number(b.mvp) - Number(a.mvp) || b.goals - a.goals).slice(0, 3);
    }
  }

  const ranks = standings ? matchRanks(standings.table.rows, standings.us, [m], m.season).get(m.id) ?? null : null;
  const stake = standings && ranks ? stakes(standings.table.rows, standings.us, ranks.rival, m.rival.name) : null;
  const datos = await fetchDatosAbsurdos(supabase, m).catch(() => []);
  return { lastH2H: last?.[0] ?? null, topScorer: top?.[0] ?? null, hot, ranks, stake, datos };
}

/** 4.30.2 · Los datos del Departamento de Estadística Absurda para la previa (5.36.0: varios, y sin repetir los de otros partidos). */
async function fetchDatosAbsurdos(supabase: DB, m: AbsurdoMatch): Promise<Dato[]> {
  const x = await fetchAbsurdoInput(supabase, m);
  return x ? informeAbsurdo(x.hist, x.up, x.names).previa : [];
}

/**
 * 4.38.0 · El dato absurdo para lo que dice Don Rayo (previa o crónica), en texto llano, o null si no sale
 * ninguno. Nunca rompe la rueda de prensa: si falla, Don Rayo habla sin él.
 */
export async function fetchDatoDonRayo(supabase: DB, m: AbsurdoMatch, phase: "previa" | "cronica"): Promise<string | null> {
  const x = await fetchAbsurdoInput(supabase, m).catch(() => null);
  return x ? datoDonRayo(x.hist, x.up, x.names, phase) : null;
}

type AbsurdoMatch = Pick<MatchRow, "id" | "match_date" | "kickoff" | "is_home" | "venue" | "locker_room"> & { rival: Pick<MatchRow["rival"], "name"> };

/** Los partidos jugados (los 80 últimos) con lo que miran los datos absurdos, y el partido de ahora. */
async function fetchAbsurdoInput(supabase: DB, m: AbsurdoMatch): Promise<{ hist: HistMatch[]; up: Upcoming; names: Map<string, string> } | null> {
  const { data: played } = await supabase.from("matches").select("id, match_date, kickoff, season, is_home, venue, locker_room, goals_for, goals_against, mvp_player_id, rival:rivals!inner(name)")
    .eq("status", "played").not("goals_for", "is", null).not("goals_against", "is", null)
    .order("match_date", { ascending: false }).limit(80)
    .returns<{ id: string; match_date: string; kickoff: string | null; season: string; is_home: boolean; venue: string | null; locker_room: string | null; goals_for: number; goals_against: number; mvp_player_id: string | null; rival: { name: string } }[]>();
  if (!played || played.length < 4) return null;
  const ids = played.map((x) => x.id);
  // Supabase devuelve 1.000 filas como mucho por petición: los partidos se piden de 40 en 40
  const groups = [ids.slice(0, 40), ids.slice(40)].filter((g) => g.length);
  const all = async <T,>(q: (g: string[]) => PromiseLike<{ data: T[] | null }>) => (await Promise.all(groups.map(q))).flatMap((r) => r.data ?? []);
  const [goals, apps, replies, { data: mine }, { data: members }] = await Promise.all([
    all((g) => supabase.from("match_goals").select("match_id, scorer_id, assist_id, own_goal, sort, created_at").in("match_id", g)
      .returns<{ match_id: string; scorer_id: string | null; assist_id: string | null; own_goal: boolean; sort: number; created_at: string }[]>()),
    all((g) => supabase.from("match_appearances").select("match_id, player_id, goalkeeper, yellows, red").in("match_id", g)
      .returns<{ match_id: string; player_id: string; goalkeeper: boolean; yellows: number; red: boolean }[]>()),
    all((g) => supabase.from("match_callups").select("match_id, player_id, reply, replied_at").in("match_id", g).in("reply", ["yes", "no"])
      .returns<AbsurdoReply[]>()),
    supabase.from("match_callups").select("match_id, player_id, reply, replied_at").eq("match_id", m.id).eq("reply", "yes").returns<AbsurdoReply[]>(),
    supabase.from("squad_members").select("player_id, season, number").in("season", [...new Set(played.map((x) => x.season))])
      .returns<{ player_id: string; season: string; number: number | null }[]>(),
  ]);
  const firstYes = (rows: AbsurdoReply[]) => rows.filter((c) => c.reply === "yes" && c.replied_at).sort((a, b) => a.replied_at!.localeCompare(b.replied_at!))[0]?.player_id ?? null;
  const group = <T extends { match_id: string }>(rows: T[]) => {
    const by = new Map<string, T[]>();
    for (const r of rows) by.set(r.match_id, [...(by.get(r.match_id) ?? []), r]);
    return (id: string) => by.get(id) ?? [];
  };
  const goalsOf = group(goals), appsOf = group(apps), repliesOf = group(replies);
  const number = new Map((members ?? []).map((x) => [`${x.season}|${x.player_id}`, x.number]));
  const hist: HistMatch[] = played.map((x) => {
    const rs = repliesOf(x.id);
    const yes = rs.filter((c) => c.reply === "yes").length;
    return {
      id: x.id, date: x.match_date, kickoff: x.kickoff, rival: x.rival.name, gf: x.goals_for, ga: x.goals_against,
      home: x.is_home, venue: x.venue, locker: x.locker_room, firstYes: firstYes(rs), yes: rs.length ? yes : null, no: rs.length ? rs.length - yes : null,
      goals: goalsOf(x.id).sort((a, b) => a.sort - b.sort || a.created_at.localeCompare(b.created_at)).map((g) => ({ scorer: g.scorer_id, assist: g.assist_id, own: g.own_goal })),
      apps: appsOf(x.id).map((a) => ({ id: a.player_id, number: number.get(`${x.season}|${a.player_id}`) ?? null, keeper: a.goalkeeper, yellows: a.yellows, red: a.red })),
      mvp: x.mvp_player_id,
    };
  });
  const people = new Set<string>();
  for (const h of hist) for (const id of [h.firstYes, h.mvp, ...h.goals.flatMap((g) => [g.scorer, g.assist]), ...h.apps.map((a) => a.id)]) if (id) people.add(id);
  const { data: ps } = people.size
    ? await supabase.from("players").select("id, first_name, last_name, nickname").in("id", [...people]).returns<Pick<Player, "id" | "first_name" | "last_name" | "nickname">[]>()
    : { data: [] as Pick<Player, "id" | "first_name" | "last_name" | "nickname">[] };
  const names = new Map((ps ?? []).map((p) => [p.id, shirtName(p)]));
  const up: Upcoming = {
    id: m.id, date: m.match_date, kickoff: m.kickoff, rival: m.rival.name, home: m.is_home, venue: m.venue, locker: m.locker_room ?? null,
    firstYes: firstYes(mine ?? []), going: (mine ?? []).map((c) => c.player_id),
  };
  return { hist, up, names };
}
type AbsurdoReply = { match_id: string; player_id: string; reply: "yes" | "no"; replied_at: string | null };

/** Lo justo para la tira «Hoy jugamos» de todas las páginas. */
export async function fetchTodayMatch(supabase: DB, day = todayMadrid()) {
  const { data } = await supabase.from("matches").select("id, kickoff, status, is_home, goals_for, goals_against, match_date, rival:rivals!inner(name, short_name)")
    .eq("match_date", day).in("status", ["scheduled", "played"]).order("kickoff", { nullsFirst: false }).limit(2)
    .returns<(Pick<Match, "id" | "kickoff" | "status" | "is_home" | "goals_for" | "goals_against" | "match_date"> & { rival: Pick<Rival, "name" | "short_name"> })[]>();
  return (data ?? []).find((x) => x.status === "scheduled") ?? data?.[0] ?? null;
}

/**
 * 4.71.0 · El último partido jugado (hasta hoy), si fue victoria: «Rayo 3-1 Rival». Lo usa el escudo de la cabecera,
 * que brilla hasta el siguiente partido. Si falla la consulta, sin brillo (es un adorno).
 */
export async function fetchLastWin(supabase: DB, day = todayMadrid()): Promise<{ id: string; label: string } | null> {
  const { data } = await supabase.from("matches").select("id, status, is_home, goals_for, goals_against, rival:rivals!inner(name, short_name)")
    .eq("status", "played").lte("match_date", day).order("match_date", { ascending: false }).order("kickoff", { ascending: false, nullsFirst: false }).limit(1)
    .returns<(Pick<Match, "id" | "status" | "is_home" | "goals_for" | "goals_against"> & { rival: Pick<Rival, "name" | "short_name"> })[]>();
  const m = data?.[0];
  if (!m || outcomeOf(m) !== "W") return null;
  const rival = rivalShort(m.rival);
  return { id: m.id, label: m.is_home ? `${CLUB_SHORT} ${m.goals_for}-${m.goals_against} ${rival}` : `${rival} ${m.goals_against}-${m.goals_for} ${CLUB_SHORT}` };
}

export async function fetchRivals(supabase: DB): Promise<Rival[]> {
  const { data } = await supabase.from("rivals").select("*").order("name").returns<Rival[]>();
  return data ?? [];
}

/** Temporadas con partidos, más la actual. */
export async function fetchMatchSeasons(supabase: DB): Promise<string[]> {
  const { data } = await supabase.from("matches").select("season").limit(2000);
  const set = new Set<string>((data ?? []).map((r) => r.season));
  set.add(seasonOf());
  return [...set].sort().reverse();
}

/** Convocados de un partido con su dorsal y posición de esa temporada (RLS: el borrador solo lo ven los gestores). */
export async function fetchCallups(supabase: DB, m: Pick<Match, "id" | "season">): Promise<CallupRow[]> {
  const [{ data: rows }, { data: members }] = await Promise.all([
    supabase.from("match_callups").select("*, player:players!inner(*)").eq("match_id", m.id).returns<(Callup & { player: Player })[]>(),
    supabase.from("squad_members").select("player_id, number, position, status").eq("season", m.season)
      .returns<{ player_id: string; number: number | null; position: string; status: SquadStatus }[]>(),
  ]);
  const by = new Map((members ?? []).map((x) => [x.player_id, x]));
  return sortCallups((rows ?? []).map((r) => {
    const sm = by.get(r.player_id);
    return { ...r, number: sm?.number ?? null, position: sm?.position ?? "MCD", status: sm?.status ?? null };
  }));
}

/** Ficha de jugador vinculada al usuario (si la tiene). */
export async function fetchMyPlayerId(supabase: DB, userId: string): Promise<string | null> {
  const { data } = await supabase.from("players").select("id").eq("user_id", userId).maybeSingle();
  return (data?.id as string | undefined) ?? null;
}

/** Jugadores de la plantilla de una temporada (para el acta), más los que ya salgan en ella aunque no estén. */
export async function fetchReportPool(supabase: DB, season: string, extra: string[] = []): Promise<ReportPlayer[]> {
  const { data: members } = await supabase.from("squad_members").select("player_id, number, position, status, player:players!inner(*)").eq("season", season)
    .returns<{ player_id: string; number: number | null; position: string; status: SquadStatus; player: Player }[]>();
  const rows = (members ?? []).filter((m) => m.status !== "left" || extra.includes(m.player_id));
  const missing = extra.filter((id) => !rows.some((r) => r.player_id === id));
  if (missing.length) {
    const { data: ps } = await supabase.from("players").select("*").in("id", missing).returns<Player[]>();
    for (const p of ps ?? []) rows.push({ player_id: p.id, number: null, position: "MCD", status: "left", player: p });
  }
  return sortRoster(rows).map(({ player_id, player, number, position }) => ({ player_id, player, number, position }));
}

/** Acta guardada de un partido. */
export async function fetchReport(supabase: DB, m: Pick<Match, "id" | "season" | "mvp_player_id">): Promise<ReportView & { pool: ReportPlayer[] }> {
  const [{ data: apps }, { data: goals }] = await Promise.all([
    supabase.from("match_appearances").select("*").eq("match_id", m.id).returns<Appearance[]>(),
    supabase.from("match_goals").select("*").eq("match_id", m.id).order("sort").returns<MatchGoal[]>(),
  ]);
  const ids = [...new Set([...(apps ?? []).map((a) => a.player_id), ...(goals ?? []).flatMap((g) => [g.scorer_id, g.assist_id]), m.mvp_player_id].filter((x): x is string => !!x))];
  const pool = await fetchReportPool(supabase, m.season, ids);
  const by = new Map(pool.map((p) => [p.player_id, p]));
  const appearances = (apps ?? []).filter((a) => by.has(a.player_id)).map((a) => ({ ...a, ...by.get(a.player_id)! }));
  const order = new Map(pool.map((p, i) => [p.player_id, i]));
  appearances.sort((a, b) => Number(b.started) - Number(a.started) || (order.get(a.player_id)! - order.get(b.player_id)!));
  return {
    pool,
    appearances,
    goals: (goals ?? []).map((g) => ({ ...g, scorer: g.scorer_id ? by.get(g.scorer_id) ?? null : null, assist: g.assist_id ? by.get(g.assist_id) ?? null : null })),
    mvp: m.mvp_player_id ? by.get(m.mvp_player_id) ?? null : null,
  };
}

/** Partidos jugados por un jugador en una temporada (según las actas), del más reciente al más antiguo, con sus goles y asistencias. */
export async function fetchPlayerLog(supabase: DB, playerId: string, season: string) {
  // 4.31.5 · Las apariciones y los goles/asistencias de la temporada, a la vez (antes, los goles esperaban a las apariciones)
  const [{ data }, { data: goals }] = await Promise.all([
    supabase.from("match_appearances").select("*, match:matches!inner(*, rival:rivals!inner(*))")
      .eq("player_id", playerId).eq("match.season", season).eq("match.status", "played").returns<(Appearance & { match: MatchRow })[]>(),
    supabase.from("match_goals").select("match_id, scorer_id, assist_id, match:matches!inner(season, status)")
      .eq("match.season", season).eq("match.status", "played").or(`scorer_id.eq.${playerId},assist_id.eq.${playerId}`)
      .returns<Pick<MatchGoal, "match_id" | "scorer_id" | "assist_id">[]>(),
  ]);
  const apps = (data ?? []).sort((a, b) => byKickoff(b.match, a.match));
  return apps.map((a) => ({
    ...a,
    goals: (goals ?? []).filter((g) => g.match_id === a.match_id && g.scorer_id === playerId).length,
    assists: (goals ?? []).filter((g) => g.match_id === a.match_id && g.assist_id === playerId).length,
    mvp: a.match.mvp_player_id === playerId,
  }));
}
