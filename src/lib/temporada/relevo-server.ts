import "server-only";
import type { createClient } from "@/lib/supabase/server";
import { getCompetitionStandings } from "@/lib/liga/league-table";
import { zones } from "@/lib/liga/league-outlook";
import { must } from "@/lib/comun/db-result";
import { madridDay } from "@/lib/comun/dates";
import { byKickoff, hhmm, longDay, record, type MatchRow } from "@/lib/partidos/matches";
import { lockerLabel } from "@/lib/partidos/locker-room";
import { fetchRoster } from "@/lib/plantilla/squad-queries";
import { lineOf, POSITION_LABEL, shirtName } from "@/lib/plantilla/squad";
import { competitionShort, fetchSummaryData, scopeSlug } from "@/lib/temporada/season-summary-queries";
import {
  dayKey, divisionOf, GOAL_KEY, goalReel, leaders, milestoneTime, namesLine, openingKey, promoted, reachedOn, seasonKey, WELCOME_KEY,
  type Award, type CierreData, type DiaData, type EstrenoData, type FichajeData, type GolData, type HitoData, type LeagueTurn, type SceneMatch, type Shirt, type TemporadaData, type TurnData, type TurnRival, type VueltaData,
} from "@/lib/temporada/relevo";

type DB = Awaited<ReturnType<typeof createClient>>;
const n = (x: number, one: string, many: string) => `${x} ${x === 1 ? one : many}`;

/** Los datos de la animación que toca. Solo se piden si quien entra aún no la ha visto. */
export async function fetchTurnData(supabase: DB, turn: LeagueTurn, season: string, userId: string): Promise<TurnData | null> {
  return turn.kind === "cierre" ? fetchCierre(supabase, turn, season, userId) : fetchEstreno(supabase, turn, season, userId);
}

async function compNames(supabase: DB) {
  const rows = must(await supabase.from("league_competitions").select("competition, name").returns<{ competition: string; name: string | null }[]>()).data ?? [];
  return new Map(rows.map((r) => [r.competition, r.name]));
}

type SumData = Awaited<ReturnType<typeof fetchSummaryData>>;
type Roster = Awaited<ReturnType<typeof fetchRoster>>;
const shirtOf = (r: Roster[number]): Shirt => ({ number: r.number, gk: lineOf(r.position) === "GK" });

/** Los mejores en cada cosa. Goles, asistencias y MVP van siempre los primeros (si los hay). */
function honours(d: SumData, roster: Roster) {
  const byId = new Map(roster.map((r) => [r.player_id, r]));
  const nameOf = (id: string) => { const r = byId.get(id); return r ? shirtName(r.player) : "Un excompañero"; };
  const awards: Award[] = [];
  /** `ties`: con más empatados que esos no es un premio. */
  const add = (label: string, ids: (string | null)[], one: string, many: string, ties = 99) => {
    const top = leaders(ids);
    if (top && top.ids.length <= ties) awards.push({ label, name: namesLine(top.ids.map(nameOf)), value: n(top.n, one, many), shirts: top.ids.flatMap((id) => { const r = byId.get(id); return r ? [shirtOf(r)] : []; }).slice(0, 3) });
  };
  add("Más goles", d.goals.map((g) => g.scorer_id), "gol", "goles");
  add("Más asistencias", d.goals.map((g) => g.assist_id), "asistencia", "asistencias");
  add("Más veces MVP", d.matches.map((m) => m.mvp_player_id), "vez", "veces");
  return { nameOf, awards, add };
}

/** Lo de quien mira, si es jugador: «9 partidos, 7 goles, 5 asistencias». */
function mineOf(d: SumData, roster: Roster, userId: string) {
  const me = roster.find((r) => r.player.user_id === userId) ?? null;
  const apps = me ? d.apps.filter((a) => a.player_id === me.player_id) : [];
  if (!me || !apps.length) return { me, mine: null };
  const gk = lineOf(me.position) === "GK";
  const count = (k: "scorer_id" | "assist_id") => d.goals.filter((g) => g[k] === me.player_id).length;
  const parts = [n(apps.length, "partido", "partidos")];
  if (gk) parts.push(n(apps.filter((a) => a.goalkeeper && a.conceded === 0).length, "portería a cero", "porterías a cero"));
  if (count("scorer_id") || !gk) parts.push(n(count("scorer_id"), "gol", "goles"));
  if (count("assist_id") || !gk) parts.push(n(count("assist_id"), "asistencia", "asistencias"));
  return { me, mine: { name: shirtName(me.player), text: parts.join(", ") } };
}

async function fetchCierre(supabase: DB, turn: LeagueTurn, season: string, userId: string): Promise<CierreData | null> {
  const [names, d, roster, st] = await Promise.all([
    compNames(supabase),
    fetchSummaryData(supabase, { kind: "competition", competition: turn.competition, name: "", season, finished: true }),
    fetchRoster(supabase, season),
    getCompetitionStandings(supabase, turn.competition, 2500).catch(() => null),
  ]);
  if (!d.matches.length) return null;
  const name = names.get(turn.competition);
  const { nameOf, awards } = honours(d, roster);
  const { me, mine } = mineOf(d, roster, userId);

  const rows = st?.table.rows ?? [];
  const us = rows.find((r) => r.teamId === st?.us);
  const { W, D, L, gf, ga } = record(d.matches as Parameters<typeof record>[0]);
  return {
    kind: "cierre", key: turn.key, league: competitionShort(name), division: divisionOf(name)?.label ?? null,
    pos: us ? { pos: us.pos, total: rows.length } : null,
    up: !!us && promoted(rows, us.pos, zones(rows).up),
    W, D, L, gf, ga,
    reel: goalReel(d.matches, d.goals, nameOf), stars: awards.slice(0, 3).map(({ label, name, value }) => ({ label, name, value })), mine,
    href: me ? `/partidos/resumen/historias?de=c${turn.competition}` : `/partidos/resumen?de=c${turn.competition}`,
  };
}

const slim = (r: MatchRow["rival"]): TurnRival => ({ name: r.name, short_name: r.short_name, color: r.color, crest_url: r.crest_url });

const sceneMatch = (m: MatchRow, first: boolean): SceneMatch => ({
  rival: slim(m.rival), home: m.is_home, when: `${longDay(m.match_date)}${m.kickoff ? `, a las ${hhmm(m.kickoff)}` : ""}`, venue: m.venue, first,
});

async function fetchEstreno(supabase: DB, turn: LeagueTurn, season: string, userId: string): Promise<EstrenoData | null> {
  const [names, res, roster] = await Promise.all([
    compNames(supabase),
    supabase.from("matches").select("*, rival:rivals!inner(*)").eq("league_competition", turn.competition).neq("status", "cancelled").returns<MatchRow[]>(),
    fetchRoster(supabase, season),
  ]);
  const games = (must(res).data ?? []).sort(byKickoff);
  if (!games.length) return null;
  const name = names.get(turn.competition);
  const div = divisionOf(name);
  const before = divisionOf([...names.values()].find((x) => /apertura/i.test(x ?? "")));
  const me = roster.find((r) => r.player.user_id === userId && r.status !== "left") ?? null;
  const m = games.find((g) => g.status === "scheduled") ?? null;
  return {
    kind: "estreno", key: turn.key, league: competitionShort(name), division: div?.label ?? null,
    higher: !!div && !!before && div.level < before.level,
    shirt: me ? { name: shirtName(me.player), number: me.number, gk: lineOf(me.position) === "GK" } : null,
    rivals: [...new Map(games.map((g) => [g.rival_id, slim(g.rival)])).values()], games: games.filter((g) => g.status !== "played").length,
    match: m && sceneMatch(m, !games.some((g) => g.status === "played")),
  };
}

/**
 * Ensayo (Gestión → Control → Ensayo): el cierre, con lo que lleva la liga de verdad hasta hoy; el estreno, como si los
 * mismos rivales y el próximo partido fueran los de la Clausura. No apunta nada.
 */
export async function rehearseTurnData(supabase: DB, kind: LeagueTurn["kind"], season: string, userId: string): Promise<TurnData | null> {
  const cfg = must(await supabase.from("league_sync").select("competition").eq("id", 1).maybeSingle<{ competition: string | null }>()).data;
  if (!cfg?.competition) return null;
  const d = await fetchTurnData(supabase, { kind, competition: cfg.competition, key: "ensayo" }, season, userId);
  return d?.kind === "estreno" ? { ...d, league: "Clausura" } : d;
}

// ───────────────────────── 5.31.0 · Las demás escenas ─────────────────────────

const nextMatch = async (supabase: DB) =>
  must(await supabase.from("matches").select("*, rival:rivals!inner(*)").eq("status", "scheduled").gte("match_date", madridDay())
    .order("match_date").order("kickoff").limit(1).returns<MatchRow[]>()).data?.[0] ?? null;

/** El primer día de un fichaje. `roster`: la plantilla de la temporada, que Inicio ya tiene. */
export async function fetchFichaje(supabase: DB, roster: Roster, playerId: string, also: string | null): Promise<FichajeData | null> {
  const me = roster.find((r) => r.player_id === playerId);
  if (!me) return null;
  const next = await nextMatch(supabase);
  return {
    kind: "fichaje", key: WELCOME_KEY, name: shirtName(me.player), shirt: shirtOf(me), position: POSITION_LABEL[me.position] ?? me.position,
    mates: roster.filter((r) => r.status !== "left" && r.player_id !== playerId).map(shirtOf),
    match: next ? sceneMatch(next, true) : null, href: `/plantilla/${me.player_id}`, also,
  };
}

/** Se acabó la temporada: todo lo oficial del año (los amistosos no cuentan). */
export async function fetchTemporada(supabase: DB, season: string, userId: string): Promise<TemporadaData | null> {
  const scope = { kind: "season", season } as const;
  const [d, roster, comps, played] = await Promise.all([
    fetchSummaryData(supabase, scope), fetchRoster(supabase, season),
    supabase.from("league_competitions").select("competition, name").order("created_at").returns<{ competition: string; name: string | null }[]>(),
    supabase.from("matches").select("league_competition").eq("season", season).eq("status", "played").not("league_competition", "is", null).returns<{ league_competition: string }[]>(),
  ]);
  if (!d.matches.length) return null;
  const mineComps = new Set((must(played).data ?? []).map((m) => m.league_competition));
  const leagues = await Promise.all((must(comps).data ?? []).filter((c) => mineComps.has(c.competition)).map(async (c) => {
    const st = await getCompetitionStandings(supabase, c.competition, 2500).catch(() => null);
    return { name: competitionShort(c.name), pos: st?.table.rows.find((r) => r.teamId === st.us)?.pos ?? null };
  }));
  const { nameOf, awards, add } = honours(d, roster);
  add("Más porterías a cero", d.apps.filter((a) => a.goalkeeper && a.conceded === 0).map((a) => a.player_id), "partido", "partidos", 3);
  add("Más partidos", d.apps.map((a) => a.player_id), "partido", "partidos", 3);
  const { W, D, L, gf, ga } = record(d.matches as Parameters<typeof record>[0]);
  const { mine } = mineOf(d, roster, userId);
  return { kind: "temporada", key: seasonKey(season), season, W, D, L, gf, ga, leagues, reel: goalReel(d.matches, d.goals, nameOf), awards, mine, href: `/partidos/resumen?de=${scopeSlug(scope)}` };
}

type MyApp = { goalkeeper: boolean; conceded: number | null; match: { id: string; match_date: string; kickoff: string | null; is_home: boolean; goals_for: number | null; goals_against: number | null; mvp_player_id: string | null; rival: TurnRival } };

/** Tus 50 o 100 partidos. null si no toca aún (el mismo día manda el resultado) o ya hace más de tres semanas. */
export async function fetchHito(supabase: DB, me: Roster[number], h: { step: number; total: number; pioneer: boolean }, today: string | null): Promise<HitoData | null> {
  const id = me.player_id;
  const [apps, goals, assists] = await Promise.all([
    supabase.from("match_appearances").select("goalkeeper, conceded, match:matches!inner(id, match_date, kickoff, is_home, goals_for, goals_against, mvp_player_id, status, competition, rival:rivals!inner(name, short_name, color, crest_url))")
      .eq("player_id", id).eq("match.status", "played").neq("match.competition", "friendly").returns<MyApp[]>(),
    ...(["scorer_id", "assist_id"] as const).map((k) => supabase.from("match_goals").select("id, match:matches!inner(status, competition)", { count: "exact", head: true })
      .eq(k, id).eq("match.status", "played").neq("match.competition", "friendly")),
  ]);
  const at = (a: MyApp) => `${a.match.match_date} ${a.match.kickoff ?? "12:00"}`;
  const mine = (must(apps).data ?? []).sort((a, b) => at(a).localeCompare(at(b)));
  if (!mine.length) return null;
  if (today) {
    const day = reachedOn(mine.map((a) => a.match.match_date), h.total, h.step);
    if (!day || !milestoneTime(day, today)) return null;
  }
  const { match: f } = mine[0];
  const gk = lineOf(me.position) === "GK";
  // Con partidos de antes de las actas, ni el primero ni las cuentas saldrían enteros: se enseña lo del cromo y ya está
  const whole = mine.length >= h.total;
  const stats = [
    { label: "victorias", value: mine.filter((a) => (a.match.goals_for ?? 0) > (a.match.goals_against ?? 0)).length },
    gk ? { label: "a cero", value: mine.filter((a) => a.goalkeeper && a.conceded === 0).length } : { label: "goles", value: must(goals).count ?? 0 },
    { label: "asistencias", value: must(assists).count ?? 0 },
    { label: "veces MVP", value: mine.filter((a) => a.match.mvp_player_id === id).length },
  ];
  return {
    kind: "hito", key: `partidos-${h.step}`, step: h.step, name: shirtName(me.player), shirt: shirtOf(me),
    first: whole ? { rival: slimRival(f.rival), when: longDay(f.match_date), score: scoreOf(f) } : null,
    rivals: mine.map((a) => slimRival(a.match.rival)), stats: whole ? stats : [], pioneer: h.pioneer, href: `/plantilla/${id}`,
  };
}
/** Tu primer gol. `day`: el del partido (de la caché común). */
export async function fetchGol(supabase: DB, me: Roster[number], day: string): Promise<GolData | null> {
  type Row = { assist: { first_name: string; last_name: string; nickname: string | null } | null; match: MyApp["match"] };
  const g = must(await supabase.from("match_goals")
    .select("assist:players!match_goals_assist_id_fkey(first_name, last_name, nickname), sort, match:matches!inner(id, match_date, kickoff, is_home, goals_for, goals_against, mvp_player_id, status, competition, rival:rivals!inner(name, short_name, color, crest_url))")
    .eq("scorer_id", me.player_id).eq("match.match_date", day).eq("match.status", "played").neq("match.competition", "friendly")
    .order("sort").limit(1).returns<Row[]>()).data?.[0];
  if (!g) return null;
  return {
    kind: "gol", key: GOAL_KEY, name: shirtName(me.player), shirt: shirtOf(me), rival: slimRival(g.match.rival), when: longDay(day),
    score: scoreOf(g.match), home: g.match.is_home, assist: g.assist ? shirtName(g.assist) : null, href: `/partidos/${g.match.id}`,
  };
}

/** Mañana de partido: Inicio ya lo tiene todo, no pide nada. */
export const diaData = (m: MatchRow, me: Roster[number]): DiaData => ({
  kind: "dia", key: dayKey(m.match_date), name: shirtName(me.player), shirt: shirtOf(me), rival: slimRival(m.rival),
  hour: m.kickoff ? hhmm(m.kickoff) : null, venue: m.venue, locker: m.locker_room ? lockerLabel(m.locker_room) : null,
});

/** Vuelve el Rayo. Fichaje: quien está en la plantilla y no estaba en la de la temporada anterior. */
export async function fetchVuelta(supabase: DB, roster: Roster, season: string, userId: string): Promise<VueltaData | null> {
  const y = Number(season.slice(0, 4)) - 1;
  const [next, prev] = await Promise.all([
    nextMatch(supabase),
    supabase.from("squad_members").select("player_id").eq("season", `${y}/${String((y + 1) % 100).padStart(2, "0")}`).returns<{ player_id: string }[]>().then((r) => new Set((must(r).data ?? []).map((x) => x.player_id))),
  ]);
  const squad = roster.filter((r) => r.status !== "left").map((r) => ({ ...shirtOf(r), name: shirtName(r.player), signing: prev.size > 0 && !prev.has(r.player_id), me: r.player.user_id === userId }));
  if (!squad.length) return null;
  return { kind: "vuelta", key: openingKey(season), season, squad: [...squad.filter((p) => !p.signing), ...squad.filter((p) => p.signing)], match: next && sceneMatch(next, true) };
}

const scoreOf = (m: { is_home: boolean; goals_for: number | null; goals_against: number | null }) =>
  (m.is_home ? [m.goals_for, m.goals_against] : [m.goals_against, m.goals_for]).map((x) => x ?? 0).join("-");
const slimRival = (r: TurnRival): TurnRival => ({ name: r.name, short_name: r.short_name, color: r.color, crest_url: r.crest_url });

/** Ensayo: con tu ficha; si no la tienes (o no has jugado, o no has marcado), la de otro compañero. */
export async function rehearseScene(supabase: DB, kind: "fichaje" | "temporada" | "hito" | "gol" | "dia" | "vuelta", season: string, userId: string): Promise<TurnData | null> {
  if (kind === "temporada") return fetchTemporada(supabase, season, userId);
  const roster = (await fetchRoster(supabase, season)).filter((r) => r.status !== "left");
  if (kind === "vuelta") return fetchVuelta(supabase, roster, season, userId);
  const own = roster.find((r) => r.player.user_id === userId);
  const best = (k: "apps" | "goals") => (own?.[k] ? own : [...roster].sort((a, b) => b[k] - a[k])[0]);
  if (kind === "hito") { const me = best("apps"); return me ? fetchHito(supabase, me, { step: 50, total: 0, pioneer: false }, null) : null; }
  if (kind === "gol") {
    const me = best("goals");
    const day = me && (must(await supabase.from("match_goals").select("match:matches!inner(match_date, status, competition)").eq("scorer_id", me.player_id)
      .eq("match.status", "played").neq("match.competition", "friendly").returns<{ match: { match_date: string } }[]>()).data ?? []).map((g) => g.match.match_date).sort()[0];
    return day ? fetchGol(supabase, me, day) : null;
  }
  const me = own ?? roster[0];
  if (!me) return null;
  if (kind === "fichaje") return fetchFichaje(supabase, roster, me.player_id, null);
  const next = await nextMatch(supabase);
  return next && diaData(next, me);
}
